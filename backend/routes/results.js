const express = require('express');
const db = require('../db');
const { requireTeacher } = require('../auth');
const { HttpError, route } = require('../lib/http');
const { finishExpired } = require('../lib/grading');

const router = express.Router();
router.use(requireTeacher);

const PAGE_SIZES = [10, 20, 50, 100];

const format = (r) => ({
  ...r,
  passed: r.passed === 1,
  needsGrading: r.needsGrading === 1,
  isArchived: r.isArchived === 1,
  isNew: r.isNew === 1,
  answers: r.answers ? JSON.parse(r.answers) : null,
  questionIds: r.questionIds ? JSON.parse(r.questionIds) : null,
});

function getResultQuery(adminId, query) {
  const values = [adminId];
  const conditions = ['"teacherId" = $1'];
  const bind = (value) => {
    values.push(value);
    return `$${values.length}`;
  };
  const text = (value, maxLength) => (
    typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
  );
  const search = text(query.search, 100);
  if (search) conditions.push(`POSITION(LOWER(${bind(search)}) IN LOWER("studentName")) > 0`);

  const subjectId = text(query.subjectId, 100);
  if (subjectId && subjectId !== 'all') conditions.push(`"subjectId" = ${bind(subjectId)}`);

  const group = text(query.group, 100);
  if (group && group !== 'all') conditions.push(`"studentGroup" = ${bind(group)}`);

  const status = text(query.status, 20) || 'all';
  if (!['all', 'passed', 'failed', 'pending'].includes(status)) {
    throw new HttpError(400, 'Կարգավիճակի ֆիլտրը սխալ է');
  }
  if (status === 'passed') conditions.push('passed = 1');
  if (status === 'failed') conditions.push('passed = 0 AND "needsGrading" = 0');
  if (status === 'pending') conditions.push('"needsGrading" = 1');

  const archive = text(query.archive, 20) || 'active';
  if (!['all', 'active', 'archived'].includes(archive)) {
    throw new HttpError(400, 'Պահոցի ֆիլտրը սխալ է');
  }
  if (archive !== 'all') conditions.push(`"isArchived" = ${archive === 'archived' ? 1 : 0}`);

  for (const [key, operator] of [['from', '>='], ['before', '<']]) {
    const rawDate = query[key];
    if (rawDate === undefined || rawDate === '') continue;
    if (typeof rawDate !== 'string') throw new HttpError(400, 'Ամսաթվի ֆիլտրը սխալ է');
    const date = new Date(rawDate);
    if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Ամսաթվի ֆիլտրը սխալ է');
    conditions.push(`date ${operator} ${bind(date.toISOString())}`);
  }

  return { where: conditions.join(' AND '), values };
}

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

router.get('/page', route(async (req, res) => {
  await finishExpired(req.user.adminId);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = req.query.pageSize === undefined ? 20 : Number(req.query.pageSize);
  if (!Number.isInteger(page) || page < 1 || !PAGE_SIZES.includes(pageSize)) {
    throw new HttpError(400, 'Էջավորման կարգավորումները սխալ են');
  }

  const { where, values } = getResultQuery(req.user.adminId, req.query);
  const includeGroups = req.query.includeGroups === 'true';
  const [summary, groups] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total,
         (COUNT(*) FILTER (WHERE passed = 1))::int AS passed,
         (COUNT(*) FILTER (WHERE "needsGrading" = 1))::int AS pending,
         (COUNT(*) FILTER (WHERE "isNew" = 1))::int AS "newCount"
       FROM results WHERE ${where}`,
      values
    ),
    includeGroups
      ? db.query(
        `SELECT DISTINCT "studentGroup" FROM results
         WHERE "teacherId" = $1 AND COALESCE("studentGroup", '') <> ''
         ORDER BY "studentGroup"`,
        [req.user.adminId]
      )
      : Promise.resolve({ rows: [] }),
  ]);
  const stats = summary.rows[0];
  const pageCount = Math.ceil(stats.total / pageSize);
  const currentPage = Math.min(page, Math.max(pageCount, 1));
  const resultRows = await db.query(
    `SELECT * FROM results WHERE ${where}
     ORDER BY date DESC, id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, pageSize, (currentPage - 1) * pageSize]
  );
  res.json({
    results: resultRows.rows.map(format),
    total: stats.total,
    page: currentPage,
    pageSize,
    pageCount,
    stats,
    groups: includeGroups ? groups.rows.map((row) => row.studentGroup) : undefined,
  });
}));

router.get('/export', route(async (req, res) => {
  await finishExpired(req.user.adminId);
  const { where, values } = getResultQuery(req.user.adminId, req.query);
  const rows = await db.query(
    `SELECT * FROM results WHERE ${where} ORDER BY date DESC, id DESC`,
    values
  );
  res.json(rows.rows.map(format));
}));

router.get('/unread-count', route(async (req, res) => {
  await finishExpired(req.user.adminId);
  const result = await db.query(
    'SELECT COUNT(*)::int AS count FROM results WHERE "teacherId" = $1 AND "isNew" = 1',
    [req.user.adminId]
  );
  res.json(result.rows[0]);
}));

router.post('/mark-viewed', route(async (req, res) => {
  if (!Array.isArray(req.body.resultIds)) throw new HttpError(400, 'Արդյունքների ցանկը սխալ է');
  const resultIds = [...new Set(req.body.resultIds)];
  if (resultIds.length > 1000 || resultIds.some((id) => typeof id !== 'string')) {
    throw new HttpError(400, 'Արդյունքների ցանկը սխալ է');
  }
  if (!resultIds.length) return res.json({ marked: 0 });
  const result = await db.query(
    `UPDATE results SET "isNew" = 0
     WHERE "teacherId" = $1 AND id = ANY($2) AND "isNew" = 1
     RETURNING id`,
    [req.user.adminId, resultIds]
  );
  res.json({ marked: result.rows.length });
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
