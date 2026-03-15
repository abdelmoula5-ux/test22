const express = require('express');
const router = express.Router();
const { getPool, requireDB, sql } = require('../models/db');

// GET /api/participant/:id/score
router.get('/:id/score', requireDB, async (req, res) => {
  try {
    const r = await getPool().request()
      .input('id', sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT p.name,
          COUNT(a.id) AS total,
          SUM(CAST(a.is_correct AS INT)) AS correct,
          CAST(100.0 * SUM(CAST(a.is_correct AS INT)) / NULLIF(COUNT(a.id),0) AS DECIMAL(5,1)) AS score_pct
        FROM Participants p
        LEFT JOIN Answers a ON a.participant_id = p.id
        WHERE p.id = @id
        GROUP BY p.name
      `);
    res.json(r.recordset[0] || {});
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/participant/quiz/:quizId/leaderboard
router.get('/quiz/:quizId/leaderboard', requireDB, async (req, res) => {
  try {
    const r = await getPool().request()
      .input('qid', sql.UniqueIdentifier, req.params.quizId)
      .query(`
        SELECT TOP 10 p.name,
          COUNT(a.id) AS total,
          SUM(CAST(a.is_correct AS INT)) AS correct,
          CAST(100.0 * SUM(CAST(a.is_correct AS INT)) / NULLIF(COUNT(a.id),0) AS DECIMAL(5,1)) AS score_pct
        FROM Participants p
        JOIN Answers a ON a.participant_id = p.id
        WHERE p.quiz_id = @qid
        GROUP BY p.id, p.name
        ORDER BY correct DESC
      `);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
