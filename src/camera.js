// Third-person follow camera: orbit with drag/stick, gentle auto-swing behind the runner when the player
// isn't steering the view (phones), smoothing, and pull-in so platforms never block the view.
import * as THREE from 'three';

// How far a camera can sit from (tx,ty,tz) along dir before ground or a platform gets in the way.
export function clearDistance(world, tx, ty, tz, dir, dist) {
  let want = dist;
  const cols = world.near(tx, ty, tz, dist + 1);
  for (let s = 0.6; s <= dist; s += 0.35) {
    const x = tx + dir.x * s, y = ty + dir.y * s, z = tz + dir.z * s;
    if (y < world.groundHeight(x, z) + 0.3) { want = Math.min(want, s - 0.2); break; }
    let hit = false;
    for (const c of cols) {
      if (y > c.top + 0.15 || y < c.bottom - 0.15) continue;
      const dx = x - c.x, dz = z - c.z;
      if (c.t === 'box') { const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx + 0.15 && Math.abs(lz) < c.hz + 0.15) { hit = true; break; } }
      else if (dx * dx + dz * dz < (c.r + 0.15) ** 2) { hit = true; break; }
    }
    if (hit) { want = Math.max(1.2, s - 0.4); break; }
  }
  return want;
}

export class FollowCam {
  constructor(camera, world) {
    this.camera = camera; this.world = world;
    this.yaw = 0; this.pitch = 0.32; this.dist = 7.5; this.target = new THREE.Vector3(); this.cur = 7.5;
    this.pos = new THREE.Vector3(); this.init = false;
  }
  snap(p, yaw) { this.yaw = yaw + Math.PI; this.target.set(p.x, p.y + 1.3, p.z); this.init = false; }
  update(dt, p, inp) {
    this.yaw -= inp.lookX; this.pitch = Math.max(-0.5, Math.min(1.25, this.pitch + inp.lookY));
    this.dist = Math.max(3.5, Math.min(14, this.dist + inp.zoom * 0.8));
    // auto-follow: when the player isn't steering the view, swing round behind the way the runner faces.
    // The swing has its own angular velocity that accelerates and brakes smoothly (ease in and ease out),
    // so sudden turns of the character never jerk the view.
    this.auto = inp.lookRecent ? 0 : Math.min(1, (this.auto ?? 1) + dt * 1.2);
    this.yawVel = this.yawVel ?? 0;
    let swing = 0;
    if (this.auto > 0) {
      let d = p.yaw + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const ramp = this.auto * this.auto * (3 - 2 * this.auto);
      const moving = Math.min(1, p.speed / 5);
      const rate = (0.5 + moving * 1.6) * (p.grounded ? 1 : 0.5);
      const ad = Math.abs(d);
      const back = ad < 2.1 ? 1 : ad > 2.7 ? 0 : 1 - (ad - 2.1) / 0.6;   // running at the camera: fade out, don't flip
      swing = Math.max(-2.2, Math.min(2.2, d * rate)) * ramp * back;
    }
    this.yawVel += (swing - this.yawVel) * (1 - Math.exp(-dt * 3.5));     // smooth the swing speed itself
    if (inp.lookRecent) this.yawVel = 0;
    this.yaw += this.yawVel * dt;
    // follow target: track height lazily while airborne so jumps don't bounce the view
    const ty = p.grounded ? p.y + 1.3 : Math.min(this.target.y, p.y + 1.3) + Math.max(0, p.y + 1.3 - this.target.y - 2.5);
    const k = 1 - Math.exp(-dt * 12), ky = 1 - Math.exp(-dt * (p.grounded ? 8 : 3));
    if (!this.init) { this.target.set(p.x, p.y + 1.3, p.z); this.init = true; }
    this.target.x += (p.x - this.target.x) * k; this.target.z += (p.z - this.target.z) * k;
    this.target.y += (ty - this.target.y) * ky;
    if (p.y + 1.3 < this.target.y - 3) this.target.y = p.y + 4.3; // big falls: keep up

    const cp = Math.cos(this.pitch), dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    // pull in when a collider is between the player and the camera
    const want = clearDistance(this.world, this.target.x, this.target.y, this.target.z, dir, this.dist);
    this.cur += (want - this.cur) * (want < this.cur ? 1 - Math.exp(-dt * 25) : 1 - Math.exp(-dt * 3));
    this.camera.position.copy(this.target).addScaledVector(dir, this.cur);
    this.camera.lookAt(this.target.x, this.target.y + 0.2, this.target.z);
  }
  // camera-relative move: returns world-space unit-ish vector
  moveVector(mx, my) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx;
    return { x: fx * my + rx * mx, z: fz * my + rz * mx };
  }
}
