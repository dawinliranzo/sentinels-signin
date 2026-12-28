// What a kiosk may receive. The kiosk routes work without a sign-in, so every
// reply here can be read by anyone who has the organization's ID: only fields
// the kiosk screen shows belong in it. Never return a whole database row.
const crypto = require('crypto');
const db = require('./db');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value) => UUID_RE.test(String(value || ''));

// The visit, as its own reply shows it: no contact details, photo, date of
// birth, custom answers or host ID.
const kioskVisit = (v) => (v ? {
  id: v.id,
  badge_number: v.badge_number,
  status: v.status,
  checked_in_at: v.checked_in_at,
  checked_out_at: v.checked_out_at,
} : null);

// A host's real ID is what the staff badge QR contains (STAFF:<id>), so the
// public list must not contain it. It carries this stand-in instead, which
// only selects a host at check-in and is useless as a badge.
const HOST_REF_KEY = crypto.createHash('sha256').update(`kiosk-host-ref:${process.env.JWT_SECRET || ''}`).digest();
const hostRef = (orgId, hostId) =>
  `h_${crypto.createHmac('sha256', HOST_REF_KEY).update(`${orgId}:${hostId}`.toLowerCase()).digest('hex').slice(0, 32)}`;

// Staff visitors can pick at this location: its own, plus those shared by the
// parent or child locations unless this location switched them off.
async function hostsForOrg(orgId, { includeInactive = false } = {}) {
  const own = await db.query(
    `SELECT id, first_name, last_name, department, job_title FROM hosts
     WHERE org_id = $1${includeInactive ? '' : ' AND is_active = true'} ORDER BY last_name, first_name`,
    [orgId]
  );
  let inherited = [];
  try {
    const r = await db.query(
      `SELECT h.id, h.first_name, h.last_name, h.department, h.job_title
       FROM hosts h
       LEFT JOIN org_shared_staff s ON s.host_id = h.id AND s.org_id = $1
       WHERE h.shared_with_children = TRUE AND h.is_active = TRUE
         AND h.org_id <> $1
         AND COALESCE(s.allowed, TRUE) = TRUE
         AND (h.org_id = (SELECT parent_id FROM organizations WHERE id = $1)
              OR h.org_id IN (SELECT id FROM organizations WHERE parent_id = $1))
       ORDER BY h.last_name, h.first_name`, [orgId]);
    inherited = r.rows;
  } catch (e) { if (e.code !== '42703' && e.code !== '42P01') throw e; } // tolerant before migration
  return [...own.rows, ...inherited];
}

const publicHosts = async (orgId) =>
  (await hostsForOrg(orgId)).map((h) => ({ ...h, id: hostRef(orgId, h.id) }));

// Turns what the kiosk sent as host_id into the real ID, or null when it does
// not belong to this location. Real IDs are still accepted: a kiosk page that
// was open before this change sends them.
async function resolveHostChoice(orgId, choice) {
  const wanted = String(choice).toLowerCase();
  const hosts = await hostsForOrg(orgId, { includeInactive: true });
  const match = hosts.find((h) => h.id === wanted || hostRef(orgId, h.id) === wanted);
  return match ? match.id : null;
}

module.exports = { isUuid, kioskVisit, publicHosts, resolveHostChoice };
