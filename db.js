const express = require('express');
const router = express.Router();
const { getPool, requireDB, sql } = require('../models/db');
const { stringify } = require('csv-stringify/sync');
const axios = require('axios');

// GET /api/results/:quizId
router.get('/:quizId', requireDB, async (req, res) => {
  try {
    const pool = getPool();
    const summary = await pool.request()
      .input('qid', sql.UniqueIdentifier, req.params.quizId)
      .query(`
        SELECT q.title,
          COUNT(DISTINCT p.id) AS total_participants,
          COUNT(a.id)          AS total_answers,
          SUM(CAST(a.is_correct AS INT)) AS correct_answers,
          CAST(100.0 * SUM(CAST(a.is_correct AS INT)) / NULLIF(COUNT(a.id),0) AS DECIMAL(5,1)) AS accuracy_pct
        FROM Quizzes q
        LEFT JOIN Participants p ON p.quiz_id = q.id
        LEFT JOIN Answers a ON a.participant_id = p.id
        WHERE q.id = @qid GROUP BY q.title
      `);

    const questions = await pool.request()
      .input('qid', sql.UniqueIdentifier, req.params.quizId)
      .query(`
        SELECT qn.id, qn.text, qn.options, qn.correct_idx,
          COUNT(a.id) AS total_votes,
          SUM(CAST(a.is_correct AS INT)) AS correct_votes
        FROM Questions qn
        LEFT JOIN Answers a ON a.question_id = qn.id
        WHERE qn.quiz_id = @qid
        GROUP BY qn.id, qn.text, qn.options, qn.correct_idx, qn.order_num
        ORDER BY qn.order_num
      `);

    res.json({
      summary: summary.recordset[0],
      questions: questions.recordset.map(q => ({
        ...q, options: JSON.parse(q.options)
      }))
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/results/:quizId/export  — CSV
router.get('/:quizId/export', requireDB, async (req, res) => {
  try {
    const r = await getPool().request()
      .input('qid', sql.UniqueIdentifier, req.params.quizId)
      .query(`
        SELECT p.name AS participant, p.email, qn.text AS question,
          JSON_VALUE(qn.options, CONCAT('$[', a.chosen_idx, ']')) AS answer_given,
          JSON_VALUE(qn.options, CONCAT('$[', qn.correct_idx, ']')) AS correct_answer,
          CASE WHEN a.is_correct = 1 THEN 'Yes' ELSE 'No' END AS is_correct,
          a.answered_at
        FROM Participants p
        JOIN Answers a ON a.participant_id = p.id
        JOIN Questions qn ON qn.id = a.question_id
        WHERE p.quiz_id = @qid
        ORDER BY p.name, qn.order_num
      `);
    const csv = stringify(r.recordset, { header: true });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="results_${req.params.quizId}.csv"`);
    res.send(csv);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/results/:quizId/notify  — Webhook
router.post('/:quizId/notify', requireDB, async (req, res) => {
  if (!process.env.WEBHOOK_URL)
    return res.status(400).json({ error: 'WEBHOOK_URL not configured' });
  try {
    const r = await getPool().request()
      .input('qid', sql.UniqueIdentifier, req.params.quizId)
      .query(`
        SELECT q.title, COUNT(DISTINCT p.id) AS participants,
          CAST(100.0 * SUM(CAST(a.is_correct AS INT)) / NULLIF(COUNT(a.id),0) AS DECIMAL(5,1)) AS accuracy
        FROM Quizzes q
        LEFT JOIN Participants p ON p.quiz_id = q.id
        LEFT JOIN Answers a ON a.participant_id = p.id
        WHERE q.id = @qid GROUP BY q.title
      `);
    const d = r.recordset[0];
    await axios.post(process.env.WEBHOOK_URL, {
      text: `📊 Quiz terminé: *${d.title}* — ${d.participants} participants — ${d.accuracy}% précision`
    });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
