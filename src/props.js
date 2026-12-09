// Every platform and scenery prop, modelled in its own frame with the walkable top at y = 0.
// build(b, spec, rnd) adds geometry to the Builder and returns colliders in the same frame:
//   { t: 'box', x, y, z, hx, hy, hz, yaw }  or  { t: 'cyl', x, y, z, r, hy }
// Optional extras: fixture(b, spec) adds static geometry in world space (rails, cables) for moving props;
// result.rope asks the world for a rope from the prop's top to its pivot.
import * as THREE from 'three';
import { scaleUV, starShape, gingerManShape } from './builder.js';
import { PAPERS } from './textures.js';
import { BAUBLE_COLORS } from './materials.js';

const PI = Math.PI, TAU = PI * 2;
const box = (x, y, z, hx, hy, hz, yaw = 0) => ({ t: 'box', x, y, z, hx, hy, hz, yaw });
const cyl = (x, y, z, r, hy) => ({ t: 'cyl', x, y, z, r, hy });
const pick = (rnd, a) => a[Math.floor(rnd() * a.length) % a.length];
const GUMS = ['red', 'green', 'yellow', 'purple', 'orange', 'pink', 'teal'];
const RIBBON_FOR = { redStars: 'gold', greenDots: 'red', blueFlakes: 'silver', candyStripe: 'green', goldDiamond: 'red', purplePlaid: 'gold' };

// ---------------------------------------------------------------- shared details
function bow(b, x, y, z, ry, key, s = 1) {
  b.push(x, y, z, 0, ry, 0, s);
  b.add(new THREE.TorusGeometry(0.24, 0.07, 8, 18), key, -0.22, 0.05, 0.02, 0, PI / 2, 0.45, 1, 0.75, 1);
  b.add(new THREE.TorusGeometry(0.24, 0.07, 8, 18), key, 0.22, 0.05, 0.02, 0, PI / 2, -0.45, 1, 0.75, 1);
  b.sphere(0.1, key, 0, 0.02, 0.05, 1.2, 1, 1, 10);
  b.box(0.1, 0.45, 0.03, key, -0.1, -0.22, 0.05, 0, 0, -0.35);
  b.box(0.1, 0.45, 0.03, key, 0.1, -0.22, 0.05, 0, 0, 0.35);
  b.pop();
}

function snowSlab(b, w, d, rnd, th = 0.22) {
  b.rbox(w + 0.12, th, d + 0.12, 0.1, 'snow', 0, -th / 2 + 0.02, 0, 0, 0, 0, 0.6);
  const n = 3 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const side = Math.floor(rnd() * 4), t = rnd() - 0.5;
    const x = side < 2 ? (side ? 1 : -1) * (w / 2 + 0.02) : t * w * 0.9, z = side >= 2 ? (side === 3 ? 1 : -1) * (d / 2 + 0.02) : t * d * 0.9;
    b.sphere(0.18 + rnd() * 0.16, 'snow', x, -0.1, z, 1.3, 0.55, 1.3, 10);
  }
}
function snowDisc(b, r, th = 0.2) {
  b.lathe([[0, 0.02], [r * 0.7, 0.018], [r + 0.02, -0.02], [r + 0.07, -th * 0.5], [r + 0.02, -th], [r * 0.6, -th]], 'snow', 0, 0, 0, 32);
}
function icicles(b, w, d, y, rnd, n = 1) {
  const edges = [[-w / 2, -d / 2, w / 2, -d / 2], [w / 2, -d / 2, w / 2, d / 2], [w / 2, d / 2, -w / 2, d / 2], [-w / 2, d / 2, -w / 2, -d / 2]];
  for (const [x0, z0, x1, z1] of edges) {
    const len = Math.hypot(x1 - x0, z1 - z0), k = Math.floor((len / 0.32) * n);
    for (let i = 0; i < k; i++) {
      if (rnd() < 0.35) continue;
      const t = (i + 0.5) / k, L = 0.15 + rnd() * rnd() * 0.75;
      b.cone(0.045 + rnd() * 0.04, L, 'ice', x0 + (x1 - x0) * t, y - L / 2, z0 + (z1 - z0) * t, PI, 0, 0, 6);
    }
  }
}
function ringIcicles(b, r, y, rnd, n = 18) {
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.3) continue;
    const a = (i / n) * TAU + rnd() * 0.2, L = 0.15 + rnd() * rnd() * 0.8;
    b.cone(0.05 + rnd() * 0.04, L, 'ice', Math.cos(a) * r, y - L / 2, Math.sin(a) * r, PI, 0, 0, 6);
  }
}
function holly(b, x, y, z, ry = 0, s = 1) {
  b.push(x, y, z, 0, ry, 0, s);
  const leaf = new THREE.Shape(); leaf.moveTo(0, 0);
  leaf.bezierCurveTo(0.12, 0.08, 0.14, 0.3, 0, 0.45); leaf.bezierCurveTo(-0.14, 0.3, -0.12, 0.08, 0, 0);
  for (let i = 0; i < 3; i++) b.extrude(leaf, 0.02, 'pine:l', 0.01, 0, 0.02, 0, -PI / 2 + 0.25, (i / 3) * TAU + 0.4, 0);
  for (let i = 0; i < 3; i++) b.sphere(0.075, 'ceramic:red', Math.cos(i * 2.1) * 0.07, 0.06, Math.sin(i * 2.1) * 0.07, 1, 1, 1, 8);
  b.pop();
}
function candyTube(b, pts, r, key = 'candy', perM = 0.9) {
  const g = b.tube(pts, r, key, 48, 12);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  scaleUV(g, len * perM / (r * 2.2), 1);
  return g;
}
function bulbRing(b, r, y, n, keyCycle = ['glow:red', 'glow:green', 'glow:gold', 'glow:blue']) {
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; b.sphere(0.07, keyCycle[i % keyCycle.length], Math.cos(a) * r, y, Math.sin(a) * r, 1, 1.35, 1, 8); }
}

// ---------------------------------------------------------------- props
export const PROPS = {
  gift(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2, H = s.h, p = pick(rnd, PAPERS), rib = 'ribbon:' + RIBBON_FOR[p];
    const pk = 'paper:' + p;
    b.rbox(W, H - 0.32, D, 0.07, pk, 0, -0.32 - (H - 0.32) / 2, 0, 0, 0, 0, 0.42);
    b.rbox(W + 0.14, 0.36, D + 0.14, 0.08, pk, 0, -0.18, 0, 0, 0, 0, 0.42);
    // two ribbons over the lid and down every face
    b.box(W + 0.17, 0.02, 0.32, rib, 0, 0.006, 0); b.box(0.32, 0.024, D + 0.17, rib, 0, 0.008, 0);
    for (const sx of [-1, 1]) { b.box(0.03, H - 0.32, 0.32, rib, sx * (W / 2 + 0.012), -0.32 - (H - 0.32) / 2, 0); b.box(0.03, 0.36, 0.32, rib, sx * (W / 2 + 0.083), -0.18, 0); }
    for (const sz of [-1, 1]) { b.box(0.32, H - 0.32, 0.03, rib, 0, -0.32 - (H - 0.32) / 2, sz * (D / 2 + 0.012)); b.box(0.32, 0.36, 0.03, rib, 0, -0.18, sz * (D / 2 + 0.083)); }
    bow(b, W / 2 + 0.12, -0.22, 0, PI / 2, rib, 1.2);
    // gift tag
    b.box(0.32, 0.2, 0.015, 'matte:cream', -W / 2 - 0.02, -0.75, D * 0.22, 0, PI / 2, 0.2);
    // patchy snow on the lid
    for (let i = 0; i < 4; i++) b.sphere(0.25 + rnd() * 0.25, 'snow', (rnd() - 0.5) * W * 0.8, -0.04, (rnd() - 0.5) * D * 0.8, 1.4, 0.15, 1.1, 10);
    return { colliders: [box(0, -H / 2, 0, s.hx + 0.05, H / 2, s.hz + 0.05)] };
  },

  house(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2, H = s.h, wallH = H - 0.5;
    b.rbox(W, wallH, D, 0.06, 'ginger', 0, -0.5 - wallH / 2, 0, 0, 0, 0, 0.5);
    b.rbox(W + 0.5, 0.52, D + 0.5, 0.18, 'icing', 0, -0.26, 0);
    snowSlab(b, W + 0.3, D + 0.3, rnd, 0.16);
    // icing drips and gumdrops round the roof
    const per = 2 * (W + D + 1);
    for (let i = 0, n = Math.floor(per / 0.32); i < n; i++) {
      const t = (i / n) * per; let x, z;
      if (t < W + 0.5) { x = -W / 2 - 0.25 + t; z = -D / 2 - 0.27; } else if (t < W + D + 1) { x = W / 2 + 0.27; z = -D / 2 - 0.25 + (t - W - 0.5); }
      else if (t < 2 * W + D + 1.5) { x = W / 2 + 0.25 - (t - W - D - 1); z = D / 2 + 0.27; } else { x = -W / 2 - 0.27; z = D / 2 + 0.25 - (t - 2 * W - D - 1.5); }
      b.sphere(0.1, 'icing', x, -0.52, z, 1, 1.5 + (i % 3) * 0.5, 1, 8);
      if (i % 3 === 0) b.sphere(0.11, 'gum:' + GUMS[i % GUMS.length], x * 1.002, -0.28, z * 1.002, 1, 1, 1, 10);
    }
    // windows: glowing panes with icing frames and mullions
    for (const sz of [-1, 1]) for (let k = 0; k < 2; k++) {
      const x = (k - 0.5) * W * 0.48, y = -1.55, z = sz * (D / 2 + 0.01);
      b.box(0.85, 0.85, 0.02, 'window', x, y, z);
      b.box(0.98, 0.1, 0.08, 'icing', x, y + 0.47, z); b.box(0.98, 0.1, 0.08, 'icing', x, y - 0.47, z);
      b.box(0.1, 0.98, 0.08, 'icing', x - 0.47, y, z); b.box(0.1, 0.98, 0.08, 'icing', x + 0.47, y, z);
      b.box(0.06, 0.85, 0.05, 'icing', x, y, z); b.box(0.85, 0.06, 0.05, 'icing', x, y, z);
      b.box(1.1, 0.14, 0.24, 'snow', x, y - 0.55, z + sz * 0.08);
    }
    // door with candy-cane posts and a wreath
    const dx = W / 2 + 0.02;
    b.rbox(0.06, 1.5, 0.9, 0.03, 'paint:red', dx, -H + 0.75, 0);
    b.sphere(0.06, 'gold', dx + 0.05, -H + 0.75, 0.3, 1, 1, 1, 8);
    for (const sz of [-1, 1]) candyTube(b, [[dx + 0.08, -H, sz * 0.6], [dx + 0.08, -H + 1.7, sz * 0.6]], 0.08);
    b.torus(0.32, 0.1, 'pine', dx + 0.05, -H + 2.0, 0, 0, PI / 2, 0, TAU, 20, 8);
    bow(b, dx + 0.12, -H + 1.75, 0, PI / 2, 'ribbon:red', 0.6);
    // icing corner beads
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = -H + 0.15; y < -0.55; y += 0.26) b.sphere(0.09, 'icing', sx * W / 2, y, sz * D / 2, 1, 1, 1, 8);
    // chimney (left off the lowest house: it blocks the first step up from the plaza)
    const cols = [box(0, -0.26, 0, s.hx + 0.25, 0.26, s.hz + 0.25), box(0, -0.5 - wallH / 2, 0, s.hx, wallH / 2, s.hz)];
    if (!(s.y < 1.5)) {
      const cx = W / 2 - 0.55, cz = -D / 2 + 0.55;
      b.rbox(0.62, 1.2, 0.62, 0.04, 'brick', cx, 0.45, cz, 0, 0, 0, 0.8);
      b.rbox(0.78, 0.16, 0.78, 0.04, 'brick', cx, 1.05, cz);
      b.rbox(0.82, 0.14, 0.82, 0.07, 'snow', cx, 1.18, cz);
      cols.push(box(cx, 0.62, cz, 0.4, 0.62, 0.4));
    }
    return { colliders: cols };
  },

  snowman(b, s, rnd) {
    b.cyl(0.5, 0.52, 0.72, 'paint:black', 0, -0.36, 0, 0, 0, 0, 24);
    b.cyl(0.53, 0.53, 0.14, 'paint:red', 0, -0.6, 0, 0, 0, 0, 24);
    b.cyl(0.82, 0.82, 0.06, 'paint:black', 0, -0.72, 0, 0, 0, 0, 28);
    holly(b, 0.45, -0.55, 0.2, -0.4, 0.8);
    snowDisc(b, 0.5, 0.08);
    b.sphere(0.66, 'snow', 0, -1.3, 0, 1, 0.95, 1, 24);
    b.sphere(0.95, 'snow', 0, -2.45, 0, 1, 0.95, 1, 28);
    b.sphere(1.25, 'snow', 0, -3.9, 0, 1, 0.92, 1, 28);
    // face
    for (const sx of [-1, 1]) b.sphere(0.075, 'coal', sx * 0.22, -1.15, 0.58, 1, 1, 0.6, 8);
    b.cone(0.09, 0.62, 'carrot', 0, -1.3, 0.92, PI / 2, 0, 0, 10);
    for (let i = 0; i < 6; i++) { const a = -0.9 + (i / 5) * 1.8; b.sphere(0.05, 'coal', Math.sin(a) * 0.34, -1.52 - Math.cos(a) * 0.08, 0.55, 1, 1, 1, 6); }
    for (let i = 0; i < 3; i++) b.sphere(0.09, 'coal', 0, -2.1 - i * 0.32, 0.92 - i * 0.02, 1, 1, 0.6, 8);
    // scarf
    b.torus(0.6, 0.13, 'fabric:red', 0, -1.85, 0, PI / 2, 0, 0, TAU, 28, 10);
    b.rbox(0.32, 0.9, 0.1, 0.04, 'fabric:red', 0.35, -2.25, 0.62, 0.25, 0, 0.12);
    for (let i = 0; i < 4; i++) b.box(0.06, 0.12, 0.11, 'fabric:green', 0.3 + i * 0.07, -2.74, 0.68, 0.25, 0, 0.12);
    // stick arms
    for (const sx of [-1, 1]) {
      b.tube([[sx * 0.85, -2.3, 0], [sx * 1.5, -1.85, 0.1], [sx * 2.0, -1.4, 0.05]], 0.05, 'bark', 8, 6);
      b.tube([[sx * 1.7, -1.65, 0.08], [sx * 1.95, -1.75, 0.25]], 0.03, 'bark', 4, 5);
      b.tube([[sx * 1.85, -1.5, 0.05], [sx * 2.05, -1.2, -0.05]], 0.03, 'bark', 4, 5);
    }
    return { colliders: [cyl(0, -0.4, 0, 0.66, 0.4), cyl(0, -1.3, 0, 0.62, 0.5), cyl(0, -2.45, 0, 0.9, 0.7), cyl(0, -3.9, 0, 1.18, 1.0)] };
  },

  sled(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2;
    for (let i = 0; i < 5; i++) b.rbox(W, 0.12, D / 5 - 0.04, 0.03, 'wood:a0402a', 0, -0.06, -D / 2 + (i + 0.5) * (D / 5));
    for (const sz of [-1, 1]) {
      b.rbox(W + 0.1, 0.18, 0.1, 0.04, 'paint:red', 0, -0.2, sz * (D / 2 - 0.05));
      b.tube([[-W / 2 - 0.1, -0.78, sz * (D / 2 - 0.12)], [W / 2, -0.8, sz * (D / 2 - 0.12)], [W / 2 + 0.45, -0.55, sz * (D / 2 - 0.12)], [W / 2 + 0.5, -0.1, sz * (D / 2 - 0.12)], [W / 2 + 0.25, 0.1, sz * (D / 2 - 0.12)]], 0.06, 'brass', 40, 8);
      for (const x of [-W * 0.35, 0, W * 0.35]) b.cyl(0.04, 0.04, 0.58, 'brass', x, -0.5, sz * (D / 2 - 0.12), 0, 0, 0, 8);
    }
    b.tube([[W / 2 + 0.3, 0.05, -D / 2 + 0.1], [W / 2 + 0.9, -0.3, 0], [W / 2 + 0.3, 0.05, D / 2 - 0.1]], 0.025, 'twine', 16, 5);
    b.rbox(0.9, 0.22, D * 0.7, 0.1, 'fabric:green', -W * 0.25, 0.02, 0);
    return { colliders: [box(0, -0.3, 0, s.hx, 0.3, s.hz)] };
  },

  chimney(b, s, rnd) {
    const W = s.hx * 2, H = s.h;
    b.rbox(W - 0.2, H - 0.4, W - 0.2, 0.04, 'brick', 0, -0.4 - (H - 0.4) / 2, 0, 0, 0, 0, 0.6);
    b.rbox(W + 0.05, 0.42, W + 0.05, 0.05, 'brick', 0, -0.21, 0, 0, 0, 0, 0.6);
    snowSlab(b, W, W, rnd, 0.2);
    icicles(b, W + 0.05, W + 0.05, -0.42, rnd);
    b.torus(0.42, 0.13, 'pine', 0, -1.6, W / 2 - 0.08, 0, 0, 0, TAU, 22, 8);
    bow(b, 0, -1.25, W / 2 + 0.02, 0, 'ribbon:red', 0.7);
    // a stocking hung on a nail
    b.rbox(0.36, 0.6, 0.14, 0.08, 'fabric:red', W / 2 - 0.05, -2.3, 0.3, 0, PI / 2, 0);
    b.rbox(0.42, 0.2, 0.16, 0.08, 'fur', W / 2 - 0.05, -1.97, 0.3, 0, PI / 2, 0);
    b.rbox(0.36, 0.2, 0.14, 0.08, 'fabric:red', W / 2 - 0.05, -2.55, 0.12, 0, PI / 2, 0);
    return { colliders: [box(0, -H / 2, 0, s.hx, H / 2, s.hz)] };
  },

  lamp(b, s, rnd) {
    const H = s.h;
    b.cyl(0.1, 0.12, H - 1.2, 'iron', 0, -1.2 - (H - 1.2) / 2, 0, 0, 0, 0, 10);
    b.cyl(0.24, 0.32, 0.5, 'iron', 0, -H + 0.25, 0, 0, 0, 0, 12);
    b.cyl(0.18, 0.12, 0.25, 'iron', 0, -1.3, 0, 0, 0, 0, 10);
    // lantern: glowing glass, iron frame, roof cap
    b.cyl(0.28, 0.22, 0.75, 'window', 0, -0.78, 0, 0, PI / 4, 0, 4);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.box(0.04, 0.8, 0.04, 'iron', Math.cos(a) * 0.27, -0.78, Math.sin(a) * 0.27); }
    b.cyl(0.55, 0.32, 0.36, 'iron', 0, -0.2, 0, 0, PI / 4, 0, 4);
    snowDisc(b, 0.42, 0.1);
    // spiral garland with bulbs
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * TAU * 5; pts.push([Math.cos(a) * 0.17, -1.4 - t * (H - 2.2), Math.sin(a) * 0.17]); }
    b.tube(pts, 0.07, 'pine:l', 120, 6);
    for (let i = 0; i < 40; i += 3) b.sphere(0.06, ['glow:red', 'glow:gold', 'glow:green'][i % 3], pts[i][0] * 1.5, pts[i][1], pts[i][2] * 1.5, 1, 1.3, 1, 6);
    bow(b, 0, -1.45, 0.2, 0, 'ribbon:red', 0.8);
    return { colliders: [cyl(0, -0.2, 0, 0.55, 0.2), cyl(0, -0.8, 0, 0.32, 0.4), cyl(0, -H / 2 - 0.6, 0, 0.14, H / 2 - 0.6)], light: { y: -0.78, color: '#ffb35a' } };
  },

  tree(b, s, rnd) {
    const H = s.h, tiers = 5, R0 = H * 0.3;
    b.cyl(0.32, 0.42, H * 0.25, 'bark', 0, -H + H * 0.125, 0, 0, 0, 0, 10);
    let y = -H + H * 0.18;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, r = R0 * (1 - t * 0.72), th = H * 0.27 * (1 - t * 0.3);
      b.cone(r, th, 'pine', 0, y + th / 2, 0, 0, i * 0.5, 0, 18);
      b.cone(r * 0.82, th * 0.55, 'snow', 0, y + th * 0.62, 0, 0, i * 0.5 + 0.17, 0, 18);
      for (let k = 0; k < 6 + (tiers - i) * 2; k++) {
        const a = rnd() * TAU, hh = rnd() * 0.6, rr = r * (1 - hh) * 0.95;
        const key = rnd() < 0.55 ? 'bauble:' + pick(rnd, BAUBLE_COLORS) : pick(rnd, ['glow:gold', 'glow:red', 'glow:white', 'glow:blue']);
        b.sphere(key.startsWith('glow') ? 0.08 : 0.16 + rnd() * 0.08, key, Math.cos(a) * rr, y + th * hh, Math.sin(a) * rr, 1, 1, 1, 10);
      }
      y += th * 0.62;
    }
    b.extrude(starShape(0.55, 0.25), 0.14, 'gold', 0.04, 0, y + 0.55, 0);
    b.sphere(0.12, 'glow:gold', 0, y + 0.55, 0, 1, 1, 1, 8);
    return { colliders: [cyl(0, -H * 0.82, 0, R0 * 0.75, H * 0.12), cyl(0, -H * 0.5, 0, R0 * 0.45, H * 0.2), cyl(0, -H * 0.22, 0, R0 * 0.2, H * 0.12)] };
  },

  block(b, s, rnd) {
    const S = s.hx * 2;
    const FACES = [['N', 'c8202c', 'fff4e0'], ['O', '1f8a4c', 'fff4e0'], ['E', '2a5fc0', 'ffe066'], ['L', 'f1bf2c', 'c8202c'], ['J', '7d46c0', 'fff4e0'], ['Y', 'ee7a22', 'fff4e0']];
    const o = Math.floor(rnd() * 6);
    b.rbox(S, S * 2 > s.h ? S : S, S, 0.12, 'paint:cream', 0, -S / 2, 0);
    const f = (i) => 'abc:' + FACES[(o + i) % 6].join('-');
    b.plane(S * 0.86, S * 0.86, f(0), 0, -S / 2, S / 2 + 0.004);
    b.plane(S * 0.86, S * 0.86, f(1), S / 2 + 0.004, -S / 2, 0, 0, PI / 2, 0);
    b.plane(S * 0.86, S * 0.86, f(2), 0, -S / 2, -S / 2 - 0.004, 0, PI, 0);
    b.plane(S * 0.86, S * 0.86, f(3), -S / 2 - 0.004, -S / 2, 0, 0, -PI / 2, 0);
    b.plane(S * 0.86, S * 0.86, f(4), 0, 0.004, 0, -PI / 2, 0, 0);
    // a second, smaller block underneath, turned, so the stack reads as toys
    const S2 = S * 0.8;
    b.push(0, -S, 0, 0, 0.5 + rnd(), 0);
    b.rbox(S2, S2, S2, 0.1, 'paint:cream', 0, -S2 / 2, 0);
    b.plane(S2 * 0.86, S2 * 0.86, f(5), 0, -S2 / 2, S2 / 2 + 0.004);
    b.plane(S2 * 0.86, S2 * 0.86, f(2), S2 / 2 + 0.004, -S2 / 2, 0, 0, PI / 2, 0);
    b.plane(S2 * 0.86, S2 * 0.86, f(3), 0, -S2 / 2, -S2 / 2 - 0.004, 0, PI, 0);
    b.plane(S2 * 0.86, S2 * 0.86, f(1), -S2 / 2 - 0.004, -S2 / 2, 0, 0, -PI / 2, 0);
    b.pop();
    return { colliders: [box(0, -S / 2, 0, s.hx, S / 2, s.hz), cyl(0, -S - S2 / 2, 0, S2 * 0.55, S2 / 2)] };
  },

  drum(b, s, rnd) {
    const r = s.r, H = s.h, col = pick(rnd, ['red', 'blue', 'green']);
    b.cyl(r, r, H - 0.16, 'paint:' + col, 0, -H / 2, 0, 0, 0, 0, 32, true);
    b.cyl(r - 0.01, r - 0.01, 0.03, 'matte:cream', 0, -0.03, 0, 0, 0, 0, 32);
    b.cyl(r - 0.01, r - 0.01, 0.03, 'matte:cream', 0, -H + 0.03, 0, 0, 0, 0, 32);
    for (const y of [-0.06, -H + 0.06]) b.torus(r + 0.02, 0.085, 'paint:white', 0, y, 0, PI / 2, 0, 0, TAU, 40, 8);
    const zig = []; const n = 10;
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU; zig.push([Math.cos(a) * (r + 0.03), i % 2 ? -H + 0.16 : -0.16, Math.sin(a) * (r + 0.03)]); }
    for (let i = 0; i < zig.length - 1; i++) b.tube([zig[i], zig[i + 1]], 0.025, 'gold', 2, 5);
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU; b.sphere(0.05, 'gold', Math.cos(a) * (r + 0.1), i % 2 ? -H + 0.12 : -0.12, Math.sin(a) * (r + 0.1), 1, 1, 1, 6); }
    // drumsticks resting against the side
    for (const k of [-1, 1]) { b.cyl(0.035, 0.04, 1.3, 'wood', r + 0.12, -0.8, k * 0.25, 0, 0, k * 0.15 + 0.1, 8); b.sphere(0.07, 'wood', r + 0.04, -0.2, k * 0.33, 1, 1, 1, 8); }
    return { colliders: [cyl(0, -H / 2, 0, r + 0.05, H / 2)], bouncy: true };
  },

  train(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2, H = s.h, col = pick(rnd, ['red', 'blue', 'green']);
    b.rbox(W + 0.1, 0.14, D + 0.2, 0.05, 'paint:black', 0, -0.07, 0);
    b.rbox(W - 0.1, H - 0.6, D, 0.08, 'paint:' + col, 0, -0.14 - (H - 0.6) / 2, 0);
    for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) b.rbox(0.42, 0.36, 0.02, 0.04, 'window', -W / 2 + 0.45 + k * (W - 0.8) / 2, -0.5, sz * (D / 2 + 0.005));
    b.box(W - 0.05, 0.05, D + 0.04, 'gold', 0, -0.24, 0);
    b.box(W - 0.05, 0.05, D + 0.04, 'gold', 0, -H + 0.5, 0);
    b.rbox(W + 0.2, 0.22, D - 0.2, 0.04, 'iron', 0, -H + 0.35, 0);
    for (const sz of [-1, 1]) for (const x of [-W * 0.32, W * 0.32]) {
      b.cyl(0.3, 0.3, 0.12, 'paint:red', x, -H + 0.25, sz * (D / 2 - 0.02), PI / 2, 0, 0, 20);
      b.cyl(0.12, 0.12, 0.14, 'gold', x, -H + 0.25, sz * (D / 2 + 0.01), PI / 2, 0, 0, 12);
    }
    for (const sx of [-1, 1]) { b.cyl(0.08, 0.08, 0.2, 'iron', sx * (W / 2 + 0.15), -H + 0.4, 0.3, 0, 0, PI / 2, 8); b.cyl(0.08, 0.08, 0.2, 'iron', sx * (W / 2 + 0.15), -H + 0.4, -0.3, 0, 0, PI / 2, 8); }
    return { colliders: [box(0, -H / 2, 0, s.hx, H / 2, s.hz)] };
  },

  top(b, s, rnd) {
    const r = s.r;
    const bands = [['paint:red', -1.6, -1.0], ['paint:yellow', -1.0, -0.55], ['paint:blue', -0.55, -0.22], ['paint:white', -0.22, 0]];
    const prof = (y) => (y < -1.45 ? 0.08 + (y + 1.6) * 0.6 : y < -0.3 ? 0.2 + ((y + 1.45) / 1.15) * (r - 0.2) : r * (1 - Math.pow((y + 0.3) / 0.3, 4) * 0.06));
    for (const [key, y0, y1] of bands) { const pts = []; for (let i = 0; i <= 8; i++) { const y = y0 + (y1 - y0) * (i / 8); pts.push([prof(y), y]); } b.lathe(pts, key, 0, 0, 0, 40); }
    b.circle(r * 0.99, 'swirl:b', 0, 0.002, 0);
    b.cone(0.09, 0.3, 'gold', 0, -1.72, 0, PI, 0, 0, 10);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; b.sphere(0.05, i % 2 ? 'glow:gold' : 'glow:red', Math.cos(a) * (r + 0.01), -0.12, Math.sin(a) * (r + 0.01), 1, 1, 1, 6); }
    return { colliders: [cyl(0, -0.15, 0, r, 0.15), cyl(0, -0.75, 0, r * 0.7, 0.45)] };
  },

  nutcracker(b, s, rnd) {
    const H = s.h, top = 0;
    // hat
    b.cyl(0.5, 0.48, 1.05, 'paint:black', 0, -0.52, 0, 0, 0, 0, 24);
    snowDisc(b, 0.46, 0.06);
    b.cyl(0.5, 0.5, 0.12, 'gold', 0, -0.96, 0, 0, 0, 0, 24);
    b.extrude(starShape(0.18, 0.08), 0.04, 'gold', 0.02, 0, -0.55, 0.5);
    b.sphere(0.13, 'fabric:red', 0.42, -0.25, 0.1, 0.8, 1.8, 0.8, 10);
    // head
    b.cyl(0.38, 0.38, 0.75, 'skin', 0, -1.45, 0, 0, 0, 0, 20);
    for (const sx of [-1, 1]) { b.sphere(0.07, 'coal', sx * 0.14, -1.32, 0.34, 1, 1, 0.5, 8); b.sphere(0.08, 'paint:pink', sx * 0.22, -1.5, 0.32, 1, 0.8, 0.4, 8); b.box(0.16, 0.04, 0.04, 'coal', sx * 0.15, -1.2, 0.36); }
    b.sphere(0.08, 'skin', 0, -1.42, 0.4, 1, 1.2, 1, 8);
    b.box(0.3, 0.12, 0.08, 'paint:white', 0, -1.64, 0.36);
    b.add(new THREE.SphereGeometry(0.4, 16, 10, 0, TAU, PI * 0.45, PI * 0.55), 'beard', 0, -1.55, 0.03, 0, 0, 0, 1, 0.9, 1.05);
    b.sphere(0.16, 'beard', 0, -1.28, 0.33, 1.6, 0.4, 0.6, 10);
    // body
    b.cyl(0.52, 0.46, 1.35, 'paint:red', 0, -2.5, 0, 0, 0, 0, 24);
    b.cyl(0.54, 0.54, 0.14, 'paint:white', 0, -3.1, 0, 0, 0, 0, 24);
    b.box(0.08, 1.3, 0.05, 'gold', 0, -2.5, 0.5);
    for (let i = 0; i < 4; i++) b.sphere(0.05, 'gold', 0.12, -2.0 - i * 0.28, 0.5, 1, 1, 1, 8), b.sphere(0.05, 'gold', -0.12, -2.0 - i * 0.28, 0.5, 1, 1, 1, 8);
    for (const sx of [-1, 1]) {
      b.sphere(0.2, 'gold', sx * 0.52, -1.9, 0, 1.2, 0.5, 1, 10);
      b.cyl(0.14, 0.12, 1.0, 'paint:red', sx * 0.66, -2.4, 0.05, 0, 0, sx * 0.1, 12);
      b.sphere(0.14, 'paint:white', sx * 0.72, -2.95, 0.08, 1, 1, 1, 10);
    }
    // legs and boots on a plinth
    for (const sx of [-1, 1]) { b.cyl(0.17, 0.16, 1.15, 'paint:navy', sx * 0.22, -3.75, 0, 0, 0, 0, 12); b.rbox(0.34, 0.3, 0.55, 0.1, 'paint:black', sx * 0.22, -4.45, 0.08); }
    b.cyl(0.75, 0.82, 0.25, 'paint:green', 0, -H + 0.12, 0, 0, 0, 0, 28);
    b.torus(0.78, 0.04, 'gold', 0, -H + 0.25, 0, PI / 2, 0, 0, TAU, 32, 6);
    return { colliders: [cyl(0, -0.55, 0, 0.56, 0.55), cyl(0, -1.5, 0, 0.42, 0.42), cyl(0, -2.7, 0, 0.56, 0.8), cyl(0, -4.4, 0, 0.5, 0.8)] };
  },

  horse(b, s, rnd) {
    const H = s.h;
    b.push(0, -0.75, 0);
    b.sphere(0.5, 'paint:white', 0, 0, 0, 1.9, 0.9, 0.8, 18);
    for (let i = 0; i < 8; i++) b.sphere(0.08, 'paint:black', (rnd() - 0.5) * 1.4, (rnd() - 0.2) * 0.3, (rnd() < 0.5 ? -1 : 1) * 0.38, 1, 1, 0.3, 6);
    b.cyl(0.18, 0.24, 0.8, 'paint:white', 0.85, 0.45, 0, 0, 0, -0.6, 12);
    b.rbox(0.36, 0.7, 0.32, 0.12, 'paint:white', 1.15, 0.85, 0, 0, 0, -1.1);
    b.box(0.12, 0.7, 0.1, 'paint:black', 0.75, 0.75, 0, 0, 0, -0.6);
    for (const sz of [-1, 1]) b.sphere(0.04, 'coal', 1.25, 0.95, sz * 0.16, 1, 1, 1, 6);
    b.cone(0.08, 0.22, 'paint:white', 1.0, 1.15, 0.1, 0, 0, -0.3, 6); b.cone(0.08, 0.22, 'paint:white', 1.0, 1.15, -0.1, 0, 0, -0.3, 6);
    b.rbox(0.7, 0.12, 0.7, 0.05, 'paint:red', 0, 0.42, 0);
    b.tube([[-0.9, 0.1, 0], [-1.3, -0.2, 0], [-1.25, -0.6, 0]], 0.08, 'paint:black', 10, 6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(0.07, 0.07, 0.75, 'paint:white', sx * 0.55, -0.55, sz * 0.22, 0, 0, sx * 0.25, 8);
    for (const sz of [-1, 1]) b.tube([[-1.4, -0.75, sz * 0.22], [-0.7, -0.98, sz * 0.22], [0, -1.02, sz * 0.22], [0.7, -0.98, sz * 0.22], [1.4, -0.75, sz * 0.22]], 0.07, 'paint:red', 24, 6);
    b.pop();
    return { colliders: [box(0, -0.4, 0, s.hx, 0.4, s.hz), box(0, -1.2, 0, 1.3, 0.4, 0.4)] };
  },

  cane(b, s, rnd) {
    const H = s.h, r = 0.42;
    candyTube(b, [[0, -0.05, 0], [0, -H * 0.5, 0], [0, -H + 0.5, 0], [0, -H + 0.05, 0.25], [0, -H - 0.05, 0.7], [0, -H + 0.2, 1.15], [0, -H + 0.7, 1.25]], r, rnd() < 0.7 ? 'candy' : 'candyb');
    b.circle(r, 'hardcandy', 0, -0.05, 0);
    snowDisc(b, r + 0.02, 0.12);
    bow(b, 0, -0.55, r + 0.04, 0, 'ribbon:green', 0.9);
    return { colliders: [cyl(0, -H / 2, 0, s.r, H / 2)] };
  },

  peppermint(b, s, rnd) {
    const r = s.r, h = s.h, key = rnd() < 0.7 ? 'mint' : 'mintg';
    b.lathe([[0, -h], [r - 0.08, -h], [r, -h + 0.08], [r, -0.08], [r - 0.08, 0], [0, 0]], 'hardcandy', 0, 0, 0, 40);
    b.circle(r - 0.02, key, 0, 0.002, 0);
    b.circle(r - 0.02, key, 0, -h - 0.002, 0, PI / 2);
    for (const sx of [-1, 1]) {
      b.cone(0.38, 0.75, 'wrapper', sx * (r + 0.32), -h / 2, 0, 0, 0, sx * PI / 2, 12);
      b.sphere(0.07, 'wrapper', sx * (r - 0.02), -h / 2, 0, 1, 1, 1, 8);
    }
    return { colliders: [cyl(0, -h / 2, 0, r, h / 2)] };
  },

  gumdrop(b, s, rnd) {
    const k = 'gum:' + pick(rnd, GUMS), r = s.r, h = s.h;
    b.lathe([[0, -h], [r - 0.05, -h], [r + 0.02, -h + 0.08], [r, -h * 0.55], [r * 0.85, -h * 0.22], [r * 0.6, -0.05], [r * 0.3, 0], [0, 0.0]], k, 0, 0, 0, 36);
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, t = rnd(); b.box(0.05, 0.05, 0.05, 'icing', Math.cos(a) * r * (0.35 + t * 0.6), -h * t * 0.7 - 0.01, Math.sin(a) * r * (0.35 + t * 0.6), rnd() * 3, rnd() * 3, 0); }
    return { colliders: [cyl(0, -h / 2, 0, r, h / 2)], bouncy: true };
  },

  lollipop(b, s, rnd) {
    const r = s.r, h = s.h, k = 'swirl:' + (rnd() < 0.5 ? 'a' : 'b');
    b.lathe([[0, -h], [r - 0.08, -h], [r, -h + 0.08], [r, -0.08], [r - 0.08, 0], [0, 0]], 'hardcandy', 0, 0, 0, 40);
    b.circle(r - 0.02, k, 0, 0.002, 0);
    b.circle(r - 0.02, k, 0, -h - 0.002, 0, PI / 2);
    b.cyl(0.09, 0.09, 3.6, 'paint:white', 0, -h - 1.8, 0, 0, 0, 0, 10);
    bow(b, 0, -h - 0.25, 0.1, 0, 'ribbon:' + pick(rnd, ['red', 'gold', 'purple']), 0.9);
    return { colliders: [cyl(0, -h / 2, 0, r, h / 2), cyl(0, -h - 1.8, 0, 0.12, 1.8)] };
  },

  canebeam(b, s, rnd) {
    const L = s.hx, r = s.hz;
    candyTube(b, [[-L, -r, 0], [0, -r, 0], [L - 0.45, -r, 0], [L - 0.05, -r - 0.12, 0], [L + 0.2, -r - 0.55, 0], [L + 0.05, -r - 1.0, 0], [L - 0.35, -r - 1.1, 0]], r, rnd() < 0.7 ? 'candy' : 'candyb');
    b.circle(r, 'hardcandy', -L, -r, 0, 0, -PI / 2, 0);
    for (let i = 0; i < 3; i++) b.sphere(0.2 + rnd() * 0.12, 'snow', (rnd() - 0.5) * L * 1.4, -0.04, 0, 1.6, 0.3, 0.85, 10);
    return { colliders: [box(0, -r, 0, L, r, r)] };
  },

  iceblock(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2, H = s.h;
    b.rbox(W, H - 0.1, D, 0.14, 'ice', 0, -0.1 - (H - 0.1) / 2, 0, 0, 0, 0, 0.5);
    b.rbox(W * 0.55, (H - 0.1) * 0.55, D * 0.55, 0.12, 'icecore', 0, -0.1 - (H - 0.1) / 2, 0, rnd() * 0.3, rnd(), 0);
    snowSlab(b, W - 0.06, D - 0.06, rnd, 0.16);
    icicles(b, W, D, -H, rnd, 1.2);
    return { colliders: [box(0, -H / 2, 0, s.hx, H / 2, s.hz)], ice: true };
  },

  icicle(b, s, rnd) {
    const H = s.h;
    b.cyl(0.6, 0.5, H, 'ice', 0, -H / 2, 0, 0, rnd(), 0, 6);
    b.cone(0.5, 1.6, 'ice', 0, -H - 0.8, 0, PI, rnd(), 0, 6);
    b.cyl(0.35, 0.35, H * 0.8, 'icecore', 0, -H * 0.5, 0, 0, 0, 0, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + rnd(), hh = 1.2 + rnd() * 1.6, y = -0.6 - rnd() * (H - 1.2);
      b.cyl(0.22, 0.2, hh, 'ice', Math.cos(a) * 0.68, y, Math.sin(a) * 0.68, (rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3, 6);
      b.cone(0.2, 0.5, 'ice', Math.cos(a) * 0.68, y - hh / 2 - 0.25, Math.sin(a) * 0.68, PI, 0, 0, 6);
    }
    snowDisc(b, 0.6, 0.14);
    return { colliders: [cyl(0, -H / 2, 0, s.r, H / 2)] };
  },

  floe(b, s, rnd) {
    const sh = new THREE.Shape(), n = 9;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 0.85 + rnd() * 0.25; const x = Math.cos(a) * s.hx * 1.12 * k, y = Math.sin(a) * s.hz * 1.12 * k; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    sh.closePath();
    b.extrude(sh, s.h - 0.15, 'icecore', 0.08, 0, -0.15 - (s.h - 0.15) / 2, 0, -PI / 2, 0, 0);
    b.extrude(sh, 0.12, 'snow', 0.06, 0, -0.08, 0, -PI / 2, 0, 0, 1.0);
    for (let i = 0; i < 7; i++) { const a = rnd() * TAU, rr = rnd() * 0.8; const L = 0.6 + rnd() * 1.2; b.cone(0.25 + rnd() * 0.2, L, 'ice', Math.cos(a) * s.hx * rr, -s.h - L / 2 + 0.1, Math.sin(a) * s.hz * rr, PI, 0, 0, 6); }
    return { colliders: [box(0, -s.h / 2, 0, s.hx, s.h / 2, s.hz)], ice: true };
  },

  crystal(b, s, rnd) {
    const H = s.h, key = rnd() < 0.6 ? 'crystal' : 'crystalp';
    b.cyl(0.8, 0.72, H, key, 0, -H / 2, 0, 0, 0, 0, 6);
    b.cone(0.72, 1.2, key, 0, -H - 0.6, 0, PI, 0, 0, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rnd() * 0.4, L = 0.8 + rnd() * 1.6, y = -H * (0.3 + rnd() * 0.6);
      b.push(Math.cos(a) * 0.8, y, Math.sin(a) * 0.8, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      b.cyl(0.16, 0.18, L, key, 0, 0, 0, 0, 0, 0, 6); b.cone(0.16, 0.35, key, 0, L / 2 + 0.17, 0, 0, 0, 0, 6);
      b.pop();
    }
    snowDisc(b, 0.74, 0.12);
    return { colliders: [cyl(0, -H / 2, 0, s.r, H / 2)], light: { y: -H / 2, color: key === 'crystal' ? '#5fdcff' : '#c07bff' } };
  },

  sleigh(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2;
    b.rbox(W, 0.5, D - 0.16, 0.12, 'paint:red', 0, -0.4, 0);
    b.rbox(W - 0.2, 0.12, D - 0.3, 0.05, 'fabric:red', 0, -0.06, 0);
    const side = new THREE.Shape();
    side.moveTo(-W / 2, -0.75); side.lineTo(W / 2 - 0.1, -0.75);
    side.quadraticCurveTo(W / 2 + 0.55, -0.7, W / 2 + 0.55, 0.15); side.quadraticCurveTo(W / 2 + 0.55, 0.65, W / 2 + 0.15, 0.6);
    side.quadraticCurveTo(W / 2 - 0.05, 0.45, W / 2 - 0.2, 0.02); side.lineTo(-W / 2 + 0.1, 0.02);
    side.quadraticCurveTo(-W / 2 - 0.15, 0.15, -W / 2 - 0.1, -0.3); side.closePath();
    for (const sz of [-1, 1]) {
      b.extrude(side, 0.1, 'paint:red', 0.03, 0, 0, sz * (D / 2 - 0.05));
      b.tube([[-W / 2, 0.02, sz * (D / 2 + 0.01)], [W / 2 - 0.2, 0.04, sz * (D / 2 + 0.01)], [W / 2 + 0.1, 0.5, sz * (D / 2 + 0.01)], [W / 2 + 0.45, 0.45, sz * (D / 2 + 0.01)]], 0.035, 'gold', 30, 6);
      b.tube([[-W / 2 - 0.2, -1.05, sz * (D / 2 - 0.15)], [W / 2, -1.08, sz * (D / 2 - 0.15)], [W / 2 + 0.6, -0.9, sz * (D / 2 - 0.15)], [W / 2 + 0.75, -0.45, sz * (D / 2 - 0.15)], [W / 2 + 0.5, -0.3, sz * (D / 2 - 0.15)]], 0.055, 'gold', 40, 8);
      for (const x of [-W * 0.3, W * 0.25]) b.cyl(0.035, 0.035, 0.35, 'gold', x, -0.9, sz * (D / 2 - 0.15), 0, 0, 0, 8);
    }
    for (let i = 0; i < 6; i++) b.sphere(0.07, 'glow:gold', -W / 2 + 0.2 + i * (W - 0.3) / 5, -0.35, D / 2 + 0.02, 1, 1, 1, 6);
    return { colliders: [box(0, -0.45, 0, s.hx, 0.45, s.hz)] };
  },

  chair(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2;
    for (let i = 0; i < 4; i++) b.rbox(W, 0.08, D / 4 - 0.03, 0.03, 'wood:6a3f22', 0, -0.06, -D / 2 + (i + 0.5) * D / 4);
    b.box(W + 0.1, 0.06, 0.08, 'iron', 0, -0.15, -D / 2); b.box(W + 0.1, 0.06, 0.08, 'iron', 0, -0.15, D / 2);
    for (let i = 0; i < 3; i++) b.rbox(W, 0.14, 0.05, 0.02, 'wood:6a3f22', 0, 0.25 + i * 0.22, -D / 2 - 0.05, -0.12, 0, 0);
    for (const sx of [-1, 1]) {
      b.tube([[sx * (W / 2 + 0.04), -0.1, D / 2], [sx * (W / 2 + 0.06), 0.35, D / 2 - 0.1], [sx * (W / 2 + 0.06), 0.4, -D / 2 + 0.1], [sx * (W / 2 + 0.04), 0.9, -D / 2 - 0.1]], 0.035, 'iron', 16, 6);
    }
    b.tube([[-W / 2 - 0.04, 0.9, -D / 2 - 0.1], [0, 1.1, -D / 2 - 0.15], [W / 2 + 0.04, 0.9, -D / 2 - 0.1]], 0.04, 'iron', 12, 6);
    b.tube([[0, 1.1, -D / 2 - 0.15], [0, 2.5, -0.4], [0, 4.6, 0]], 0.05, 'iron', 16, 6);
    b.cyl(0.14, 0.14, 0.35, 'paint:yellow', 0, 4.6, 0, 0, 0, PI / 2, 10);
    return { colliders: [box(0, -0.1, 0, s.hx, 0.1, s.hz)] };
  },

  hay(b, s, rnd) {
    const W = s.hx * 2, D = s.hz * 2, H = s.h;
    b.rbox(W, H, D, 0.22, 'hay', 0, -H / 2, 0, 0, 0, 0, 0.7);
    for (const x of [-W * 0.27, W * 0.27]) b.rbox(0.05, H + 0.02, D + 0.02, 0.02, 'twine', x, -H / 2, 0);
    for (let i = 0; i < 18; i++) { const a = rnd() * TAU; b.box(0.02, 0.02, 0.3 + rnd() * 0.3, 'hay', (rnd() - 0.5) * W, -H + rnd() * H, D / 2 * (rnd() < 0.5 ? -1 : 1), rnd(), a, rnd()); }
    snowSlab(b, W - 0.1, D - 0.1, rnd, 0.14);
    return { colliders: [box(0, -H / 2, 0, s.hx, H / 2, s.hz)] };
  },

  bell(b, s, rnd) {
    b.lathe([[0, -1.9], [1.22, -1.9], [1.32, -1.84], [1.28, -1.7], [1.06, -1.25], [0.9, -0.7], [0.84, -0.25], [0.74, -0.04], [0.6, 0], [0, 0]], 'gold', 0, 0, 0, 40);
    b.torus(1.27, 0.07, 'gold', 0, -1.8, 0, PI / 2, 0, 0, TAU, 48, 8);
    b.sphere(0.28, 'brass', 0, -1.95, 0, 1, 1, 1, 14);
    b.torus(0.84, 0.05, 'ribbon:red', 0, -0.55, 0, PI / 2, 0, 0, TAU, 40, 6);
    bow(b, 0, -0.55, 0.86, 0, 'ribbon:red', 1.1);
    holly(b, 0.75, -0.5, 0.5, 0.6, 1.3);
    return { colliders: [cyl(0, -0.4, 0, s.r, 0.4), cyl(0, -1.4, 0, 1.15, 0.5)], rope: true };
  },

  cloud(b, s, rnd) {
    const R = s.r, key = rnd() < 0.7 ? 'cloud' : 'cloudpink';
    b.sphere(R, key, 0, -R * 0.36, 0, 1, 0.36, 1, 24);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rnd() * 0.4, rr = R * (0.7 + rnd() * 0.25), pr = R * (0.38 + rnd() * 0.18);
      b.sphere(pr, key, Math.cos(a) * rr, -pr * 0.9 - 0.08, Math.sin(a) * rr, 1, 0.85, 1, 14);
    }
    for (let i = 0; i < 5; i++) { const a = rnd() * TAU, rr = R * rnd() * 0.6; b.sphere(R * 0.45, key, Math.cos(a) * rr, -R * 0.75, Math.sin(a) * rr, 1, 0.8, 1, 12); }
    for (let i = 0; i < 8; i++) { const a = rnd() * TAU, rr = R * (0.2 + rnd() * 0.7); b.sphere(0.05, 'glow:white', Math.cos(a) * rr, 0.06 + rnd() * 0.15, Math.sin(a) * rr, 1, 1, 1, 6); }
    return { colliders: [cyl(0, -0.45, 0, R * 0.95, 0.45)] };
  },

  cookie(b, s, rnd) {
    const r = s.r, h = s.h;
    if (!s.decor && rnd() < 0.55 || s.decor && rnd() < 0.3) {
      b.lathe([[0, -h], [r - 0.08, -h], [r, -h + 0.08], [r, -0.06], [r - 0.06, 0], [0, 0]], 'cookieside', 0, 0, 0, 36);
      b.circle(r - 0.04, 'cookie', 0, 0.003, 0);
      return { colliders: [cyl(0, -h / 2, 0, r, h / 2)] };
    }
    const sc = r / 1.25;
    b.push(0, -h / 2, 0, 0, rnd() * TAU, 0);
    b.extrude(gingerManShape(sc), h - 0.1, 'ginger', 0.05, 0, 0, 0, -PI / 2, 0, 0, 0.5);
    // icing squiggles on the arms and legs, gum buttons, face
    const zig = (x0, z0, x1, z1) => { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6, k = i % 2 ? 0.08 : -0.08; pts.push([x0 + (x1 - x0) * t + k * (z1 - z0) * 0.6, h / 2 + 0.01, -(z0 + (z1 - z0) * t) - k * (x1 - x0) * 0.6]); } b.tube(pts, 0.035, 'icing', 24, 5); };
    zig(0.75 * sc, 0.5 * sc, 1.05 * sc, 0.42 * sc); zig(-0.75 * sc, 0.5 * sc, -1.05 * sc, 0.42 * sc);
    zig(0.5 * sc, -0.85 * sc, 0.7 * sc, -1.1 * sc); zig(-0.5 * sc, -0.85 * sc, -0.7 * sc, -1.1 * sc);
    for (let i = 0; i < 3; i++) b.sphere(0.1 * sc, 'gum:' + ['red', 'green', 'yellow'][i], 0, h / 2 + 0.02, -(0.45 - i * 0.32) * sc, 1, 0.5, 1, 10);
    for (const sx of [-1, 1]) b.sphere(0.06 * sc, 'icing', sx * 0.14 * sc, h / 2 + 0.02, -1.22 * sc, 1, 0.5, 1, 8);
    b.tube([[-0.16 * sc, h / 2 + 0.01, -1.02 * sc], [0, h / 2 + 0.01, -0.95 * sc], [0.16 * sc, h / 2 + 0.01, -1.02 * sc]], 0.025, 'icing', 8, 5);
    b.pop();
    return { colliders: [cyl(0, -h / 2, 0, r * 0.62, h / 2), cyl(0, -h / 2, 0, r * 0.95, h / 2 - 0.02)] };
  },

  mug(b, s, rnd) {
    const r = s.r, H = s.h, col = pick(rnd, ['red', 'green', 'white', 'blue']);
    b.lathe([[0, -H], [r - 0.08, -H], [r, -H + 0.08], [r + 0.02, -0.06], [r - 0.02, 0.0], [r - 0.1, 0.0], [r - 0.12, -0.1], [r - 0.12, -0.12]], 'ceramic:' + col, 0, 0, 0, 40);
    b.circle(r - 0.11, 'cocoa', 0, -0.1, 0);
    b.torus(0.48, 0.12, 'ceramic:' + col, r + 0.28, -H * 0.5, 0, 0, 0, 0, TAU, 28, 10);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; b.sphere(0.05, col === 'white' ? 'paint:red' : 'paint:white', Math.cos(a) * (r + 0.02), -H * 0.35 - (i % 2) * 0.12, Math.sin(a) * (r + 0.02), 0.6, 1, 0.6, 6); }
    for (let i = 0; i < 4; i++) { const a = rnd() * TAU, rr = rnd() * (r - 0.4); b.rbox(0.28, 0.24, 0.28, 0.07, 'marsh:white', Math.cos(a) * rr, -0.05, Math.sin(a) * rr, rnd(), rnd(), rnd()); }
    candyTube(b, [[-r * 0.55, -0.9, r * 0.3], [-r * 0.7, 0.4, r * 0.4], [-r * 0.75, 0.75, r * 0.38], [-r * 0.5, 0.95, r * 0.33], [-r * 0.3, 0.8, r * 0.3]], 0.07);
    return { colliders: [cyl(0, -H / 2, 0, r, H / 2)] };
  },

  cupcake(b, s, rnd) {
    const r = s.r, liner = pick(rnd, ['pink', 'teal', 'yellow', 'purple']), fr = pick(rnd, ['pink', 'white', 'mint']);
    const g = new THREE.CylinderGeometry(r, r * 0.78, 1.15, 64, 1, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 24) * 0.035; p.setXYZ(i, x * k, p.getY(i), z * k); }
    g.computeVertexNormals();
    b.add(g, 'paint:' + liner, 0, -1.9 + 0.575, 0);
    b.circle(r * 0.78, 'paint:' + liner, 0, -1.9, 0, PI / 2);
    b.sphere(r * 1.02, 'cake', 0, -0.75, 0, 1, 0.32, 1, 28);
    b.lathe([[0, 0.0], [r * 0.5, -0.02], [r * 0.85, -0.1], [r * 1.08, -0.3], [r * 1.08, -0.45], [r * 0.9, -0.55], [0, -0.55]], 'frosting:' + fr, 0, 0, 0, 40);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; b.sphere(0.16, 'frosting:' + fr, Math.cos(a) * r * 1.0, -0.42, Math.sin(a) * r * 1.0, 1, 0.9, 1, 10); }
    for (let i = 0; i < 46; i++) { const a = rnd() * TAU, rr = Math.sqrt(rnd()) * r * 0.85; b.cyl(0.025, 0.025, 0.13, 'paint:' + pick(rnd, ['red', 'yellow', 'blue', 'green', 'white', 'purple']), Math.cos(a) * rr, -0.02 - (rr / r) * 0.12, Math.sin(a) * rr, PI / 2, rnd() * TAU, 0, 5); }
    b.sphere(0.2, 'ceramic:red', r * 0.55, 0.02, -r * 0.3, 1, 1, 1, 14);
    b.tube([[r * 0.55, 0.2, -r * 0.3], [r * 0.6, 0.4, -r * 0.25], [r * 0.72, 0.5, -r * 0.2]], 0.025, 'bark', 6, 5);
    return { colliders: [cyl(0, -0.95, 0, r, 0.95)] };
  },

  marshmallow(b, s, rnd) {
    const r = s.r;
    for (let i = 0; i < 2; i++) {
      const y = -i * 0.72, key = 'marsh:' + (rnd() < 0.5 ? 'pink' : 'white');
      b.push(0, y, 0, 0, rnd(), (rnd() - 0.5) * 0.05);
      b.lathe([[0, -0.7], [r - 0.12, -0.7], [r, -0.6], [r + 0.01, -0.1], [r - 0.12, 0], [0, 0]], key, 0, 0, 0, 32);
      b.pop();
    }
    return { colliders: [cyl(0, -0.7, 0, r, 0.7)] };
  },

  bauble(b, s, rnd) {
    const col = pick(rnd, BAUBLE_COLORS), R = 1.7, cy = -0.5 - R + 0.12;
    b.cyl(0.72, 0.62, 0.5, 'gold', 0, -0.25, 0, 0, 0, 0, 28);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; b.box(0.05, 0.42, 0.06, 'gold', Math.cos(a) * 0.71, -0.25, Math.sin(a) * 0.71, 0, -a, 0); }
    b.torus(0.7, 0.04, 'gold', 0, -0.03, 0, PI / 2, 0, 0, TAU, 32, 6);
    snowDisc(b, 0.62, 0.06);
    b.sphere(R, 'bauble:' + col, 0, cy, 0, 1, 1, 1, 40);
    b.torus(R * 0.995, 0.06, 'glitter:' + (col === 'gold' ? 'silver' : 'gold'), 0, cy, 0, PI / 2, 0, 0, TAU, 64, 8);
    for (const k of [-0.42, 0.42]) { const rr = Math.sqrt(R * R - (k * R) ** 2); b.torus(rr * 0.995, 0.035, 'glitter:silver', 0, cy + k * R, 0, PI / 2, 0, 0, TAU, 56, 6); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.extrude(starShape(0.16, 0.07), 0.02, 'glitter:silver', 0.01, Math.cos(a) * R * 0.99, cy + 0.2 * R * Math.sin(i * 1.3), Math.sin(a) * R * 0.99, 0, -a + PI / 2, 0); }
    return { colliders: [cyl(0, -0.25, 0, s.r, 0.25), cyl(0, cy, 0, R * 0.92, R * 0.6), cyl(0, cy, 0, R * 0.6, R * 0.95)] };
  },

  wreath(b, s, rnd) {
    const RR = 1.48, rr = 0.52;
    b.torus(RR, rr, 'pine', 0, -rr + 0.02, 0, PI / 2, 0, 0, TAU, 48, 12);
    for (let i = 0; i < 90; i++) {
      const a = rnd() * TAU, phi = rnd() * TAU, cx = Math.cos(a) * (RR + Math.cos(phi) * rr), cz = Math.sin(a) * (RR + Math.cos(phi) * rr), y = -rr + Math.sin(phi) * rr;
      if (y > -0.05) continue;
      b.cone(0.12, 0.42, rnd() < 0.5 ? 'pine:l' : 'pine', cx, y, cz, Math.sin(phi) * 1.4, -a, Math.cos(phi) * 1.4, 5);
    }
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, phi = rnd() * PI - PI / 2; b.sphere(0.07, 'ceramic:red', Math.cos(a) * (RR + Math.cos(phi) * (rr + 0.02)), -rr + Math.sin(phi) * rr * 0.8, Math.sin(a) * (RR + Math.cos(phi) * (rr + 0.02)), 1, 1, 1, 6); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; b.sphere(0.32, 'snow', Math.cos(a) * RR, -0.02, Math.sin(a) * RR, 1.5, 0.2, 1, 10); }
    bow(b, RR + rr + 0.05, -0.5, 0, PI / 2, 'ribbon:red', 1.6);
    for (let i = 0; i < 3; i++) { const a = PI + (i - 1) * 0.5; b.lathe([[0, -0.4], [0.22, -0.4], [0.18, -0.2], [0.1, 0], [0, 0]], 'gold', Math.cos(a) * (RR + rr), -0.4, Math.sin(a) * (RR + rr), 16); }
    const col = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; col.push(box(Math.cos(a) * RR, -0.26, Math.sin(a) * RR, 0.46, 0.26, rr, -(a + PI / 2))); }
    return { colliders: col };
  },

  starplat(b, s, rnd) {
    const out = 1.85, inn = 1.15, key = rnd() < 0.6 ? 'gold' : 'silver';
    b.extrude(starShape(out, inn, 5, 0.1), 0.42, key, 0.06, 0, -0.27, 0, -PI / 2, rnd() * TAU, 0);
    b.extrude(starShape(out * 0.78, inn * 0.78, 5, 0.1), 0.02, 'glitter:' + (key === 'gold' ? 'gold' : 'silver'), 0.01, 0, 0.0, 0, -PI / 2, 0, 0);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + PI / 2, r = (i % 2 ? inn : out) + 0.06; b.sphere(0.09, 'glow:gold', Math.cos(a) * r, -0.27, -Math.sin(a) * r, 1, 1, 1, 8); }
    b.cone(0.5, 1.4, key, 0, -1.2, 0, PI, 0, 0, 10);
    return { colliders: [cyl(0, -0.27, 0, s.r, 0.27)] };
  },

  branch(b, s, rnd) {
    const L = s.hx, w = s.hz;
    const sh = new THREE.Shape();
    sh.moveTo(-L, -w); sh.lineTo(L * 0.6, -w * 0.85); sh.quadraticCurveTo(L + 0.2, -w * 0.5, L + 0.25, 0); sh.quadraticCurveTo(L + 0.2, w * 0.5, L * 0.6, w * 0.85); sh.lineTo(-L, w); sh.closePath();
    b.extrude(sh, 0.12, 'snow', 0.06, 0, -0.08, 0, -PI / 2, 0, 0);
    b.extrude(sh, 0.4, 'pine', 0.08, 0, -0.42, 0, -PI / 2, 0, 0);
    b.cyl(0.18, 0.32, L * 2, 'bark', 0, -0.55, 0, 0, 0, PI / 2, 8);
    for (let i = 0; i < 46; i++) {
      const t = rnd() * 2 - 1, side = rnd() < 0.5 ? -1 : 1, x = t * L, wz = w * (1 - Math.max(0, t) * 0.35);
      b.cone(0.16, 0.75, rnd() < 0.5 ? 'pine' : 'pine:l', x, -0.45 - rnd() * 0.25, side * (wz * 0.8 + rnd() * 0.25), side * (PI / 2 + 0.5), 0, (rnd() - 0.5) * 0.6, 5);
    }
    for (let i = 0; i < 3; i++) {
      const x = -L * 0.2 + rnd() * L * 1.1, z = (rnd() - 0.5) * w, len = 0.4 + rnd() * 0.6, col = pick(rnd, BAUBLE_COLORS);
      b.cyl(0.01, 0.01, len, 'gold', x, -0.65 - len / 2, z, 0, 0, 0, 4);
      b.sphere(0.26, 'bauble:' + col, x, -0.65 - len - 0.26, z, 1, 1, 1, 16);
      b.cyl(0.07, 0.07, 0.08, 'gold', x, -0.65 - len, z, 0, 0, 0, 8);
    }
    for (let i = 0; i < 10; i++) { const t = i / 9; b.sphere(0.06, ['glow:red', 'glow:gold', 'glow:green', 'glow:blue'][i % 4], -L + t * L * 2, -0.25, (i % 2 ? 1 : -1) * (w + 0.05), 1, 1.3, 1, 6); }
    return { colliders: [box(0, -0.35, 0, L, 0.35, w)] };
  },

  hub(b, s, rnd, theme) {
    const r = s.r, H = s.h, T = theme || {};
    b.cyl(r, r * 0.93, H - 0.2, T.side || 'ginger', 0, -0.2 - (H - 0.2) / 2, 0, 0, 0, 0, 48);
    snowDisc(b, r, 0.22);
    b.circle(r * 0.62, 'emblem', 0, 0.012, 0);
    b.torus(r + 0.02, 0.12, 'hubring:' + (T.ring || 'c8202c'), 0, -0.32, 0, PI / 2, 0, 0, TAU, 64, 8);
    b.torus(r * 0.93 + 0.02, 0.09, 'hubring:' + (T.ring || 'c8202c'), 0, -H + 0.05, 0, PI / 2, 0, 0, TAU, 64, 8);
    bulbRing(b, r + 0.08, -0.6, 36);
    // rocky underside with hanging icicles
    b.cone(r * 0.9, 3.4, T.under || 'stone', 0, -H - 1.7, 0, PI, 0, 0, 12);
    for (let i = 0; i < 7; i++) { const a = rnd() * TAU, rr = r * (0.3 + rnd() * 0.45); b.cone(0.5 + rnd() * 0.6, 1.5 + rnd() * 2, T.under || 'stone', Math.cos(a) * rr, -H - 1.2, Math.sin(a) * rr, PI, 0, 0, 7); }
    ringIcicles(b, r * 0.93, -H, rnd, 30);
    // four little lantern posts at the rim
    const col = [cyl(0, -H / 2, 0, r, H / 2)];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + PI / 4, x = Math.cos(a) * (r - 0.4), z = Math.sin(a) * (r - 0.4);
      b.cyl(0.07, 0.09, 1.3, 'iron', x, 0.65, z, 0, 0, 0, 8);
      b.cyl(0.18, 0.14, 0.38, 'window', x, 1.45, z, 0, PI / 4, 0, 4);
      b.cyl(0.26, 0.04, 0.2, 'iron', x, 1.74, z, 0, PI / 4, 0, 4);
      col.push(cyl(x, 0.9, z, 0.2, 0.9));
    }
    return { colliders: col };
  },

  plaza(b, s, rnd) {
    const r = s.r;
    b.cyl(r, r, 0.4, 'stone', 0, -0.2, 0, 0, 0, 0, 64);
    b.circle(r * 0.55, 'emblem', 0, 0.01, 0);
    b.torus(r, 0.18, 'brick', 0, -0.05, 0, PI / 2, 0, 0, TAU, 72, 8);
    for (let i = 0; i < 14; i++) { const a = rnd() * TAU; b.sphere(0.5 + rnd() * 0.5, 'snow', Math.cos(a) * (r + 0.4), -0.1, Math.sin(a) * (r + 0.4), 1.6, 0.4, 1.2, 12); }
    return { colliders: [cyl(0, -0.2, 0, r, 0.2)] };
  },

  summit(b, s, rnd) {
    const r = s.r;
    b.cyl(r, r + 0.3, 0.7, 'gold', 0, -0.35, 0, 0, 0, 0, 48);
    b.circle(r - 0.1, 'fabric:red', 0, 0.006, 0);
    b.torus(r - 0.1, 0.06, 'gold', 0, 0.01, 0, PI / 2, 0, 0, TAU, 56, 6);
    bulbRing(b, r + 0.06, -0.35, 40, ['glow:gold', 'glow:white']);
    b.cone(r + 0.2, 1.4, 'pine', 0, -1.4, 0, PI, 0, 0, 24);
    return { colliders: [cyl(0, -0.35, 0, r, 0.35)] };
  },
};

// static parts that do not move with their platform (train rails, chairlift cable and pylons)
export function fixture(b, s) {
  if (!s.move || s.move.type !== 'slide') return;
  const m = s.move, ext = m.amp + 3;
  const yaw = Math.atan2(-m.az, m.ax);
  b.push(s.x, s.y, s.z, 0, yaw, 0);
  if (s.kind === 'train') {
    for (const z of [-0.55, 0.55]) b.box(ext * 2, 0.08, 0.1, 'silver', 0, -s.h - 0.04, z);
    for (let x = -ext; x <= ext; x += 0.7) b.box(0.25, 0.08, 1.5, 'wood', x, -s.h - 0.12, 0);
    for (const x of [-ext, ext]) { b.rbox(0.6, 0.6, 1.6, 0.1, 'paint:red', x, -s.h + 0.2, 0); }
  } else if (s.kind === 'chair') {
    b.cyl(0.04, 0.04, ext * 2 + 2, 'iron', 0, 4.6, 0, 0, 0, PI / 2, 6);
    for (const x of [-ext - 1, ext + 1]) {
      b.cyl(0.18, 0.3, 14, 'paint:red', x, 4.6 - 7, 0, 0, 0, 0, 8);
      b.box(0.3, 0.3, 1.6, 'iron', x, 4.9, 0);
      b.cyl(0.4, 0.4, 0.15, 'silver', x, 4.6, 0, PI / 2, 0, 0, 16);
    }
  } else if (s.kind === 'sleigh') {
    // a sparkling flight path
    for (let x = -ext + 1; x <= ext - 1; x += 0.6) b.sphere(0.05, 'glow:gold', x, -1.2 + Math.sin(x) * 0.1, 0, 1, 1, 1, 6);
  }
  b.pop();
}
