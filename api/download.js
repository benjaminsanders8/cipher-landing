// Cipher client downloads — password gate.
// POST {password} → verifies it against the DOWNLOAD_PASSWORD environment
// variable and, only if it matches, returns the installer URLs. The password
// and the installer URLs live ONLY in Vercel environment variables
// (Vercel dashboard → Settings → Environment Variables) — never in this repo,
// and never in the page, so nothing is recoverable from the page source.
//
//   DOWNLOAD_PASSWORD   the shared client password (use a long passphrase)
//   DOWNLOAD_URL_MAC    direct URL of the macOS installer (.dmg / .pkg)
//   DOWNLOAD_URL_WIN    direct URL of the Windows installer (.exe / .msi)
//   DOWNLOAD_VERSION    optional, e.g. "2.4.1" — shown on the page
//
// Raw Node req/res (no framework, no dependencies) so the same handler runs
// on Vercel and under the local dev server.

const crypto = require('crypto');

const MAX_ATTEMPTS = 10;            // per IP…
const WINDOW_MS = 15 * 60 * 1000;   // …per 15 minutes (per instance: a burst brake, not a quota)
const attempts = new Map();         // ip -> [timestamps]

function limited(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= MAX_ATTEMPTS) return true;
  list.push(now);
  attempts.set(ip, list);
  if (attempts.size > 5000) attempts.clear();
  return false;
}

function send(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined) {
      resolve(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
      return;
    }
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 10_000) reject(new Error('body too large'));
    });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

// Constant-time comparison: hash both sides so lengths never leak.
function passwordMatches(given, expected) {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    (req.socket && req.socket.remoteAddress) || 'unknown';
  if (limited(ip)) {
    return send(res, 429, { error: 'Too many attempts. Please wait a few minutes and try again.' });
  }

  let body;
  try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad request' }); }

  const password = typeof body.password === 'string' ? body.password.trim() : '';
  if (!password) return send(res, 400, { error: 'Enter the password you were given.' });

  const expected = process.env.DOWNLOAD_PASSWORD;
  const mac = process.env.DOWNLOAD_URL_MAC;
  const win = process.env.DOWNLOAD_URL_WIN;
  if (!expected || !mac || !win) {
    return send(res, 503, { error: 'Downloads aren’t set up yet. Please contact support@cipherhealthanalytics.com.' });
  }

  if (!passwordMatches(password, expected)) {
    return send(res, 401, { error: 'That password isn’t right.' });
  }

  return send(res, 200, {
    version: process.env.DOWNLOAD_VERSION || null,
    mac: { url: mac, label: 'Download for Mac' },
    windows: { url: win, label: 'Download for Windows' },
  });
};
