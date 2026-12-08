// Room login + signalling over WebSocket; game traffic over a full mesh of WebRTC DataChannels (4 players
// max, so every phone talks to every other directly). 'u' = unordered/unreliable for 20 Hz state, 'r' =
// reliable for events. A channel that isn't open falls back to the server relay, so play never stalls.
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

export class Net {
  constructor() { this.ws = null; this.id = 0; this.room = null; this.offset = 0; this.bestRtt = Infinity; this.peers = new Map(); this.h = {}; }
  on(t, fn) { this.h[t] = fn; }
  emit(t, ...a) { this.h[t]?.(...a); }
  get isHost() { return !!this.room && this.room.hostId === this.id; }
  now() { return Date.now() + this.offset; }

  connect() {
    if (this.ws && this.ws.readyState <= 1) return this.ready;
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    this.ready = new Promise((resolve, reject) => {
      const ws = (this.ws = new WebSocket(url));
      const to = setTimeout(() => reject(new Error('Could not reach the game server.')), 6000);
      ws.onopen = () => { clearTimeout(to); this.syncClock(); resolve(this); };
      ws.onerror = () => { clearTimeout(to); reject(new Error('Could not reach the game server.')); };
      ws.onclose = () => { this.room = null; this.closePeers(); this.emit('disconnected'); };
      ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.onServer(m); };
    });
    return this.ready;
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  syncClock() {
    let n = 0;
    const ping = () => { if (this.ws?.readyState !== 1) return; this.send({ t: 'ping', c: Date.now() }); if (++n < 8) setTimeout(ping, 120); };
    ping();
    clearInterval(this.clock); this.clock = setInterval(() => this.send({ t: 'ping', c: Date.now() }), 2500);
  }

  login(room, pass, name, char) { this.send({ t: 'login', room, pass, name, char }); }
  profile(name, char) { this.send({ t: 'profile', name, char }); }
  settings(s) { this.send({ t: 'settings', settings: s }); }
  start() { this.send({ t: 'start' }); }
  finish() { this.send({ t: 'finish' }); }
  end() { this.send({ t: 'end' }); }
  leave() { this.send({ t: 'leave' }); this.closePeers(); this.room = null; }

  onServer(m) {
    switch (m.t) {
      case 'pong': {
        const now = Date.now(), rtt = now - m.c;
        if (rtt <= this.bestRtt * 1.4 || rtt < 40) { this.bestRtt = Math.min(this.bestRtt, rtt); this.offset = m.now + rtt / 2 - now; }
        this.rtt = rtt; break;
      }
      case 'welcome': this.id = m.id; this.emit('welcome', m.id); break;
      case 'room': {
        const prev = this.room;
        this.room = m.name ? m : null;
        if (!this.room) { this.closePeers(); this.emit('room', null, prev); break; }
        this.updatePeers();
        this.emit('room', this.room, prev);
        break;
      }
      case 'left': { const p = this.peers.get(m.id); if (p) { p.pc.close(); this.peers.delete(m.id); } this.emit('left', m.id); break; }
      case 'err': this.emit('error', m.msg); break;
      case 'signal': this.onSignal(m.from, m.d); break;
      case 'relay': this.emit('msg', m.from, m.d); break;
    }
  }

  updatePeers() {
    const ids = new Set(this.room.players.map((p) => p.id));
    for (const [id, p] of this.peers) if (!ids.has(id)) { p.pc.close(); this.peers.delete(id); }
    for (const id of ids) if (id !== this.id && !this.peers.has(id) && this.id < id) this.createPeer(id, true);
  }
  createPeer(id, initiator) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { id, pc, u: null, r: null, pending: [], open: false };
    this.peers.set(id, p);
    pc.onicecandidate = (e) => { if (e.candidate) this.send({ t: 'signal', to: id, d: { ice: e.candidate } }); };
    pc.onconnectionstatechange = () => this.emit('peers');
    const setup = (dc) => {
      dc.onopen = () => { p.open = p.u?.readyState === 'open' && p.r?.readyState === 'open'; this.emit('peers'); };
      dc.onclose = () => { p.open = false; this.emit('peers'); };
      dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.emit('msg', id, m); };
      if (dc.label === 'u') p.u = dc; else p.r = dc;
    };
    if (initiator) {
      setup(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      setup(pc.createDataChannel('r', { ordered: true }));
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => this.send({ t: 'signal', to: id, d: { sdp: pc.localDescription } })).catch(() => {});
    } else pc.ondatachannel = (e) => setup(e.channel);
    return p;
  }
  async onSignal(from, d) {
    let p = this.peers.get(from);
    if (d.sdp) {
      if (d.sdp.type === 'offer') { if (p) { p.pc.close(); this.peers.delete(from); } p = this.createPeer(from, false); }
      if (!p) return;
      try {
        await p.pc.setRemoteDescription(d.sdp);
        for (const c of p.pending) await p.pc.addIceCandidate(c).catch(() => {});
        p.pending = [];
        if (d.sdp.type === 'offer') { const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a); this.send({ t: 'signal', to: from, d: { sdp: p.pc.localDescription } }); }
      } catch (e) { console.warn('signal', e); }
    } else if (d.ice && p) {
      if (p.pc.remoteDescription) p.pc.addIceCandidate(d.ice).catch(() => {}); else p.pending.push(d.ice);
    }
  }
  // broadcast to everyone else in the room
  toAll(ch, m) {
    if (!this.room) return;
    const s = JSON.stringify(m);
    let relay = false;
    for (const pl of this.room.players) {
      if (pl.id === this.id) continue;
      const p = this.peers.get(pl.id), dc = p && (ch === 'u' ? p.u : p.r);
      if (dc && dc.readyState === 'open') { try { dc.send(s); continue; } catch { /* fall through */ } }
      relay = true;
      if (ch === 'r') this.send({ t: 'relay', to: pl.id, d: m });
    }
    // unreliable state through the relay at a reduced rate when WebRTC is unavailable
    if (relay && ch === 'u' && (this.relayTick = (this.relayTick || 0) + 1) % 2 === 0) this.send({ t: 'relay', to: '*', d: m });
  }
  linkState() {
    const out = {};
    for (const [id, p] of this.peers) out[id] = p.open ? 'p2p' : 'relay';
    return out;
  }
  closePeers() { for (const p of this.peers.values()) p.pc.close(); this.peers.clear(); }
}
