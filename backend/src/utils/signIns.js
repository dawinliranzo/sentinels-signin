// Who is signed in is kept here, on the server. A token is a random value that says
// nothing by itself: it counts only while its entry is in this table. The table holds
// a fingerprint of the token and not the token, so a copy of the database signs nobody
// in. There is no key to set, to keep or to replace.
const crypto = require('crypto');
const db = require('./db');

const TABLE = `
  CREATE TABLE IF NOT EXISTS sign_ins (
    token_hash CHAR(64) PRIMARY KEY,
    kind VARCHAR(20) NOT NULL,          -- session, or a step on the way to one: mfa, password-change
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID,                     -- for a paired tablet
    org_id UUID,                        -- the organization it is for
    mark CHAR(64),
    since TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS sign_ins_user ON sign_ins (user_id);
  CREATE INDEX IF NOT EXISTS sign_ins_expires ON sign_ins (expires_at)`;

const fingerprint = (token) => crypto.createHash('sha256').update(token).digest('hex');
const isToken = (token) => typeof token === 'string' && /^[\w-]{43}$/.test(token);

async function start(kind, { userId = null, orgId = null, seconds }) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO sign_ins (token_hash, kind, user_id, org_id, expires_at) VALUES ($1, $2, $3, $4, NOW() + $5 * INTERVAL '1 second')`,
    [fingerprint(token), kind, userId, orgId, seconds]);
  return token;
}

// The entry of a token that still counts, or null
async function find(kind, token) {
  if (!isToken(token)) return null;
  const r = await db.query('SELECT user_id, org_id FROM sign_ins WHERE token_hash = $1 AND kind = $2 AND expires_at > NOW()', [fingerprint(token), kind]);
  return r.rows[0] || null;
}

const end = (token) => db.query('DELETE FROM sign_ins WHERE token_hash = $1', [isToken(token) ? fingerprint(token) : '']);
const clean = () => db.query('DELETE FROM sign_ins WHERE expires_at < NOW()').catch((e) => console.error('Old sign-ins could not be removed:', e.message));

// Before the server answers anybody. Another copy of it can be doing the same at this
// moment, and the database can still be starting: both pass, so it tries a few times.
async function prepare(tries = 10) {
  for (let n = 1; ; n++) {
    try {
      await db.query(TABLE);
      break;
    } catch (e) {
      if (n === tries) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  await clean();
  setInterval(clean, 3600 * 1000).unref();
}

module.exports = { start, find, end, prepare };
