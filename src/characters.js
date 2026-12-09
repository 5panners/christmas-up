// Four chunky festive climbers built from merged parts on a simple rig (hips, torso, head, arms, legs),
// animated procedurally: idle breathing, run cycle, jump tuck, fall flail, landing squash, victory dance.
import * as THREE from 'three';
import { Builder } from './builder.js';

const PI = Math.PI, TAU = PI * 2;
export const CHARACTERS = {
  elf: { name: 'Jingle the Elf', short: 'Elf' },
  ginger: { name: 'Ginger Snap', short: 'Gingerbread' },
  penguin: { name: 'Pip the Penguin', short: 'Penguin' },
  bear: { name: 'Nanook the Bear', short: 'Polar Bear' },
};
export const SLOT_COLORS = ['#ff4d5e', '#41b8ff', '#4ee37a', '#ffc93c'];

function part(parent, fn, x = 0, y = 0, z = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const b = new Builder({ band: 0, detail: 1 }); fn(b); b.finish(g);
  parent.add(g); return g;
}

function limbs(rig, k) {
  // legs pivot at the hips, arms at the shoulders; k = per-character materials and sizes
  for (const sx of [-1, 1]) {
    const leg = part(rig.hips, (b) => {
      b.cyl(k.legR, k.legR * 0.9, k.legL, k.leg, 0, -k.legL / 2, 0, 0, 0, 0, 12);
      if (k.shoe === 'elf') { b.rbox(0.2, 0.14, 0.34, 0.06, 'paint:red', 0, -k.legL - 0.02, 0.06); b.tube([[0, -k.legL + 0.02, 0.2], [0, -k.legL + 0.12, 0.32], [0, -k.legL + 0.2, 0.26]], 0.03, 'paint:red', 8, 6); b.sphere(0.04, 'gold', 0, -k.legL + 0.2, 0.26, 1, 1, 1, 8); }
      else if (k.shoe === 'feet') { b.sphere(0.13, 'paint:orange', 0, -k.legL - 0.02, 0.08, 1.1, 0.45, 1.6, 12); }
      else if (k.shoe === 'paw') { b.sphere(k.legR * 1.15, k.leg, 0, -k.legL, 0.05, 1, 0.7, 1.25, 12); b.sphere(0.05, 'coal', 0, -k.legL - 0.02, 0.17, 1.4, 0.5, 0.6, 6); }
      else { b.sphere(k.legR * 1.1, k.leg, 0, -k.legL, 0.03, 1, 0.8, 1.2, 12); b.torus(k.legR * 0.9, 0.025, 'icing', 0, -k.legL + 0.1, 0, PI / 2, 0, 0, TAU, 20, 5); }
    }, sx * k.hipX, 0, 0);
    const arm = part(rig.torso, (b) => {
      b.cyl(k.armR, k.armR * 0.85, k.armL, k.arm, 0, -k.armL / 2, 0, 0, 0, 0, 12);
      if (k.cuff) b.torus(k.armR * 0.95, 0.035, k.cuff, 0, -k.armL + 0.06, 0, PI / 2, 0, 0, TAU, 18, 6);
      b.sphere(k.handR, k.hand, 0, -k.armL - 0.02, 0, 1, 1, 1, 12);
    }, sx * k.shX, k.shY, 0);
    arm.rotation.z = sx * 0.2;
    rig[sx < 0 ? 'legL' : 'legR'] = leg; rig[sx < 0 ? 'armL' : 'armR'] = arm;
  }
}

const BUILD = {
  elf(rig) {
    const k = { legR: 0.085, legL: 0.42, leg: 'paint:red', shoe: 'elf', hipX: 0.11, armR: 0.07, armL: 0.38, arm: 'fabric:green', cuff: 'fur', hand: 'skin', handR: 0.075, shX: 0.27, shY: 0.4 };
    rig.torso = part(rig.hips, (b) => {
      b.cyl(0.2, 0.3, 0.5, 'fabric:green', 0, 0.22, 0, 0, 0, 0, 20);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.cone(0.1, 0.16, 'fabric:green', Math.cos(a) * 0.29, -0.06, Math.sin(a) * 0.29, PI, 0, 0, 3); }
      b.cyl(0.29, 0.29, 0.07, 'paint:black', 0, 0.06, 0, 0, 0, 0, 20);
      b.rbox(0.12, 0.1, 0.03, 0.02, 'gold', 0, 0.06, 0.29);
      b.cyl(0.21, 0.21, 0.08, 'fabric:red', 0, 0.48, 0, 0, 0, 0, 20);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.cone(0.07, 0.12, 'fabric:red', Math.cos(a) * 0.22, 0.43, Math.sin(a) * 0.22, PI, -a, 0, 3); b.sphere(0.03, 'gold', Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24, 1, 1, 1, 6); }
    }, 0, 0.0, 0);
    rig.head = part(rig.torso, (b) => {
      b.sphere(0.24, 'skin', 0, 0.2, 0, 1, 1, 0.95, 20);
      for (const sx of [-1, 1]) {
        b.sphere(0.04, 'coal', sx * 0.085, 0.24, 0.21, 1, 1.3, 0.6, 8);
        b.sphere(0.012, 'paint:white', sx * 0.08, 0.26, 0.235, 1, 1, 1, 4);
        b.sphere(0.045, 'paint:pink', sx * 0.15, 0.14, 0.18, 1, 0.7, 0.4, 8);
        b.cone(0.07, 0.24, 'skin', sx * 0.26, 0.24, 0, 0, 0, -sx * 1.15, 8);
      }
      b.sphere(0.04, 'skin', 0, 0.18, 0.24, 1, 1, 1, 8);
      b.tube([[-0.07, 0.1, 0.215], [0, 0.07, 0.23], [0.07, 0.1, 0.215]], 0.012, 'coal', 8, 4);
      b.add(new THREE.SphereGeometry(0.26, 18, 10, 0, TAU, 0, PI * 0.42), 'paint:orange', 0, 0.22, -0.01, 0, 0, 0, 1, 1, 1);
      // floppy hat with a bell
      b.torus(0.235, 0.05, 'fur', 0, 0.33, 0, PI / 2, 0, 0, TAU, 24, 8);
      b.tube([[0, 0.33, 0], [0, 0.55, -0.02], [0.02, 0.72, -0.1], [0.1, 0.8, -0.24], [0.2, 0.74, -0.32]], 0.2, 'fabric:green', 24, 14);
      b.cone(0.22, 0.5, 'fabric:green', 0.02, 0.56, -0.04, -0.15, 0, 0, 16);
      b.sphere(0.07, 'gold', 0.22, 0.7, -0.34, 1, 1, 1, 10);
    }, 0, 0.5, 0);
    limbs(rig, k);
  },
  ginger(rig) {
    const k = { legR: 0.1, legL: 0.4, leg: 'ginger', shoe: 'cookie', hipX: 0.12, armR: 0.09, armL: 0.36, arm: 'ginger', cuff: 'icing', hand: 'ginger', handR: 0.1, shX: 0.27, shY: 0.42 };
    rig.torso = part(rig.hips, (b) => {
      b.sphere(0.3, 'ginger', 0, 0.25, 0, 1, 1.05, 0.7, 20);
      for (let i = 0; i < 3; i++) b.sphere(0.045, 'gum:' + ['red', 'green', 'yellow'][i], 0, 0.38 - i * 0.12, 0.2, 1, 1, 0.6, 10);
      b.box(0.12, 0.06, 0.04, 'ribbon:red', -0.06, 0.5, 0.17, 0, 0, 0.3); b.box(0.12, 0.06, 0.04, 'ribbon:red', 0.06, 0.5, 0.17, 0, 0, -0.3); b.sphere(0.03, 'ribbon:red', 0, 0.5, 0.18, 1, 1, 1, 6);
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([-0.28 + t * 0.56, 0.02 + Math.abs(Math.sin(t * PI * 4)) * 0.03, 0.2 - Math.abs(t - 0.5) * 0.1]); } b.tube(pts, 0.015, 'icing', 30, 4);
    });
    rig.head = part(rig.torso, (b) => {
      b.sphere(0.26, 'ginger', 0, 0.2, 0, 1, 1, 0.75, 20);
      for (const sx of [-1, 1]) { b.sphere(0.04, 'icing', sx * 0.09, 0.25, 0.19, 1, 1, 0.5, 8); b.sphere(0.02, 'coal', sx * 0.09, 0.25, 0.21, 1, 1, 0.5, 6); b.sphere(0.04, 'gum:pink', sx * 0.15, 0.15, 0.16, 1, 0.8, 0.4, 8); }
      b.tube([[-0.09, 0.13, 0.18], [0, 0.08, 0.2], [0.09, 0.13, 0.18]], 0.018, 'icing', 10, 5);
      const pts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; pts.push([Math.cos(a) * 0.255, 0.2 + Math.sin(a) * 0.255, Math.sin(a * 8) * 0.01]); } b.tube(pts, 0.014, 'icing', 60, 4, true);
    }, 0, 0.5, 0);
    limbs(rig, k);
  },
  penguin(rig) {
    const k = { legR: 0.06, legL: 0.25, leg: 'paint:orange', shoe: 'feet', hipX: 0.13, armR: 0.07, armL: 0.38, arm: 'paint:black', cuff: null, hand: 'paint:black', handR: 0.07, shX: 0.31, shY: 0.42 };
    rig.hips.position.y = 0.32;
    rig.torso = part(rig.hips, (b) => {
      b.sphere(0.34, 'paint:black', 0, 0.3, 0, 1, 1.25, 0.95, 22);
      b.sphere(0.27, 'paint:white', 0, 0.24, 0.1, 1, 1.25, 0.85, 20);
      b.torus(0.25, 0.07, 'fabric:red', 0, 0.62, 0.02, PI / 2, 0, 0, TAU, 24, 8);
      b.rbox(0.14, 0.34, 0.05, 0.03, 'fabric:red', 0.12, 0.44, 0.25, 0.1, 0, 0.1);
      for (let i = 0; i < 3; i++) b.box(0.15, 0.04, 0.052, 'fabric:white', 0.12, 0.36 + i * 0.09, 0.26, 0.1, 0, 0.1);
    }, 0, 0, 0);
    rig.head = part(rig.torso, (b) => {
      b.sphere(0.25, 'paint:black', 0, 0.16, 0, 1, 1, 1, 20);
      b.sphere(0.18, 'paint:white', 0, 0.12, 0.1, 1.1, 0.9, 0.85, 16);
      for (const sx of [-1, 1]) { b.sphere(0.045, 'coal', sx * 0.085, 0.2, 0.2, 1, 1.2, 0.6, 8); b.sphere(0.014, 'paint:white', sx * 0.08, 0.22, 0.225, 1, 1, 1, 4); b.sphere(0.04, 'paint:pink', sx * 0.14, 0.1, 0.19, 1, 0.7, 0.4, 8); }
      b.cone(0.07, 0.17, 'paint:orange', 0, 0.12, 0.28, PI / 2, 0, 0, 10);
      b.add(new THREE.SphereGeometry(0.265, 20, 10, 0, TAU, 0, PI * 0.45), 'fabric:blue', 0, 0.17, 0, 0, 0, 0, 1, 1, 1);
      b.torus(0.245, 0.045, 'fabric:white', 0, 0.26, 0, PI / 2, 0, 0, TAU, 24, 8);
      b.sphere(0.09, 'fur', 0, 0.45, 0, 1, 1, 1, 12);
    }, 0, 0.66, 0);
    limbs(rig, k);
    rig.armL.rotation.z = -0.35; rig.armR.rotation.z = 0.35;
  },
  bear(rig) {
    const k = { legR: 0.11, legL: 0.36, leg: 'fur', shoe: 'paw', hipX: 0.13, armR: 0.1, armL: 0.38, arm: 'fabric:red', cuff: 'fabric:white', hand: 'fur', handR: 0.1, shX: 0.3, shY: 0.42 };
    rig.torso = part(rig.hips, (b) => {
      b.sphere(0.33, 'fabric:red', 0, 0.26, 0, 1, 1.05, 0.85, 22);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.sphere(0.03, r ? 'paint:green' : 'paint:white', Math.cos(a) * 0.335, 0.32 + r * 0.1, Math.sin(a) * 0.29, 1, 1, 1, 6); }
      b.torus(0.3, 0.05, 'fabric:white', 0, 0.02, 0, PI / 2, 0, 0, TAU, 24, 8);
      b.torus(0.2, 0.05, 'fabric:white', 0, 0.55, 0, PI / 2, 0, 0, TAU, 24, 8);
    });
    rig.head = part(rig.torso, (b) => {
      b.sphere(0.27, 'fur', 0, 0.18, 0, 1.05, 0.95, 1, 20);
      b.sphere(0.12, 'fur', 0, 0.12, 0.22, 1.1, 0.85, 1, 14);
      b.sphere(0.045, 'coal', 0, 0.16, 0.33, 1.3, 1, 1, 10);
      for (const sx of [-1, 1]) { b.sphere(0.035, 'coal', sx * 0.1, 0.24, 0.22, 1, 1.2, 0.6, 8); b.sphere(0.012, 'paint:white', sx * 0.095, 0.255, 0.245, 1, 1, 1, 4); b.sphere(0.08, 'fur', sx * 0.2, 0.36, -0.02, 1, 1, 0.6, 12); b.sphere(0.045, 'paint:pink', sx * 0.2, 0.36, 0.02, 1, 1, 0.4, 8); }
      // santa hat
      b.torus(0.25, 0.055, 'fur', 0, 0.33, -0.02, PI / 2 - 0.2, 0, 0, TAU, 24, 8);
      b.tube([[0, 0.35, -0.03], [0, 0.5, -0.08], [-0.06, 0.62, -0.2], [-0.18, 0.62, -0.3]], 0.16, 'fabric:red', 20, 12);
      b.cone(0.23, 0.3, 'fabric:red', 0, 0.45, -0.04, -0.25, 0, 0, 16);
      b.sphere(0.08, 'fur', -0.2, 0.6, -0.33, 1, 1, 1, 12);
    }, 0, 0.55, 0);
    limbs(rig, k);
  },
};

export class Character {
  constructor(kind = 'elf', accent = '#ffffff') {
    this.kind = BUILD[kind] ? kind : 'elf';
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    const rig = { hips: new THREE.Group() };
    rig.hips.position.y = 0.44;
    this.body.add(rig.hips);
    BUILD[this.kind](rig);
    this.rig = rig;
    this.hipY = rig.hips.position.y;
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    // contact shadow blob, always under the feet
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.32, depthWrite: false }));
    this.blob.rotation.x = -PI / 2; this.blob.renderOrder = 1;
    this.phase = 0; this.squash = 0; this.t = 0;
    this.accent = accent;
  }

  // state: 0 idle, 1 run, 2 jump (rising), 3 fall, 4 land, 5 win; speed in m/s
  animate(dt, state, speed, groundDist = 0) {
    const r = this.rig; this.t += dt;
    const k = Math.min(1, dt * 14);
    const L = (o, x, z = o.rotation.z) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.z += (z - o.rotation.z) * k; };
    let bob = 0, lean = 0, armX = 0, legX = 0, armZ = 0.2;
    if (state === 1) {
      this.phase += dt * (4 + speed * 1.45);
      const s = Math.sin(this.phase), amp = Math.min(1, speed / 6);
      legX = s * 1.0 * amp; armX = -s * 1.1 * amp;
      bob = Math.abs(Math.cos(this.phase)) * 0.08 * amp; lean = 0.18 * amp;
      L(r.legL, legX); L(r.legR, -legX); L(r.armL, armX, -0.25); L(r.armR, -armX, 0.25);
    } else if (state === 2) {
      L(r.legL, -0.9); L(r.legR, 0.3); L(r.armL, -2.6, -0.4); L(r.armR, -0.6, 0.6); lean = -0.05;
    } else if (state === 3) {
      const f = Math.sin(this.t * 18) * 0.5;
      L(r.legL, 0.4 + f * 0.5); L(r.legR, -0.3 - f * 0.5); L(r.armL, -2.2 + f, -1.0); L(r.armR, -2.2 - f, 1.0); lean = 0.05;
    } else if (state === 5) {
      const s = Math.sin(this.t * 9);
      L(r.armL, -2.8, -0.5 + s * 0.3); L(r.armR, -2.8, 0.5 - s * 0.3); L(r.legL, 0); L(r.legR, 0);
      bob = Math.abs(s) * 0.25; this.body.rotation.y = this.t * 3;
    } else {
      const b = Math.sin(this.t * 2.2);
      L(r.legL, 0); L(r.legR, 0); L(r.armL, 0.05 + b * 0.04, -0.2 - b * 0.03); L(r.armR, 0.05 + b * 0.04, 0.2 + b * 0.03);
      bob = b * 0.012;
    }
    if (state !== 5) this.body.rotation.y *= Math.max(0, 1 - dt * 10);
    r.hips.position.y = this.hipY + bob;
    r.torso.rotation.x += (lean - r.torso.rotation.x) * k;
    if (r.head) r.head.rotation.y = Math.sin(this.t * 0.7) * (state === 0 ? 0.25 : 0.05);
    // landing squash and stretch
    this.squash *= Math.exp(-dt * 9);
    const stretch = state === 2 ? 0.06 : state === 3 ? 0.03 : 0;
    const sy = 1 - this.squash * 0.3 + stretch, sxz = 1 + this.squash * 0.22 - stretch * 0.5;
    this.body.scale.set(sxz, sy, sxz);
    this.blob.material.opacity = 0.32 * Math.max(0, 1 - groundDist / 6);
    this.blob.scale.setScalar(Math.max(0.4, 1 - groundDist / 10));
  }
  land(strength) { this.squash = Math.min(1, strength); }
}
