// Serverless networking over PeerJS (WebRTC through the free PeerJS broker), like Santa Claude.
//   Host   (big screen): registers a peer id derived from the game password and runs the game room: up to 4
//          players, lobby settings, race start, authoritative finishing order, and relays every player's
//          movement to the other players (and to its own spectator view).
//   Player (phone):      connects to that id with the same password. Two connections per player:
//          'r' reliable + ordered for events, 'u' unordered for the 20 Hz movement stream.
// The same Net object is used on both sides, so the game code only sees: on('room'|'msg'|'left'|'error'|
// 'disconnected'), now() (host clock) and toAll(channel, message).
const MAX_PLAYERS = 4, LEVELS = 8;
const CHARS = ['elf', 'ginger', 'penguin', 'bear'];
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, n);

/* password -> peer id: the same password on every device gives the same id */
function cyrb53(str, seed) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
export function roomId(pw) { const p = String(pw).trim().toLowerCase(); return `christmas-up-2026-${cyrb53(p, 7)}-${cyrb53(p, 1224)}`; }

const peerError = (err, hosting) => {
  const t = err && err.type;
  if (t === 'unavailable-id') return 'A game is already open with that password. Choose a different one.';
  if (t === 'peer-unavailable') return 'No game found with that password. Check the spelling, and that the host has opened the game.';
  if (t === 'browser-incompatible') return 'This browser does not support WebRTC. Try Chrome, Safari or Firefox.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return hosting ? 'Could not reach the PeerJS connection service. Check the internet connection.' : 'Could not reach the connection service. Check your internet connection.';
  return `Connection problem${t ? ` (${t})` : ''}.`;
};

export class Net {
  constructor() { this.role = null; this.id = null; this.room = null; this.offset = 0; this.bestRtt = Infinity; this.h = {}; this.peer = null; }
  on(t, fn) { this.h[t] = fn; }
  emit(t, ...a) { this.h[t]?.(...a); }
  get isHost() { return this.role === 'host'; }
  now() { return Date.now() + this.offset; }

  // ------------------------------------------------------------------ host
  host(pass) {
    if (typeof Peer === 'undefined') return Promise.reject(new Error('The connection library did not load. Check the internet connection and reload.'));
    this.close();
    this.role = 'host'; this.id = 0; this.offset = 0;
    this.players = new Map(); this.links = new Map(); this.nextId = 1;
    this.r = { state: 'lobby', settings: { mode: 'full', level: 0, checkpoints: true }, startAt: 0, round: 0, finishes: [], timer: null };
    return new Promise((resolve, reject) => {
      let open = false;
      const peer = (this.peer = new Peer(roomId(pass), { debug: 1 }));
      peer.on('open', () => { open = true; this.publish(); resolve(); });
      peer.on('error', (err) => {
        const msg = peerError(err, true);
        if (!open) { this.close(); reject(new Error(msg)); } else this.emit('error', msg);
      });
      peer.on('disconnected', () => { if (this.peer === peer && !peer.destroyed) peer.reconnect(); }); // keep the id while the broker blips
      peer.on('connection', (conn) => this.hostConn(conn));
    });
  }
  hostConn(conn) {
    const ch = conn.metadata?.ch === 'u' ? 'u' : 'r';
    let link = this.links.get(conn.peer);
    if (!link) { link = { r: null, u: null, id: 0, peer: conn.peer }; this.links.set(conn.peer, link); }
    link[ch] = conn;
    conn.on('data', (m) => this.hostData(link, m));
    conn.on('error', () => {});
    conn.on('close', () => { if (link[ch] === conn) link[ch] = null; if (ch === 'r') this.dropLink(link); });
  }
  sendLink(link, ch, m) {
    const c = (ch === 'u' && link.u?.open ? link.u : link.r);
    if (c?.open) { try { c.send(m); } catch { /* closing */ } }
  }
  freeSlot() { const used = new Set([...this.players.values()].map((p) => p.slot)); for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i; return 0; }
  hostData(link, m) {
    if (!m || typeof m !== 'object' || !this.r) return;
    const now = Date.now(), r = this.r, p = this.players.get(link.id);
    switch (m.t) {
      case 'ping': this.sendLink(link, 'r', { t: 'pong', c: m.c, now }); break;
      case 'login': {
        if (p) break;
        if (this.players.size >= MAX_PLAYERS) { this.sendLink(link, 'r', { t: 'err', msg: 'This game already has 4 players.' }); break; }
        const id = this.nextId++;
        const pl = { id, name: clean(m.name, 14) || 'Elf', char: CHARS.includes(m.char) ? m.char : 'elf', slot: this.freeSlot(), link };
        link.id = id; this.players.set(id, pl);
        this.sendLink(link, 'r', { t: 'welcome', id, now });
        this.publish();
        break;
      }
      case 'profile': if (p) { p.name = clean(m.name, 14) || p.name; if (CHARS.includes(m.char)) p.char = m.char; this.publish(); } break;
      case 'finish':
        if (p && r.state === 'race' && !r.finishes.some((f) => f.id === p.id) && now > r.startAt) { r.finishes.push({ id: p.id, time: now - r.startAt }); this.publish(); this.checkRaceOver(); }
        break;
      case 'relay': if (p && m.d) this.relayFrom(p, m); break;
    }
  }
  // a player's message goes to every other player on the same channel, and to the host's own spectator view
  relayFrom(p, m) {
    const ch = m.ch === 'u' ? 'u' : 'r';
    for (const q of this.players.values()) if (q !== p) this.sendLink(q.link, ch, { t: 'relay', from: p.id, d: m.d });
    this.emit('msg', p.id, m.d);
  }
  dropLink(link) {
    if (!this.links) return;
    this.links.delete(link.peer);
    const p = this.players.get(link.id); if (!p) { link.u?.close(); return; }
    this.players.delete(p.id); link.u?.close();
    for (const q of this.players.values()) this.sendLink(q.link, 'r', { t: 'left', id: p.id });
    this.emit('left', p.id);
    this.publish(); this.checkRaceOver();
  }
  view() {
    const r = this.r;
    return { name: 'Christmas Up', hostId: 0, state: r.state, settings: r.settings, startAt: r.startAt, round: r.round, finishes: r.finishes,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, char: p.char, slot: p.slot })) };
  }
  publish() {
    const prev = this.room; this.room = this.view();
    for (const p of this.players.values()) this.sendLink(p.link, 'r', { t: 'room', ...this.room });
    this.emit('room', this.room, prev);
  }
  checkRaceOver() {
    const r = this.r; if (!r || r.state !== 'race' || !this.players.size) return;
    if ([...this.players.keys()].every((id) => r.finishes.some((f) => f.id === id))) { clearTimeout(r.timer); r.timer = setTimeout(() => this.toLobby(), 9000); }
  }
  toLobby() { const r = this.r; if (!r) return; clearTimeout(r.timer); r.state = 'lobby'; r.startAt = 0; this.publish(); }
  // host controls
  settings(s) {
    if (!this.isHost || this.r.state !== 'lobby') return;
    this.r.settings = { mode: s.mode === 'level' ? 'level' : 'full', level: Math.max(0, Math.min(LEVELS - 1, s.level | 0)), checkpoints: s.checkpoints !== false };
    this.publish();
  }
  start() {
    const r = this.r;
    if (!this.isHost || r.state !== 'lobby' || !this.players.size) return;
    r.state = 'race'; r.round++; r.finishes = []; r.startAt = Date.now() + 5200;
    clearTimeout(r.timer); r.timer = setTimeout(() => this.toLobby(), 30 * 60 * 1000);
    this.publish();
  }
  end() { if (this.isHost && this.r.state === 'race') this.toLobby(); }

  // ------------------------------------------------------------------ player
  join(pass, name, char) {
    if (typeof Peer === 'undefined') return Promise.reject(new Error('The connection library did not load. Check the internet connection and reload.'));
    this.close();
    this.role = 'player'; this.id = null; this.offset = 0; this.bestRtt = Infinity;
    return new Promise((resolve, reject) => {
      let settled = false, timer = 0;
      const fail = (msg) => { if (settled) { this.emit('error', msg); return; } settled = true; clearTimeout(timer); this.close(); reject(new Error(msg)); };
      const peer = (this.peer = new Peer({ debug: 1 }));
      peer.on('error', (err) => fail(peerError(err, false)));
      peer.on('open', () => {
        const target = roomId(pass);
        const r = peer.connect(target, { reliable: true, serialization: 'json', metadata: { ch: 'r' } });
        const u = peer.connect(target, { reliable: false, serialization: 'json', metadata: { ch: 'u' } });
        this.conn = { r, u };
        timer = setTimeout(() => fail('The game did not answer. Check the password, and that the host has opened the game.'), 15000);
        const data = (m) => this.playerData(m, () => { settled = true; clearTimeout(timer); resolve(); }, fail);
        r.on('data', data); u.on('data', data);
        r.on('open', () => { this.send({ t: 'login', name, char }); this.syncClock(); });
        r.on('error', () => {}); u.on('error', () => {});
        r.on('close', () => { if (this.conn?.r !== r) return; const was = settled; this.close(); if (was) this.emit('disconnected'); else fail('The game closed the connection.'); });
      });
    });
  }
  send(m) { const c = this.conn?.r; if (c?.open) { try { c.send(m); } catch { /* closing */ } } }
  sendState(m) { const c = this.conn?.u?.open ? this.conn.u : this.conn?.r; if (c?.open) { try { c.send(m); } catch { /* closing */ } } }
  playerData(m, joined, fail) {
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'pong': {
        const now = Date.now(), rtt = now - m.c;
        if (rtt <= this.bestRtt * 1.4 || rtt < 40) { this.bestRtt = Math.min(this.bestRtt, rtt); this.offset = m.now + rtt / 2 - now; }
        this.rtt = rtt; break;
      }
      case 'welcome': this.id = m.id; joined(); this.emit('welcome', m.id); break;
      case 'room': { const prev = this.room; this.room = m; this.emit('room', m, prev); break; }
      case 'left': this.emit('left', m.id); break;
      case 'err': fail(m.msg); break;
      case 'relay': this.emit('msg', m.from, m.d); break;
    }
  }
  syncClock() {
    let n = 0;
    const ping = () => { if (!this.conn?.r?.open) return; this.send({ t: 'ping', c: Date.now() }); if (++n < 8) setTimeout(ping, 120); };
    ping();
    clearInterval(this.clock); this.clock = setInterval(() => this.send({ t: 'ping', c: Date.now() }), 2500);
  }
  profile(name, char) { this.send({ t: 'profile', name, char }); }
  finish() { this.send({ t: 'finish' }); }

  // ------------------------------------------------------------------ both
  // movement ('u') and events ('r') to everyone else in the game
  toAll(ch, m) {
    if (this.role === 'player') { if (ch === 'u') this.sendState({ t: 'relay', ch, d: m }); else this.send({ t: 'relay', ch, d: m }); }
    else if (this.role === 'host') for (const q of this.players.values()) this.sendLink(q.link, ch, { t: 'relay', from: 0, d: m });
  }
  leave() { this.close(); }
  close() {
    clearInterval(this.clock); clearTimeout(this.r?.timer);
    const peer = this.peer; this.peer = null; this.conn = null; this.room = null; this.role = null; this.players = null; this.links = null; this.r = null;
    try { peer?.destroy(); } catch { /* already gone */ }
  }
}
