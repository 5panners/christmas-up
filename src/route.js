// The climb, as plain data: every level's platforms (kind, position, footprint, motion) generated from a fixed
// seed, so every phone builds the identical tower without sending it. No Three.js here: tools/check-route.mjs
// imports this file to prove each jump is reachable with the player's real jump physics.

export const PHYS = { G: 28, JUMP: 11.2, RUN: 7.6, BOUNCE: 17.5, R: 0.36, H: 1.6 };
export const SEED = 20261272;

export const LEVELS = [
  { id: 'village', name: 'Gingerbread Village', steps: 24, ease: 8, gap: [0.8, 2.0], rise: [0.3, 1.1],
    kinds: { gift: 5, house: 2, snowman: 1, sled: 2, chimney: 1 }, decor: { tree: 4, house: 2, gift: 2, lamp: 2, snowman: 1 } },
  { id: 'workshop', name: "Toymaker's Workshop", steps: 20, gap: [0.9, 2.1], rise: [0.4, 1.2],
    kinds: { block: 4, drum: 2, train: 2, top: 2, nutcracker: 1, gift: 1 }, decor: { block: 3, nutcracker: 2, horse: 2, drum: 1, gift: 2 } },
  { id: 'candy', name: 'Candy Cane Forest', steps: 20, gap: [0.9, 2.2], rise: [0.4, 1.2],
    kinds: { cane: 3, peppermint: 3, gumdrop: 2, lollipop: 2, canebeam: 2 }, decor: { cane: 3, lollipop: 3, gumdrop: 2, peppermint: 2 } },
  { id: 'ice', name: 'Frostglass Falls', steps: 20, gap: [1.0, 2.2], rise: [0.4, 1.2],
    kinds: { iceblock: 4, icicle: 2, floe: 3, crystal: 2 }, decor: { crystal: 4, iceblock: 3, icicle: 2 } },
  { id: 'sleigh', name: 'Reindeer Skyway', steps: 20, gap: [1.0, 2.3], rise: [0.4, 1.2],
    kinds: { sleigh: 3, chair: 2, hay: 2, bell: 2, gift: 1 }, decor: { hay: 3, gift: 3, lamp: 2, tree: 2 } },
  { id: 'bakery', name: 'Cocoa Cloud Bakery', steps: 20, gap: [1.0, 2.3], rise: [0.4, 1.25],
    kinds: { cloud: 3, cookie: 3, mug: 2, cupcake: 2, marshmallow: 2 }, decor: { cloud: 4, cupcake: 2, mug: 2, cookie: 2 } },
  { id: 'ornament', name: 'Ornament Nebula', steps: 22, gap: [1.1, 2.4], rise: [0.45, 1.25],
    kinds: { bauble: 4, wreath: 2, starplat: 3 }, decor: { bauble: 6, starplat: 3 } },
  { id: 'summit', name: 'Starlight Summit', steps: 22, gap: [1.0, 2.0], rise: [0.8, 1.15], kinds: { branch: 1 }, decor: { bauble: 3 } },
];

// footprint of the top surface (box half-sizes or cylinder radius) and the collider thickness below the top
export function footprint(kind, rnd) {
  const R = (a, b) => a + (b - a) * rnd();
  switch (kind) {
    case 'gift': return { shape: 'box', hx: R(0.95, 1.6), hz: R(0.95, 1.6), h: R(1.4, 2.6) };
    case 'house': return { shape: 'box', hx: R(2.1, 2.5), hz: R(1.6, 1.9), h: 3.0 };
    case 'snowman': return { shape: 'cyl', r: 0.66, h: 4.3 };
    case 'sled': return { shape: 'box', hx: 1.6, hz: 0.75, h: 0.55 };
    case 'chimney': return { shape: 'box', hx: 0.85, hz: 0.85, h: 3.2 };
    case 'lamp': return { shape: 'cyl', r: 0.55, h: 6 };
    case 'tree': return { shape: 'cyl', r: 0.5, h: R(6, 9) };
    case 'block': { const s = R(0.95, 1.3); return { shape: 'box', hx: s, hz: s, h: 2 * s }; }
    case 'drum': return { shape: 'cyl', r: R(1.1, 1.35), h: 1.5, bouncy: true };
    case 'train': return { shape: 'box', hx: 1.5, hz: 0.85, h: 1.3, move: 'slide' };
    case 'top': return { shape: 'cyl', r: 1.3, h: 0.5, move: 'spin' };
    case 'nutcracker': return { shape: 'cyl', r: 0.58, h: 5.2 };
    case 'horse': return { shape: 'box', hx: 1.1, hz: 0.4, h: 1.6 };
    case 'cane': return { shape: 'cyl', r: 0.5, h: 6 };
    case 'peppermint': return { shape: 'cyl', r: R(1.4, 1.85), h: 0.45, move: 'spin' };
    case 'gumdrop': return { shape: 'cyl', r: 0.95, h: 1.1, bouncy: true };
    case 'lollipop': return { shape: 'cyl', r: 1.3, h: 0.32 };
    case 'canebeam': return { shape: 'box', hx: 2.5, hz: 0.33, h: 0.66, align: true };
    case 'iceblock': return { shape: 'box', hx: R(1.0, 1.5), hz: R(1.0, 1.5), h: R(1.2, 2.2), ice: true };
    case 'icicle': return { shape: 'cyl', r: 0.6, h: 4 };
    case 'floe': return { shape: 'box', hx: R(1.3, 1.7), hz: R(1.2, 1.6), h: 0.55, ice: true, move: 'bob' };
    case 'crystal': return { shape: 'cyl', r: 0.8, h: 3.2 };
    case 'sleigh': return { shape: 'box', hx: 1.45, hz: 0.85, h: 0.9, move: 'slide' };
    case 'chair': return { shape: 'box', hx: 0.8, hz: 0.6, h: 0.22, move: 'slide' };
    case 'hay': return { shape: 'box', hx: 1.2, hz: 0.75, h: 1.5 };
    case 'bell': return { shape: 'cyl', r: 0.78, h: 1.9, move: 'swing' };
    case 'cloud': return { shape: 'cyl', r: R(1.6, 2.1), h: 0.9 };
    case 'cookie': return { shape: 'cyl', r: R(1.2, 1.55), h: 0.32 };
    case 'mug': return { shape: 'cyl', r: 1.0, h: 2.0 };
    case 'cupcake': return { shape: 'cyl', r: 1.1, h: 1.9 };
    case 'marshmallow': return { shape: 'cyl', r: 0.78, h: 1.4 };
    case 'bauble': return { shape: 'cyl', r: 0.8, h: 0.6, move: 'bob' };
    case 'wreath': return { shape: 'cyl', r: 2.0, h: 0.5, move: 'spin', ring: 0.95 };
    case 'starplat': return { shape: 'cyl', r: 1.35, h: 0.5 };
    case 'branch': return { shape: 'box', hx: 2.6, hz: 0.72, h: 0.7 };
    case 'hub': return { shape: 'cyl', r: 4.2, h: 1.3 };
    case 'plaza': return { shape: 'cyl', r: 9, h: 0.4 };
    case 'summit': return { shape: 'cyl', r: 2.7, h: 0.7 };
  }
  throw new Error('unknown kind ' + kind);
}

export function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// how far a running jump carries (feet travel) for a landing `rise` metres above take-off
export function jumpReach(rise, v0 = PHYS.JUMP) {
  const apex = (v0 * v0) / (2 * PHYS.G);
  if (rise > apex - 0.05) return 0;
  const tUp = v0 / PHYS.G, tDown = Math.sqrt((2 * (apex - rise)) / PHYS.G);
  return PHYS.RUN * (tUp + tDown);
}

// distance from the footprint's centre to its edge in direction (dx, dz)
export function support(s, dx, dz) {
  if (s.shape === 'cyl') return s.r;
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  // local axes: x' = (c, -n), z' = (n, c) in world xz for a Three.js rotation.y of yaw
  return s.hx * Math.abs(dx * c - dz * n) + s.hz * Math.abs(dx * n + dz * c);
}

// motion of a moving platform at time t (seconds): offset and extra yaw
export function pose(s, t) {
  const m = s.move; if (!m) return null;
  const ph = (t / m.period + m.phase) * Math.PI * 2;
  switch (m.type) {
    case 'slide': { const k = Math.sin(ph) * m.amp; return { x: m.ax * k, y: 0, z: m.az * k, yaw: 0 }; }
    case 'bob': return { x: 0, y: Math.sin(ph) * m.amp, z: 0, yaw: Math.sin(ph * 0.5) * 0.1 };
    case 'spin': return { x: 0, y: 0, z: 0, yaw: (t * m.speed) % (Math.PI * 2) };
    case 'swing': { const a = Math.sin(ph) * m.amp; return { x: m.ax * Math.sin(a) * m.len, y: -(1 - Math.cos(a)) * m.len, z: m.az * Math.sin(a) * m.len, yaw: 0, tilt: a }; }
  }
  return null;
}

function pickKind(kinds, rnd, avoid) {
  const list = Object.entries(kinds).filter(([k]) => k !== avoid || Object.keys(kinds).length === 1);
  let tot = 0; for (const [, w] of list) tot += w;
  let x = rnd() * tot; for (const [k, w] of list) { if ((x -= w) <= 0) return k; }
  return list[0][0];
}

function makeSpec(kind, x, y, z, yaw, level, rnd) {
  const f = footprint(kind, rnd);
  const s = { kind, x, y, z, yaw, level, ...f, seed: Math.floor(rnd() * 1e9) };
  return s;
}

function addMotion(s, dir, rnd) {
  if (!s.move) return;
  const type = s.move, period = 5 + rnd() * 3, phase = rnd();
  if (type === 'slide') { const px = -dir[1], pz = dir[0]; s.move = { type, ax: px, az: pz, amp: s.kind === 'chair' ? 3.2 : 2.6, period, phase }; }
  else if (type === 'bob') s.move = { type, amp: 0.55, period: 3.5 + rnd() * 1.5, phase };
  else if (type === 'spin') s.move = { type, speed: (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.35) };
  else if (type === 'swing') s.move = { type, ax: -dir[1], az: dir[0], amp: 0.3, len: 6, period: 4.2, phase };
}

// would standing (or jumping, ~4 m of head room) on one hit the underside of the other?
function vClash(a, b) {
  const lo = (s) => s.y - Math.min(s.h, 2.4) - (s.move ? 1 : 0), hi = (s) => s.y + 4.2;
  return lo(a) < hi(b) && lo(b) < hi(a);
}

// do two footprints (grown by `pad`) overlap in plan?
function planOverlap(a, b, pad) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d < 1e-6) return true;
  return d < support(a, dx / d, dz / d) + support(b, -dx / d, -dz / d) + pad;
}

const lerp = (a, b, t) => a + (b - a) * t;
// the first steps are a gentle staircase of big presents and houses: low rises, tiny gaps, roomy tops
const EASY = { kinds: { gift: 3, house: 2 }, rise: [0.5, 0.6], gap: [0.5, 0.9], grow: 0.3 };

export function buildRoute(seed = SEED) {
  const rnd = mulberry32(seed);
  const out = { levels: [], all: [] };
  let prev = makeSpec('plaza', 0, 0, 0, 0, 0, rnd);
  prev.checkpoint = 0;
  out.all.push(prev);
  let heading = rnd() * Math.PI * 2;

  for (let li = 0; li < LEVELS.length; li++) {
    const def = LEVELS[li];
    const lv = { index: li, def, hub: prev, steps: [], decor: [], y0: prev.y };
    out.levels.push(lv);

    if (def.id === 'summit') {
      // a colossal fir: boughs spiral round the trunk, the star podium on top
      const dir = [Math.cos(heading), Math.sin(heading)];
      const cx = prev.x + dir[0] * (prev.r + 1.5 + 6.6), cz = prev.z + dir[1] * (prev.r + 1.5 + 6.6);
      let a = Math.atan2(prev.z - cz, prev.x - cx), y = prev.y;
      const spin = rnd() < 0.5 ? 1 : -1;
      lv.tree = { x: cx, z: cz, y0: prev.y - 14 };
      for (let k = 0; k < def.steps; k++) {
        y += 0.85 + rnd() * 0.3;
        const rc = 1.4 + 2.6;
        const s = makeSpec('branch', cx + Math.cos(a) * rc, y, cz + Math.sin(a) * rc, -a, li, rnd);
        lv.steps.push(s); out.all.push(s);
        a += spin * (0.78 + rnd() * 0.1);
        prev = s;
      }
      const top = makeSpec('summit', cx, y + 1.15, cz, 0, li, rnd);
      top.finish = true;
      lv.summit = top; lv.tree.y1 = top.y; out.all.push(top);
      lv.y1 = top.y + 3;
      break;
    }

    for (let k = 0; k <= def.steps; k++) {
      const isHub = k === def.steps;
      // 1 on the very first step, fading to 0 over `def.ease` steps
      const ease = def.ease && !isHub ? Math.max(0, 1 - k / def.ease) : 0;
      const kinds = ease > 0.2 ? EASY.kinds : def.kinds;
      const riseR = [lerp(def.rise[0], EASY.rise[0], ease), lerp(def.rise[1], EASY.rise[1], ease)];
      const gapR = [lerp(def.gap[0], EASY.gap[0], ease), lerp(def.gap[1], EASY.gap[1], ease)];
      let kind = isHub ? 'hub' : pickKind(kinds, rnd, prev.kind);
      let placed = null;
      for (let tries = 0; tries < 120 && !placed; tries++) {
        if (tries === 60 && !isHub) kind = pickKind(kinds, rnd, prev.kind);
        let h = heading + (rnd() - 0.5) * (tries < 30 ? 1.6 : 4.5);
        const r = Math.hypot(prev.x, prev.z);
        if (r > 20) { const toC = Math.atan2(-prev.z, -prev.x); let dA = ((toC - h + Math.PI * 3) % (Math.PI * 2)) - Math.PI; h += dA * Math.min(1, (r - 20) / 10); }
        const dir = [Math.cos(h), Math.sin(h)];
        const bouncy = prev.bouncy;
        let rise = bouncy ? 2.4 + rnd() * 0.9 : riseR[0] + rnd() * (riseR[1] - riseR[0]);
        if (!bouncy && !isHub && li > 0 && rnd() < 0.12) rise = -0.4 - rnd() * 0.5;
        if (li === 0) rise = Math.max(rise, 0.5);
        const v0 = bouncy ? PHYS.BOUNCE : PHYS.JUMP;
        const reach = jumpReach(rise, v0);
        const s = makeSpec(kind, 0, prev.y + rise, 0, rnd() * Math.PI * 2, li, rnd);
        if (s.align) s.yaw = -h;
        if (ease > 0 && s.shape === 'box') { const f = 1 + EASY.grow * ease; s.hx *= f; s.hz *= f; }
        const moving = !!s.move || !!prev.move;
        let maxGap = Math.min(gapR[1], reach - 2.6);
        if (moving) maxGap = Math.min(maxGap, 1.35);
        const gap = Math.max(0.6, gapR[0] * (moving ? 0.7 : 1) + rnd() * Math.max(0, maxGap - gapR[0]));
        const d = support(prev, dir[0], dir[1]) + gap + support(s, -dir[0], -dir[1]);
        s.x = prev.x + dir[0] * d; s.z = prev.z + dir[1] * d;
        addMotion(s, dir, rnd);
        // keep clear of every earlier platform near this height (no head bonks, no blocked jumps)
        let clash = false;
        const recent = out.all.slice(-3);
        for (const o of out.all) {
          if (o === prev) continue;
          if (!vClash(o, s)) continue;
          const pad = recent.includes(o) ? 1 : o.move || s.move ? 3.6 : 2;
          if (planOverlap(o, s, pad)) { clash = true; break; }
        }
        if (!clash) { placed = s; heading = h; }
      }
      if (!placed) throw new Error(`route: could not place step ${k} of ${def.id}`);
      if (isHub) { placed.checkpoint = li + 1; placed.yaw = 0; }
      if (!isHub) lv.steps.push(placed);
      out.all.push(placed);
      prev = placed;
    }
    lv.y1 = prev.y;
  }

  // scenery props: deterministic, collidable, and kept well away from the route
  for (const lv of out.levels) {
    const def = lv.def, n = def.id === 'village' ? 16 : 12;
    for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
      const kind = pickKind(def.decor, rnd);
      const a = rnd() * Math.PI * 2, rr = 10 + rnd() * 34;
      let y = lv.y0 + rnd() * Math.max(4, lv.y1 - lv.y0);
      if (def.id === 'village') y = 0;
      const s = makeSpec(kind, Math.cos(a) * rr, y, Math.sin(a) * rr, rnd() * Math.PI * 2, lv.index, rnd);
      if (s.move === 'slide' || s.move === 'swing') continue;
      if (s.kind === 'nutcracker' && s.y - s.h < lv.y0) continue; // toy soldiers hang 5 m below their hat: not down into the previous level
      if (s.move) addMotion(s, [1, 0], rnd);
      if (def.id === 'village') { s.y = s.h; s.ground = true; if (Math.hypot(s.x, s.z) < 14) continue; }
      let ok = true;
      for (const o of out.all) {
        if (!vClash(o, s)) continue;
        if (planOverlap(o, s, 5)) { ok = false; break; }
      }
      for (const o of lv.decor) if (planOverlap(o, s, 2) && Math.abs(o.y - s.y) < 8) { ok = false; break; }
      if (!ok) continue;
      s.decor = true; lv.decor.push(s); i++;
    }
  }
  out.top = out.levels[out.levels.length - 1].summit;
  out.height = out.top.y;
  return out;
}

export function levelAt(route, y) {
  let idx = 0;
  for (const lv of route.levels) if (y >= lv.y0 - 0.5) idx = lv.index;
  return idx;
}
