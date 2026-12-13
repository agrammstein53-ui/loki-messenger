'use strict';

/* =====================================================================
   Loki Messenger – Server
   Liefert die Website aus und prüft Lizenzschlüssel.

   Schlüssel sind gerätegebunden und signiert:
     LOKI-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
   Die Signatur steckt in den letzten 6 Bytes; ohne OWNER_KEY lassen
   sich keine gültigen Schlüssel erzeugen.
   ===================================================================== */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const OWNER_KEY = String(process.env.OWNER_KEY || '').trim();
const CONFIGURED = OWNER_KEY.length >= 16;

const DAY_MS = 86400000;
const KEY_VERSION = 1;
const KEY_BYTES = 15;
const KEY_CHARS = 24;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
};

/* ------------------------------ Schlüssel ------------------------------ */
function signingSecret() {
  if (!CONFIGURED) return null;
  return crypto.createHash('sha256').update('loki-license-signing|' + OWNER_KEY).digest();
}

function deviceHashFor(deviceId) {
  const normalized = String(deviceId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update('loki-device|' + normalized).digest().subarray(0, 4);
}

function signPayload(payload) {
  const secret = signingSecret();
  if (!secret) return null;
  return crypto.createHmac('sha256', secret).update('loki-license-v1|').update(payload).digest().subarray(0, 6);
}

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of String(text || '').toUpperCase()) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) return null;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function formatKey(bytes) {
  const raw = base32Encode(bytes);
  const groups = raw.match(/.{1,4}/g) || [];
  return 'LOKI-' + groups.join('-');
}

function normalizeKey(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeDeviceId(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function makeLicenseKey(deviceId, days) {
  const payload = Buffer.alloc(9);
  payload[0] = KEY_VERSION;
  const maxDays = Math.max(1, Math.min(3650, Math.floor(Number(days) || 0)));
  const expiresAt = Date.now() + maxDays * DAY_MS;
  const expiryDay = Math.min(65535, Math.floor(expiresAt / DAY_MS));
  payload.writeUInt16BE(expiryDay, 1);
  deviceHashFor(deviceId).copy(payload, 3);
  payload.writeUInt16BE(crypto.randomInt(0, 65536), 7);
  const signature = signPayload(payload);
  if (!signature) return null;
  return {
    key: formatKey(Buffer.concat([payload, signature])),
    expiresAt: expiryDay * DAY_MS,
  };
}

function verifyLicenseKey(value, deviceId) {
  const raw = normalizeKey(value);
  if (!raw.startsWith('LOKI')) {
    return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist ungültig.' };
  }
  const body = raw.slice(4);
  if (body.length !== KEY_CHARS) {
    return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist ungültig.' };
  }
  const bytes = base32Decode(body);
  if (!bytes || bytes.length !== KEY_BYTES) {
    return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist ungültig.' };
  }

  const payload = bytes.subarray(0, 9);
  const signature = bytes.subarray(9);
  const expected = signPayload(payload);
  if (!expected || !crypto.timingSafeEqual(signature, expected)) {
    return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist ungültig.' };
  }
  if (payload[0] !== KEY_VERSION) {
    return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist ungültig.' };
  }

  const expiresAt = payload.readUInt16BE(1) * DAY_MS;
  if (expiresAt <= Date.now()) {
    return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist abgelaufen.' };
  }

  const wanted = deviceHashFor(deviceId);
  if (!crypto.timingSafeEqual(payload.subarray(3, 7), wanted)) {
    return { ok: false, status: 403, message: 'Dieser Schlüssel gehört zu einem anderen Gerät.' };
  }

  return { ok: true, owner: false, expiresAt, key: formatKey(bytes) };
}

function isOwnerKey(value) {
  const provided = String(value || '').trim();
  if (!CONFIGURED || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(OWNER_KEY);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function activationResult(value, deviceId) {
  const provided = String(value || '').trim();
  if (isOwnerKey(provided)) {
    return { ok: true, owner: true, expiresAt: null, key: 'INHABER' };
  }
  return verifyLicenseKey(provided, deviceId);
}

/* ------------------------------ HTTP-Helfer ------------------------------ */
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendText(res, status, text) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(text);
}

function readJson(req, callback) {
  let finished = false;
  const finish = (err, data) => {
    if (finished) return;
    finished = true;
    callback(err, data);
  };
  let size = 0;
  const chunks = [];
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > 16384) {
      req.destroy();
      finish(new Error('too large'));
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf8');
    if (!text.trim()) {
      finish(null, {});
      return;
    }
    try {
      finish(null, JSON.parse(text));
    } catch (err) {
      finish(new Error('invalid json'));
    }
  });
  req.on('error', () => finish(new Error('request error')));
}

const buckets = new Map();
function rateLimited(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.socket.remoteAddress || 'unbekannt';
  const now = Date.now();
  const bucket = buckets.get(ip) || { count: 0, reset: now + 60000 };
  if (now > bucket.reset) {
    bucket.count = 0;
    bucket.reset = now + 60000;
  }
  bucket.count += 1;
  buckets.set(ip, bucket);
  if (buckets.size > 5000) buckets.clear();
  return bucket.count > 30;
}

/* ------------------------------ API ------------------------------ */
function handleApi(req, res, urlPath) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return;
  }

  if (urlPath === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, configured: CONFIGURED });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, message: 'Methode nicht erlaubt.' });
    return;
  }

  if (!CONFIGURED) {
    sendJson(res, 503, { ok: false, message: 'Der Lizenzserver ist noch nicht eingerichtet.' });
    return;
  }

  if (rateLimited(req)) {
    sendJson(res, 429, { ok: false, message: 'Zu viele Anfragen. Versuche es gleich noch einmal.' });
    return;
  }

  readJson(req, (err, body) => {
    if (err) {
      sendJson(res, 400, { ok: false, message: 'Die Anfrage konnte nicht gelesen werden.' });
      return;
    }

    const deviceId = normalizeDeviceId(body.deviceId);

    if (urlPath === '/api/activate' || urlPath === '/api/verify') {
      const key = String(body.key || '').trim();
      if (!key) {
        sendJson(res, 400, { ok: false, message: 'Bitte gib einen Lizenzschlüssel ein.' });
        return;
      }
      if (!isOwnerKey(key) && deviceId.length !== 8) {
        sendJson(res, 400, { ok: false, message: 'Die Geräte-ID fehlt oder ist ungültig.' });
        return;
      }
      const result = activationResult(key, deviceId);
      sendJson(res, result.ok ? 200 : result.status || 403, result);
      return;
    }

    if (urlPath === '/api/keys') {
      const ownerKey = String(body.ownerKey || '').trim();
      if (!isOwnerKey(ownerKey)) {
        sendJson(res, 401, { ok: false, message: 'Inhaberschlüssel ungültig.' });
        return;
      }
      if (deviceId.length !== 8) {
        sendJson(res, 400, { ok: false, message: 'Die Geräte-ID hat 8 Zeichen, z. B. ABCD-EFGH.' });
        return;
      }
      const days = Number(body.days) || 0;
      if (days < 1 || days > 3650) {
        sendJson(res, 400, { ok: false, message: 'Die Gültigkeit liegt zwischen 1 und 3650 Tagen.' });
        return;
      }
      const generated = makeLicenseKey(deviceId, days);
      if (!generated) {
        sendJson(res, 500, { ok: false, message: 'Der Schlüssel konnte nicht erzeugt werden.' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        key: generated.key,
        expiresAt: generated.expiresAt,
        deviceId,
      });
      return;
    }

    sendJson(res, 404, { ok: false, message: 'Unbekannte Anfrage.' });
  });
}

/* ------------------------------ Website ------------------------------ */
function safeFilePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch (err) {
    return null;
  }
  const relative = path.normalize(decoded).replace(/^([/\\])+/, '');
  const target = relative === '' || relative === '.' ? 'index.html' : relative;
  const full = path.resolve(ROOT, target);
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) return null;
  return full;
}

function serveStatic(req, res, urlPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Methode nicht erlaubt.');
    return;
  }
  const file = safeFilePath(urlPath);
  if (!file) {
    sendText(res, 404, 'Nicht gefunden.');
    return;
  }
  fs.stat(file, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      sendText(res, 404, 'Nicht gefunden.');
      return;
    }
    const extension = path.extname(file).toLowerCase();
    const headers = {
      'Content-Type': MIME[extension] || 'application/octet-stream',
      'Content-Length': stats.size,
      'X-Content-Type-Options': 'nosniff',
    };
    if (extension === '.html') {
      headers['Cache-Control'] = 'no-cache';
    } else {
      headers['Cache-Control'] = 'public, max-age=300';
    }
    if (extension === '.apk') {
      headers['Content-Type'] = MIME['.apk'];
      headers['Content-Disposition'] = 'attachment; filename="loki-messenger.apk"';
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

/* ------------------------------ Start ------------------------------ */
const server = http.createServer((req, res) => {
  const urlPath = String(req.url || '/').split('?')[0];
  if (urlPath === '/api' || urlPath.startsWith('/api/')) {
    handleApi(req, res, urlPath);
    return;
  }
  serveStatic(req, res, urlPath);
});

server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(PORT, '0.0.0.0', () => {
  const configured = CONFIGURED ? 'Lizenzprüfung aktiv' : 'ACHTUNG: OWNER_KEY fehlt oder ist zu kurz';
  console.log(`Loki Messenger läuft auf Port ${PORT} – ${configured}.`);
});
