const express = require('express');
const db = require('../db');
const { requireSuper } = require('../auth');
const { route } = require('../lib/http');

const router = express.Router();
const KEYS = ['violationLimit', 'fullscreenRequired', 'allowCopy', 'warningMinutes', 'blockTabSwitch', 'siteName', 'allowExports'];

async function readAll() {
  const rows = await db.query('SELECT * FROM global_settings WHERE key = ANY($1)', [KEYS]);
  return Object.fromEntries(rows.rows.map((r) => [r.key, r.value]));
}

router.get('/', route(async (req, res) => res.json(await readAll())));

router.put('/', requireSuper, route(async (req, res) => {
  for (const key of KEYS) {
    if (req.body[key] === undefined) continue;
    await db.query('INSERT INTO global_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
      [key, String(req.body[key]).slice(0, 200)]);
  }
  res.json(await readAll());
}));

module.exports = router;
