// Christmas Up server: serves the game, keeps password-protected rooms of up to 4 players, relays WebRTC
// signalling (SDP + ICE) and, if a DataChannel cannot open, relays game messages. It also keeps the
// authoritative finishing order so every phone agrees on who reached the star first.
//   node server.js [port]
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';

const root = dirname(fileURLToPath(import.meta.url));
const port = +(process.env.PORT || process.argv[2] || 8115);
const MAX_PLAYERS = 4, MAX_ROOMS = 300, LEVELS = 8;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const ok = p === '/index.html' || p === '/styles.css' || p === '/manifest.webmanifest' || p.startsWith('/src/');
  const file = normalize(join(root, p));
  if (!ok || !file.startsWith(root + sep)) { res.writeHead(404).end('Not found'); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 32 * 1024 });
const rooms = new Map();   // lower-case room name -> room
const clients = new Map(); // id -> client
const failures = new Map(); // ip -> { n, until }
let nextId = 1;

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, n);
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const hash = (pass, salt) => scryptSync(String(pass), salt, 32);
const CHARS = ['elf', 'ginger', 'penguin', 'bear'];

function view(r) {
  return { t: 'room', name: r.name, hostId: r.hostId, state: r.state, settings: r.settings, startAt: r.startAt, round: r.round,
    finishes: r.finishes, players: [...r.players.values()].map((c) => ({ id: c.id, name: c.name, char: c.char, slot: c.slot })) };
}
function broadcast(r, o, except) { for (const c of r.players.values()) if (c !== except) send(c, o); }
const sync = (r) => broadcast(r, view(r));

function freeSlot(r) { const used = new Set([...r.players.values()].map((c) => c.slot)); for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i; return 0; }

function leave(c) {
  const r = c.room; if (!r) return;
  r.players.delete(c.id); c.room = null;
  if (r.players.size === 0) { clearTimeout(r.timer); rooms.delete(r.key); return; }
  if (r.hostId === c.id) r.hostId = r.players.keys().next().value;
  broadcast(r, { t: 'left', id: c.id });
  checkRaceOver(r);
  sync(r);
}

function checkRaceOver(r) {
  if (r.state !== 'race') return;
  const done = [...r.players.keys()].every((id) => r.finishes.some((f) => f.id === id));
  if (done) { clearTimeout(r.timer); r.timer = setTimeout(() => toLobby(r), 9000); }
}
function toLobby(r) { clearTimeout(r.timer); r.state = 'lobby'; r.startAt = 0; sync(r); }

wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress || '?';
  const c = { id: nextId++, ws, ip, name: 'Elf', char: 'elf', slot: 0, room: null, alive: true };
  clients.set(c.id, c);
  ws.on('pong', () => (c.alive = true));
  let tokens = 300, last = Date.now();
  ws.on('message', (raw) => {
    const now = Date.now(); tokens = Math.min(300, tokens + ((now - last) / 1000) * 200); last = now;
    if (--tokens < 0) return;
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    const r = c.room;
    switch (m.t) {
      case 'ping': send(c, { t: 'pong', c: m.c, now }); break;
      case 'login': {
        const f = failures.get(ip);
        if (f && f.until > now) return send(c, { t: 'err', msg: 'Too many wrong passwords. Wait a minute and try again.' });
        const name = clean(m.room, 24), key = name.toLowerCase(), pass = String(m.pass ?? '').slice(0, 64);
        if (name.length < 2) return send(c, { t: 'err', msg: 'Room names need at least 2 letters.' });
        if (pass.length < 3) return send(c, { t: 'err', msg: 'Passwords need at least 3 characters.' });
        c.name = clean(m.name, 14) || 'Elf'; c.char = CHARS.includes(m.char) ? m.char : 'elf';
        let room = rooms.get(key);
        if (room) {
          if (!timingSafeEqual(hash(pass, room.salt), room.hash)) {
            const g = failures.get(ip) || { n: 0, until: 0 }; g.n++; if (g.n >= 6) { g.until = now + 60000; g.n = 0; } failures.set(ip, g);
            return send(c, { t: 'err', msg: 'Wrong password for that room.' });
          }
          if (room.players.size >= MAX_PLAYERS) return send(c, { t: 'err', msg: 'That room already has 4 players.' });
        } else {
          if (rooms.size >= MAX_ROOMS) return send(c, { t: 'err', msg: 'The server is full, try again soon.' });
          const salt = randomBytes(16);
          room = { key, name, salt, hash: hash(pass, salt), players: new Map(), hostId: 0, state: 'lobby', settings: { mode: 'full', level: 0, checkpoints: true }, startAt: 0, round: 0, finishes: [], timer: null };
          rooms.set(key, room);
        }
        failures.delete(ip);
        leave(c);
        c.slot = freeSlot(room); c.room = room; room.players.set(c.id, c);
        if (!room.hostId || !room.players.has(room.hostId)) room.hostId = c.id;
        send(c, { t: 'welcome', id: c.id, now });
        sync(room);
        break;
      }
      case 'profile': c.name = clean(m.name, 14) || c.name; if (CHARS.includes(m.char)) c.char = m.char; if (r) sync(r); break;
      case 'settings':
        if (r && r.hostId === c.id && r.state === 'lobby') {
          const s = m.settings || {};
          r.settings = { mode: s.mode === 'level' ? 'level' : 'full', level: Math.max(0, Math.min(LEVELS - 1, s.level | 0)), checkpoints: s.checkpoints !== false };
          sync(r);
        } break;
      case 'start':
        if (r && r.hostId === c.id && r.state === 'lobby') {
          r.state = 'race'; r.round++; r.finishes = []; r.startAt = Date.now() + 5200; r.seed = randomInt(1e9);
          clearTimeout(r.timer); r.timer = setTimeout(() => toLobby(r), 30 * 60 * 1000);
          sync(r);
        } break;
      case 'finish':
        if (r && r.state === 'race' && !r.finishes.some((f) => f.id === c.id) && now > r.startAt) {
          r.finishes.push({ id: c.id, time: now - r.startAt });
          sync(r); checkRaceOver(r);
        } break;
      case 'end': if (r && r.hostId === c.id && r.state === 'race') toLobby(r); break;
      case 'leave': leave(c); send(c, { t: 'room', name: null }); break;
      case 'signal': case 'relay': {
        if (!r) return;
        const payload = { t: m.t, from: c.id, d: m.d };
        if (m.to === '*') broadcast(r, payload, c);
        else { const to = r.players.get(+m.to); if (to) send(to, payload); }
        break;
      }
    }
  });
  ws.on('close', () => { leave(c); clients.delete(c.id); });
});

setInterval(() => { for (const c of clients.values()) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 15000);

server.listen(port, () => {
  console.log(`Christmas Up at http://localhost:${port}`);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  phones on this Wi-Fi: http://${a.address}:${port}`);
});
