const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { requireSuper } = require('../auth');
const { HttpError, route, clean } = require('../lib/http');

const router = express.Router();
router.use(requireSuper);

router.get('/', route(async (req, res) => {
  const result = await db.query('SELECT id, username, "fullName", role, status, "createdAt" FROM admins ORDER BY status DESC, "createdAt" DESC');
  res.json(result.rows);
}));

router.get('/overview', route(async (req, res) => {
  const [teacherRows, subjectRows, studentCountRows] = await Promise.all([
    db.query(`SELECT id, username, "fullName", status FROM admins WHERE role = 'teacher' ORDER BY "fullName", username`),
    db.query(
      `SELECT s.id, s."teacherId", s.name, s."isActive",
         COUNT(q.id) FILTER (WHERE COALESCE(q."isArchived", 0) = 0)::int AS "questionCount",
         COUNT(q.id) FILTER (WHERE COALESCE(q."isArchived", 0) = 1)::int AS "archivedQuestionCount"
       FROM subjects s
       JOIN admins a ON a.id = s."teacherId" AND a.role = 'teacher'
       LEFT JOIN questions q ON q."subjectId" = s.id
       GROUP BY s.id
       ORDER BY s.name`),
    db.query(
      `SELECT COUNT(DISTINCT CASE
         WHEN NULLIF(BTRIM(COALESCE(r."studentEmail", '')), '') IS NOT NULL
           THEN 'email:' || LOWER(BTRIM(r."studentEmail"))
         ELSE 'name:' || LOWER(BTRIM(r."studentName")) || '|' || LOWER(BTRIM(r."studentGroup"))
       END)::int AS "studentCount"
       FROM results r
       JOIN admins a ON a.id = r."teacherId" AND a.role = 'teacher'`),
  ]);

  const teachers = new Map(teacherRows.rows.map((teacher) => [teacher.id, { ...teacher, tests: [] }]));
  for (const subject of subjectRows.rows) {
    const teacher = teachers.get(subject.teacherId);
    if (teacher) teacher.tests.push(subject);
  }

  res.json({ teachers: Array.from(teachers.values()), studentCount: studentCountRows.rows[0].studentCount });
}));

router.get('/students', route(async (req, res) => {
  const rows = await db.query(
    `SELECT r.id, r."subjectId", r."studentName", r."studentGroup", r."studentEmail", r.score,
       r.percentage, r.passed, r.date, r."needsGrading", r."isArchived",
       COALESCE(s.name, r."subjectName") AS "subjectName",
       COALESCE(a."fullName", a.username) AS "teacherName"
     FROM results r
     JOIN admins a ON a.id = r."teacherId" AND a.role = 'teacher'
     LEFT JOIN subjects s ON s.id = r."subjectId"
     ORDER BY r.date DESC`);
  res.json(rows.rows.map((result) => ({
    ...result,
    passed: result.passed === 1,
    needsGrading: result.needsGrading === 1,
    isArchived: result.isArchived === 1,
  })));
}));

router.post('/', route(async (req, res) => {
  const username = clean(req.body.username, 40);
  const { password } = req.body;
  const role = req.body.role === 'super' ? 'super' : 'teacher';
  if (!username || typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Մուտքանուն և գաղտնաբառ (առնվազն 8 նիշ) պարտադիր են');
  const exists = await db.query('SELECT 1 FROM admins WHERE lower(username) = lower($1)', [username]);
  if (exists.rows.length) throw new HttpError(409, 'Այս մուտքանունը զբաղված է');
  const id = 'admin-' + crypto.randomUUID();
  await db.query('INSERT INTO admins (id, username, "passwordHash", role, "createdAt", "createdBy") VALUES ($1, $2, $3, $4, $5, $6)',
    [id, username, bcrypt.hashSync(password, 10), role, new Date().toISOString(), req.user.username]);
  res.json({ id, username, role });
}));

router.put('/:id/approve', route(async (req, res) => {
  await db.query(`UPDATE admins SET status = 'active' WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

router.put('/:id/password', route(async (req, res) => {
  const { password } = req.body;
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Գաղտնաբառը՝ առնվազն 8 նիշ');
  await db.query('UPDATE admins SET "passwordHash" = $1 WHERE id = $2', [bcrypt.hashSync(password, 10), req.params.id]);
  res.json({ ok: true });
}));

router.delete('/:id', route(async (req, res) => {
  if (req.params.id === req.user.adminId) throw new HttpError(400, 'Չեք կարող ջնջել ինքներդ ձեզ');
  await db.query('DELETE FROM admins WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
