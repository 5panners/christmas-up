// Player controller: a vertical cylinder (radius R, height H) moved in substeps against box and cylinder
// colliders. Coyote time, jump buffering, variable jump height, slippery ice, bouncy drums, riding moving
// platforms (including spinning ones), step-up onto small ledges, head bonks.
import { PHYS } from './route.js';

const { G, JUMP, RUN, BOUNCE, R, H } = PHYS;
const STEP = 0.36, MAX_FALL = 42;

export class Player {
  constructor(world) {
    this.world = world;
    this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.grounded = false; this.ground = null; this.coyote = 0; this.buffer = 0;
    this.jumpHeld = false; this.airTime = 0; this.fallStart = 0; this.state = 0; this.stun = 0;
    this.maxY = 0; this.events = [];
  }
  place(p) { this.x = p.x; this.y = p.y; this.z = p.z; this.yaw = p.yaw ?? this.yaw; this.vx = this.vy = this.vz = 0; this.ground = null; this.grounded = false; this.fallStart = p.y; }

  // input: { mx, mz } world-space wish direction (length 0..1), jump (held bool), jumpPressed (edge)
  update(dt, input) {
    const ev = this.events; ev.length = 0;
    // ride whatever we stood on last frame
    const g = this.ground;
    if (g && g.mover) {
      const m = g.mover;
      if (m.dyaw) {
        const ox = this.x - m.px, oz = this.z - m.pz, c = Math.cos(m.dyaw), s = Math.sin(m.dyaw);
        this.x = m.px + ox * c + oz * s; this.z = m.pz - ox * s + oz * c; this.yaw += m.dyaw;
      }
      this.x += m.dx; this.y += m.dy; this.z += m.dz;
    }

    if (input.jumpPressed) this.buffer = 0.14;
    this.buffer -= dt; this.coyote -= dt; this.stun -= dt;

    // horizontal control
    const ice = g && g.ice;
    let mx = input.mx, mz = input.mz;
    if (this.stun > 0) { mx *= 0.2; mz *= 0.2; }
    const wantX = mx * RUN, wantZ = mz * RUN;
    const acc = this.grounded ? (ice ? 9 : 70) : 26;
    const dvx = wantX - this.vx, dvz = wantZ - this.vz, dl = Math.hypot(dvx, dvz), step = acc * dt;
    if (dl <= step) { this.vx = wantX; this.vz = wantZ; } else { this.vx += (dvx / dl) * step; this.vz += (dvz / dl) * step; }
    if (Math.hypot(mx, mz) > 0.1) {
      const target = Math.atan2(mx, mz); let d = target - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 14);
    }

    // jump
    if (this.buffer > 0 && (this.grounded || this.coyote > 0) && this.stun <= 0) {
      this.vy = JUMP; this.grounded = false; this.coyote = 0; this.buffer = 0; this.ground = null; this.jumpHeld = true;
      ev.push('jump');
    }
    if (!input.jump && this.jumpHeld && this.vy > 0) { this.vy *= 0.55; this.jumpHeld = false; }
    if (this.vy <= 0) this.jumpHeld = false;

    this.vy = Math.max(-MAX_FALL, this.vy - G * dt);

    // substeps so fast falls never tunnel through thin platforms
    const travel = Math.hypot(this.vx * dt, this.vy * dt, this.vz * dt);
    const n = Math.min(8, Math.max(1, Math.ceil(travel / 0.22)));
    const h = dt / n;
    const wasGrounded = this.grounded;
    this.grounded = false; let landed = null;
    for (let i = 0; i < n; i++) {
      const py = this.y;
      this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
      const hit = this.resolve(py, wasGrounded);
      if (hit) landed = hit;
    }
    // ground: the snowy valley floor
    const gh = this.world.groundHeight(this.x, this.z);
    if (this.y <= gh) { this.y = gh; if (this.vy < 0) { landed = landed || { ground: true }; } this.vy = Math.max(0, this.vy); this.grounded = true; }

    // stick to platforms when walking down small steps or riding
    if (!this.grounded && this.vy <= 0) {
      const probe = this.probe(0.12);
      if (probe) { this.y = probe.top; this.vy = 0; this.grounded = true; landed = landed || probe; }
    }

    if (this.grounded) {
      const fell = this.fallStart - this.y;
      const groundCol = landed && landed.t ? landed : this.probe(0.05);
      this.ground = groundCol || null;
      if (!wasGrounded) {
        if (groundCol && groundCol.bouncy) {
          this.vy = input.jump ? BOUNCE * 1.06 : BOUNCE; this.grounded = false; this.ground = null; this.jumpHeld = false;
          ev.push('bounce');
        } else {
          ev.push(fell > 14 ? 'thud' : 'land');
          if (fell > 14) this.stun = 0.7;
          this.landStrength = Math.min(1, 0.2 + fell / 10);
        }
        if (groundCol && groundCol.finish) ev.push('finish');
      }
      if (this.grounded) { this.coyote = 0.12; this.airTime = 0; this.fallStart = this.y; }
      if (this.grounded && !ice) { /* friction handled by accel toward wish */ }
    } else {
      this.ground = null;
      this.airTime += dt;
      if (this.vy > 0 || this.y > this.fallStart) this.fallStart = Math.max(this.fallStart, this.y);
    }
    this.maxY = Math.max(this.maxY, this.y);

    const speed = Math.hypot(this.vx, this.vz);
    this.state = this.stun > 0 ? 4 : this.grounded ? (speed > 0.6 ? 1 : 0) : this.vy > 0 ? 2 : 3;
    this.speed = speed;
  }

  // push the player out of every overlapping collider; returns the collider landed on, if any
  resolve(prevY, wasGrounded) {
    const cols = this.world.near(this.x, this.y, this.z, 1.5);
    let landed = null;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of cols) {
        if (this.y >= c.top || this.y + H <= c.bottom) continue;
        // closest point in plan, in the collider's frame
        let dx = this.x - c.x, dz = this.z - c.z, nx, nz, d2, lx, lz;
        if (c.t === 'box') {
          lx = dx * c.c - dz * c.s; lz = dx * c.s + dz * c.c;
          const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
          nx = lx - qx; nz = lz - qz; d2 = nx * nx + nz * nz;
          if (d2 >= R * R) continue;
        } else {
          d2 = dx * dx + dz * dz;
          const rr = c.r + R; if (d2 >= rr * rr) continue;
        }
        const penUp = c.top - this.y;
        if (prevY >= c.top - 0.06 || (penUp <= STEP && (wasGrounded || this.grounded) && this.vy <= 0.5)) {
          this.y = c.top; if (this.vy < 0) this.vy = 0; this.grounded = true; landed = c; continue;
        }
        if (prevY + H <= c.bottom + 0.06 && this.vy > 0) { this.y = c.bottom - H; this.vy = Math.min(0, this.vy) * 0.3; this.jumpHeld = false; continue; }
        // sideways push
        if (c.t === 'box') {
          let px, pz;
          if (d2 > 1e-8) { const d = Math.sqrt(d2); const k = (R - d) / d; px = nx * k; pz = nz * k; }
          else { // centre inside the box: leave by the nearest side
            const ex = c.hx - Math.abs(lx), ez = c.hz - Math.abs(lz);
            if (ex < ez) { px = Math.sign(lx || 1) * (ex + R); pz = 0; } else { pz = Math.sign(lz || 1) * (ez + R); px = 0; }
          }
          const wx = px * c.c + pz * c.s, wz = -px * c.s + pz * c.c;
          this.x += wx; this.z += wz; this.killInto(wx, wz);
        } else {
          const d = Math.sqrt(d2) || 1e-4, k = (c.r + R - d) / d;
          const wx = (d2 > 1e-8 ? dx : 1) * k, wz = (d2 > 1e-8 ? dz : 0) * k;
          this.x += wx; this.z += wz; this.killInto(wx, wz);
        }
      }
    }
    return landed;
  }
  killInto(wx, wz) {
    const l = Math.hypot(wx, wz); if (l < 1e-6) return;
    const nx = wx / l, nz = wz / l, vn = this.vx * nx + this.vz * nz;
    if (vn < 0) { this.vx -= vn * nx; this.vz -= vn * nz; }
  }
  // the highest collider top just below the feet
  probe(dist) {
    const cols = this.world.near(this.x, this.y, this.z, 1);
    let best = null;
    for (const c of cols) {
      if (c.top > this.y + 0.001 || c.top < this.y - dist) continue;
      const dx = this.x - c.x, dz = this.z - c.z;
      if (c.t === 'box') {
        const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
        const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
        if ((lx - qx) ** 2 + (lz - qz) ** 2 >= R * R * 0.8) continue;
      } else if (dx * dx + dz * dz >= (c.r + R * 0.9) ** 2) continue;
      if (!best || c.top > best.top) best = c;
    }
    return best;
  }
  // distance to whatever is below (for the contact shadow)
  groundBelow() {
    const cols = this.world.near(this.x, this.y - 5, this.z, 0.5);
    let best = this.world.groundHeight(this.x, this.z);
    for (const c of cols) {
      if (c.top > this.y + 0.01) continue;
      const dx = this.x - c.x, dz = this.z - c.z;
      if (c.t === 'box') { const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) > c.hx || Math.abs(lz) > c.hz) continue; }
      else if (dx * dx + dz * dz > c.r * c.r) continue;
      if (c.top > best) best = c.top;
    }
    return best;
  }
}
