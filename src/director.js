// Spectator camera for the host's big screen: one continuous, slow, zoomed-out orbit around the tower that
// keeps every climber in frame. No cuts and no sudden pans: the orbit angle drifts steadily, and the camera's
// distance, height and aim all glide towards what the pack needs (heavily smoothed).
import * as THREE from 'three';

const V = THREE.Vector3;

export class Director {
  constructor(camera, world) {
    this.camera = camera; this.world = world;
    this.pos = new V(30, 8, 30); this.look = new V(0, 4, 0); this.focus = new V(0, 2, 0);
    this.shotName = 'Overview';
    this.reset();
  }
  reset() { this.ang = Math.atan2(this.pos.z, this.pos.x); this.dist = 30; this.height = 8; this.aim = new V(0, 4, 0); this.first = true; }
  cue() { /* highlights are shown in the feed; the camera never cuts */ }

  // ps: [{id, x, y, z, yaw}]; racing: false during the countdown and the lobby
  update(dt, ps, racing) {
    this.ang += dt * 0.045; // about 2.6 degrees a second: a full lap in two and a half minutes
    let cx = 0, cy = 4, cz = 0, span = 0;
    if (ps.length) {
      let lo = Infinity, hi = -Infinity; cx = 0; cz = 0;
      for (const p of ps) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); cx += p.x; cz += p.z; }
      cx /= ps.length; cz /= ps.length; cy = (lo + hi) / 2 + 2; span = hi - lo;
    }
    // aim near the tower axis (the tower is the star of the show), nudged towards the pack
    const aimX = cx * 0.35, aimZ = cz * 0.35;
    // far enough back to fit the vertical spread (62 degree lens) plus a generous margin
    const wantDist = Math.min(95, Math.max(racing ? 40 : 24, span * 0.95 + 22));
    const wantH = cy + wantDist * 0.3 + 4;
    const k = (r) => (this.first ? 1 : 1 - Math.exp(-dt * r));
    this.dist += (wantDist - this.dist) * k(0.8);
    this.height += (wantH - this.height) * k(0.9);
    this.aim.x += (aimX - this.aim.x) * k(0.8); this.aim.z += (aimZ - this.aim.z) * k(0.8); this.aim.y += (cy - this.aim.y) * k(0.8);
    this.first = false;

    const x = this.aim.x + Math.cos(this.ang) * this.dist, z = this.aim.z + Math.sin(this.ang) * this.dist;
    const y = Math.max(this.height, this.world.groundHeight(x, z) + 2);
    this.pos.set(x, y, z);
    this.look.copy(this.aim);
    this.focus.copy(this.aim);
    this.camera.position.copy(this.pos); this.camera.lookAt(this.look);
  }
}
