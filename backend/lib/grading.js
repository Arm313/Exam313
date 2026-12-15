const crypto = require('crypto');
const db = require('../db');

const GRACE_MS = 30 * 1000; // ցանցի ուշացման համար

// Ավարտում է փորձը և պահում արդյունքը։ Կրկնակի կանչը նույն արդյունքն է վերադարձնում։
async function finishAttempt(attemptId, { answers, violations, reason } = {}) {
  return db.transaction(async (client) => {
    const attempt = (await client.query('SELECT * FROM attempts WHERE id = $1 FOR UPDATE', [attemptId])).rows[0];
    if (!attempt) return null;
    if (attempt.submittedAt) {
      return (await client.query('SELECT * FROM results WHERE id = $1', [attempt.resultId])).rows[0] || null;
    }
    const subject = (await client.query('SELECT * FROM subjects WHERE id = $1', [attempt.subjectId])).rows[0];
    if (!subject) return null;

    const late = Date.now() > new Date(attempt.deadline).getTime() + GRACE_MS;
    const given = !late && answers ? answers : JSON.parse(attempt.answers);
    const ids = JSON.parse(attempt.questionIds);
    const rows = (await client.query('SELECT * FROM questions WHERE id = ANY($1)', [ids])).rows;
    const byId = new Map(rows.map((q) => [q.id, q]));

    let gained = 0, total = 0, needsGrading = false;
    const details = ids.filter((id) => byId.has(id)).map((id) => {
      const q = byId.get(id);
      const selected = given[id] ?? null;
      const isText = q.type === 'text';
      const isCorrect = isText ? null : selected === q.correct;
      total += q.points;
      if (isText) needsGrading = true;
      else if (isCorrect) gained += q.points;
      return {
        questionId: q.id, type: q.type, text: q.text, options: q.options ? JSON.parse(q.options) : [],
        correct: q.correct, selected, isCorrect, points: q.points, earnedPoints: isText ? null : (isCorrect ? q.points : 0),
      };
    });

    const percentage = total > 0 ? Math.round((gained / total) * 100) : 0;
    const passed = !needsGrading && percentage >= (subject.passMarkPercent ?? 60);
    const id = 'res-' + crypto.randomUUID();
    const now = new Date().toISOString();
    const inserted = await client.query(
      `INSERT INTO results (id, "studentName", "studentGroup", "subjectId", "subjectName", score, percentage, passed, violations,
         "submissionReason", answers, "questionIds", date, "needsGrading", "isArchived", "studentEmail", "teacherId", "isNew")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,0,$15,$16,1) RETURNING *`,
      [id, attempt.studentName, attempt.studentGroup, subject.id, subject.name, `${gained}/${total}`, percentage, passed ? 1 : 0,
        Math.max(attempt.violations, violations || 0), late ? 'Ժամանակն ավարտվեց' : (reason || 'Ուղարկված է'),
        JSON.stringify(details), attempt.questionIds, now, needsGrading ? 1 : 0, attempt.studentEmail, subject.teacherId]
    );
    await client.query('UPDATE attempts SET "submittedAt" = $1, "resultId" = $2 WHERE id = $3', [now, id, attemptId]);
    return inserted.rows[0];
  });
}

// Լքված փորձերը (ժամանակը լրացած, բայց չուղարկված) դառնում են արդյունք
async function finishExpired(teacherId) {
  const limit = new Date(Date.now() - GRACE_MS).toISOString();
  const res = await db.query(
    `SELECT a.id FROM attempts a JOIN subjects s ON s.id = a."subjectId"
     WHERE s."teacherId" = $1 AND a."submittedAt" IS NULL AND a.deadline < $2`, [teacherId, limit]);
  for (const { id } of res.rows) await finishAttempt(id);
}

module.exports = { finishAttempt, finishExpired, GRACE_MS };
