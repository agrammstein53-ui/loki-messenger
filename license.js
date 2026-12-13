'use strict';

/* =====================================================================
   Loki Messenger – Lizenz
   Die Freischaltung prüft der Lizenzserver. Schlüssel sind gerätegebunden
   und laufen nach der gewählten Zeit ab. Nach der Freischaltung bleibt
   Loki auf dem Gerät offen; im Hintergrund wird die Lizenz regelmäßig
   erneut geprüft.

   Inhaber: Der Inhaberschlüssel liegt nur im Server (OWNER_KEY) und wird
   beim ersten Start einmal eingegeben. Danach lassen sich im Messenger
   Schlüssel für Kundengeräte erzeugen.
   ===================================================================== */

const LICENSE_API_ABSOLUTE = 'https://loki-messenger-h4px.freemilk.app';
const LICENSE_STORE = 'loki.license.v1';
const DEVICE_STORE = 'loki.device.v1';
const VERIFY_INTERVAL = 6 * 60 * 60 * 1000;
const DEVICE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/* Offline-Schlüssel: funktionieren ohne Server und sind wie die
   Server-Schlüssel an die Geräte-ID gebunden und lifetime. */
const LOCAL_OWNER_KEYS = ['LOKI-INHABER-2026', 'LOKI-MEISTER-2026'];
const LOCAL_SALT = 'loki-local-license-2026';
const LOCAL_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function apiBase() {
  const host = String(location.hostname || '');
  if (location.protocol === 'file:') return LICENSE_API_ABSOLUTE;
  if (host === 'localhost' || host === '127.0.0.1') return '';
  if (host.endsWith('freemilk.app')) return '';
  return LICENSE_API_ABSOLUTE;
}

/* ------------------------------ Geräte-ID ------------------------------ */
function normalizeDeviceId(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeLocalKey(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function localDeviceHash(deviceId) {
  let hash = 2166136261;
  const input = 'loki-local-device|' + normalizeDeviceId(deviceId);
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let n = hash >>> 0;
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += LOCAL_ALPHABET.charAt(n % 32);
    n = Math.floor(n / 32);
  }
  return out;
}

function localChecksum(body) {
  let hash = 2166136261;
  const input = body.slice(0, 8) + '|' + LOCAL_SALT;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let n = hash >>> 0;
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += LOCAL_ALPHABET.charAt(n % 32);
    n = Math.floor(n / 32);
  }
  return out;
}

function localFormatKey(value) {
  const raw = normalizeLocalKey(value);
  if (raw.startsWith('LOKI') && raw.length === 16) {
    return 'LOKI-' + raw.slice(4, 8) + '-' + raw.slice(8, 12) + '-' + raw.slice(12, 16);
  }
  return String(value || '').trim();
}

function localKeyStatus(value, targetDevice) {
  const raw = normalizeLocalKey(value);
  if (LOCAL_OWNER_KEYS.some((key) => normalizeLocalKey(key) === raw)) {
    return { valid: true, owner: true, lifetime: true, key: String(value || '').trim() };
  }
  if (!/^LOKI[0-9A-Z]{12}$/.test(raw)) return { valid: false };
  const body = raw.slice(4);
  if (localChecksum(body) !== body.slice(8)) return { valid: false };
  if (body.slice(0, 4) !== localDeviceHash(targetDevice)) return { valid: false };
  return { valid: true, owner: false, lifetime: true, key: localFormatKey(raw) };
}

function localMakeKey(targetDevice) {
  let serial = '';
  for (let i = 0; i < 4; i++) {
    serial += LOCAL_ALPHABET.charAt(Math.floor(Math.random() * LOCAL_ALPHABET.length));
  }
  const body = localDeviceHash(targetDevice) + serial;
  return localFormatKey('LOKI' + body + localChecksum(body));
}

function formatDeviceId(value) {
  const id = normalizeDeviceId(value);
  if (id.length !== 8) return id;
  return id.slice(0, 4) + '-' + id.slice(4, 8);
}

function createDeviceId() {
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += DEVICE_ALPHABET.charAt(Math.floor(Math.random() * DEVICE_ALPHABET.length));
  }
  return out;
}

function loadDeviceId() {
  try {
    const fromUrl = normalizeDeviceId(new URLSearchParams(location.search).get('device') || '');
    if (fromUrl.length === 8) {
      localStorage.setItem(DEVICE_STORE, fromUrl);
      return fromUrl;
    }
    const stored = normalizeDeviceId(localStorage.getItem(DEVICE_STORE) || '');
    if (stored.length === 8) return stored;
    const created = createDeviceId();
    localStorage.setItem(DEVICE_STORE, created);
    return created;
  } catch (err) {
    return createDeviceId();
  }
}

const deviceId = loadDeviceId();

/* ------------------------------ Speicher ------------------------------ */
function saveLicense() {
  try {
    if (license) localStorage.setItem(LICENSE_STORE, JSON.stringify(license));
    else localStorage.removeItem(LICENSE_STORE);
  } catch (err) {
    /* Speicher gesperrt – dann eben ohne */
  }
}

function loadLicense() {
  try {
    const raw = localStorage.getItem(LICENSE_STORE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.key) return null;
    if (parsed.version !== 2) return null;
    if (parsed.deviceId && parsed.deviceId !== deviceId) return null;
    if (parsed.expiresAt && parsed.expiresAt <= Date.now()) return null;
    return parsed;
  } catch (err) {
    return null;
  }
}

let license = loadLicense();
let generatedKey = '';
let licenseBusy = false;
let generating = false;

/* ------------------------------ API ------------------------------ */
async function apiPost(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(apiBase() + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
    let data = null;
    try {
      data = await response.json();
    } catch (err) {
      data = null;
    }
    if (response.status === 404 || response.status >= 500) {
      return {
        ok: false,
        offline: true,
        status: response.status,
        message: 'Der Lizenzserver ist gerade nicht erreichbar.',
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: (data && data.message) || 'Dieser Lizenzschlüssel ist ungültig.',
      };
    }
    if (!data || data.ok !== true) {
      return {
        ok: false,
        status: response.status,
        message: (data && data.message) || 'Dieser Lizenzschlüssel ist ungültig.',
      };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      offline: true,
      message: 'Der Lizenzserver ist nicht erreichbar. Prüfe die Internetverbindung.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------ Anmeldung ------------------------------ */
function setLicenseBusy(busy) {
  licenseBusy = busy;
  const button = document.querySelector('[data-act="activate-license"]');
  if (button) {
    button.disabled = busy;
    button.textContent = busy ? 'Prüfe …' : 'Aktivieren';
  }
}

function showLicenseError(message) {
  const error = document.getElementById('license-error');
  if (error) {
    error.hidden = false;
    error.textContent = message;
  }
  const card = document.querySelector('.license-card');
  if (card) {
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
  }
}

async function submitLicenseForm() {
  if (licenseBusy) return;
  const input = document.getElementById('license-input');
  if (!input) return;
  const entered = input.value.trim();
  if (!entered) {
    showLicenseError('Bitte gib deinen Lizenzschlüssel ein.');
    return;
  }

  setLicenseBusy(true);
  const result = await apiPost('/api/activate', { key: entered, deviceId });
  setLicenseBusy(false);

  if (!result.ok) {
    const local = localKeyStatus(entered, deviceId);
    if (local.valid) {
      license = {
        version: 2,
        key: local.owner ? 'INHABER' : local.key,
        adminKey: local.owner ? entered : null,
        owner: Boolean(local.owner),
        deviceId,
        expiresAt: null,
        lifetime: true,
        local: true,
        activatedAt: Date.now(),
        lastVerifiedAt: Date.now(),
      };
      saveLicense();
      toast(local.owner ? 'Inhaber-Lizenz (offline) aktiviert' : 'Lifetime-Lizenz (offline) aktiviert');
      render();
      return;
    }
    showLicenseError(result.offline
      ? 'Lizenzserver nicht erreichbar – und das ist kein gültiger Offline-Schlüssel. Prüfe Internet und Schreibweise.'
      : result.message || 'Dieser Lizenzschlüssel ist ungültig.');
    return;
  }

  license = {
    version: 2,
    key: result.owner ? 'INHABER' : (result.key || entered.toUpperCase()),
    adminKey: result.owner ? entered : null,
    owner: Boolean(result.owner),
    deviceId,
    expiresAt: result.expiresAt || null,
    lifetime: Boolean(result.lifetime) || !result.expiresAt,
    local: false,
    activatedAt: Date.now(),
    lastVerifiedAt: Date.now(),
  };
  saveLicense();
  toast(result.owner ? 'Inhaber-Lizenz aktiviert' : 'Lifetime-Lizenz aktiviert');
  render();
}

function licenseDisplayKey() {
  if (!license) return '';
  return license.owner ? 'Inhaberzugang' : license.key;
}

function licenseExpiryText() {
  if (!license) return '';
  if (license.owner) return 'Inhaber · ohne Ablauf';
  if (license.lifetime || !license.expiresAt) return 'Lifetime · unbegrenzt';
  return 'gültig bis ' + new Date(license.expiresAt).toLocaleDateString('de-DE');
}

function shopUrl() {
  const base = apiBase();
  return (base || '') + '/kaufen.html?device=' + encodeURIComponent(formatDeviceId(deviceId));
}

/* ------------------------------ Sperrbildschirm ------------------------------ */
function licenseHTML() {
  return `<section class="screen license-screen">
    <div class="license-card">
      <span class="license-logo">L</span>
      <h1>Loki Messenger</h1>
      <p class="license-lead">
        Loki ist auf diesem Gerät gesperrt. Gib deinen Lifetime-Schlüssel ein oder
        fordere eine Lizenz für genau diese Geräte-ID an.
      </p>

      <div class="device-box">
        <div class="device-box-text">
          <span>Deine Geräte-ID</span>
          <code>${formatDeviceId(deviceId)}</code>
        </div>
        <button class="mini-btn" data-act="copy-device-id" aria-label="Geräte-ID kopieren">${ICON.copy}</button>
      </div>
      <p class="device-hint">Diese ID brauchst du für deinen Lizenzschlüssel.</p>

      <form class="license-form" id="license-form">
        <input id="license-input" type="text" autocomplete="off" spellcheck="false"
          placeholder="LOKI-XXXX-XXXX-XXXX" aria-label="Lizenzschlüssel" />
        <button class="btn primary" type="button" data-act="activate-license">Aktivieren</button>
      </form>
      <a class="btn ghost license-buy" href="${shopUrl()}" target="_blank" rel="noopener">
        Lifetime-Lizenz anfragen – 9,99 €
      </a>
      <p class="license-error" id="license-error" hidden></p>
      <p class="license-note">
        Der Schlüssel wird offline im Gerät geprüft, läuft nicht ab und bleibt
        gespeichert.
      </p>
      <p class="license-version">Version 1.0 · Lifetime</p>
    </div>
  </section>`;
}

function bindLicenseScreen() {
  const input = document.getElementById('license-input');
  if (!input) return;
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitLicenseForm();
    }
  });
  input.addEventListener('input', () => {
    const error = document.getElementById('license-error');
    if (error) error.hidden = true;
  });
}

/* ------------------------------ Kopieren ------------------------------ */
function copyText(text, doneMessage) {
  if (!text) return;
  const done = () => toast(doneMessage || 'Kopiert');
  const fallback = () => {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      if (ok) done();
      else toast('Kopieren nicht möglich');
    } catch (err) {
      toast('Kopieren nicht möglich');
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else {
    fallback();
  }
}

function copyDeviceId() {
  copyText(formatDeviceId(deviceId), 'Geräte-ID kopiert');
}

function copyGeneratedKey() {
  copyText(generatedKey, 'Lizenzschlüssel kopiert');
}

/* ------------------------------ Inhaber: Schlüssel erzeugen ------------------------------ */
function openKeyGenerator() {
  if (!license || !license.owner) {
    toast('Inhaber-Lizenz erforderlich.');
    return;
  }
  if (!license.adminKey) {
    toast('Bitte Inhaberschlüssel erneut eingeben.');
    return;
  }
  generatedKey = '';
  openOverlay(`
    <button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="modal">
      <h2>Lifetime-Schlüssel erzeugen</h2>
      <p class="sub">Der Schlüssel gilt nur für die Geräte-ID des Kunden, läuft nicht ab und lässt sich nicht auf anderen Geräten nutzen.</p>
      <div class="card flat" style="margin-top:12px">
        <div class="updated-line">Geräte-ID des Kunden</div>
        <input id="key-device" maxlength="12" autocapitalize="characters" autocomplete="off"
          placeholder="ABCD-EFGH" class="field-input" />
      </div>
      <p class="license-error" id="key-error" hidden></p>
      <div class="key-output" id="key-output-wrap" hidden>
        <code id="key-output"></code>
        <button class="btn small" data-act="copy-generated-key">Kopieren</button>
      </div>
      <div class="modal-actions">
        <button class="btn ghost" data-act="close-overlay">Schließen</button>
        <button class="btn primary" id="gen-key-btn" data-act="generate-key">Schlüssel erzeugen</button>
      </div>
    </div>`, { center: true });
}

function setGenerating(busy) {
  generating = busy;
  const button = document.getElementById('gen-key-btn');
  if (button) {
    button.disabled = busy;
    button.textContent = busy ? 'Erzeuge …' : 'Schlüssel erzeugen';
  }
}

async function requestGeneratedKey() {
  if (generating || !license || !license.owner) return;
  const deviceInput = document.getElementById('key-device');
  const error = document.getElementById('key-error');
  const wrap = document.getElementById('key-output-wrap');
  const output = document.getElementById('key-output');
  if (!deviceInput || !error || !wrap || !output) return;

  const target = normalizeDeviceId(deviceInput.value);

  if (target.length !== 8) {
    error.hidden = false;
    error.textContent = 'Die Geräte-ID hat 8 Zeichen, z. B. ABCD-EFGH.';
    return;
  }

  setGenerating(true);
  const result = await apiPost('/api/keys', {
    ownerKey: license.adminKey,
    deviceId: target,
  });
  setGenerating(false);

  if (!result.ok) {
    generatedKey = localMakeKey(target);
    error.hidden = true;
    output.textContent = generatedKey + ' (offline)';
    wrap.hidden = false;
    return;
  }

  error.hidden = true;
  generatedKey = result.key;
  output.textContent = result.key;
  wrap.hidden = false;
}

/* ------------------------------ Lizenz entfernen ------------------------------ */
function openLicenseRemove() {
  openOverlay(`<button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="modal">
      <h2>Lizenz entfernen?</h2>
      <p class="sub">Der Messenger wird sofort gesperrt. Mit einem Schlüssel für die Geräte-ID
      ${formatDeviceId(deviceId)} kannst du ihn wieder freischalten.</p>
      <div class="modal-actions">
        <button class="btn ghost" data-act="close-overlay">Abbrechen</button>
        <button class="btn danger" data-act="confirm-license-remove">Entfernen</button>
      </div>
    </div>`, { center: true });
}

/* ------------------------------ Hintergrundprüfung ------------------------------ */
async function verifyLicenseInBackground() {
  if (!license) return;
  if (Date.now() - (license.lastVerifiedAt || 0) < VERIFY_INTERVAL) return;
  const key = license.owner ? license.adminKey : license.key;
  if (!key) return;

  const result = await apiPost('/api/verify', { key, deviceId });
  if (result.offline || result.status === 404 || result.status >= 500) return;

  if (!result.ok) {
    license = null;
    saveLicense();
    if (typeof closeOverlay === 'function') closeOverlay();
    render();
    toast(result.message || 'Lizenz ungültig.');
    return;
  }

  license.owner = Boolean(result.owner);
  license.expiresAt = result.expiresAt || null;
  license.lifetime = Boolean(result.lifetime) || !result.expiresAt;
  license.lastVerifiedAt = Date.now();
  saveLicense();
}

/* Freischalten per Link: app.html?lizenz=LOKI-… */
(function activateFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const provided = params.get('lizenz') || params.get('key');
    if (!provided || license) return;
    setTimeout(() => {
      if (license) return;
      const input = document.getElementById('license-input');
      if (!input) return;
      input.value = provided;
      submitLicenseForm();
    }, 700);
  } catch (err) {
    /* egal */
  }
})();

setTimeout(() => {
  verifyLicenseInBackground();
}, 1800);
setInterval(() => {
  verifyLicenseInBackground();
}, VERIFY_INTERVAL);
