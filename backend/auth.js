require('dotenv').config();
const jwt = require('jsonwebtoken');
const db = require('./db');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET-ը պետք է լինի առնվազն 32 նիշ');

const signToken = (admin) => jwt.sign({ adminId: admin.id }, JWT_SECRET, { expiresIn: '8h' });

// Դերը և կարգավիճակը ամեն անգամ կարդացվում են բազայից,
// որպեսզի ջնջված հաշիվը անմիջապես կորցնի մուտքը
async function loadUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  let payload;
  try { payload = jwt.verify(header.slice(7), JWT_SECRET); } catch { return null; }
  if (!payload.adminId) return null;
  const res = await db.query('SELECT id, username, role, status, "fullName" FROM admins WHERE id = $1', [payload.adminId]);
  const a = res.rows[0];
  if (!a || a.status !== 'active') return null;
  return { adminId: a.id, username: a.username, role: a.role, name: a.fullName || a.username };
}

async function requireTeacher(req, res, next) {
  try {
    const user = await loadUser(req);
    if (!user) return res.status(401).json({ error: 'Չթույլատրված' });
    req.user = user;
    next();
  } catch (e) { next(e); }
}

function requireSuper(req, res, next) {
  requireTeacher(req, res, (err) => {
    if (err) return next(err);
    if (req.user.role !== 'super') return res.status(403).json({ error: 'Միայն գլխավոր ադմինի համար' });
    next();
  });
}

module.exports = { signToken, loadUser, requireTeacher, requireSuper };
