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
