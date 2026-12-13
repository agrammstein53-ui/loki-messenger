'use strict';

/* =====================================================================
   Loki Messenger
   Ein kompletter Messenger im Browser – ohne Build, ohne Server.
   Chats, Status, Anrufe, Kontakte, Reaktionen, Sprachnachrichten,
   Bilder, Suche, Profile und alles bleibt lokal (localStorage).
   ===================================================================== */

/* ------------------------------ Helfer ------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const MIN = 60000;
const HOUR = 3600000;
const DAY = 86400000;

const fmtTime = (ts) =>
  new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function fmtDur(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function fmtAgo(ts) {
  const d = Math.max(0, Date.now() - ts);
  if (d < MIN) return 'gerade eben';
  if (d < HOUR) return `vor ${Math.max(1, Math.round(d / MIN))} Min.`;
  if (d < DAY) return `vor ${Math.round(d / HOUR)} Std.`;
  const days = Math.round(d / DAY);
  if (days === 1) return 'gestern';
  if (days < 7) return `vor ${days} Tagen`;
  return new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}

const startOfDay = (ts) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const dayKey = (ts) => String(startOfDay(ts));

function dayLabel(ts) {
  const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  if (diff <= 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  if (diff < 7) return new Date(ts).toLocaleDateString('de-DE', { weekday: 'long' });
  return new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: 'long' });
}

function listTime(ts) {
  const now = Date.now();
  if (startOfDay(ts) === startOfDay(now)) return fmtTime(ts);
  if (now - ts < 2 * DAY) return 'Gestern';
  if (now - ts < 7 * DAY) return new Date(ts).toLocaleDateString('de-DE', { weekday: 'short' });
  return new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

/* ------------------------------ Icons ------------------------------ */
const svg = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const ICON = {
  chat: svg('<path d="M20 11.4a8 8 0 0 1-8.6 8 9 9 0 0 1-3.6-.7L3.5 20l1.3-4.2A8 8 0 0 1 11.4 3.4 8 8 0 0 1 20 11.4Z"/>'),
  status: svg('<circle cx="12" cy="12" r="3.2"/><path d="M5.8 5.8a8.8 8.8 0 0 0 0 12.4M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>'),
  phone: svg('<path d="M6.8 3.6 9 8.2l-1.7 1.9a12.4 12.4 0 0 0 6.6 6.6l1.9-1.7 4.6 2.2v2.6a2 2 0 0 1-2.2 2A17.8 17.8 0 0 1 3.4 5.8a2 2 0 0 1 2-2.1h1.4Z"/>'),
  video: svg('<rect x="2.5" y="6.5" width="12.5" height="11" rx="3"/><path d="m15 11.2 6-3.3v8.2l-6-3.3"/>'),
  people: svg('<circle cx="9" cy="8.2" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0"/><path d="M16.4 5.1a3.4 3.4 0 0 1 0 6.4M17.8 14.6A6.2 6.2 0 0 1 21.3 20"/>'),
  search: svg('<circle cx="11" cy="11" r="6.6"/><path d="m16.2 16.2 4.3 4.3"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M14.8 5 8.2 12l6.6 7"/>'),
  more: svg('<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>'),
  send: svg('<path d="M4.2 12 20 4.4l-6.4 16.4-2.4-6.4-6.9-2.4Z"/><path d="m11.4 14.2 3.6-3.6"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.6 11.6a6.4 6.4 0 0 0 12.8 0M12 18v3"/>'),
  smile: svg('<circle cx="12" cy="12" r="8.6"/><path d="M8.4 14.2a4.8 4.8 0 0 0 7.2 0"/><circle cx="9.1" cy="9.8" r=".95" fill="currentColor" stroke="none"/><circle cx="14.9" cy="9.8" r=".95" fill="currentColor" stroke="none"/>'),
  paperclip: svg('<path d="m8.2 12.4 7.4-7.3a3.4 3.4 0 0 1 4.8 4.8l-8.9 8.8a5.2 5.2 0 0 1-7.3-7.3l8.2-8.1"/>'),
  check: svg('<path d="m4.5 12.6 5 5L19.5 6.4"/>'),
  checkDouble: svg('<path d="M1.6 12.7 6 17.1 15.4 6.7"/><path d="M7.9 16 9.6 17.7 20.4 6.2"/>'),
  pin: svg('<path d="M9.2 3.8h5.6l-.7 5.4 3 3v2.2H6.9v-2.2l3-3-.7-5.4Z"/><path d="M12 14.6V21"/>'),
  bellOff: svg('<path d="M6.5 9.6a5.5 5.5 0 0 1 8.5-4.7M17.4 10.7c0 3.2 1.1 4.4 1.1 4.4H9.2"/><path d="M10 18.4a2.2 2.2 0 0 0 4 0"/><path d="M3.4 3.4l17.2 17.2"/>'),
  bell: svg('<path d="M6.5 9.6a5.5 5.5 0 0 1 11 0c0 4 1.4 5.4 1.4 5.4H5.1s1.4-1.4 1.4-5.4Z"/><path d="M10 18.4a2.2 2.2 0 0 0 4 0"/>'),
  archive: svg('<rect x="3" y="4.4" width="18" height="4.2" rx="1.5"/><path d="M4.8 8.6V19a1.6 1.6 0 0 0 1.6 1.6h11.2a1.6 1.6 0 0 0 1.6-1.6V8.6M9.6 13h4.8"/>'),
  trash: svg('<path d="M4 6.8h16M9.4 6.8V4.3h5.2v2.5M6.5 6.8l1 13.2h9l1-13.2"/>'),
  download: svg('<path d="M12 3.4v11.2M7.6 10.4 12 14.8l4.4-4.4M4.5 19.6h15"/>'),
  image: svg('<rect x="3" y="4.4" width="18" height="15.2" rx="3"/><circle cx="8.6" cy="9.4" r="1.6"/><path d="m4.4 17.2 4.4-4.4 3.4 3.4 3-3L20 17"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  gear: svg('<circle cx="12" cy="12" r="3.1"/><path d="M12 2.8v2.3M12 18.9v2.3M2.8 12h2.3M18.9 12h2.3M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9 5.5 18.5"/>'),
  edit: svg('<path d="M4.4 19.6h4l11-11a2.6 2.6 0 0 0-3.7-3.7l-11 11v3.7Z"/><path d="m13.6 6.6 3.8 3.8"/>'),
  sun: svg('<circle cx="12" cy="12" r="4.1"/><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/>'),
  moon: svg('<path d="M20.2 14.4A8.6 8.6 0 0 1 9.6 3.8a8.6 8.6 0 1 0 10.6 10.6Z"/>'),
  chevron: svg('<path d="m9.4 5.2 6.8 6.8-6.8 6.8"/>'),
  arrowIn: svg('<path d="M20 4 13 11M13 11h5.4M13 11V5.6"/>'),
  arrowOut: svg('<path d="M4 20l7-7M11 13H5.6M11 13v5.4"/>'),
  callMissed: svg('<path d="M6.8 3.6 9 8.2l-1.7 1.9a12.4 12.4 0 0 0 6.6 6.6l1.9-1.7 4.6 2.2v2.6a2 2 0 0 1-2.2 2A17.8 17.8 0 0 1 3.4 5.8a2 2 0 0 1 2-2.1h1.4Z"/><path d="M14 4l6 6M20 4l-6 6"/>'),
  lock: svg('<rect x="5" y="10.4" width="14" height="10.2" rx="2.6"/><path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8"/>'),
  logout: svg('<path d="M14.6 3.6H6.4a2 2 0 0 0-2 2v12.8a2 2 0 0 0 2 2h8.2M17 8.4l3.6 3.6L17 15.6M9.4 12h11.2"/>'),
  volume: svg('<path d="M4 9.6h3.2L12 5.6v12.8L7.2 14.4H4z"/><path d="M15.6 9a4.2 4.2 0 0 1 0 6M18.4 6.4a8 8 0 0 1 0 11.2"/>'),
  logo: svg('<path d="M7 3.5v9.8a5 5 0 0 0 10 0V3.5M7 7.5h3M14 7.5h3"/>'),
  copy: svg('<rect x="8.6" y="8.6" width="11.4" height="11.4" rx="2.4"/><path d="M15.4 8.6V6.4a2 2 0 0 0-2-2H6.4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2.2"/>'),
  key: svg('<circle cx="8.4" cy="8.4" r="3.6"/><path d="m11.1 11.1 7.5 7.5M15.6 15.6l2.2 2.2M18.2 13l2 2"/>'),
};

/* ------------------------------ Avatare ------------------------------ */
const PALETTE = [
  ['#7b5cff', '#3ad7ff'],
  ['#ff7a59', '#ff2d78'],
  ['#22d3a6', '#0ea5e9'],
  ['#f5b544', '#ff6b5b'],
  ['#a78bfa', '#ec4899'],
  ['#38bdf8', '#6366f1'],
  ['#34d399', '#10b981'],
];

function hashStr(str) {
  let h = 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
function gradientPair(seed) {
  return PALETTE[hashStr(seed) % PALETTE.length];
}
function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p.charAt(0)).join('').toUpperCase();
}
function avatarHTML(name, opts = {}) {
  const { size = 48, emoji = '', color = '', online = false, cls = '' } = opts;
  const pair = gradientPair(name);
  const a = color || pair[0];
  const b = pair[1];
  const bg = `radial-gradient(120% 120% at 28% 16%, rgba(255,255,255,.34), transparent 55%), linear-gradient(140deg, ${a}, ${b})`;
  const inner = emoji
    ? `<span class="av-emoji" style="font-size:${Math.round(size * 0.5)}px">${esc(emoji)}</span>`
    : `<span class="av-text" style="font-size:${Math.round(size * 0.36)}px">${esc(initials(name))}</span>`;
  return `<span class="avatar ${cls}" style="--size:${size}px;background:${bg}">${inner}${online ? '<i class="dot-online"></i>' : ''}</span>`;
}

/* ------------------------------ Seed-Daten ------------------------------ */
function seedState() {
  const now = Date.now();
  const contacts = [
    { id: 'c_marc', name: 'Marc Weber', color: '#7b5cff', about: 'Bouldern, Bier, Bass.', online: true, lastSeen: now - 2 * MIN },
    { id: 'c_lena', name: 'Lena Fuchs', color: '#ff7a59', about: 'Immer unterwegs 🚃', online: true, lastSeen: now - 5 * MIN },
    { id: 'c_jule', name: 'Jule Sommer', color: '#22d3a6', about: 'Kaffee > alles ☕', online: false, lastSeen: now - 42 * MIN },
    { id: 'c_tim', name: 'Tim Brandt', color: '#f5b544', about: 'Coding & Chaos', online: true, lastSeen: now - 1 * MIN },
    { id: 'c_sara', name: 'Sara Khan', color: '#a78bfa', about: 'Fotografie 📷', online: false, lastSeen: now - 3 * HOUR },
    { id: 'c_mama', name: 'Mama', color: '#ec4899', about: 'Immer für euch da ❤️', online: false, lastSeen: now - 6 * HOUR },
  ];

  const mk = (who, text, ts, extra = {}) => ({
    id: uid('m'),
    who,
    kind: 'text',
    text,
    ts,
    status: 'read',
    reactions: [],
    media: null,
    duration: 0,
    reply: null,
    ...extra,
  });

  const chats = [
    {
      id: 'ch_marc',
      isGroup: false,
      contactId: 'c_marc',
      name: '',
      emoji: '',
      color: '',
      messages: [
        mk('c_marc', 'Yo, bist du heute beim Bouldern?', now - 3 * HOUR - 12 * MIN),
        mk('me', 'Klar! Gleiche Halle wie letzte Woche?', now - 3 * HOUR - 5 * MIN),
        mk('c_marc', 'Genau. Ich bin ab 18:30 da 🧗', now - 2 * HOUR),
        mk('me', 'Perfekt, bis später.', now - 2 * HOUR + 2 * MIN),
        mk('c_marc', 'Bringst du deine Schuhe mit? Meine sind durch 😅', now - 38 * MIN),
      ],
      pinned: true,
      muted: false,
      archived: false,
      unread: 1,
      wallpaper: '',
    },
    {
      id: 'ch_feierabend',
      isGroup: true,
      contactId: null,
      memberIds: ['c_marc', 'c_lena', 'c_tim', 'c_jule'],
      name: 'Feierabend 🍻',
      emoji: '🍻',
      color: '',
      messages: [
        mk('c_tim', 'Wer ist heute für ein Feierabendbier zu haben?', now - 70 * MIN),
        mk('c_jule', 'Immer doch 🍺', now - 66 * MIN),
        mk('me', 'Ich komme nach dem Training dazu.', now - 60 * MIN),
        mk('c_lena', 'Sag rechtzeitig Bescheid, sonst trinken wir alles weg 😂', now - 12 * MIN),
      ],
      pinned: false,
      muted: false,
      archived: false,
      unread: 2,
      wallpaper: '',
    },
    {
      id: 'ch_tim',
      isGroup: false,
      contactId: 'c_tim',
      name: '',
      emoji: '',
      color: '',
      messages: [
        mk('c_tim', 'Der neue Build ist grün ✅', now - 26 * HOUR),
        mk('me', 'Endlich! Was war es?', now - 26 * HOUR + 5 * MIN),
        mk('c_tim', 'Ein fehlender Import. Klassiker.', now - 25 * HOUR),
        mk('me', '😂 kennen wir ja', now - 25 * HOUR + 2 * MIN),
      ],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    },
    {
      id: 'ch_lena',
      isGroup: false,
      contactId: 'c_lena',
      name: '',
      emoji: '',
      color: '',
      messages: [
        mk('c_lena', 'Hast du schon die Tickets fürs Konzert?', now - 5 * HOUR),
        mk('me', 'Ja, zwei Stück. Reihe 7 😎', now - 5 * HOUR + 6 * MIN),
        mk('c_lena', 'Alter, du bist der Beste! 🎉', now - 4 * HOUR),
      ],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    },
    {
      id: 'ch_familie',
      isGroup: true,
      contactId: null,
      memberIds: ['c_mama', 'c_sara'],
      name: 'Familie ❤️',
      emoji: '❤️',
      color: '',
      messages: [
        mk('c_mama', 'Sonntag Kaffee bei uns? Oma kommt auch.', now - 8 * HOUR),
        mk('c_sara', 'Ich bringe den Kuchen mit 🍰', now - 7 * HOUR - 40 * MIN),
        mk('me', 'Bin dabei. Soll ich was mitbringen?', now - 7 * HOUR - 25 * MIN),
        mk('c_mama', 'Nur gute Laune 😊', now - 6 * HOUR),
      ],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    },
    {
      id: 'ch_sara',
      isGroup: false,
      contactId: 'c_sara',
      name: '',
      emoji: '',
      color: '',
      messages: [
        mk('c_sara', 'Schickst du mir die Fotos von Samstag?', now - 30 * HOUR),
        mk('me', 'Klar, mache ich heute Abend.', now - 29 * HOUR),
        mk('c_sara', 'Danke dir! 📷', now - 28 * HOUR),
      ],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    },
    {
      id: 'ch_jule',
      isGroup: false,
      contactId: 'c_jule',
      name: '',
      emoji: '',
      color: '',
      messages: [
        mk('c_jule', 'Kaffee morgen?', now - 3 * DAY),
        mk('me', '10 Uhr, das übliche Café?', now - 3 * DAY + 3 * MIN),
        mk('c_jule', 'Deal ☕', now - 3 * DAY + 7 * MIN),
      ],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    },
  ];

  const statuses = [
    {
      ownerId: 'c_marc',
      viewed: false,
      items: [{ id: uid('s'), text: 'Erster Gipfel des Jahres 🏔️', bg: '#7b5cff', ts: now - 2 * HOUR }],
    },
    {
      ownerId: 'c_lena',
      viewed: false,
      items: [{ id: uid('s'), text: 'Berlin, ich bin da 🚉', bg: '#ff7a59', ts: now - 5 * HOUR }],
    },
    {
      ownerId: 'c_jule',
      viewed: true,
      items: [{ id: uid('s'), text: 'Kaffee Nr. 3 ☕', bg: '#22d3a6', ts: now - 9 * HOUR }],
    },
  ];

  const calls = [
    { id: uid('call'), contactId: 'c_marc', type: 'out', video: true, ts: now - 4 * HOUR, dur: 512 },
    { id: uid('call'), contactId: 'c_lena', type: 'in', video: false, ts: now - 26 * HOUR, dur: 95 },
    { id: uid('call'), contactId: 'c_sara', type: 'missed', video: false, ts: now - 2 * DAY - 3 * HOUR, dur: 0 },
    { id: uid('call'), contactId: 'c_tim', type: 'in', video: false, ts: now - 3 * DAY, dur: 240 },
  ];

  return {
    profile: { name: 'Du', about: 'Hey! Ich bin neu bei Loki.', emoji: '😎', color: '#7b5cff' },
    theme: 'auto',
    sound: true,
    wallpaper: 'standard',
    contacts,
    chats,
    statuses,
    calls,
    ui: { screen: 'chats', activeChat: null, filter: 'alle', search: '', drafts: {}, replyTo: null },
  };
}

/* ------------------------------ Speicher ------------------------------ */
const STORE_KEY = 'loki.messenger.v1';

function normalize(s) {
  s.profile = Object.assign({ name: 'Du', about: '', emoji: '🙂', color: '#7b5cff' }, s.profile || {});
  s.theme = s.theme || 'auto';
  s.wallpaper = s.wallpaper || 'standard';
  s.sound = s.sound !== false;
  s.contacts = Array.isArray(s.contacts) ? s.contacts : [];
  s.chats = (Array.isArray(s.chats) ? s.chats : []).map((c) =>
    Object.assign({ pinned: false, muted: false, archived: false, unread: 0, wallpaper: '' }, c)
  );
  s.calls = Array.isArray(s.calls) ? s.calls : [];
  s.statuses = Array.isArray(s.statuses) ? s.statuses : [];
  s.ui = { screen: 'chats', activeChat: null, filter: 'alle', search: '', drafts: {}, replyTo: null };
  return s;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.chats)) {
        return normalize(parsed);
      }
    }
  } catch (err) {
    console.warn('Loki: Zustand konnte nicht geladen werden', err);
  }
  const fresh = seedState();
  fresh.firstRun = true;
  return fresh;
}

function trimMedia(s) {
  const media = [];
  s.chats.forEach((c) => c.messages.forEach((m) => { if (m.media) media.push(m); }));
  media.sort((a, b) => a.ts - b.ts);
  media.slice(0, Math.max(0, media.length - 4)).forEach((m) => { m.media = null; });
  return s;
}

let state = loadState();
let stick = true;
let pendingFocus = false;
let pressTimer = null;
let rec = { active: false, recorder: null, chunks: [], start: 0, stream: null, cancelled: false, timer: null, chatId: null };
let storyState = null;
let callState = null;
let compose = { selected: [], name: '' };

function snapshot(source) {
  return {
    profile: source.profile,
    theme: source.theme,
    sound: source.sound,
    wallpaper: source.wallpaper,
    contacts: source.contacts,
    chats: source.chats,
    statuses: source.statuses,
    calls: source.calls,
    ui: { screen: source.ui.screen, activeChat: source.ui.activeChat, filter: source.ui.filter, search: source.ui.search },
  };
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(snapshot(state)));
  } catch (err) {
    try {
      const stripped = trimMedia(JSON.parse(JSON.stringify(state)));
      localStorage.setItem(STORE_KEY, JSON.stringify(snapshot(stripped)));
    } catch (e2) {
      console.warn('Loki: Speichern fehlgeschlagen', e2);
    }
  }
}

/* ------------------------------ Abfragen ------------------------------ */
function contactById(id) {
  return state.contacts.find((c) => c.id === id) || null;
}
function contactName(id) {
  if (id === 'me') return state.profile.name || 'Du';
  const c = contactById(id);
  return c ? c.name : 'Unbekannt';
}
function getChat(id) {
  if (!id) return null;
  return state.chats.find((c) => c.id === id) || null;
}
function lastMessage(chat) {
  return chat.messages.length ? chat.messages[chat.messages.length - 1] : null;
}
function chatTitle(chat) {
  if (!chat) return '';
  if (chat.isGroup) return chat.name || 'Gruppe';
  const c = contactById(chat.contactId);
  return c ? c.name : 'Unbekannt';
}
function totalUnread() {
  return state.chats.reduce((n, c) => n + (c.archived ? 0 : c.unread || 0), 0);
}

/* ------------------------------ Theme ------------------------------ */
const mql = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const t = state.theme;
  const light = t === 'light' || (t === 'auto' && mql.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', light ? '#eef1f7' : '#080b10');
}
mql.addEventListener('change', () => {
  if (state.theme === 'auto') {
    applyTheme();
    render();
  }
});

/* ------------------------------ Toast & Sound ------------------------------ */
let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

let audioCtx = null;
function ping() {
  if (!state.sound) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(1380, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  } catch (err) {
    /* kein Ton – egal */
  }
}

/* ------------------------------ Rendering ------------------------------ */
function chip(key, label) {
  return `<button class="chip ${state.ui.filter === key ? 'active' : ''}" data-act="filter" data-filter="${key}">${label}</button>`;
}

function visibleChats() {
  const f = state.ui.filter;
  const list = state.chats.filter((c) => {
    if (f === 'archiv') return c.archived;
    if (c.archived) return false;
    if (f === 'ungelesen') return (c.unread || 0) > 0;
    if (f === 'gruppen') return c.isGroup;
    return true;
  });
  return list.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (lastMessage(b) ? lastMessage(b).ts : 0) - (lastMessage(a) ? lastMessage(a).ts : 0);
  });
}

function previewHTML(chat, msg) {
  if (!msg) return '<span class="muted">Noch keine Nachrichten</span>';
  const mine = msg.who === 'me';
  const ticks = mine
    ? `<span class="ticks ${msg.status === 'read' ? 'read' : ''}">${msg.status === 'sent' ? ICON.check : ICON.checkDouble}</span>`
    : '';
  const prefix = mine
    ? '<span class="du">Du:</span> '
    : chat.isGroup
      ? `<span class="du">${esc(contactName(msg.who).split(' ')[0])}:</span> `
      : '';
  let body;
  if (msg.deleted) body = '<i style="opacity:.65">Nachricht gelöscht</i>';
  else if (msg.kind === 'image') body = `<span class="kind">${ICON.image}</span><span class="kind">Foto</span>`;
  else if (msg.kind === 'voice') body = `<span class="kind">${ICON.mic}</span><span class="kind">Sprachnachricht</span>`;
  else body = esc(msg.text || '');
  return `${ticks}${prefix}${body}`;
}

function chatItemHTML(chat) {
  const last = lastMessage(chat);
  const title = chatTitle(chat);
  const contact = chat.isGroup ? null : contactById(chat.contactId);
  const emoji = chat.isGroup ? chat.emoji : '';
  const color = chat.isGroup ? chat.color : (contact ? contact.color : '');
  const online = !!(contact && contact.online);
  const mutedIcon = chat.muted ? `<span class="mini-icon">${ICON.bellOff}</span>` : '';
  const pinIcon = chat.pinned ? `<span class="mini-icon">${ICON.pin}</span>` : '';
  const badge = (chat.unread || 0) > 0
    ? `<span class="badge ${chat.muted ? 'muted' : ''}">${chat.unread > 99 ? '99+' : chat.unread}</span>`
    : '';
  const hay = [title, ...chat.messages.map((m) => m.text || '')].join(' ').toLowerCase();
  return `<button class="chat-item ${chat.muted ? 'muted' : ''} ${(chat.unread || 0) > 0 ? 'unread' : ''}" data-act="open-chat" data-id="${chat.id}" data-search="${esc(hay)}">
    <div class="chat-avatar">${avatarHTML(title, { size: 52, emoji, color, online })}</div>
    <div class="chat-main">
      <div class="chat-row">
        <span class="chat-name">${esc(title)}</span>
        <span class="chat-time">${last ? listTime(last.ts) : ''}</span>
      </div>
      <div class="chat-row second">
        <span class="chat-preview">${previewHTML(chat, last)}</span>
        <span class="chat-meta">${pinIcon}${mutedIcon}${badge}</span>
      </div>
    </div>
  </button>`;
}

function chatsHTML() {
  const items = visibleChats().map(chatItemHTML).join('');
  const online = state.contacts.filter((c) => c.online).length;
  const empty = `<div class="empty">
      <div class="empty-icon">${ICON.chat}</div>
      <h3>Keine Chats hier</h3>
      <p>${state.ui.search ? 'Nichts gefunden – versuch einen anderen Suchbegriff.' : 'Starte einen neuen Chat über das Plus oben rechts.'}</p>
      <button class="btn primary" data-act="new-chat">Neuer Chat</button>
    </div>`;
  return `<section class="screen">
    <header class="topbar">
      <button class="profile-btn" data-act="settings" aria-label="Profil und Einstellungen">
        ${avatarHTML(state.profile.name, { size: 38, color: state.profile.color, emoji: state.profile.emoji, online: true })}
      </button>
      <div class="topbar-title">
        <h1>Loki</h1>
        <p>${online} von ${state.contacts.length} online</p>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn" data-act="focus-search" aria-label="Suche">${ICON.search}</button>
        <button class="icon-btn accent" data-act="new-chat" aria-label="Neuer Chat">${ICON.plus}</button>
      </div>
    </header>
    <div class="searchbar">
      <div class="search-field">
        ${ICON.search}
        <input id="chat-search" type="search" placeholder="Chats und Nachrichten durchsuchen" value="${esc(state.ui.search)}" autocomplete="off" />
        <button class="mini-btn" data-act="clear-search" aria-label="Suche löschen">${ICON.x}</button>
      </div>
    </div>
    <div class="chips">
      ${chip('alle', 'Alle')}${chip('ungelesen', 'Ungelesen')}${chip('gruppen', 'Gruppen')}${chip('archiv', 'Archiv')}
    </div>
    <div class="list" id="chat-list">
      ${items || empty}
    </div>
  </section>`;
}

/* ------------------------------ Chat-Ansicht ------------------------------ */
function chatSubtitle(chat) {
  if (!chat) return '';
  if (chat.typing) return 'schreibt …';
  if (chat.isGroup) {
    const count = chat.memberIds.length + 1;
    return `${count} Mitglieder · tippe für Infos`;
  }
  const c = contactById(chat.contactId);
  if (!c) return '';
  return c.online ? 'online' : `zuletzt gesehen ${fmtAgo(c.lastSeen || Date.now() - 3 * HOUR)}`;
}

function msgHTML(chat, m, next) {
  if (m.who === 'system' || m.kind === 'system') {
    return `<div class="system"><span>${esc(m.text)}</span></div>`;
  }
  const mine = m.who === 'me';
  const author = contactById(m.who);
  const showName = chat.isGroup && !mine;
  const authorColor = author ? author.color : '#8b98a9';
  const quote = m.reply
    ? `<span class="quote"><span class="q-author">${esc(m.reply.who === 'me' ? 'Du' : contactName(m.reply.who))}</span><span class="q-text">${esc(m.reply.text || 'Anhang')}</span></span>`
    : '';
  let body;
  if (m.deleted) body = '<p class="deleted">Diese Nachricht wurde gelöscht</p>';
  else if (m.kind === 'image' && m.media) body = `<img class="msg-img" src="${m.media}" alt="Foto" data-act="open-image" />`;
  else if (m.kind === 'voice' && m.media) body = `<div class="voice"><audio controls preload="metadata" src="${m.media}"></audio><span class="dur">${fmtDur(m.duration)}</span></div>`;
  else if (m.kind === 'image') body = '<p class="deleted">Foto entfernt</p>';
  else if (m.kind === 'voice') body = '<p class="deleted">Sprachnachricht entfernt</p>';
  else body = `<p class="text">${esc(m.text || '')}</p>`;
  const ticks = mine
    ? `<span class="ticks ${m.status === 'read' ? 'read' : ''}">${m.status === 'sent' ? ICON.check : ICON.checkDouble}</span>`
    : '';
  const reactions = m.reactions && m.reactions.length
    ? `<div class="rea">${m.reactions.map((r) => `<span class="rea-pill">${esc(r)}</span>`).join('')}</div>`
    : '';
  const tight = next && next.who === m.who ? 'tight' : '';
  return `<div class="msg ${mine ? 'mine' : 'theirs'} ${tight}" data-mid="${m.id}">
    <div class="bubble">
      ${showName ? `<span class="msg-author" style="color:${authorColor}">${esc(contactName(m.who))}</span>` : ''}
      ${quote}
      ${body}
      <div class="meta"><time>${fmtTime(m.ts)}</time>${ticks}</div>
    </div>
    ${reactions}
  </div>`;
}

function composerHTML() {
  if (rec.active) {
    return `<div class="composer recording">
      <button class="round danger" data-act="cancel-rec" aria-label="Aufnahme verwerfen">${ICON.trash}</button>
      <div class="rec-pill"><span class="rec-dot"></span><span id="rec-time">${fmtDur((Date.now() - rec.start) / 1000)}</span><span class="rec-hint">Aufnahme läuft …</span></div>
      <button class="round send" data-act="stop-rec" aria-label="Sprachnachricht senden">${ICON.send}</button>
    </div>`;
  }
  return `<div class="composer">
    <button class="round" data-act="attach" aria-label="Foto anhängen">${ICON.paperclip}</button>
    <div class="input-wrap">
      <textarea id="msg-input" rows="1" placeholder="Nachricht" maxlength="2000" autocomplete="off"></textarea>
      <button class="mini-btn" data-act="emoji" aria-label="Emojis">${ICON.smile}</button>
    </div>
    <button class="round send is-mic" id="send-btn" data-act="send" aria-label="Nachricht senden">${ICON.mic}</button>
  </div>`;
}

function chatHTML(chat) {
  if (!chat) return '';
  const title = chatTitle(chat);
  const contact = chat.isGroup ? null : contactById(chat.contactId);
  const emoji = chat.isGroup ? chat.emoji : '';
  const color = chat.isGroup ? chat.color : (contact ? contact.color : '');
  const online = !!(contact && contact.online);
  const wp = chat.wallpaper || state.wallpaper || 'standard';

  const parts = [];
  let lastDay = '';
  chat.messages.forEach((m, i) => {
    const dk = dayKey(m.ts);
    if (dk !== lastDay) {
      parts.push(`<div class="day"><span>${dayLabel(m.ts)}</span></div>`);
      lastDay = dk;
    }
    parts.push(msgHTML(chat, m, chat.messages[i + 1]));
  });

  if (chat.typing) {
    parts.push(`<div class="msg theirs typing"><div class="bubble"><span class="dots"><i></i><i></i><i></i></span></div></div>`);
  }

  const reply = state.ui.replyTo && state.ui.replyTo.chatId === chat.id ? state.ui.replyTo : null;
  const replyBar = reply
    ? `<div class="reply-bar">
        <div class="reply-text">
          <span class="q-author">${esc(reply.who === 'me' ? 'Du' : contactName(reply.who))}</span>
          <span class="q-preview">${esc(reply.text || 'Anhang')}</span>
        </div>
        <button class="mini-btn" data-act="cancel-reply" aria-label="Antwort verwerfen">${ICON.x}</button>
      </div>`
    : '';

  return `<section class="screen chat-screen">
    <header class="chat-header">
      <button class="icon-btn" data-act="back" aria-label="Zurück">${ICON.back}</button>
      <button class="chat-head-main" data-act="chat-info">
        ${avatarHTML(title, { size: 40, emoji, color, online })}
        <span class="chat-head-text">
          <strong>${esc(title)}</strong>
          <em class="${chat.typing ? 'typing' : ''}">${esc(chatSubtitle(chat))}</em>
        </span>
      </button>
      <div class="topbar-actions">
        <button class="icon-btn" data-act="call" aria-label="Anrufen">${ICON.phone}</button>
        <button class="icon-btn" data-act="video" aria-label="Videoanruf">${ICON.video}</button>
      </div>
    </header>
    <div class="messages wp-${esc(wp)}" id="messages">${parts.join('')}</div>
    ${replyBar}
    ${composerHTML()}
  </section>`;
}

/* ------------------------------ Kontakte ------------------------------ */
function contactsHTML() {
  const contacts = state.contacts.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const rows = contacts.map((c) => `<button class="contact-row" data-act="contact" data-id="${c.id}" data-search="${esc((c.name + ' ' + c.about).toLowerCase())}">
      ${avatarHTML(c.name, { size: 46, color: c.color, online: c.online })}
      <div class="c-main">
        <span class="c-name">${esc(c.name)}</span>
        <span class="c-sub">${esc(c.online ? 'online' : c.about || fmtAgo(c.lastSeen || Date.now()))}</span>
      </div>
      <span class="mini-icon">${ICON.chevron}</span>
    </button>`).join('');

  return `<section class="screen">
    <header class="topbar">
      <div class="topbar-title">
        <h1>Kontakte</h1>
        <p>${state.contacts.length} Personen</p>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn" data-act="focus-contact-search" aria-label="Suche">${ICON.search}</button>
        <button class="icon-btn accent" data-act="add-contact" aria-label="Kontakt hinzufügen">${ICON.plus}</button>
      </div>
    </header>
    <div class="searchbar">
      <div class="search-field">
        ${ICON.search}
        <input id="contact-search" type="search" placeholder="Kontakte durchsuchen" autocomplete="off" />
      </div>
    </div>
    <div class="list" id="contact-list">
      ${rows || `<div class="empty"><div class="empty-icon">${ICON.people}</div><h3>Noch keine Kontakte</h3><p>Füge jemanden hinzu und leg direkt los.</p></div>`}
    </div>
  </section>`;
}

/* ------------------------------ Anrufe ------------------------------ */
function callsHTML() {
  const rows = state.calls.map((call) => {
    const contact = contactById(call.contactId);
    if (!contact) return '';
    const dir = call.type === 'out'
      ? `<span style="color:var(--good)">${ICON.arrowOut}</span>`
      : call.type === 'missed'
        ? `<span style="color:var(--danger)">${ICON.callMissed}</span>`
        : `<span style="color:var(--accent-2)">${ICON.arrowIn}</span>`;
    const label = call.type === 'missed' ? 'Verpasst' : call.type === 'out' ? 'Ausgehend' : 'Eingehend';
    return `<button class="call-list-row ${call.type === 'missed' ? 'missed' : ''}" data-act="call-back" data-id="${contact.id}">
      ${avatarHTML(contact.name, { size: 46, color: contact.color, online: contact.online })}
      <div class="c-main">
        <span class="c-name">${esc(contact.name)}</span>
        <span class="c-sub">${dir}<span>${label} · ${fmtAgo(call.ts)}</span>${call.dur ? `<span>· ${fmtDur(call.dur)}</span>` : ''}</span>
      </div>
      <span class="mini-icon">${call.video ? ICON.video : ICON.phone}</span>
    </button>`;
  }).join('');

  return `<section class="screen">
    <header class="topbar">
      <div class="topbar-title">
        <h1>Anrufe</h1>
        <p>Verlauf & Video</p>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn accent" data-act="new-call" aria-label="Neuer Anruf">${ICON.phone}</button>
      </div>
    </header>
    <div class="list">
      ${rows || `<div class="empty"><div class="empty-icon">${ICON.phone}</div><h3>Keine Anrufe</h3><p>Starte einen Anruf aus einem Chat oder Kontakt.</p></div>`}
    </div>
  </section>`;
}

/* ------------------------------ Status ------------------------------ */
function statusHTML() {
  const mine = state.statuses.find((s) => s.ownerId === 'me');
  const ownItems = mine ? mine.items : [];
  const ownAvatar = avatarHTML(state.profile.name, { size: 54, color: state.profile.color, emoji: state.profile.emoji, online: true });
  const updates = state.statuses.filter((s) => s.ownerId !== 'me');

  const rows = updates.map((entry) => {
    const c = contactById(entry.ownerId);
    if (!c || !entry.items.length) return '';
    const item = entry.items[entry.items.length - 1];
    const circle = `<span class="ring-wrap ${entry.viewed ? 'seen' : ''}">${avatarHTML(c.name, { size: 50, color: c.color, online: false })}</span>`;
    return `<button class="status-row" data-act="open-status" data-owner="${entry.ownerId}">
      ${circle}
      <div class="s-main">
        <span class="s-name">${esc(c.name)}</span>
        <span class="s-time">${fmtAgo(item.ts)}</span>
      </div>
      ${entry.viewed ? '' : '<span class="new-dot"></span>'}
    </button>`;
  }).join('');

  const ownRow = ownItems.length
    ? `<button class="status-row" data-act="open-status" data-owner="me">
        <span class="ring-wrap">${ownAvatar}</span>
        <div class="s-main">
          <span class="s-name">Mein Status</span>
          <span class="s-time">${fmtAgo(ownItems[0].ts)}</span>
        </div>
        <span class="mini-icon">${ICON.chevron}</span>
      </button>`
    : `<div class="status-row" style="cursor:default">
        <span class="ring-wrap seen">${ownAvatar}</span>
        <div class="s-main">
          <span class="s-name">Mein Status</span>
          <span class="s-time">Tippen, um deinen Status zu posten</span>
        </div>
        <button class="icon-btn accent" data-act="add-status" aria-label="Status hinzufügen">${ICON.plus}</button>
      </div>`;

  return `<section class="screen">
    <header class="topbar">
      <div class="topbar-title">
        <h1>Status</h1>
        <p>24 Stunden sichtbar</p>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn accent" data-act="add-status" aria-label="Status hinzufügen">${ICON.plus}</button>
      </div>
    </header>
    <div class="list">
      ${ownRow}
      <div class="section-label">Neueste Updates</div>
      ${rows || `<div class="empty"><div class="empty-icon">${ICON.status}</div><h3>Keine Updates</h3><p>Hier erscheinen die Status deiner Kontakte.</p></div>`}
    </div>
  </section>`;
}

/* ------------------------------ Einstellungen ------------------------------ */
function settingsHTML() {
  const p = state.profile;
  const swatches = ['#7b5cff', '#ff7a59', '#22d3a6', '#f5b544', '#a78bfa', '#38bdf8', '#ec4899', '#34d399']
    .map((c) => `<button class="swatch ${p.color === c ? 'active' : ''}" style="--c:${c}" data-act="prof-color" data-color="${c}" aria-label="Profilfarbe"></button>`)
    .join('');
  const emojis = ['😎', '🙂', '😺', '🦊', '🐙', '🌙', '🚀', '🎧', '🍀']
    .map((e) => `<button class="emoji-opt ${p.emoji === e ? 'active' : ''}" data-act="prof-emoji" data-emoji="${e}">${e}</button>`)
    .join('');
  const themes = [['auto', 'System'], ['light', 'Hell'], ['dark', 'Dunkel']]
    .map(([k, l]) => `<button class="seg ${state.theme === k ? 'active' : ''}" data-act="theme" data-theme="${k}">${l}</button>`)
    .join('');
  const wps = [['standard', 'Standard'], ['aurora', 'Aurora'], ['dots', 'Punkte'], ['noir', 'Noir'], ['sonne', 'Sonne']]
    .map(([k, l]) => `<button class="wp wp-${k} ${state.wallpaper === k ? 'active' : ''}" data-act="wallpaper" data-wp="${k}"><span>${l}</span></button>`)
    .join('');

  return `<section class="screen">
    <header class="topbar">
      <button class="icon-btn" data-act="back" aria-label="Zurück">${ICON.back}</button>
      <div class="topbar-title">
        <h1>Einstellungen</h1>
        <p>Profil, Design & Daten</p>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn accent" data-act="save-settings" aria-label="Speichern">${ICON.check}</button>
      </div>
    </header>
    <div class="list">
      <div class="profile-card">
        ${avatarHTML(p.name, { size: 82, color: p.color, emoji: p.emoji, online: true })}
        <div class="profile-fields">
          <label>Name
            <input id="prof-name" value="${esc(p.name)}" maxlength="30" placeholder="Dein Name" />
          </label>
          <label>Status
            <input id="prof-about" value="${esc(p.about)}" maxlength="90" placeholder="Was machst du gerade?" />
          </label>
        </div>
      </div>

      <div class="section-label">Profil</div>
      <div class="card">
        <div class="updated-line">Emoji</div>
        <div class="emoji-opts">${emojis}</div>
        <div class="updated-line">Farbe</div>
        <div class="swatches">${swatches}</div>
      </div>

      <div class="section-label">Design</div>
      <div class="card flat">
        <div class="segmented">${themes}</div>
        <button class="switch-row" data-act="toggle-sound">
          <span class="row-main">
            <span class="row-title">Töne</span>
            <span class="row-sub">Kurzer Ton bei neuen Nachrichten</span>
          </span>
          <span class="switch ${state.sound ? 'on' : ''}"></span>
        </button>
      </div>

      <div class="section-label">Chat-Hintergrund</div>
      <div class="wp-grid">${wps}</div>

      <div class="section-label">Lizenz</div>
      <div class="card">
        <div class="ov-row" style="cursor:default">
          <span class="row-icon">${ICON.key}</span>
          <span class="row-main">
            <span class="row-title">${license.owner ? 'Inhaber-Lizenz' : 'Loki-Lizenz'}</span>
            <span class="row-sub">${esc(licenseDisplayKey())} · ${esc(licenseExpiryText())}</span>
          </span>
          <span class="pill accent">aktiv</span>
        </div>
        <div class="ov-row" style="cursor:default">
          <span class="row-icon">${ICON.copy}</span>
          <span class="row-main">
            <span class="row-title">Geräte-ID</span>
            <span class="row-sub">${formatDeviceId(deviceId)}</span>
          </span>
          <button class="mini-btn" data-act="copy-device-id" aria-label="Geräte-ID kopieren">${ICON.copy}</button>
        </div>
        ${license.owner ? `<button class="ov-row" data-act="license-generate">
          <span class="row-icon">${ICON.plus}</span>
          <span class="row-main">
            <span class="row-title">Lizenzschlüssel erzeugen</span>
            <span class="row-sub">Für die Geräte-ID eines Kunden</span>
          </span>
        </button>` : ''}
        <button class="ov-row danger" data-act="license-remove">
          <span class="row-icon">${ICON.logout}</span>
          <span class="row-main">
            <span class="row-title">Lizenz entfernen</span>
            <span class="row-sub">Messenger auf diesem Gerät sperren</span>
          </span>
        </button>
      </div>

      <div class="section-label">Daten</div>
      <div class="card">
        <button class="ov-row" data-act="export">
          <span class="row-icon">${ICON.download}</span>
          <span class="row-main">
            <span class="row-title">Daten exportieren</span>
            <span class="row-sub">Chats als JSON sichern</span>
          </span>
        </button>
        <button class="ov-row danger" data-act="reset">
          <span class="row-icon">${ICON.trash}</span>
          <span class="row-main">
            <span class="row-title">Alles zurücksetzen</span>
            <span class="row-sub">Löscht alle lokalen Daten</span>
          </span>
        </button>
      </div>

      <div class="brand-mark">
        <span class="logo">L</span>
        <div>
          <strong>Loki Messenger</strong>
          <span>Version 1.0 · lokal auf diesem Gerät</span>
        </div>
      </div>
      <p class="sheet-note">Alle Chats, Status und Anrufe bleiben in diesem Browser gespeichert. Nichts wird hochgeladen.</p>
    </div>
  </section>`;
}

/* ------------------------------ Render ------------------------------ */
function render() {
  const host = $('#screens');
  if (!host) return;

  if (!license) {
    host.innerHTML = licenseHTML();
    const lockedApp = $('#app');
    lockedApp.classList.add('locked');
    lockedApp.classList.remove('in-chat');
    $('#tabbar').innerHTML = '';
    bindLicenseScreen();
    return;
  }
  $('#app').classList.remove('locked');

  let screen = state.ui.screen;
  if (screen === 'chat' && !getChat(state.ui.activeChat)) {
    screen = 'chats';
    state.ui.screen = 'chats';
  }

  const activeEl = document.activeElement;
  const keepFocus = !!(activeEl && activeEl.id === 'msg-input');
  const liveMessages = $('#messages');
  const prevScroll = liveMessages ? liveMessages.scrollTop : 0;

  let html = '';
  if (screen === 'chats') html = chatsHTML();
  else if (screen === 'chat') html = chatHTML(getChat(state.ui.activeChat));
  else if (screen === 'contacts') html = contactsHTML();
  else if (screen === 'calls') html = callsHTML();
  else if (screen === 'status') html = statusHTML();
  else if (screen === 'settings') html = settingsHTML();
  else html = chatsHTML();

  host.innerHTML = html;
  $('#app').classList.toggle('in-chat', screen === 'chat');
  renderTabbar();
  afterRender();

  if (keepFocus) {
    const input = $('#msg-input');
    if (input) {
      input.focus();
      const len = input.value.length;
      try {
        input.setSelectionRange(len, len);
      } catch (err) {
        /* egal */
      }
    }
  }
  if (!stick) {
    const m = $('#messages');
    if (m) m.scrollTop = prevScroll;
  }
}

function renderTabbar() {
  const tabs = [
    { key: 'chats', label: 'Chats', icon: ICON.chat },
    { key: 'status', label: 'Status', icon: ICON.status },
    { key: 'calls', label: 'Anrufe', icon: ICON.phone },
    { key: 'contacts', label: 'Kontakte', icon: ICON.people },
  ];
  const unread = totalUnread();
  const activeKey = state.ui.screen === 'chat' ? 'chats' : state.ui.screen;
  $('#tabbar').innerHTML = tabs.map((t) => {
    const isActive = activeKey === t.key;
    const badge = t.key === 'chats' && unread > 0 ? `<span class="tab-badge">${unread > 99 ? '99+' : unread}</span>` : '';
    return `<button class="tab ${isActive ? 'active' : ''}" data-act="go" data-screen="${t.key}" aria-label="${t.label}" aria-current="${isActive ? 'page' : 'false'}">${t.icon}<span>${t.label}</span>${badge}</button>`;
  }).join('');
}

function afterRender() {
  const input = $('#msg-input');
  if (input) {
    input.value = state.ui.drafts[state.ui.activeChat] || '';
    autoGrow(input);
    updateSendBtn();
    input.addEventListener('input', onComposerInput);
    input.addEventListener('keydown', onComposerKey);
  }
  const messages = $('#messages');
  if (messages) {
    messages.addEventListener('scroll', () => {
      stick = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 90;
    });
    if (pendingFocus && input) input.focus();
    requestAnimationFrame(() => {
      if (stick) messages.scrollTop = messages.scrollHeight;
    });
  }
  pendingFocus = false;

  const search = $('#chat-search');
  if (search) {
    search.addEventListener('input', () => {
      state.ui.search = search.value;
      applyChatFilter();
    });
  }
  const csearch = $('#contact-search');
  if (csearch) {
    csearch.addEventListener('input', () => {
      const q = csearch.value.toLowerCase().trim();
      $$('#contact-list .contact-row').forEach((row) => {
        row.classList.toggle('is-hidden', !!q && !(row.dataset.search || '').includes(q));
      });
    });
  }
  const nameEl = $('#prof-name');
  if (nameEl) {
    nameEl.addEventListener('input', () => {
      state.profile.name = nameEl.value.trim() || 'Du';
    });
  }
  const aboutEl = $('#prof-about');
  if (aboutEl) {
    aboutEl.addEventListener('input', () => {
      state.profile.about = aboutEl.value;
    });
  }
  bindLongPress();
  applyChatFilter();
}

function applyChatFilter() {
  const q = (state.ui.search || '').toLowerCase().trim();
  $$('#chat-list .chat-item').forEach((item) => {
    const hay = item.dataset.search || '';
    item.classList.toggle('is-hidden', !!q && !hay.includes(q));
  });
}

/* ------------------------------ Overlays ------------------------------ */
function openOverlay(inner, opts = {}) {
  const host = $('#overlays');
  if (!host) return;
  host.innerHTML = `<div class="overlay ${opts.center ? 'center' : ''} ${opts.full ? 'full' : ''}">${inner}</div>`;
  host.classList.add('open');
  document.body.classList.add('locked');
}

function closeOverlay() {
  const host = $('#overlays');
  if (!host) return;
  host.classList.remove('open');
  host.innerHTML = '';
  document.body.classList.remove('locked');
  if (storyState) {
    clearTimeout(storyState.timer);
    storyState = null;
  }
  if (callState) {
    clearTimeout(callState.ringTimer);
    clearInterval(callState.timer);
    callState = null;
  }
}

/* ------------------------------ Neue Chats ------------------------------ */
function newChatHTML() {
  const rows = state.contacts.map((c) => {
    const selected = compose.selected.includes(c.id);
    return `<button class="ov-row ${selected ? 'selected' : ''}" data-act="toggle-contact" data-id="${c.id}">
      ${avatarHTML(c.name, { size: 44, color: c.color, online: c.online })}
      <span class="row-main">
        <span class="row-title">${esc(c.name)}</span>
        <span class="row-sub">${esc(c.about || '')}</span>
      </span>
      <span class="check">${ICON.check}</span>
    </button>`;
  }).join('');
  const groupField = compose.selected.length > 1
    ? `<div class="card flat" style="margin:10px 0 0">
        <div class="updated-line">Gruppenname</div>
        <input id="group-name" value="${esc(compose.name)}" maxlength="40" placeholder="z. B. Feierabend 🍻"
          style="width:100%;height:44px;padding:0 14px;border-radius:13px;background:var(--elev);border:1px solid var(--line);font-size:15px" />
      </div>`
    : '';

  return `<button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="modal">
      <h2>Neuer Chat</h2>
      <p class="sub">Wähle eine Person oder mehrere für eine Gruppe.</p>
      <div class="ov-list">${rows}</div>
      ${groupField}
      <div class="modal-actions">
        <button class="btn ghost" data-act="close-overlay">Abbrechen</button>
        <button class="btn primary" data-act="create-chat" ${compose.selected.length ? '' : 'disabled style="opacity:.45"'}>Chat starten</button>
      </div>
    </div>`;
}

function openNewChat() {
  compose = { selected: [], name: '' };
  openOverlay(newChatHTML(), { center: true });
}

function refreshNewChat() {
  const nameEl = $('#group-name');
  if (nameEl) compose.name = nameEl.value;
  openOverlay(newChatHTML(), { center: true });
}

function createChatFromCompose() {
  const ids = compose.selected.slice();
  if (!ids.length) {
    toast('Wähle mindestens eine Person.');
    return;
  }
  if (ids.length === 1) {
    const contactId = ids[0];
    const existing = state.chats.find((c) => !c.isGroup && c.contactId === contactId);
    if (existing) {
      closeOverlay();
      openChat(existing.id);
      return;
    }
    const chat = {
      id: uid('ch'),
      isGroup: false,
      contactId,
      name: '',
      emoji: '',
      color: '',
      messages: [{
        id: uid('m'), who: 'system', kind: 'system', text: 'Chat gestartet – sag Hallo! 👋',
        ts: Date.now(), status: 'read', reactions: [], media: null, duration: 0, reply: null,
      }],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    };
    state.chats.unshift(chat);
    closeOverlay();
    save();
    openChat(chat.id);
    return;
  }
  const fallbackName = ids.slice(0, 3).map((id) => contactName(id).split(' ')[0]).join(', ');
  const chat = {
    id: uid('g'),
    isGroup: true,
    contactId: null,
    memberIds: ids,
    name: compose.name.trim() || fallbackName,
    emoji: '👥',
    color: '',
    messages: [{
      id: uid('m'), who: 'system', kind: 'system',
      text: `${state.profile.name} hat die Gruppe erstellt 🎉`,
      ts: Date.now(), status: 'read', reactions: [], media: null, duration: 0, reply: null,
    }],
    pinned: false,
    muted: false,
    archived: false,
    unread: 0,
    wallpaper: '',
  };
  state.chats.unshift(chat);
  closeOverlay();
  save();
  openChat(chat.id);
}

function addContactHTML() {
  return `<button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="modal">
      <h2>Kontakt hinzufügen</h2>
      <p class="sub">Neue Person für deine Chats.</p>
      <div class="card flat" style="margin-top:12px">
        <div class="updated-line">Name</div>
        <input id="new-contact-name" maxlength="30" placeholder="Vor- und Nachname"
          style="width:100%;height:44px;padding:0 14px;border-radius:13px;background:var(--elev);border:1px solid var(--line);font-size:15px" />
        <div class="updated-line" style="margin-top:10px">Status</div>
        <input id="new-contact-about" maxlength="60" placeholder="z. B. Kaffee & Kuchen"
          style="width:100%;height:44px;padding:0 14px;border-radius:13px;background:var(--elev);border:1px solid var(--line);font-size:15px" />
      </div>
      <div class="modal-actions">
        <button class="btn ghost" data-act="close-overlay">Abbrechen</button>
        <button class="btn primary" data-act="create-contact">Anlegen</button>
      </div>
    </div>`;
}

/* ------------------------------ Chat-Info ------------------------------ */
function openChatInfo() {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const title = chatTitle(chat);
  const contact = chat.isGroup ? null : contactById(chat.contactId);
  const emoji = chat.isGroup ? chat.emoji : '';
  const color = chat.isGroup ? chat.color : (contact ? contact.color : '');
  const subtitle = chat.isGroup
    ? `${chat.memberIds.length + 1} Mitglieder`
    : (contact && contact.about) || '';

  const members = chat.isGroup
    ? `
      <div class="ov-row" style="cursor:default">
        <span class="row-icon" style="overflow:hidden">${avatarHTML(state.profile.name, { size: 38, color: state.profile.color, emoji: state.profile.emoji })}</span>
        <span class="row-main"><span class="row-title">${esc(state.profile.name)} (Du)</span><span class="row-sub">Ersteller</span></span>
      </div>` +
      chat.memberIds.map((id) => {
        const c = contactById(id);
        if (!c) return '';
        return `<div class="ov-row" style="cursor:default">
          <span class="row-icon" style="overflow:hidden">${avatarHTML(c.name, { size: 38, color: c.color })}</span>
          <span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="row-sub">${esc(c.about || '')}</span></span>
        </div>`;
      }).join('')
    : '';

  const wps = [['standard', 'Standard'], ['aurora', 'Aurora'], ['dots', 'Punkte'], ['noir', 'Noir'], ['sonne', 'Sonne']]
    .map(([k, l]) => {
      const active = (chat.wallpaper || 'standard') === k;
      return `<button class="wp wp-${k} ${active ? 'active' : ''}" data-act="chat-wallpaper" data-wp="${k}"><span>${l}</span></button>`;
    }).join('');

  openOverlay(`
    <button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="sheet">
      <div class="grabber"></div>
      <div class="info-hero">
        ${avatarHTML(title, { size: 84, emoji, color, online: !!(contact && contact.online) })}
        <h2>${esc(title)}</h2>
        <p>${esc(subtitle)}</p>
        ${chat.isGroup ? '' : `<button class="pill accent" data-act="call" style="margin-top:4px">${ICON.phone} Anrufen</button>`}
      </div>
      ${members ? `<div class="section-label">Mitglieder</div><div class="ov-list">${members}</div>` : ''}
      <div class="section-label">Chat-Hintergrund</div>
      <div class="wp-grid">${wps}</div>
      <div class="section-label">Chat</div>
      <div class="ov-list">
        <button class="ov-row" data-act="toggle-mute">
          <span class="row-icon">${ICON.bellOff}</span>
          <span class="row-main"><span class="row-title">${chat.muted ? 'Stummschaltung aus' : 'Stummschalten'}</span><span class="row-sub">${chat.muted ? 'Benachrichtigungen wieder an' : 'Keine Töne und Hinweise'}</span></span>
          <span class="switch ${chat.muted ? 'on' : ''}"></span>
        </button>
        <button class="ov-row" data-act="toggle-archive">
          <span class="row-icon">${ICON.archive}</span>
          <span class="row-main"><span class="row-title">${chat.archived ? 'Aus Archiv holen' : 'Archivieren'}</span><span class="row-sub">Aus der Chatliste ausblenden</span></span>
        </button>
        <button class="ov-row" data-act="clear-chat">
          <span class="row-icon">${ICON.trash}</span>
          <span class="row-main"><span class="row-title">Chat leeren</span><span class="row-sub">Alle Nachrichten entfernen</span></span>
        </button>
        <button class="ov-row danger" data-act="delete-chat">
          <span class="row-icon">${ICON.x}</span>
          <span class="row-main"><span class="row-title">Chat löschen</span><span class="row-sub">Endgültig entfernen</span></span>
        </button>
      </div>
    </div>`);
}

/* ------------------------------ Kontakt-Sheet ------------------------------ */
function openContactSheet(id) {
  const c = contactById(id);
  if (!c) return;
  openOverlay(`
    <button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="sheet">
      <div class="grabber"></div>
      <div class="info-hero">
        ${avatarHTML(c.name, { size: 84, color: c.color, online: c.online })}
        <h2>${esc(c.name)}</h2>
        <p>${esc(c.about || '')}</p>
        <span class="pill ${c.online ? 'accent' : ''}">${c.online ? 'online' : 'zuletzt ' + fmtAgo(c.lastSeen || Date.now())}</span>
      </div>
      <div class="ov-list">
        <button class="ov-row" data-act="contact-message" data-id="${c.id}">
          <span class="row-icon">${ICON.chat}</span>
          <span class="row-main"><span class="row-title">Nachricht senden</span></span>
        </button>
        <button class="ov-row" data-act="contact-call" data-id="${c.id}">
          <span class="row-icon">${ICON.phone}</span>
          <span class="row-main"><span class="row-title">Anrufen</span></span>
        </button>
        <button class="ov-row" data-act="contact-video" data-id="${c.id}">
          <span class="row-icon">${ICON.video}</span>
          <span class="row-main"><span class="row-title">Videoanruf</span></span>
        </button>
      </div>
    </div>`);
}

/* ------------------------------ Nachrichten-Aktionen ------------------------------ */
function openMessageActions(msgId) {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const msg = chat.messages.find((m) => m.id === msgId);
  if (!msg || msg.deleted || msg.kind === 'system') return;
  actionMsgId = msgId;
  const reactions = ['❤️', '😂', '👍', '🔥', '😮', '😢'];
  openOverlay(`
    <button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="sheet">
      <div class="grabber"></div>
      <div class="react-row">
        ${reactions.map((r) => `<button data-act="react" data-emoji="${r}" aria-label="Reaktion ${r}">${r}</button>`).join('')}
      </div>
      <div class="ov-list">
        <button class="ov-row" data-act="reply-to" data-mid="${msg.id}">
          <span class="row-icon">${ICON.chat}</span>
          <span class="row-main"><span class="row-title">Antworten</span></span>
        </button>
        ${msg.kind === 'text' && msg.text ? `<button class="ov-row" data-act="copy-msg" data-mid="${msg.id}">
          <span class="row-icon">${ICON.edit}</span>
          <span class="row-main"><span class="row-title">Kopieren</span></span>
        </button>` : ''}
        <button class="ov-row danger" data-act="delete-msg" data-mid="${msg.id}">
          <span class="row-icon">${ICON.trash}</span>
          <span class="row-main"><span class="row-title">Für mich löschen</span></span>
        </button>
      </div>
    </div>`);
}

/* ------------------------------ Emojis ------------------------------ */
const EMOJIS = [
  '😀', '😄', '😊', '😎', '🥳', '😍', '🤩', '😜', '😂', '🤣', '🥲', '😅',
  '😇', '🙃', '😴', '🤔', '🤫', '🫡', '😬', '🙄', '😭', '😤', '🤯', '🥺',
  '😱', '🤗', '🤝', '👍', '👎', '👏', '🙌', '🙏', '💪', '🔥', '💜', '💚',
  '💙', '🧡', '❤️', '💯', '✨', '🎉', '🎁', '🚀', '⚡', '🌙', '☀️', '🌈',
  '🍀', '☕', '🍕', '🍻', '🏔️', '🏖️', '🎧', '📷', '🎬', '⚽', '🏋️', '🐶',
  '🐱', '🦊', '🌮', '🍰', '🧠', '✅', '❌',
];

function openEmojiSheet() {
  openOverlay(`
    <button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="sheet">
      <div class="grabber"></div>
      <div class="sheet-title"><h2>Emojis</h2></div>
      <div class="emoji-grid">
        ${EMOJIS.map((e) => `<button data-act="insert-emoji" data-emoji="${e}">${e}</button>`).join('')}
      </div>
    </div>`);
}

/* ------------------------------ Status posten ------------------------------ */
function addStatusHTML() {
  const colors = ['#7b5cff', '#ff7a59', '#22d3a6', '#f5b544', '#a78bfa', '#ec4899', '#0ea5e9'];
  return `<button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="modal">
      <h2>Status posten</h2>
      <p class="sub">24 Stunden für deine Kontakte sichtbar.</p>
      <div class="card flat" style="margin-top:12px">
        <textarea id="status-text" rows="3" maxlength="140" placeholder="Was machst du gerade?"
          style="width:100%;padding:11px 13px;border-radius:13px;background:var(--elev);border:1px solid var(--line);font-size:15px;resize:none"></textarea>
        <div class="updated-line" style="margin-top:10px">Hintergrund</div>
        <div class="swatches">
          ${colors.map((c, i) => `<button class="swatch ${i === 0 ? 'active' : ''}" style="--c:${c}" data-act="status-bg" data-color="${c}" aria-label="Hintergrund"></button>`).join('')}
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn ghost" data-act="close-overlay">Abbrechen</button>
        <button class="btn primary" data-act="post-status">Posten</button>
      </div>
    </div>`;
}

let statusDraft = { text: '', bg: '#7b5cff' };

function openAddStatus() {
  statusDraft = { text: '', bg: '#7b5cff' };
  openOverlay(addStatusHTML(), { center: true });
}

function postStatus() {
  const textEl = $('#status-text');
  const text = textEl ? textEl.value.trim() : '';
  if (!text) {
    toast('Schreib einen kurzen Text für deinen Status.');
    return;
  }
  let entry = state.statuses.find((s) => s.ownerId === 'me');
  if (!entry) {
    entry = { ownerId: 'me', viewed: true, items: [] };
    state.statuses.push(entry);
  }
  entry.items.unshift({ id: uid('s'), text, bg: statusDraft.bg, ts: Date.now() });
  closeOverlay();
  save();
  toast('Status gepostet ✨');
  render();
}

/* ------------------------------ Story-Viewer ------------------------------ */
function openStory(ownerId, index = 0) {
  const entry = state.statuses.find((s) => s.ownerId === ownerId);
  if (!entry || !entry.items.length) return;
  if (index >= entry.items.length) {
    closeStory();
    return;
  }
  const owner = ownerId === 'me'
    ? { name: 'Dein Status', color: state.profile.color, emoji: state.profile.emoji }
    : (contactById(ownerId) || { name: 'Status', color: '#7b5cff', emoji: '' });
  if (storyState) clearTimeout(storyState.timer);
  storyState = { ownerId, index, owner, entry };
  entry.viewed = true;
  save();
  openOverlay(storyHTML(entry, entry.items[index], owner, index), { full: true });
  storyState.timer = setTimeout(() => {
    if (!storyState) return;
    openStory(storyState.ownerId, storyState.index + 1);
  }, 5600);
}

function storyHTML(entry, item, owner, index) {
  const bars = entry.items.map((it, i) =>
    `<i class="${i < index ? 'done' : ''} ${i === index ? 'active' : ''}" style="animation-delay:0s"></i>`
  ).join('');
  const total = entry.items.length;
  return `<div class="overlay story" style="position:absolute;inset:0;display:block">
    <div class="story-bg" style="background:linear-gradient(160deg, ${item.bg || '#7b5cff'}, #05070c)"></div>
    <div class="story-top">
      <div class="bars">${bars}</div>
      <div class="story-head">
        ${avatarHTML(owner.name, { size: 34, color: owner.color, emoji: owner.emoji || '' })}
        <div class="story-who">
          <strong>${esc(owner.name)}</strong>
          <time>${fmtAgo(item.ts)}${total > 1 ? ` · ${index + 1}/${total}` : ''}</time>
        </div>
        <button class="icon-btn light" data-act="close-overlay" aria-label="Schließen">${ICON.x}</button>
      </div>
    </div>
    <div class="story-body"><p>${esc(item.text)}</p></div>
    <div class="story-nav">
      <button data-act="story-prev" aria-label="Zurück"></button>
      <button data-act="story-next" aria-label="Weiter"></button>
    </div>
  </div>`;
}

function closeStory() {
  if (storyState) clearTimeout(storyState.timer);
  storyState = null;
  closeOverlay();
  render();
}

/* ------------------------------ Anrufe ------------------------------ */
function callHTML() {
  if (!callState) return '';
  const status = callState.connected
    ? `<span id="call-timer">0:00</span>`
    : (callState.video ? 'Videoanruf …' : 'Anruf …');
  return `<div class="overlay full" style="position:absolute;inset:0;display:block">
    <div class="call-screen" style="position:absolute;inset:0">
      <div class="call-top">
        <div class="call-avatar">
          ${avatarHTML(callState.name, { size: 120, color: callState.color, online: true })}
        </div>
        <div class="call-name">${esc(callState.name)}</div>
        <div class="call-status">${status}</div>
      </div>
      <div class="call-controls">
        <div class="call-col">
          <button class="call-btn ${callState.muted ? 'active' : ''}" data-act="call-mute" aria-label="Stummschalten">${ICON.mic}</button>
          <span class="call-btn-label">Stumm</span>
        </div>
        <div class="call-col">
          <button class="call-btn ${callState.speaker ? 'active' : ''}" data-act="call-speaker" aria-label="Lautsprecher">${ICON.volume}</button>
          <span class="call-btn-label">Laut</span>
        </div>
        <div class="call-col">
          <button class="call-btn ${callState.videoOn ? 'active' : ''}" data-act="call-video-toggle" aria-label="Video">${ICON.video}</button>
          <span class="call-btn-label">Video</span>
        </div>
        <div class="call-col">
          <button class="call-btn hangup" data-act="end-call" aria-label="Auflegen">${ICON.phone}</button>
          <span class="call-btn-label">Auflegen</span>
        </div>
      </div>
    </div>
  </div>`;
}

function refreshCall() {
  const host = $('#overlays');
  if (!host) return;
  host.innerHTML = `<div class="overlay full">${callHTML()}</div>`;
}

function startCall(target, video = false) {
  const isChat = target && Array.isArray(target.messages);
  const chat = isChat ? target : null;
  let contactId = null;
  if (chat) {
    contactId = chat.isGroup ? (chat.memberIds[0] || null) : chat.contactId;
  } else if (target && target.id && target.name) {
    contactId = target.id;
  }
  const contact = contactById(contactId);
  if (!contact) {
    toast('Kein Kontakt für den Anruf gefunden.');
    return;
  }
  if (callState) endCall(true);
  callState = {
    contactId: contact.id,
    name: contact.name,
    color: contact.color,
    video,
    startedAt: Date.now(),
    connected: false,
    connectedAt: 0,
    muted: false,
    speaker: true,
    videoOn: video,
    chatId: chat ? chat.id : null,
    timer: null,
    ringTimer: null,
  };
  openOverlay(callHTML(), { full: true });
  callState.ringTimer = setTimeout(() => {
    if (!callState) return;
    callState.connected = true;
    callState.connectedAt = Date.now();
    refreshCall();
    callState.timer = setInterval(() => {
      const el = $('#call-timer');
      if (el && callState && callState.connectedAt) {
        el.textContent = fmtDur((Date.now() - callState.connectedAt) / 1000);
      }
    }, 1000);
  }, 2600);
}

function endCall(silent = false) {
  if (!callState) return;
  clearTimeout(callState.ringTimer);
  clearInterval(callState.timer);
  const cs = callState;
  callState = null;
  if (cs.connected || cs.connectedAt) {
    state.calls.unshift({
      id: uid('call'),
      contactId: cs.contactId,
      type: 'out',
      video: cs.video,
      ts: Date.now(),
      dur: Math.max(1, Math.round((Date.now() - (cs.connectedAt || cs.startedAt)) / 1000)),
    });
    save();
  }
  closeOverlay();
  if (!silent) {
    render();
    toast(`Anruf mit ${cs.name} beendet`);
  }
}

/* ------------------------------ Long-Press ------------------------------ */
function bindLongPress() {
  $$('#messages .msg[data-mid]').forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const mid = el.dataset.mid;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        pressTimer = null;
        openMessageActions(mid);
      }, 480);
    });
    const cancel = () => {
      clearTimeout(pressTimer);
      pressTimer = null;
    };
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointermove', cancel);
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openMessageActions(el.dataset.mid);
    });
  });
}

/* ------------------------------ Composer ------------------------------ */
function autoGrow(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
}

function updateSendBtn() {
  const btn = $('#send-btn');
  const input = $('#msg-input');
  if (!btn || !input) return;
  const has = input.value.trim().length > 0;
  btn.dataset.act = has ? 'send' : 'start-rec';
  btn.classList.toggle('is-mic', !has);
  btn.innerHTML = has ? ICON.send : ICON.mic;
  btn.setAttribute('aria-label', has ? 'Senden' : 'Sprachnachricht aufnehmen');
}

function onComposerInput(e) {
  const input = e.target;
  if (!input) return;
  state.ui.drafts[state.ui.activeChat] = input.value;
  autoGrow(input);
  updateSendBtn();
}

function onComposerKey(e) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    submitMessage();
  }
}

function submitMessage() {
  const input = $('#msg-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  state.ui.drafts[state.ui.activeChat] = '';
  pendingFocus = true;
  sendMessage({ kind: 'text', text });
}

/* ------------------------------ Senden ------------------------------ */
const REPLIES = [
  'Alles klar 👍',
  'Klingt gut!',
  'Bin dabei.',
  'Sag Bescheid, wenn du losgehst.',
  '😂',
  'Ja, wann passt dir?',
  'Ich melde mich später – sitze noch im Meeting.',
  'Super, danke dir!',
  'Hast du kurz Zeit für einen Anruf?',
  'Bin gleich da 🚀',
  'Genau, so machen wir’s.',
  'Kaffee? Immer. ☕',
  'Schick mir später ein Foto 📷',
  'Das klingt nach einem Plan.',
  'Ich hab’s mir fast gedacht 😄',
  'Bis später!',
];
const QUESTION_REPLIES = [
  'Ja, klar!',
  'Ich glaube schon 🤔',
  'Sag du zuerst 😄',
  'Hmm, lass mich kurz überlegen …',
  'Auf jeden Fall!',
  'Nee, leider nicht.',
  'Wann passt es dir?',
  'Sehr gerne!',
];

function pickAuthor(chat) {
  if (!chat.isGroup) return chat.contactId;
  if (!chat.memberIds.length) return 'me';
  return chat.memberIds[Math.floor(Math.random() * chat.memberIds.length)];
}

function pickReply(source) {
  const pool = source && source.includes('?') ? QUESTION_REPLIES : REPLIES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function sendMessage(payload, chatId) {
  const chat = getChat(chatId || state.ui.activeChat);
  if (!chat) return;
  const text = (payload.text || '').trim();
  if (!text && !payload.media) return;
  const reply = state.ui.replyTo && state.ui.replyTo.chatId === chat.id ? state.ui.replyTo : null;
  const msg = {
    id: uid('m'),
    who: 'me',
    kind: payload.kind || 'text',
    text,
    media: payload.media || null,
    duration: payload.duration || 0,
    ts: Date.now(),
    status: 'sent',
    reactions: [],
    reply: reply ? { who: reply.who, text: reply.text || 'Anhang' } : null,
  };
  chat.messages.push(msg);
  chat.unread = 0;
  state.ui.replyTo = null;
  stick = true;
  pendingFocus = true;
  save();
  render();
  scrollToBottom();

  setTimeout(() => {
    const fresh = getChat(chat.id);
    if (!fresh) return;
    const m = fresh.messages.find((x) => x.id === msg.id);
    if (m) m.status = 'delivered';
    if (state.ui.screen === 'chat' && state.ui.activeChat === fresh.id) render();
    save();
  }, 850);

  scheduleReply(chat.id, msg);
}

function scheduleReply(chatId, sourceMsg) {
  const delay = 1500 + Math.random() * 2200;
  setTimeout(() => {
    const chat = getChat(chatId);
    if (!chat) return;
    chat.typing = true;
    if (state.ui.screen === 'chat' && state.ui.activeChat === chatId) render();
    setTimeout(() => {
      const live = getChat(chatId);
      if (!live) return;
      live.typing = false;
      const author = pickAuthor(live);
      const text = pickReply(sourceMsg.text || '');
      live.messages.push({
        id: uid('m'),
        who: author,
        kind: 'text',
        text,
        ts: Date.now(),
        status: 'read',
        reactions: [],
        media: null,
        duration: 0,
        reply: null,
      });
      const isActive = state.ui.screen === 'chat' && state.ui.activeChat === live.id;
      if (!isActive) {
        if (!live.muted) {
          live.unread = (live.unread || 0) + 1;
          ping();
          toast(`${contactName(author)}: ${text}`);
        }
      } else {
        live.messages.forEach((m) => {
          if (m.who === 'me') m.status = 'read';
        });
        stick = true;
      }
      save();
      render();
      if (isActive) scrollToBottom();
    }, 1200 + Math.random() * 1000);
  }, delay);
}

function scrollToBottom() {
  const messages = $('#messages');
  if (!messages) return;
  requestAnimationFrame(() => {
    messages.scrollTop = messages.scrollHeight;
  });
}

/* ------------------------------ Aktionen ------------------------------ */
function go(screen) {
  state.ui.screen = screen;
  if (screen !== 'chat') state.ui.replyTo = null;
  closeOverlay();
  stick = true;
  save();
  render();
}

function openChat(id) {
  const chat = getChat(id);
  if (!chat) return;
  state.ui.activeChat = id;
  state.ui.screen = 'chat';
  state.ui.replyTo = null;
  chat.unread = 0;
  chat.messages.forEach((m) => {
    if (m.who !== 'me') m.status = 'read';
  });
  stick = true;
  closeOverlay();
  save();
  render();
  pendingFocus = false;
  scrollToBottom();
}

function openDmWithContact(contactId) {
  let chat = state.chats.find((c) => !c.isGroup && c.contactId === contactId);
  if (!chat) {
    chat = {
      id: uid('ch'),
      isGroup: false,
      contactId,
      name: '',
      emoji: '',
      color: '',
      messages: [],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      wallpaper: '',
    };
    state.chats.unshift(chat);
  }
  openChat(chat.id);
}

function reactToMessage(emoji) {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const target = chat.messages.find((m) => m.id === actionMsgId);
  if (!target) {
    closeOverlay();
    return;
  }
  target.reactions = target.reactions || [];
  const idx = target.reactions.indexOf(emoji);
  if (idx >= 0) target.reactions.splice(idx, 1);
  else target.reactions.push(emoji);
  closeOverlay();
  save();
  render();
}

function replyToMessage(mid) {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const msg = chat.messages.find((m) => m.id === mid);
  if (!msg) return;
  const text = msg.text || (msg.kind === 'image' ? 'Foto' : msg.kind === 'voice' ? 'Sprachnachricht' : 'Anhang');
  state.ui.replyTo = { chatId: chat.id, who: msg.who, text };
  closeOverlay();
  render();
  pendingFocus = true;
  const input = $('#msg-input');
  if (input) input.focus();
}

function copyMessage(mid) {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const msg = chat.messages.find((m) => m.id === mid);
  if (!msg) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(msg.text || '').then(
      () => toast('Kopiert'),
      () => toast('Kopieren nicht möglich')
    );
  } else {
    toast('Kopieren nicht möglich');
  }
  closeOverlay();
}

function deleteMessage(mid) {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const msg = chat.messages.find((m) => m.id === mid);
  if (!msg) return;
  msg.deleted = true;
  msg.text = '';
  msg.media = null;
  closeOverlay();
  save();
  render();
}

function insertEmoji(emoji) {
  const input = $('#msg-input');
  if (!input) {
    closeOverlay();
    return;
  }
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
  const pos = start + emoji.length;
  state.ui.drafts[state.ui.activeChat] = input.value;
  autoGrow(input);
  updateSendBtn();
  closeOverlay();
  input.focus();
  try {
    input.setSelectionRange(pos, pos);
  } catch (err) {
    /* egal */
  }
}

/* ------------------------------ Bilder ------------------------------ */
function compressImage(file, maxDim, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || maxDim) * scale));
        const h = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bild konnte nicht gelesen werden'));
    };
    img.src = url;
  });
}

async function handleFiles(fileList) {
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/')).slice(0, 4);
  if (!files.length) return;
  for (const file of files) {
    try {
      const data = await compressImage(file, 1100, 0.72);
      sendMessage({ kind: 'image', text: '', media: data }, chat.id);
    } catch (err) {
      toast('Bild konnte nicht verarbeitet werden.');
    }
  }
}

function openLightbox(src) {
  openOverlay(`<div class="lightbox" style="position:absolute;inset:0">
      <button class="close" data-act="close-overlay" aria-label="Schließen">${ICON.x}</button>
      <img src="${src}" alt="Foto" />
    </div>`, { full: true });
}

/* ------------------------------ Sprachnachricht ------------------------------ */
async function startRecording() {
  if (rec.active) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
    toast('Sprachnachrichten werden in diesem Browser nicht unterstützt.');
    return;
  }
  const chat = getChat(state.ui.activeChat);
  if (!chat) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec = {
      active: true,
      recorder,
      chunks: [],
      start: Date.now(),
      stream,
      cancelled: false,
      timer: null,
      chatId: chat.id,
    };
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) rec.chunks.push(event.data);
    };
    recorder.onstop = () => finishRecording();
    recorder.start();
    render();
    rec.timer = setInterval(() => {
      const el = $('#rec-time');
      if (el && rec.active) el.textContent = fmtDur((Date.now() - rec.start) / 1000);
    }, 500);
  } catch (err) {
    toast('Kein Zugriff auf das Mikrofon.');
  }
}

function finishRecording() {
  clearInterval(rec.timer);
  const stream = rec.stream;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  const chunks = rec.chunks.slice();
  const cancelled = rec.cancelled;
  const chatId = rec.chatId;
  const duration = Math.max(1, Math.round((Date.now() - rec.start) / 1000));
  rec = { active: false, recorder: null, chunks: [], start: 0, stream: null, cancelled: false, timer: null, chatId: null };
  if (cancelled || !chunks.length) {
    render();
    return;
  }
  const type = chunks[0] && chunks[0].type ? chunks[0].type : 'audio/webm';
  const blob = new Blob(chunks, { type });
  const reader = new FileReader();
  reader.onload = () => {
    sendMessage({ kind: 'voice', text: '', media: String(reader.result), duration }, chatId);
  };
  reader.onerror = () => {
    toast('Aufnahme konnte nicht gespeichert werden.');
    render();
  };
  reader.readAsDataURL(blob);
}

function stopRecording() {
  if (!rec.active || !rec.recorder) return;
  if ((Date.now() - rec.start) < 700) {
    rec.cancelled = true;
    rec.recorder.stop();
    toast('Zu kurz – halt die Taste länger gedrückt.');
    return;
  }
  rec.recorder.stop();
}

function cancelRecording() {
  if (!rec.active || !rec.recorder) return;
  rec.cancelled = true;
  rec.recorder.stop();
}

/* ------------------------------ Export & Reset ------------------------------ */
function exportData() {
  try {
    const data = JSON.stringify({
      app: 'Loki Messenger',
      exportedAt: new Date().toISOString(),
      chats: state.chats,
      contacts: state.contacts,
      calls: state.calls,
      statuses: state.statuses,
    }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'loki-messenger-export.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 2500);
    toast('Export gestartet');
  } catch (err) {
    toast('Export nicht möglich');
  }
}

function resetData() {
  openOverlay(`<button class="scrim" data-act="close-overlay" aria-label="Schließen"></button>
    <div class="modal">
      <h2>Alles zurücksetzen?</h2>
      <p class="sub">Alle Chats, Status, Anrufe und Kontakte werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.</p>
      <div class="modal-actions">
        <button class="btn ghost" data-act="close-overlay">Abbrechen</button>
        <button class="btn danger" data-act="confirm-reset">Ja, löschen</button>
      </div>
    </div>`, { center: true });
}

function confirmReset() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch (err) {
    /* egal */
  }
  location.reload();
}

/* ------------------------------ Events ------------------------------ */
let actionMsgId = null;

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id || '';

  switch (act) {
    case 'go':
      go(el.dataset.screen);
      break;
    case 'open-chat':
      openChat(id);
      break;
    case 'back':
      go('chats');
      break;
    case 'settings':
      go('settings');
      break;
    case 'save-settings':
      save();
      toast('Gespeichert');
      go('chats');
      break;
    case 'new-chat':
      openNewChat();
      break;
    case 'close-overlay':
      closeOverlay();
      break;
    case 'focus-search': {
      const input = $('#chat-search');
      if (input) input.focus();
      break;
    }
    case 'focus-contact-search': {
      const input = $('#contact-search');
      if (input) input.focus();
      break;
    }
    case 'clear-search': {
      state.ui.search = '';
      render();
      break;
    }
    case 'filter':
      state.ui.filter = el.dataset.filter;
      render();
      break;
    case 'chat-info':
      openChatInfo();
      break;
    case 'toggle-mute': {
      const chat = getChat(state.ui.activeChat);
      if (chat) {
        chat.muted = !chat.muted;
        save();
      }
      openChatInfo();
      render();
      break;
    }
    case 'toggle-archive': {
      const chat = getChat(state.ui.activeChat);
      if (chat) {
        chat.archived = !chat.archived;
        chat.pinned = false;
        save();
      }
      closeOverlay();
      state.ui.screen = 'chats';
      state.ui.activeChat = null;
      render();
      break;
    }
    case 'clear-chat': {
      const chat = getChat(state.ui.activeChat);
      if (chat) {
        chat.messages = [{
          id: uid('m'), who: 'system', kind: 'system', text: 'Chat geleert',
          ts: Date.now(), status: 'read', reactions: [], media: null, duration: 0, reply: null,
        }];
        save();
      }
      closeOverlay();
      render();
      toast('Chat geleert');
      break;
    }
    case 'delete-chat': {
      const chatId = state.ui.activeChat;
      state.chats = state.chats.filter((c) => c.id !== chatId);
      state.ui.screen = 'chats';
      state.ui.activeChat = null;
      closeOverlay();
      save();
      render();
      toast('Chat gelöscht');
      break;
    }
    case 'chat-wallpaper': {
      const chat = getChat(state.ui.activeChat);
      if (chat) {
        chat.wallpaper = el.dataset.wp;
        save();
      }
      openChatInfo();
      render();
      break;
    }
    case 'call':
      startCall(getChat(state.ui.activeChat), false);
      break;
    case 'video':
      startCall(getChat(state.ui.activeChat), true);
      break;
    case 'call-back': {
      openDmWithContact(id);
      break;
    }
    case 'new-call':
      go('contacts');
      toast('Wähle einen Kontakt für den Anruf.');
      break;
    case 'contact':
      openContactSheet(id);
      break;
    case 'contact-message':
      closeOverlay();
      openDmWithContact(id);
      break;
    case 'contact-call':
      closeOverlay();
      startCall(contactById(id), false);
      break;
    case 'contact-video':
      closeOverlay();
      startCall(contactById(id), true);
      break;
    case 'add-contact':
      openOverlay(addContactHTML(), { center: true });
      break;
    case 'create-contact': {
      const nameEl = $('#new-contact-name');
      const aboutEl = $('#new-contact-about');
      const name = nameEl ? nameEl.value.trim() : '';
      if (!name) {
        toast('Bitte einen Namen eingeben.');
        break;
      }
      state.contacts.push({
        id: uid('c'),
        name,
        color: '',
        about: aboutEl ? aboutEl.value.trim() : '',
        online: false,
        lastSeen: Date.now() - HOUR,
      });
      closeOverlay();
      save();
      render();
      toast(`${name} hinzugefügt`);
      break;
    }
    case 'attach': {
      const file = $('#file-input');
      if (file) file.click();
      break;
    }
    case 'emoji':
      openEmojiSheet();
      break;
    case 'insert-emoji':
      insertEmoji(el.dataset.emoji);
      break;
    case 'send':
      submitMessage();
      break;
    case 'start-rec':
      startRecording();
      break;
    case 'stop-rec':
      stopRecording();
      break;
    case 'cancel-rec':
      cancelRecording();
      break;
    case 'cancel-reply':
      state.ui.replyTo = null;
      render();
      break;
    case 'react':
      reactToMessage(el.dataset.emoji);
      break;
    case 'reply-to':
      replyToMessage(el.dataset.mid);
      break;
    case 'copy-msg':
      copyMessage(el.dataset.mid);
      break;
    case 'delete-msg':
      deleteMessage(el.dataset.mid);
      break;
    case 'open-image': {
      if ($('#overlays').classList.contains('open')) break;
      const img = el.closest('.bubble') ? el.closest('.bubble').querySelector('img') : el;
      if (img && img.src) openLightbox(img.src);
      break;
    }
    case 'add-status':
      openAddStatus();
      break;
    case 'status-bg':
      statusDraft.bg = el.dataset.color;
      $$('.swatch', el.closest('.modal') || document).forEach((s) => s.classList.remove('active'));
      el.classList.add('active');
      break;
    case 'post-status':
      postStatus();
      break;
    case 'open-status':
      openStory(el.dataset.owner, 0);
      break;
    case 'story-next':
      if (storyState) openStory(storyState.ownerId, storyState.index + 1);
      break;
    case 'story-prev':
      if (storyState) openStory(storyState.ownerId, Math.max(0, storyState.index - 1));
      break;
    case 'theme':
      state.theme = el.dataset.theme;
      applyTheme();
      save();
      render();
      break;
    case 'wallpaper':
      state.wallpaper = el.dataset.wp;
      save();
      render();
      break;
    case 'prof-color':
      state.profile.color = el.dataset.color;
      save();
      render();
      break;
    case 'prof-emoji':
      state.profile.emoji = el.dataset.emoji;
      save();
      render();
      break;
    case 'toggle-sound':
      state.sound = !state.sound;
      save();
      render();
      break;
    case 'toggle-contact': {
      const contactId = el.dataset.id;
      const nameEl = $('#group-name');
      if (nameEl) compose.name = nameEl.value;
      if (compose.selected.includes(contactId)) {
        compose.selected = compose.selected.filter((x) => x !== contactId);
      } else {
        compose.selected = compose.selected.concat(contactId);
      }
      refreshNewChat();
      break;
    }
    case 'create-chat':
      createChatFromCompose();
      break;
    case 'call-mute':
      if (callState) {
        callState.muted = !callState.muted;
        refreshCall();
      }
      break;
    case 'call-speaker':
      if (callState) {
        callState.speaker = !callState.speaker;
        refreshCall();
      }
      break;
    case 'call-video-toggle':
      if (callState) {
        callState.videoOn = !callState.videoOn;
        refreshCall();
      }
      break;
    case 'end-call':
      endCall();
      break;
    case 'activate-license':
      submitLicenseForm();
      break;
    case 'license-generate':
      openKeyGenerator();
      break;
    case 'copy-device-id':
      copyDeviceId();
      break;
    case 'generate-key':
      requestGeneratedKey();
      break;
    case 'copy-generated-key':
      copyGeneratedKey();
      break;
    case 'license-remove':
      openLicenseRemove();
      break;
    case 'confirm-license-remove':
      license = null;
      saveLicense();
      closeOverlay();
      render();
      toast('Lizenz entfernt');
      break;
    case 'export':
      exportData();
      break;
    case 'reset':
      resetData();
      break;
    case 'confirm-reset':
      confirmReset();
      break;
    default:
      break;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('#overlays').classList.contains('open')) closeOverlay();
    else if (state.ui.screen !== 'chats') go('chats');
  }
});

/* ------------------------------ Datei-Input ------------------------------ */
const fileInput = $('#file-input');
if (fileInput) {
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length) {
      handleFiles(fileInput.files);
      fileInput.value = '';
    }
  });
}

/* ------------------------------ Start ------------------------------ */
applyTheme();
render();
save();

if (state.firstRun) {
  delete state.firstRun;
  if (license) {
    setTimeout(() => {
      toast('Willkommen bei Loki – wähle einen Chat oder starte einen neuen.');
    }, 600);
  }
}


/* ------------------------------ Android ------------------------------ */
window.lokiBack = function () {
  const overlays = $('#overlays');
  if (overlays && overlays.classList.contains('open')) {
    closeOverlay();
    return true;
  }
  if (state.ui.screen !== 'chats') {
    go('chats');
    return true;
  }
  return false;
};
