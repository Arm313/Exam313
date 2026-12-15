const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { requireTeacher } = require('../auth');
const { HttpError, route, clean } = require('../lib/http');

const router = express.Router();
router.use(requireTeacher);

async function ownCourse(id, user, client = db) {
  const result = await client.query('SELECT * FROM courses WHERE id = $1 AND "teacherId" = $2', [id, user.adminId]);
  if (!result.rows[0]) throw new HttpError(404, 'Առարկան չի գտնվել');
  return result.rows[0];
}

router.get('/', route(async (req, res) => {
  const result = await db.query(
    `SELECT c.*, COUNT(s.id)::int AS "testCount"
     FROM courses c LEFT JOIN subjects s ON s."courseId" = c.id
     WHERE c."teacherId" = $1
     GROUP BY c.id
     ORDER BY c.name`,
    [req.user.adminId]
  );
  res.json(result.rows);
}));

router.post('/', route(async (req, res) => {
  if (req.user.role === 'super') throw new HttpError(403, 'Գլխավոր ադմինը չի կարող ստեղծել առարկաներ');
  const name = clean(req.body.name, 100);
  if (!name) throw new HttpError(400, 'Առարկայի անունը պարտադիր է');
  const result = await db.query(
    `INSERT INTO courses (id, name, "teacherId", "createdAt")
     VALUES ($1, $2, $3, $4) RETURNING *, 0::int AS "testCount"`,
    ['course-' + crypto.randomUUID(), name, req.user.adminId, new Date().toISOString()]
  );
  res.json(result.rows[0]);
}));

router.put('/:id', route(async (req, res) => {
  const course = await ownCourse(req.params.id, req.user);
  const name = clean(req.body.name, 100);
  if (!name) throw new HttpError(400, 'Առարկայի անունը պարտադիր է');
  const result = await db.query('UPDATE courses SET name = $1 WHERE id = $2 RETURNING *', [name, course.id]);
  res.json(result.rows[0]);
}));

router.delete('/:id', route(async (req, res) => {
  const course = await ownCourse(req.params.id, req.user);
  const tests = await db.query('SELECT 1 FROM subjects WHERE "courseId" = $1 LIMIT 1', [course.id]);
  if (tests.rows.length) throw new HttpError(409, 'Նախ տեղափոխեք կամ ջնջեք այս առարկայի թեստերը');
  await db.query('DELETE FROM courses WHERE id = $1', [course.id]);
  res.json({ ok: true });
}));

module.exports = router;
