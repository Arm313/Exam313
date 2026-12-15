// Ուսանողի բաժինը․ մուտքը միայն դասախոսի տված հղումով
const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { HttpError, route, clean } = require('../lib/http');
const { parseGroups } = require('../lib/subjects');
const { finishAttempt } = require('../lib/grading');
const { readTeacherExamSettings } = require('../lib/teacherExamSettings');

const router = express.Router();

async function subjectByCode(code, client = db) {
  const s = (await client.query('SELECT * FROM subjects WHERE "shareCode" = $1', [code])).rows[0];
  if (!s) throw new HttpError(404, 'Հղումը վավեր չէ');
  return s;
}

function availability(s) {
  const now = Date.now();
  if (s.isActive !== 1) return 'closed';
  if (s.startTime && now < Date.parse(s.startTime)) return 'not_started';
  if (s.endTime && now > Date.parse(s.endTime)) return 'ended';
  return 'open';
}
const CLOSED_TEXT = { closed: 'Թեստը փակ է', not_started: 'Թեստը դեռ չի սկսվել', ended: 'Թեստի ժամկետը լրացել է' };

const questionCount = (s, total) => (s.questionsCount > 0 ? Math.min(s.questionsCount, total) : total);

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Հարցերը՝ առանց ճիշտ պատասխանների
async function attemptPayload(attempt, subject) {
  const ids = JSON.parse(attempt.questionIds);
  const rows = (await db.query('SELECT id, type, text, options, points FROM questions WHERE id = ANY($1)', [ids])).rows;
  const byId = new Map(rows.map((q) => [q.id, { ...q, options: q.options ? JSON.parse(q.options) : [] }]));
  return {
    attemptId: attempt.id,
    subjectName: subject.name,
    studentName: attempt.studentName,
    studentGroup: attempt.studentGroup,
    questions: ids.map((id) => byId.get(id)).filter(Boolean),
    answers: JSON.parse(attempt.answers),
    violations: attempt.violations,
    remainingSeconds: Math.max(0, Math.round((Date.parse(attempt.deadline) - Date.now()) / 1000)),
  };
}

const summary = (r) => ({ score: r.score, percentage: r.percentage, passed: r.passed === 1, needsGrading: r.needsGrading === 1 });

async function findAttempt(id) {
  const attempt = (await db.query('SELECT * FROM attempts WHERE id = $1', [id])).rows[0];
  if (!attempt) throw new HttpError(404, 'Փորձը չի գտնվել');
  return attempt;
}

router.get('/:code', route(async (req, res) => {
  const s = await subjectByCode(req.params.code);
  const total = (await db.query('SELECT COUNT(*)::int AS c FROM questions WHERE "subjectId" = $1 AND "isArchived" = 0', [s.id])).rows[0].c;
  const teacher = (await db.query('SELECT username, "fullName" FROM admins WHERE id = $1', [s.teacherId])).rows[0];
  const examSettings = await readTeacherExamSettings(s.teacherId);
  res.json({
    subjectName: s.name,
    teacherName: teacher?.fullName || null,
    status: availability(s),
    startTime: s.startTime,
    endTime: s.endTime,
    timerMinutes: s.timerMinutes,
    passMarkPercent: s.passMarkPercent,
    questionsCount: questionCount(s, total),
    groups: parseGroups(s.allowedGroups),
    examSettings,
  });
}));

router.post('/:code/start', route(async (req, res) => {
  const name = clean(req.body.name, 100);
  const group = clean(req.body.group, 60);
  const email = clean(req.body.email, 120) || null;
  if (!name || !group) throw new HttpError(400, 'Անունը և խումբը պարտադիր են');
  const s = await subjectByCode(req.params.code);
  const state = availability(s);
  if (state !== 'open') throw new HttpError(403, CLOSED_TEXT[state]);
  const groups = parseGroups(s.allowedGroups);
  if (groups.length && !groups.includes(group)) throw new HttpError(403, 'Այս խումբը թույլատրված չէ');

  const who = [s.id, name, group];
  const same = '"subjectId" = $1 AND lower("studentName") = lower($2) AND lower("studentGroup") = lower($3)';

  // Նախորդ՝ ժամանակը լրացած փորձը նախ գնահատվում է
  const stale = await db.query(`SELECT id FROM attempts WHERE ${same} AND "submittedAt" IS NULL AND deadline < $4`, [...who, new Date().toISOString()]);
  for (const { id } of stale.rows) await finishAttempt(id);

  const attempt = await db.transaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [who.join('|').toLowerCase()]);
    // Էջը փակվելու դեպքում շարունակում է նույն փորձը՝ նույն ժամանակով
    const open = await c.query(`SELECT * FROM attempts WHERE ${same} AND "submittedAt" IS NULL`, who);
    if (open.rows[0]) return open.rows[0];
    if (!s.allowRetake) {
      const done = await c.query(`SELECT 1 FROM results WHERE ${same}`, who);
      if (done.rows.length) throw new HttpError(403, 'Դուք արդեն հանձնել եք այս թեստը');
    }
    const q = await c.query('SELECT id FROM questions WHERE "subjectId" = $1 AND "isArchived" = 0', [s.id]);
    if (!q.rows.length) throw new HttpError(400, 'Թեստում դեռ հարցեր չկան');
    const ids = shuffle(q.rows.map((r) => r.id)).slice(0, questionCount(s, q.rows.length));
    const now = Date.now();
    let deadline = now + s.timerMinutes * 60000;
    if (s.endTime) deadline = Math.min(deadline, Date.parse(s.endTime));
    const inserted = await c.query(
      `INSERT INTO attempts (id, "subjectId", "studentName", "studentGroup", "studentEmail", "questionIds", "startedAt", deadline)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [crypto.randomUUID(), s.id, name, group, email, JSON.stringify(ids), new Date(now).toISOString(), new Date(deadline).toISOString()]);
    return inserted.rows[0];
  });

  res.json(await attemptPayload(attempt, s));
}));

router.get('/attempt/:id', route(async (req, res) => {
  const attempt = await findAttempt(req.params.id);
  if (attempt.submittedAt || Date.parse(attempt.deadline) < Date.now()) {
    const result = await finishAttempt(attempt.id);
    return res.json({ finished: true, result: result ? summary(result) : null });
  }
  const s = (await db.query('SELECT * FROM subjects WHERE id = $1', [attempt.subjectId])).rows[0];
  res.json(await attemptPayload(attempt, s));
}));

// Պատասխանները և խախտումները պահվում են ընթացքում
const cleanAnswers = (answers) => Object.fromEntries(
  Object.entries(answers && typeof answers === 'object' ? answers : {})
    .filter(([, v]) => Number.isInteger(v) || typeof v === 'string')
    .map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 5000) : v]));
const cleanViolations = (v) => (Number.isInteger(v) && v > 0 ? Math.min(v, 1000) : 0);

router.put('/attempt/:id', route(async (req, res) => {
  await db.query(
    `UPDATE attempts SET answers = $1, violations = GREATEST(violations, $2) WHERE id = $3 AND "submittedAt" IS NULL AND deadline >= $4`,
    [JSON.stringify(cleanAnswers(req.body.answers)), cleanViolations(req.body.violations), req.params.id, new Date().toISOString()]);
  res.json({ ok: true });
}));

router.post('/attempt/:id/submit', route(async (req, res) => {
  const result = await finishAttempt(req.params.id, {
    answers: cleanAnswers(req.body.answers),
    violations: cleanViolations(req.body.violations),
    reason: clean(req.body.reason, 100),
  });
  if (!result) throw new HttpError(404, 'Փորձը չի գտնվել');
  res.json(summary(result));
}));

module.exports = router;
