const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { requireTeacher } = require('../auth');
const { HttpError, route, clean } = require('../lib/http');
const { parseGroups } = require('../lib/subjects');

const router = express.Router();
router.use(requireTeacher);

async function ownGroup(id, user) {
  const res = await db.query('SELECT * FROM groups WHERE id = $1 AND "teacherId" = $2', [id, user.adminId]);
  if (!res.rows[0]) throw new HttpError(404, 'Խումբը չի գտնվել');
  return res.rows[0];
}

// Թարմացնում է խմբի անունը դասախոսի թեստերում (newName = null՝ հեռացնել)
async function replaceInSubjects(client, teacherId, oldName, newName) {
  const subs = await client.query('SELECT id, "allowedGroups" FROM subjects WHERE "teacherId" = $1', [teacherId]);
  for (const s of subs.rows) {
    const list = parseGroups(s.allowedGroups);
    if (!list.includes(oldName)) continue;
    const next = list.map((g) => (g === oldName ? newName : g)).filter(Boolean);
    // Վերջին խումբը ջնջելիս թեստը փակվում է, որ հանկարծ բոլորին չբացվի
    await client.query('UPDATE subjects SET "allowedGroups" = $1 WHERE id = $2', [JSON.stringify(next), s.id]);
    if (!next.length) await client.query('UPDATE subjects SET "isActive" = 0 WHERE id = $1', [s.id]);
  }
}

router.get('/', route(async (req, res) => {
  const result = await db.query('SELECT * FROM groups WHERE "teacherId" = $1 ORDER BY name', [req.user.adminId]);
  res.json(result.rows);
}));

async function assertFree(name, user, exceptId = '') {
  const res = await db.query('SELECT 1 FROM groups WHERE "teacherId" = $1 AND name = $2 AND id <> $3', [user.adminId, name, exceptId]);
  if (res.rows.length) throw new HttpError(409, 'Այս անունով խումբ արդեն կա');
}

router.post('/', route(async (req, res) => {
  const name = clean(req.body.name, 60);
  if (!name) throw new HttpError(400, 'Անունը պարտադիր է');
  await assertFree(name, req.user);
  const id = 'grp-' + crypto.randomUUID();
  await db.query('INSERT INTO groups (id, name, "teacherId") VALUES ($1, $2, $3)', [id, name, req.user.adminId]);
  res.json({ id, name });
}));

router.put('/:id', route(async (req, res) => {
  const name = clean(req.body.name, 60);
  if (!name) throw new HttpError(400, 'Անունը պարտադիր է');
  const group = await ownGroup(req.params.id, req.user);
  await assertFree(name, req.user, group.id);
  await db.transaction(async (c) => {
    await c.query('UPDATE groups SET name = $1 WHERE id = $2', [name, group.id]);
    await c.query('UPDATE results SET "studentGroup" = $1 WHERE "studentGroup" = $2 AND "teacherId" = $3', [name, group.name, req.user.adminId]);
    await replaceInSubjects(c, req.user.adminId, group.name, name);
  });
  res.json({ id: group.id, name });
}));

router.delete('/:id', route(async (req, res) => {
  const group = await ownGroup(req.params.id, req.user);
  await db.transaction(async (c) => {
    await c.query('DELETE FROM groups WHERE id = $1', [group.id]);
    await replaceInSubjects(c, req.user.adminId, group.name, null);
  });
  res.json({ ok: true });
}));

module.exports = router;
