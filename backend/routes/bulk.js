const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../db');
const { requireStaff } = require('../auth');

/* ---------- Օգտակար ---------- */

// Ստուգում է՝ արդյոք օգտատերը կարող է կառավարել տվյալ subject-ը
async function canManageSubject(user, subjectId) {
  if (!subjectId) return false;
  const res = await db.query('SELECT "teacherId" FROM subjects WHERE id = $1', [subjectId]);
  if (res.rows.length === 0) return false;
  const ownerId = res.rows[0].teacherId ?? res.rows[0].teacherid;
  if (user.role === 'super') return true;
  return ownerId === user.adminId;
}

// Թարմացնում է subjects.questionsCount-ը
async function refreshQuestionsCount(subjectId) {
  await db.query(
    `UPDATE subjects
     SET "questionsCount" = (
       SELECT COUNT(*) FROM questions
       WHERE "subjectId" = $1 AND COALESCE("isArchived", 0) = 0
     )
     WHERE id = $1`,
    [subjectId]
  );
}

// Վավերացնում է մեկ հարցի payload-ը։ Վերադարձնում է { ok, error, normalized }
function validateQuestion(q) {
  if (!q || typeof q !== 'object') {
    return { ok: false, error: 'Հարցը պետք է լինի object' };
  }
  if (!q.text || typeof q.text !== 'string' || !q.text.trim()) {
    return { ok: false, error: 'Հարցի տեքստը պարտադիր է' };
  }

  const type = q.type === 'text' ? 'text' : 'multiple_choice';
  let options = null;
  let correct = null;

  if (type === 'multiple_choice') {
    if (!Array.isArray(q.options) || q.options.length < 2) {
      return { ok: false, error: 'multiple_choice հարցը պետք է ունենա առնվազն 2 տարբերակ' };
    }
    const opts = q.options.map((o) => String(o));
    const correctIdx = Number(q.correct);
    if (
      q.correct === undefined || q.correct === null ||
      isNaN(correctIdx) || correctIdx < 0 || correctIdx >= opts.length
    ) {
      return { ok: false, error: 'correct-ը պետք է լինի վավեր տարբերակի ինդեքս' };
    }
    options = JSON.stringify(opts);
    correct = correctIdx;
  } else {
    // text — բաց պատասխան, correct-ը չի պահանջվում
    options = null;
    correct = null;
  }

  const points = Number(q.points) > 0 ? Number(q.points) : 1;

  return {
    ok: true,
    normalized: {
      type,
      text: q.text.trim(),
      options,
      correct,
      points,
    },
  };
}

/* ---------- ԶԱՆԳՎԱԾԱՅԻՆ ՆԵՐՄՈՒԾՈՒՄ ՀԱՐՑԵՐԻ ---------- */

/**
 * POST /api/bulk/questions
 * Մարմին՝ { subjectId, questions: [{type, text, options, correct, points}, ...] }
 * Միայն սեփական թեստի համար (կամ super)։
 */
router.post('/questions', requireStaff, async (req, res) => {
  try {
    const { subjectId, questions } = req.body;

    if (!subjectId || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ error: 'Սխալ ֆորմատ. պետք է subjectId և questions[]' });
    }

    // Սեփականության ստուգում
    const allowed = await canManageSubject(req.user, subjectId);
    if (!allowed) {
      return res.status(403).json({ error: 'Դուք չեք կարող հարցեր ավելացնել այս թեստին' });
    }

    // Վավերացում նախքան DB գրելը
    const validated = [];
    for (let i = 0; i < questions.length; i++) {
      const v = validateQuestion(questions[i]);
      if (!v.ok) {
        return res.status(400).json({ error: `Հարց #${i + 1}: ${v.error}` });
      }
      validated.push(v.normalized);
    }

    // Վերջին orderIndex-ը
    const lastRes = await db.query(
      `SELECT COALESCE(MAX("orderIndex"), 0) AS max FROM questions WHERE "subjectId" = $1`,
      [subjectId]
    );
    let order = lastRes.rows[0].max ?? 0;

    let added = 0;
    for (const q of validated) {
      order += 1;
      const id = 'q-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');
      await db.query(
        `INSERT INTO questions
          (id, "subjectId", type, text, options, correct, points, "orderIndex", "isArchived")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0)`,
        [id, subjectId, q.type, q.text, q.options, q.correct, q.points, order]
      );
      added++;
    }

    await refreshQuestionsCount(subjectId);

    res.json({ added, subjectId });
  } catch (e) {
    console.error('❌ ERROR POST /bulk/questions:', e);
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;