const express = require('express');
const router = express.Router();
const { getPool, requireDB, sql } = require('../models/db');
const { v4: uuidv4 } = require('uuid');

function auth(req, res, next) {
  const token = req.headers['x-admin-token'] || req.query.token;
  if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN)
    return res.status(401).json({ error: 'Unauthorized' });
  next();
}

// GET /api/admin/quiz
router.get('/quiz', auth, requireDB, async (req, res) => {
  try {
    const r = await getPool().request().query(`
      SELECT q.id, q.title, q.is_active, q.created_at,
        (SELECT COUNT(*) FROM Participants p WHERE p.quiz_id = q.id) as participants,
        (SELECT COUNT(*) FROM Questions   n WHERE n.quiz_id = q.id) as questions
      FROM Quizzes q ORDER BY q.created_at DESC
    `);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/admin/quiz
router.post('/quiz', auth, requireDB, async (req, res) => {
  const { title, description, questions, createdBy } = req.body;
  if (!title || !questions?.length)
    return res.status(400).json({ error: 'title and questions required' });
  try {
    const pool = getPool();
    const qid = uuidv4();
    await pool.request()
      .input('id',   sql.UniqueIdentifier, qid)
      .input('t',    sql.NVarChar, title)
      .input('d',    sql.NVarChar, description || '')
      .input('cb',   sql.NVarChar, createdBy || 'admin')
      .query(`INSERT INTO Quizzes (id, title, description, created_by) VALUES (@id, @t, @d, @cb)`);

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      await pool.request()
        .input('id',  sql.UniqueIdentifier, uuidv4())
        .input('qid', sql.UniqueIdentifier, qid)
        .input('txt', sql.NVarChar, q.text)
        .input('opt', sql.NVarChar, JSON.stringify(q.options))
        .input('cor', sql.Int, q.correctIdx)
        .input('ord', sql.Int, i)
        .query(`INSERT INTO Questions (id, quiz_id, text, options, correct_idx, order_num) VALUES (@id, @qid, @txt, @opt, @cor, @ord)`);
    }
    res.status(201).json({ quizId: qid });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH /api/admin/quiz/:id/activate
router.patch('/quiz/:id/activate', auth, requireDB, async (req, res) => {
  try {
    await getPool().request()
      .input('id', sql.UniqueIdentifier, req.params.id)
      .input('v',  sql.Bit, req.body.active ? 1 : 0)
      .query(`UPDATE Quizzes SET is_active = @v WHERE id = @id`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/admin/quiz/:id
router.delete('/quiz/:id', auth, requireDB, async (req, res) => {
  try {
    await getPool().request()
      .input('id', sql.UniqueIdentifier, req.params.id)
      .query(`DELETE FROM Quizzes WHERE id = @id`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
