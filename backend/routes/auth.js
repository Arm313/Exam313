const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { signToken, requireTeacher } = require('../auth');
const { HttpError, route, rateLimit, clean } = require('../lib/http');

const router = express.Router();
const FIFTEEN_MIN = 15 * 60 * 1000;
const loginLimit = rateLimit({ max: 10, windowMs: FIFTEEN_MIN, key: (req) => `${req.ip}:${clean(req.body?.username).toLowerCase()}` });
const registerLimit = rateLimit({ max: 5, windowMs: 4 * FIFTEEN_MIN, key: (req) => req.ip });

router.post('/login', loginLimit, route(async (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Մուտքանունը և գաղտնաբառը պարտադիր են');
  const admin = (await db.query('SELECT * FROM admins WHERE username = $1', [username.trim()])).rows[0];
  if (!admin || !bcrypt.compareSync(password, admin.passwordHash)) throw new HttpError(401, 'Սխալ մուտքանուն կամ գաղտնաբառ');
  if (admin.status !== 'active') throw new HttpError(403, 'Ձեր հաշիվը դեռ չի հաստատվել ադմինի կողմից');
  res.json({ token: signToken(admin), role: admin.role, username: admin.username, name: admin.fullName || admin.username });
}));

// Դասախոսի գրանցում․ հաշիվը ակտիվանում է ադմինի հաստատումից հետո
router.post('/register', registerLimit, route(async (req, res) => {
  const fullName = clean(req.body.fullName, 100);
  const username = clean(req.body.username, 40);
  const { password } = req.body;
  if (!fullName) throw new HttpError(400, 'Գրեք ձեր անուն ազգանունը');
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) throw new HttpError(400, 'Մուտքանունը՝ 3-40 լատինատառ, թիվ, կետ կամ գծիկ');
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Գաղտնաբառը՝ առնվազն 8 նիշ');
  const exists = await db.query('SELECT 1 FROM admins WHERE lower(username) = lower($1)', [username]);
  if (exists.rows.length) throw new HttpError(409, 'Այս մուտքանունը զբաղված է');
  await db.query(
    `INSERT INTO admins (id, username, "passwordHash", role, "createdAt", "createdBy", status, "fullName")
     VALUES ($1, $2, $3, 'teacher', $4, 'register', 'pending', $5)`,
    ['admin-' + crypto.randomUUID(), username, bcrypt.hashSync(password, 10), new Date().toISOString(), fullName]);
  res.json({ ok: true });
}));

router.get('/me', requireTeacher, (req, res) => res.json(req.user));

router.put('/password', requireTeacher, route(async (req, res) => {
  const { current, password } = req.body;
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Նոր գաղտնաբառը՝ առնվազն 8 նիշ');
  const admin = (await db.query('SELECT * FROM admins WHERE id = $1', [req.user.adminId])).rows[0];
  if (typeof current !== 'string' || !bcrypt.compareSync(current, admin.passwordHash)) throw new HttpError(400, 'Ընթացիկ գաղտնաբառը սխալ է');
  await db.query('UPDATE admins SET "passwordHash" = $1 WHERE id = $2', [bcrypt.hashSync(password, 10), admin.id]);
  res.json({ ok: true });
}));

module.exports = router;
