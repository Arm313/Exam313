const db = require('../db');
const { HttpError } = require('./http');

function parseGroups(raw) {
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

// Առարկան, եթե այն պատկանում է տվյալ դասախոսին
async function ownSubject(id, user, client = db) {
  const res = await client.query('SELECT * FROM subjects WHERE id = $1 AND "teacherId" = $2', [id, user.adminId]);
  if (!res.rows[0]) throw new HttpError(404, 'Առարկան չի գտնվել');
  return res.rows[0];
}

async function ownCourse(id, user, client = db) {
  const res = await client.query('SELECT * FROM courses WHERE id = $1 AND "teacherId" = $2', [id, user.adminId]);
  if (!res.rows[0]) throw new HttpError(404, 'Առարկան չի գտնվել');
  return res.rows[0];
}

const formatSubject = (s) => ({ ...s, allowedGroups: parseGroups(s.allowedGroups) });

module.exports = { parseGroups, ownSubject, ownCourse, formatSubject };
