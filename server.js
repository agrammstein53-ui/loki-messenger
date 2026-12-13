'use strict';

/* =====================================================================
   Loki Messenger – Server
   Website, Lizenz-API und Shop.

   Ablauf:
     1. Kunde liest im Sperrbildschirm seine Geräte-ID ab.
     2. Kunde kauft auf /kaufen.html (E-Mail + Geräte-ID).
     3. Stripe Checkout führt die Zahlung aus.
     4. Der Server erzeugt eine Lifetime-Lizenz für genau diese Geräte-ID
        und schickt sie per E-Mail (Brevo). Die Erfolgsseite zeigt sie an.

   Schlüsselformat: LOKI-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
   Die Signatur steckt in den letzten 6 Bytes; ohne OWNER_KEY lassen sich
   keine gültigen Schlüssel erzeugen.
   ===================================================================== */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;

const OWNER_KEY = String(process.env.OWNER_KEY || '').trim();
const CONFIGURED = OWNER_KEY.length >= 16;

const STRIPE_SECRET_KEY = String(process.env.STRIPE_SECRET_KEY || '').trim();
const STRIPE_WEBHOOK_SECRET = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
const BREVO_API_KEY = String(process.env.BREVO_API_KEY || '').trim();
const MAIL_FROM = String(process.env.MAIL_FROM || '').trim();
const SITE_URL = String(process.env.SITE_URL || 'https://loki-messenger-h4px.freemilk.app').replace(/\/+$/, '');
const PRICE_CENTS = Math.max(100, Number(process.env.PRICE_CENTS) || 999);
const CURRENCY = String(process.env.PRICE_CURRENCY || 'eur').toLowerCase();
const SHOP_READY = Boolean(CONFIGURED && STRIPE_SECRET_KEY && BREVO_API_KEY && MAIL_FROM);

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
  const normalized = normalizeDeviceId(deviceId);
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
  const groups = base32Encode(bytes).match(/.{1,4}/g) || [];
  return 'LOKI-' + groups.join('-');
}

function normalizeKey(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeDeviceId(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/* Lifetime: days = 0 (oder nichts) → kein Ablaufdatum. */
function makeLicenseKey(deviceId, days, seed) {
  const payload = Buffer.alloc(9);
  payload[0] = KEY_VERSION;

  const lifetime = !days || Number(days) <= 0;
  let expiresAt = null;
  let expiryDay = 0;
  if (!lifetime) {
    const maxDays = Math.min(3650, Math.floor(Number(days)));
    expiresAt = Date.now() + maxDays * DAY_MS;
    expiryDay = Math.min(65535, Math.floor(expiresAt / DAY_MS));
  }
  payload.writeUInt16BE(expiryDay, 1);
  deviceHashFor(deviceId).copy(payload, 3);

  let serial;
  if (seed) {
    serial = crypto.createHash('sha256').update('loki-serial|' + String(seed)).digest().readUInt16BE(0);
  } else {
    serial = crypto.randomInt(0, 65536);
  }
  payload.writeUInt16BE(serial, 7);

  const signature = signPayload(payload);
  if (!signature) return null;
  return {
    key: formatKey(Buffer.concat([payload, signature])),
    expiresAt,
    lifetime,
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

  const expiryDay = payload.readUInt16BE(1);
  const lifetime = expiryDay === 0;
  let expiresAt = null;
  if (!lifetime) {
    expiresAt = expiryDay * DAY_MS;
    if (expiresAt <= Date.now()) {
      return { ok: false, status: 403, message: 'Dieser Lizenzschlüssel ist abgelaufen.' };
    }
  }

  const wanted = deviceHashFor(deviceId);
  if (!crypto.timingSafeEqual(payload.subarray(3, 7), wanted)) {
    return { ok: false, status: 403, message: 'Dieser Schlüssel gehört zu einem anderen Gerät.' };
  }

  return { ok: true, owner: false, expiresAt, lifetime, key: formatKey(bytes) };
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
    return { ok: true, owner: true, expiresAt: null, lifetime: true, key: 'INHABER' };
  }
  return verifyLicenseKey(provided, deviceId);
}

/* ------------------------------ E-Mail (Brevo) ------------------------------ */
const emailedSessions = new Set();

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

async function sendLicenseMail(email, key, deviceId) {
  if (!BREVO_API_KEY || !MAIL_FROM) {
    return { ok: false, message: 'E-Mail ist noch nicht eingerichtet.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, message: 'E-Mail-Adresse ist ungültig.' };
  }

  const formattedDevice = deviceId.slice(0, 4) + '-' + deviceId.slice(4);
  const keyHtml = escapeHtml(key);
  const html = `<!doctype html>
<html lang="de"><body style="margin:0;padding:24px;background:#07090e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#eaf0f8">
  <div style="max-width:520px;margin:0 auto;padding:28px;border-radius:22px;background:#111823;border:1px solid rgba(255,255,255,.09)">
    <div style="font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#8d9aab">Loki Messenger</div>
    <h1 style="margin:10px 0 8px;font-size:24px;letter-spacing:-.02em">Deine Lifetime-Lizenz</h1>
    <p style="margin:0 0 18px;color:#8d9aab;line-height:1.6">
      Danke für den Kauf. Dieser Schlüssel gehört zu deiner Geräte-ID
      <strong style="color:#eaf0f8">${escapeHtml(formattedDevice)}</strong> und läuft nicht ab.
    </p>
    <div style="padding:16px;border-radius:14px;background:#07090e;border:1px solid rgba(255,255,255,.12);font-family:ui-monospace,Menlo,monospace;font-size:15px;letter-spacing:.04em;word-break:break-all;text-align:center">
      ${keyHtml}
    </div>
    <p style="margin:18px 0 0;color:#8d9aab;line-height:1.6">
      So schaltest du frei: Loki öffnen, den Schlüssel auf dem Sperrbildschirm einfügen
      und „Aktivieren“ tippen. Danach bleibt Loki auf diesem Gerät dauerhaft geöffnet.
    </p>
    <p style="margin:14px 0 0;font-size:12px;color:#64707f;line-height:1.6">
      Der Schlüssel ist an die Geräte-ID gebunden. Nach einer Neuinstallation brauchst du
      einen neuen Schlüssel. Bei Problemen antworte einfach auf diese E-Mail.
    </p>
  </div>
</body></html>`;

  const text = [
    'Loki Messenger – Lifetime-Lizenz',
    '',
    'Danke für den Kauf.',
    'Geräte-ID: ' + formattedDevice,
    'Schlüssel: ' + key,
    '',
    'Loki öffnen, den Schlüssel auf dem Sperrbildschirm eingeben und „Aktivieren“ tippen.',
    'Der Schlüssel läuft nicht ab und ist an diese Geräte-ID gebunden.',
  ].join('\n');

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Loki Messenger', email: MAIL_FROM },
        to: [{ email }],
        subject: 'Dein Loki Lizenzschlüssel (Lifetime)',
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      return { ok: false, message: (data && data.message) || 'E-Mail konnte nicht gesendet werden.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: 'E-Mail konnte nicht gesendet werden.' };
  }
}

/* ------------------------------ Stripe ------------------------------ */
function stripeConfigured() {
  return Boolean(STRIPE_SECRET_KEY);
}

async function createCheckoutSession(email, deviceId) {
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('customer_email', email);
  params.set('success_url', SITE_URL + '/api/checkout-success?session_id={CHECKOUT_SESSION_ID}');
  params.set('cancel_url', SITE_URL + '/kaufen.html?abgebrochen=1');
  params.set('metadata[device_id]', deviceId);
  params.set('metadata[email]', email);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', CURRENCY);
  params.set('line_items[0][price_data][unit_amount]', String(PRICE_CENTS));
  params.set('line_items[0][price_data][product_data][name]', 'Loki Messenger – Lifetime-Lizenz');

  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + STRIPE_SECRET_KEY,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || !data.url) {
      return {
        ok: false,
        message: (data && data.error && data.error.message) || 'Der Kauf konnte nicht gestartet werden.',
      };
    }
    return { ok: true, url: data.url, id: data.id };
  } catch (err) {
    return { ok: false, message: 'Stripe ist nicht erreichbar.' };
  }
}

async function retrieveCheckoutSession(sessionId) {
  try {
    const response = await fetch(
      'https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId),
      { headers: { Authorization: 'Bearer ' + STRIPE_SECRET_KEY } }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) return null;
    return data;
  } catch (err) {
    return null;
  }
}

function verifyStripeSignature(rawBody, signatureHeader) {
  if (!STRIPE_WEBHOOK_SECRET) return false;
  const parts = {};
  for (const part of String(signatureHeader || '').split(',')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!parts[key]) parts[key] = [];
    parts[key].push(value);
  }
  const timestamp = (parts.t || [])[0];
  if (!timestamp) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) return false;
  const expected = crypto
    .createHmac('sha256', STRIPE_WEBHOOK_SECRET)
    .update(timestamp + '.' + rawBody.toString('utf8'))
    .digest('hex');
  return (parts.v1 || []).some((signature) => {
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

async function fulfillCheckoutSession(session) {
  if (!session) {
    return { ok: false, message: 'Die Zahlung konnte nicht gefunden werden.' };
  }
  if (session.payment_status !== 'paid') {
    return { ok: false, message: 'Die Zahlung ist noch nicht abgeschlossen.' };
  }

  const metadata = session.metadata || {};
  const deviceId = normalizeDeviceId(metadata.device_id);
  const email = String(
    metadata.email ||
    (session.customer_details && session.customer_details.email) ||
    session.customer_email ||
    ''
  ).trim();

  if (deviceId.length !== 8) {
    return { ok: false, message: 'Die Geräte-ID fehlt in der Zahlung.' };
  }

  const generated = makeLicenseKey(deviceId, 0, session.id);
  if (!generated) {
    return { ok: false, message: 'Der Schlüssel konnte nicht erzeugt werden.' };
  }

  let mailed = false;
  let mailMessage = '';
  if (emailedSessions.has(session.id)) {
    mailed = true;
  } else {
    const mail = await sendLicenseMail(email, generated.key, deviceId);
    mailed = mail.ok;
    mailMessage = mail.message || '';
    if (mailed) {
      emailedSessions.add(session.id);
      if (emailedSessions.size > 5000) emailedSessions.clear();
    }
  }

  return {
    ok: true,
    key: generated.key,
    deviceId,
    email,
    mailed,
    mailMessage,
    lifetime: true,
    expiresAt: null,
  };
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

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(html);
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

function readRaw(req, callback) {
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
    if (size > 262144) {
      req.destroy();
      finish(new Error('too large'));
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => finish(null, Buffer.concat(chunks)));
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

/* ------------------------------ Erfolgsseite ------------------------------ */
function successPageHtml(result) {
  const key = escapeHtml(result.key);
  const device = result.deviceId.slice(0, 4) + '-' + result.deviceId.slice(4);
  const emailNote = result.mailed
    ? `Der Schlüssel wurde zusätzlich an <strong>${escapeHtml(result.email)}</strong> geschickt.`
    : `Die E-Mail konnte nicht gesendet werden${result.mailMessage ? ': ' + escapeHtml(result.mailMessage) : ''}. Der Schlüssel steht hier – bitte kopiere ihn jetzt.`;

  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Loki Lizenz – fertig</title>
  <link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px;
      background: radial-gradient(90% 60% at 50% 0%, rgba(123,92,255,.3), transparent 70%), #07090e;
      color: #eaf0f8; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .card {
      width: 100%; max-width: 520px; padding: 30px 24px; border-radius: 26px;
      background: linear-gradient(160deg, #151f2c, #0d121a); border: 1px solid rgba(255,255,255,.1);
      box-shadow: 0 40px 90px rgba(0,0,0,.55); text-align: center;
    }
    .logo {
      width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 19px;
      display: grid; place-items: center; font-weight: 900; font-size: 30px; color: #fff;
      background: linear-gradient(135deg, #7b5cff, #00d4ff);
    }
    h1 { margin: 0 0 8px; font-size: 23px; letter-spacing: -.02em; }
    p { margin: 0; color: #8d9aab; font-size: 13.5px; line-height: 1.6; }
    .key {
      margin: 18px 0 8px; padding: 15px 12px; border-radius: 14px;
      background: #07090e; border: 1px solid rgba(255,255,255,.14);
      font-family: ui-monospace, Menlo, monospace; font-size: 13px; letter-spacing: .03em;
      word-break: break-all; color: #f2f6ff;
    }
    .device { font-size: 12px; color: #64707f; margin-top: 4px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 18px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; height: 46px; padding: 0 18px;
      border-radius: 14px; font-size: 14px; font-weight: 650; text-decoration: none; cursor: pointer;
      border: 1px solid rgba(255,255,255,.16); background: #161f2c; color: #eaf0f8;
    }
    .btn.primary { border-color: transparent; background: linear-gradient(135deg, #7b5cff, #00d4ff); }
    .note { margin-top: 16px; font-size: 12px; color: #64707f; line-height: 1.6; }
    .ok { color: #3ddc84; }
    .warn { color: #f5b544; }
  </style>
</head>
<body>
  <main class="card">
    <span class="logo">L</span>
    <h1>Lizenz ist bereit</h1>
    <p>Deine Lifetime-Lizenz für Loki wurde erzeugt.</p>

    <div class="key" id="key">${key}</div>
    <p class="device">Geräte-ID ${device} · unbegrenzt gültig</p>

    <div class="actions">
      <button class="btn primary" id="copy" type="button">Schlüssel kopieren</button>
      <a class="btn" href="/app.html?lizenz=${encodeURIComponent(result.key)}">Loki öffnen</a>
    </div>

    <p class="note ${result.mailed ? 'ok' : 'warn'}">${emailNote}</p>
    <p class="note">
      So geht es weiter: Loki auf dem Android-Gerät öffnen, den Schlüssel auf dem Sperrbildschirm
      einfügen und „Aktivieren“ tippen. Danach bleibt Loki dauerhaft freigeschaltet.
    </p>
  </main>
  <script>
    document.getElementById('copy').addEventListener('click', function () {
      var key = document.getElementById('key').textContent.trim();
      var button = this;
      function done() { button.textContent = 'Kopiert'; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(key).then(done, done);
        return;
      }
      var area = document.createElement('textarea');
      area.value = key;
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch (err) {}
      document.body.removeChild(area);
      done();
    });
  </script>
</body>
</html>`;
}

function errorPageHtml(message) {
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Loki Lizenz</title><link rel="icon" href="/icon.svg" type="image/svg+xml" />
<style>
  body { margin:0; min-height:100dvh; display:grid; place-items:center; padding:24px; background:#07090e; color:#eaf0f8; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  .card { max-width:480px; padding:28px; border-radius:24px; background:#111823; border:1px solid rgba(255,255,255,.1); text-align:center; }
  h1 { font-size:21px; margin:0 0 8px; } p { color:#8d9aab; line-height:1.6; font-size:14px; }
  a { display:inline-block; margin-top:16px; color:#b9a8ff; }
</style></head>
<body><main class="card"><h1>Das hat nicht geklappt</h1><p>${escapeHtml(message)}</p>
<p>Schreib uns eine E-Mail, wenn die Zahlung abgebucht wurde und hier trotzdem kein Schlüssel steht.</p>
<a href="/kaufen.html">Zurück zum Kauf</a></main></body></html>`;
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
    sendJson(res, 200, {
      ok: true,
      configured: CONFIGURED,
      shopReady: SHOP_READY,
      emailReady: Boolean(BREVO_API_KEY && MAIL_FROM),
      checkoutReady: stripeConfigured(),
    });
    return;
  }

  if (urlPath === '/api/shop-config' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      ready: SHOP_READY,
      priceCents: PRICE_CENTS,
      currency: CURRENCY,
    });
    return;
  }

  if (urlPath === '/api/checkout-success') {
    handleCheckoutSuccess(req, res);
    return;
  }

  if (urlPath === '/api/stripe-webhook') {
    handleStripeWebhook(req, res);
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, message: 'Methode nicht erlaubt.' });
    return;
  }

  if (rateLimited(req)) {
    sendJson(res, 429, { ok: false, message: 'Zu viele Anfragen. Versuche es gleich noch einmal.' });
    return;
  }

  if (urlPath === '/api/checkout') {
    readJson(req, async (err, body) => {
      if (err) {
        sendJson(res, 400, { ok: false, message: 'Die Anfrage konnte nicht gelesen werden.' });
        return;
      }
      if (!SHOP_READY) {
        sendJson(res, 503, {
          ok: false,
          message: 'Der Kauf ist noch nicht eingerichtet. Bitte melde dich beim Entwickler.',
        });
        return;
      }
      const email = String(body.email || '').trim();
      const deviceId = normalizeDeviceId(body.deviceId);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        sendJson(res, 400, { ok: false, message: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
        return;
      }
      if (deviceId.length !== 8) {
        sendJson(res, 400, { ok: false, message: 'Die Geräte-ID hat 8 Zeichen, z. B. ABCD-EFGH.' });
        return;
      }
      const session = await createCheckoutSession(email, deviceId);
      if (!session.ok) {
        sendJson(res, 502, session);
        return;
      }
      sendJson(res, 200, { ok: true, url: session.url });
    });
    return;
  }

  if (!CONFIGURED) {
    sendJson(res, 503, { ok: false, message: 'Der Lizenzserver ist noch nicht eingerichtet.' });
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
      const days = body.days === undefined ? 0 : Number(body.days);
      if (Number.isNaN(days) || days < 0 || days > 3650) {
        sendJson(res, 400, { ok: false, message: 'Die Gültigkeit liegt zwischen 0 (unbegrenzt) und 3650 Tagen.' });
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
        lifetime: generated.lifetime,
        deviceId,
      });
      return;
    }

    sendJson(res, 404, { ok: false, message: 'Unbekannte Anfrage.' });
  });
}

async function handleCheckoutSuccess(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, message: 'Methode nicht erlaubt.' });
    return;
  }
  if (!stripeConfigured()) {
    sendHtml(res, 503, errorPageHtml('Der Kauf ist auf diesem Server noch nicht eingerichtet.'));
    return;
  }

  const url = new URL(req.url, 'https://loki.local');
  const sessionId = String(url.searchParams.get('session_id') || '').trim();
  if (!sessionId) {
    sendHtml(res, 400, errorPageHtml('Die Zahlung konnte nicht zugeordnet werden.'));
    return;
  }

  const session = await retrieveCheckoutSession(sessionId);
  const result = await fulfillCheckoutSession(session);
  if (!result.ok) {
    sendHtml(res, 400, errorPageHtml(result.message || 'Die Lizenz konnte nicht erzeugt werden.'));
    return;
  }
  sendHtml(res, 200, successPageHtml(result));
}

function handleStripeWebhook(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, message: 'Methode nicht erlaubt.' });
    return;
  }
  if (!STRIPE_WEBHOOK_SECRET) {
    sendJson(res, 503, { ok: false, message: 'Webhook ist nicht eingerichtet.' });
    return;
  }

  readRaw(req, async (err, raw) => {
    if (err) {
      sendJson(res, 400, { ok: false, message: 'Die Anfrage konnte nicht gelesen werden.' });
      return;
    }
    if (!verifyStripeSignature(raw, req.headers['stripe-signature'])) {
      sendJson(res, 400, { ok: false, message: 'Signatur ungültig.' });
      return;
    }
    let event;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch (parseErr) {
      sendJson(res, 400, { ok: false, message: 'Ungültiges Ereignis.' });
      return;
    }
    if (event.type === 'checkout.session.completed' && event.data && event.data.object) {
      const result = await fulfillCheckoutSession(event.data.object);
      if (!result.ok) {
        console.warn('Lizenz aus Webhook nicht erzeugt:', result.message);
      }
    }
    sendJson(res, 200, { ok: true });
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
    headers['Cache-Control'] = extension === '.html' ? 'no-cache' : 'public, max-age=300';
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
  const parts = [
    CONFIGURED ? 'Lizenzprüfung aktiv' : 'ACHTUNG: OWNER_KEY fehlt oder ist zu kurz',
    SHOP_READY ? 'Shop aktiv' : 'Shop nicht eingerichtet',
    STRIPE_WEBHOOK_SECRET ? 'Webhook aktiv' : 'Webhook nicht eingerichtet',
  ];
  console.log(`Loki Messenger läuft auf Port ${PORT} – ${parts.join(' · ')}.`);
});
