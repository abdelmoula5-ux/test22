require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

// ── Middleware ──────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'quiz-dev-secret-123',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,
    maxAge: 24 * 60 * 60 * 1000
  }
}));

// Make io accessible in routes
app.use((req, res, next) => { req.io = io; next(); });

// ── Health check (Azure uses this) ──────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV || 'development',
    db: global.dbConnected ? 'connected' : 'disconnected'
  });
});

// ── Routes ──────────────────────────────────────────────────
app.use('/api/quiz',        require('./src/routes/quiz'));
app.use('/api/admin',       require('./src/routes/admin'));
app.use('/api/participant', require('./src/routes/participant'));
app.use('/api/results',     require('./src/routes/results'));

// ── SPA fallback ─────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Error handler ─────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Server Error' });
});

// ── Socket.IO ─────────────────────────────────────────────────
io.on('connection', (socket) => {
  socket.on('join_quiz', ({ quizId, name }) => {
    socket.join(`quiz_${quizId}`);
    socket.to(`quiz_${quizId}`).emit('user_joined', { name });
  });
  socket.on('join_admin', ({ quizId }) => socket.join(`admin_${quizId}`));
  socket.on('disconnect', () => {});
});

// ── Start server ──────────────────────────────────────────────
const PORT = process.env.PORT || 3000;

// Start HTTP server immediately (Azure needs fast startup)
server.listen(PORT, () => {
  console.log(`\n🚀 Server running on port ${PORT}`);
  console.log(`📊 Env: ${process.env.NODE_ENV || 'development'}\n`);
});

// Connect DB in background (won't crash the app if it fails)
global.dbConnected = false;
const { connectDB } = require('./src/models/db');
connectDB()
  .then(() => {
    global.dbConnected = true;
    console.log('✅ Database connected');
  })
  .catch((err) => {
    console.warn('⚠️  DB not connected:', err.message);
    console.warn('   App running without DB — set DB_* env vars to enable');
  });

module.exports = { app, server };
