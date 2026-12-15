const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { requireTeacher } = require('../auth');
const { HttpError, route, clean } = require('../lib/http');
const { ownSubject, ownCourse, formatSubject, parseGroups } = require('../lib/subjects');

const router = express.Router();
router.use(requireTeacher);

const intIn = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};
const dateOrNull = (value) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null);

router.get('/', route(async (req, res) => {
  const result = await db.query('SELECT * FROM subjects WHERE "teacherId" = $1', [req.user.adminId]);
  res.json(result.rows.map(formatSubject));
}));

router.post('/', route(async (req, res) => {
  if (req.user.role === 'super') throw new HttpError(403, 'Գլխավոր ադմինը չի կարող ստեղծել թեստեր');
  const name = clean(req.body.name);
  const courseId = clean(req.body.courseId, 100);
  if (!name) throw new HttpError(400, 'Անունը պարտադիր է');
  if (!courseId) throw new HttpError(400, 'Ընտրեք առարկան');
  await ownCourse(courseId, req.user);
  const result = await db.query(
    `INSERT INTO subjects (id, name, "timerMinutes", "passMarkPercent", "isActive", "allowedGroups", "teacherId", "shareCode", "courseId", "createdAt")
     VALUES ($1, $2, $3, $4, 1, '[]', $5, $6, $7, $8) RETURNING *`,
    ['sub-' + crypto.randomUUID(), name, intIn(req.body.timerMinutes, 1, 600, 15), intIn(req.body.passMarkPercent, 0, 100, 60),
      req.user.adminId, db.newShareCode(), courseId, new Date().toISOString()]);
  res.json(formatSubject(result.rows[0]));
}));

router.put('/:id', route(async (req, res) => {
  const s = await ownSubject(req.params.id, req.user);
  const b = req.body;
  const courseId = b.courseId === undefined ? s.courseId : clean(b.courseId, 100);
  if (!courseId) throw new HttpError(400, 'Ընտրեք առարկան');
  if (courseId !== s.courseId) await ownCourse(courseId, req.user);
  const pick = (key, value) => (b[key] === undefined ? s[key] : value);
  const groups = b.allowedGroups === undefined ? parseGroups(s.allowedGroups) : parseGroups(b.allowedGroups);
  const result = await db.query(
    `UPDATE subjects SET name = $1, "timerMinutes" = $2, "passMarkPercent" = $3, "allowRetake" = $4,
       "startTime" = $5, "endTime" = $6, "questionsCount" = $7, "isActive" = $8, "allowedGroups" = $9, "courseId" = $10
     WHERE id = $11 RETURNING *`,
    [clean(b.name) || s.name, intIn(b.timerMinutes, 1, 600, s.timerMinutes), intIn(b.passMarkPercent, 0, 100, s.passMarkPercent),
      pick('allowRetake', Number(b.allowRetake) ? 1 : 0), pick('startTime', dateOrNull(b.startTime)), pick('endTime', dateOrNull(b.endTime)),
      intIn(b.questionsCount, 0, 1000, s.questionsCount), pick('isActive', Number(b.isActive) ? 1 : 0), JSON.stringify(groups), courseId, s.id]);
  res.json(formatSubject(result.rows[0]));
}));

// Նոր հղում․ հինը դադարում է աշխատել
router.post('/:id/new-link', route(async (req, res) => {
  const s = await ownSubject(req.params.id, req.user);
  const result = await db.query('UPDATE subjects SET "shareCode" = $1 WHERE id = $2 RETURNING *', [db.newShareCode(), s.id]);
  res.json(formatSubject(result.rows[0]));
}));

router.delete('/:id', route(async (req, res) => {
  const s = await ownSubject(req.params.id, req.user);
  await db.transaction(async (c) => {
    await c.query('DELETE FROM attempts WHERE "subjectId" = $1', [s.id]);
    await c.query('DELETE FROM questions WHERE "subjectId" = $1', [s.id]);
    await c.query('DELETE FROM subjects WHERE id = $1', [s.id]);
  });
  res.json({ ok: true });
}));

module.exports = router;
