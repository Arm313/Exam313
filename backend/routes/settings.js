const express = require('express');
const db = require('../db');
const { requireSuper, requireTeacher } = require('../auth');
const { HttpError, route } = require('../lib/http');
const { EXAM_SETTING_KEYS, readTeacherExamSettings } = require('../lib/teacherExamSettings');

const router = express.Router();
const KEYS = ['violationLimit', 'fullscreenRequired', 'allowCopy', 'warningMinutes', 'blockTabSwitch', 'siteName', 'allowExports'];

async function readAll() {
  const rows = await db.query('SELECT * FROM global_settings WHERE key = ANY($1)', [KEYS]);
  return Object.fromEntries(rows.rows.map((r) => [r.key, r.value]));
}

router.get('/', route(async (req, res) => res.json(await readAll())));

router.get('/teacher-exam', requireTeacher, route(async (req, res) => {
  if (req.user.role === 'super') throw new HttpError(403, 'Այս կարգավորումները միայն դասախոսների համար են');
  res.json(await readTeacherExamSettings(req.user.adminId));
}));

router.put('/teacher-exam', requireTeacher, route(async (req, res) => {
  if (req.user.role === 'super') throw new HttpError(403, 'Այս կարգավորումները միայն դասախոսների համար են');
  const values = {};
  if (req.body.violationLimit !== undefined) {
    const limit = Number(req.body.violationLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new HttpError(400, 'Խախտումների սահմանաչափը պետք է լինի 1-ից 10');
    values.violationLimit = String(limit);
  }
  for (const key of ['fullscreenRequired', 'allowCopy', 'blockTabSwitch']) {
    if (req.body[key] === undefined) continue;
    const value = String(req.body[key]);
    if (value !== '0' && value !== '1') throw new HttpError(400, 'Անվտանգության կարգավորման արժեքը սխալ է');
    values[key] = value;
  }

  await db.transaction(async (client) => {
    for (const key of EXAM_SETTING_KEYS) {
      if (values[key] === undefined) continue;
      await client.query(
        `INSERT INTO teacher_exam_settings ("teacherId", key, value) VALUES ($1, $2, $3)
         ON CONFLICT ("teacherId", key) DO UPDATE SET value = EXCLUDED.value`,
        [req.user.adminId, key, values[key]]
      );
    }
  });
  res.json(await readTeacherExamSettings(req.user.adminId));
}));

router.put('/', requireSuper, route(async (req, res) => {
  for (const key of KEYS) {
    if (req.body[key] === undefined) continue;
    await db.query('INSERT INTO global_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
      [key, String(req.body[key]).slice(0, 200)]);
  }
  res.json(await readAll());
}));

module.exports = router;
