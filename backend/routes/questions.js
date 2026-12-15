const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { requireTeacher } = require('../auth');
const { HttpError, route } = require('../lib/http');
const { ownSubject } = require('../lib/subjects');

const router = express.Router();
router.use(requireTeacher);

const format = (q) => ({ ...q, options: q.options ? JSON.parse(q.options) : [] });

function validate(q) {
  const type = q.type === 'text' ? 'text' : 'multiple_choice';
  const text = typeof q.text === 'string' ? q.text.trim() : '';
  const points = Number(q.points ?? 1);
  if (!text) throw new HttpError(400, 'Հարցի տեքստը պարտադիր է');
  if (!Number.isInteger(points) || points < 1 || points > 1000) throw new HttpError(400, 'Միավորը պետք է լինի դրական ամբողջ թիվ');
  if (type === 'text') return { type, text, points, options: null, correct: null };
  const options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()) : [];
  if (options.length < 2 || options.length > 6 || options.some((o) => !o)) throw new HttpError(400, 'Լրացրեք բոլոր տարբերակները');
  const correct = Number(q.correct);
  if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) throw new HttpError(400, 'Նշեք ճիշտ պատասխանը');
  return { type, text, points, options: JSON.stringify(options), correct };
}

async function ownQuestion(id, user) {
  const res = await db.query(
    `SELECT q.* FROM questions q JOIN subjects s ON s.id = q."subjectId" WHERE q.id = $1 AND s."teacherId" = $2`, [id, user.adminId]);
  if (!res.rows[0]) throw new HttpError(404, 'Հարցը չի գտնվել');
  return res.rows[0];
}

const insert = (client, subjectId, v) => client.query(
  'INSERT INTO questions (id, "subjectId", type, text, options, correct, points) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
  ['q-' + crypto.randomUUID(), subjectId, v.type, v.text, v.options, v.correct, v.points]);

router.get('/', route(async (req, res) => {
  const { subjectId } = req.query;
  const params = [req.user.adminId];
  if (subjectId) params.push(subjectId);
  const rows = await db.query(
    `SELECT q.* FROM questions q JOIN subjects s ON s.id = q."subjectId"
     WHERE s."teacherId" = $1 ${subjectId ? 'AND q."subjectId" = $2' : ''} ORDER BY q.id`, params);
  res.json(rows.rows.map(format));
}));

router.post('/', route(async (req, res) => {
  await ownSubject(req.body.subjectId, req.user);
  const result = await insert(db, req.body.subjectId, validate(req.body));
  res.json(format(result.rows[0]));
}));

router.post('/copy', route(async (req, res) => {
  const target = await ownSubject(req.body.subjectId, req.user);
  const questionIds = Array.isArray(req.body.questionIds) ? [...new Set(req.body.questionIds)] : [];
  if (!questionIds.length || questionIds.length > 100 || questionIds.some((id) => typeof id !== 'string')) {
    throw new HttpError(400, 'Ընտրեք 1-ից 100 հարց');
  }
  const sourceRows = await db.query(
    `SELECT q.* FROM questions q
     JOIN subjects s ON s.id = q."subjectId"
     WHERE q.id = ANY($1) AND s."teacherId" = $2 AND s."courseId" = $3
       AND s.id <> $4 AND COALESCE(q."isArchived", 0) = 0
     ORDER BY array_position($1::text[], q.id)`,
    [questionIds, req.user.adminId, target.courseId, target.id]
  );
  if (sourceRows.rows.length !== questionIds.length) {
    throw new HttpError(400, 'Կարելի է պատճենել միայն նույն առարկայի այլ թեստերի ակտիվ հարցերը');
  }
  await db.transaction(async (client) => {
    for (const question of sourceRows.rows) {
      await insert(client, target.id, validate({
        ...question,
        options: question.options ? JSON.parse(question.options) : [],
      }));
    }
  });
  res.json({ added: sourceRows.rows.length });
}));

// Excel-ից ներմուծում․ կամ բոլորն են ավելանում, կամ ոչ մեկը
router.post('/bulk', route(async (req, res) => {
  const { subjectId, questions } = req.body;
  if (!Array.isArray(questions) || !questions.length || questions.length > 1000) throw new HttpError(400, 'Սխալ ֆորմատ');
  await ownSubject(subjectId, req.user);
  const valid = questions.map((q, i) => {
    try { return validate(q); } catch (e) { throw new HttpError(400, `Տող ${i + 2}․ ${e.message}`); }
  });
  await db.transaction(async (c) => { for (const v of valid) await insert(c, subjectId, v); });
  res.json({ added: valid.length });
}));

router.put('/:id/archive', route(async (req, res) => {
  await ownQuestion(req.params.id, req.user);
  await db.query('UPDATE questions SET "isArchived" = 1 WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

router.put('/:id/restore', route(async (req, res) => {
  await ownQuestion(req.params.id, req.user);
  await db.query('UPDATE questions SET "isArchived" = 0 WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

router.put('/:id', route(async (req, res) => {
  const existing = format(await ownQuestion(req.params.id, req.user));
  const v = validate({ ...existing, ...req.body });
  const result = await db.query('UPDATE questions SET type=$1, text=$2, options=$3, correct=$4, points=$5 WHERE id=$6 RETURNING *',
    [v.type, v.text, v.options, v.correct, v.points, req.params.id]);
  res.json(format(result.rows[0]));
}));

router.delete('/:id', route(async (req, res) => {
  await ownQuestion(req.params.id, req.user);
  await db.query('DELETE FROM questions WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
