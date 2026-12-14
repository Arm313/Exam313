// Սխալ, որի տեքստը կարելի է ցույց տալ օգտատիրոջը
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

// Պարզ սահմանափակում՝ գաղտնաբառ գուշակելու դեմ
function rateLimit({ max, windowMs, key }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const k = key(req);
    let entry = hits.get(k);
    if (!entry || entry.reset < now) entry = { count: 0, reset: now + windowMs };
    entry.count += 1;
    hits.set(k, entry);
    if (hits.size > 5000) for (const [name, v] of hits) if (v.reset < now) hits.delete(name);
    if (entry.count > max) return res.status(429).json({ error: 'Շատ փորձեր։ Փորձեք մի փոքր ուշ։' });
    next();
  };
}

const clean = (value, max = 200) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '');

module.exports = { HttpError, route, rateLimit, clean };
