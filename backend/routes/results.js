const express = require('express');
const db = require('../db');
const { requireTeacher } = require('../auth');
const { HttpError, route } = require('../lib/http');
const { finishExpired } = require('../lib/grading');

const router = express.Router();
router.use(requireTeacher);

const format = (r) => ({
  ...r,
  passed: r.passed === 1,
  needsGrading: r.needsGrading === 1,
  isArchived: r.isArchived === 1,
  answers: r.answers ? JSON.parse(r.answers) : null,
  questionIds: r.questionIds ? JSON.parse(r.questionIds) : null,
});

async function ownResult(id, user) {
  const res = await db.query('SELECT * FROM results WHERE id = $1 AND "teacherId" = $2', [id, user.adminId]);
  if (!res.rows[0]) throw new HttpError(404, 'Արդյունքը չի գտնվել');
  return res.rows[0];
}

router.get('/', route(async (req, res) => {
  await finishExpired(req.user.adminId);
  const rows = await db.query('SELECT * FROM results WHERE "teacherId" = $1 ORDER BY date DESC', [req.user.adminId]);
  res.json(rows.rows.map(format));
}));

router.put('/:id/grade', route(async (req, res) => {
  const result = await ownResult(req.params.id, req.user);
  const { questionId } = req.body;
  const earned = Number(req.body.earnedPoints);
  if (!Number.isFinite(earned)) throw new HttpError(400, 'Սխալ միավոր');
  const answers = JSON.parse(result.answers).map((a) => {
    if (a.questionId !== questionId) return a;
    const points = Math.max(0, Math.min(earned, a.points));
    return { ...a, earnedPoints: points, isCorrect: points >= a.points };
  });
  const total = answers.reduce((sum, a) => sum + a.points, 0);
  const gained = answers.reduce((sum, a) => sum + (a.earnedPoints ?? (a.isCorrect ? a.points : 0)), 0);
  const percentage = total > 0 ? Math.round((gained / total) * 100) : 0;
  const pending = answers.some((a) => a.type === 'text' && a.earnedPoints == null);
  const subject = (await db.query('SELECT "passMarkPercent" FROM subjects WHERE id = $1', [result.subjectId])).rows[0];
  const passed = !pending && percentage >= (subject?.passMarkPercent ?? 60);
  await db.query('UPDATE results SET score=$1, percentage=$2, passed=$3, answers=$4, "needsGrading"=$5 WHERE id=$6',
    [`${gained}/${total}`, percentage, passed ? 1 : 0, JSON.stringify(answers), pending ? 1 : 0, result.id]);
  res.json({ ok: true });
}));

router.put('/:id/archive', route(async (req, res) => {
  await ownResult(req.params.id, req.user);
  await db.query('UPDATE results SET "isArchived" = $1 WHERE id = $2', [req.body.isArchived ? 1 : 0, req.params.id]);
  res.json({ ok: true });
}));

router.delete('/:id', route(async (req, res) => {
  await ownResult(req.params.id, req.user);
  await db.query('DELETE FROM results WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
