// Spectator camera for the host's big screen: a small "TV director" that cuts between shots of the climbers
// (chase, orbit, hero up-shot, two-player frame, wide tower view) and jumps to highlights when something
// happens (a big fall, a new level, a finish). Positions glide, and long cuts snap.
import * as THREE from 'three';
import { clearDistance } from './camera.js';

const V = THREE.Vector3;
const KINDS = ['chase', 'orbit', 'low', 'pair', 'wide'];

export class Director {
  constructor(camera, world) {
    this.camera = camera; this.world = world;
    this.pos = new V(20, 6, 20); this.look = new V(0, 2, 0); this.focus = new V(0, 2, 0);
    this.reset();
  }
  reset() {
    this.t = 0; this.dur = 0; this.kind = 'plaza'; this.id = null; this.id2 = null; this.ang = Math.random() * 6; this.cues = []; this.last = ''; this.shotName = 'Overview'; this.snapNext = true;
  }
  cue(kind, id, dur = 5) { this.cues.push({ kind, id, dur }); if (this.cues.length > 3) this.cues.shift(); this.dur = Math.min(this.dur, this.t); } // cut at once

  pick(ps, racing) {
    if (!racing || !ps.length) return { kind: 'plaza', id: null, dur: 6, name: 'The plaza' };
    const cue = this.cues.shift();
    if (cue && ps.some((p) => p.id === cue.id)) {
      const name = cue.kind === 'fall' ? 'Tumble!' : cue.kind === 'finish' ? 'At the star!' : 'New level!';
      return { kind: cue.kind === 'fall' ? 'fall' : cue.kind === 'finish' ? 'orbit' : 'chase', id: cue.id, dur: cue.dur, name };
    }
    const sorted = [...ps].sort((a, b) => b.y - a.y);
    const pool = KINDS.filter((k) => k !== this.last && (k !== 'pair' || ps.length > 1));
    const kind = pool[Math.floor(Math.random() * pool.length)];
    const lead = Math.random() < 0.55 ? sorted[0] : ps[Math.floor(Math.random() * ps.length)];
    const other = sorted.find((p) => p !== lead) || null;
    const names = { chase: 'Chase cam', orbit: 'Orbit', low: 'Hero shot', pair: 'Head to head', wide: 'The whole tower' };
    return { kind, id: lead.id, id2: kind === 'pair' ? (Math.random() < 0.5 ? sorted[sorted.length - 1] : other)?.id : null, dur: 5.5 + Math.random() * 3, name: names[kind] };
  }

  // ps: [{id, x, y, z, yaw}] in render order; racing: false during the countdown and the lobby
  update(dt, ps, racing) {
    this.t += dt; this.ang += dt * 0.3;
    if (this.t >= this.dur) {
      const s = this.pick(ps, racing);
      this.kind = s.kind; this.id = s.id; this.id2 = s.id2 ?? null; this.dur = s.dur; this.t = 0; this.shotName = s.name;
      if (s.kind !== 'plaza') this.last = s.kind;
      this.snapNext = true;
    }
    const subject = ps.find((p) => p.id === this.id) || null;
    const des = new V(), look = new V(), foc = new V();
    const sy = (p) => p.yaw;
    if (this.kind === 'plaza' || !subject) {
      const a = this.ang * 0.5;
      foc.set(0, 1.5, 0); look.set(0, 2.2, 0); des.set(Math.cos(a) * 11, 3.4, Math.sin(a) * 11);
    } else if (this.kind === 'chase') {
      const y = sy(subject);
      foc.set(subject.x, subject.y + 1.2, subject.z);
      look.set(subject.x + Math.sin(y) * 2, subject.y + 1.5, subject.z + Math.cos(y) * 2);
      des.set(subject.x - Math.sin(y) * 6.5, subject.y + 3.2, subject.z - Math.cos(y) * 6.5);
    } else if (this.kind === 'orbit' || this.kind === 'fall') {
      const R = this.kind === 'fall' ? 10 : 7.5, H = this.kind === 'fall' ? 4 : 2.6;
      foc.set(subject.x, subject.y + 1.2, subject.z); look.copy(foc);
      des.set(subject.x + Math.cos(this.ang * 1.2) * R, subject.y + H, subject.z + Math.sin(this.ang * 1.2) * R);
    } else if (this.kind === 'low') {
      const r = Math.hypot(subject.x, subject.z) || 1, ox = subject.x / r, oz = subject.z / r, a = Math.sin(this.ang * 0.5) * 0.7;
      const dx = ox * Math.cos(a) - oz * Math.sin(a), dz = ox * Math.sin(a) + oz * Math.cos(a);
      foc.set(subject.x, subject.y + 1.2, subject.z); look.set(subject.x, subject.y + 1.6, subject.z);
      des.set(subject.x + dx * 12, Math.max(this.world.groundHeight(subject.x + dx * 12, subject.z + dz * 12) + 1.6, subject.y - 4.5), subject.z + dz * 12);
    } else if (this.kind === 'pair') {
      const o = ps.find((p) => p.id === this.id2) || subject;
      const mx = (subject.x + o.x) / 2, my = (subject.y + o.y) / 2 + 1.2, mz = (subject.z + o.z) / 2;
      const sep = Math.hypot(subject.x - o.x, subject.y - o.y, subject.z - o.z), d = Math.max(11, sep * 0.9 + 9);
      foc.set(mx, my, mz); look.copy(foc);
      des.set(mx + Math.cos(this.ang) * d, my + 3 + sep * 0.15, mz + Math.sin(this.ang) * d);
    } else { // wide: the tower and the pack
      let cy = 0; for (const p of ps) cy += p.y; cy = ps.length ? cy / ps.length : 8;
      foc.set(0, cy + 2, 0); look.set(0, cy + 2, 0);
      des.set(Math.cos(this.ang * 0.8) * 34, cy + 9, Math.sin(this.ang * 0.8) * 34);
    }
    // keep the camera out of platforms and the ground: walk from the subject towards the wanted spot
    const dir = des.clone().sub(foc), len = dir.length();
    if (len > 0.01) { dir.divideScalar(len); const ok = clearDistance(this.world, foc.x, foc.y, foc.z, dir, len); des.copy(foc).addScaledVector(dir, Math.max(2.2, Math.min(len, ok))); }
    des.y = Math.max(des.y, this.world.groundHeight(des.x, des.z) + 1.2);

    if (this.snapNext || this.pos.distanceTo(des) > 45) { this.pos.copy(des); this.look.copy(look); this.snapNext = false; }
    else { const kp = 1 - Math.exp(-dt * 2.4), kl = 1 - Math.exp(-dt * 5); this.pos.lerp(des, kp); this.look.lerp(look, kl); }
    this.focus.copy(foc);
    this.camera.position.copy(this.pos); this.camera.lookAt(this.look);
  }
}
