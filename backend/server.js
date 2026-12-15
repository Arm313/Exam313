require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = [
  'https://exam313.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  ...(process.env.FRONTEND_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
];

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/admins', require('./routes/admins'));
app.use('/api/courses', require('./routes/courses'));
app.use('/api/subjects', require('./routes/subjects'));
app.use('/api/questions', require('./routes/questions'));
app.use('/api/groups', require('./routes/groups'));
app.use('/api/results', require('./routes/results'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/exam', require('./routes/exam'));
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

app.use((err, req, res, next) => {
  if (!err.status) console.error('❌', err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Սերվերի սխալ տեղի ունեցավ' });
});

const PORT = process.env.PORT || 4000;
db.init()
  .then(() => app.listen(PORT, '0.0.0.0', () => console.log(`✅ Backend http://localhost:${PORT}`)))
  .catch((e) => { console.error('❌ Database init error:', e.message); process.exit(1); });
