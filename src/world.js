// Builds the tower from the route: merged static geometry per level, moving platforms, colliders, string
// lights between platforms, level signs, the snowy village ground, mountains, a pine forest and floating
// islands for depth. Also answers collision queries for the player controller.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { PROPS, fixture } from './props.js';
import { LEVELS, mulberry32, pose, support } from './route.js';
import { mat, BULB_COLORS } from './materials.js';
import { signTexture, glow } from './textures.js';

const PI = Math.PI, TAU = PI * 2;
const HUB_THEME = [
  { side: 'ginger', ring: 'c8202c', under: 'stone' },
  { side: 'wood', ring: 'f1bf2c', under: 'stone' },
  { side: 'paint:pink', ring: 'ffffff', under: 'stone' },
  { side: 'icecore', ring: '6fd3ff', under: 'icecore' },
  { side: 'wood:6a3f22', ring: 'c8202c', under: 'stone' },
  { side: 'cookieside', ring: 'f08bb4', under: 'cloud' },
  { side: 'paint:navy', ring: 'e0a92e', under: 'stone' },
  { side: 'pine', ring: 'e0a92e', under: 'pine' },
];

function makeCollider(c, ox, oy, oz, oyaw, flags) {
  // compose a prop-local collider with the prop's placement
  const co = Math.cos(oyaw), so = Math.sin(oyaw);
  const x = ox + c.x * co + c.z * so, z = oz - c.x * so + c.z * co, y = oy + c.y;
  const w = { t: c.t, x, y, z, hy: c.hy, ice: !!flags.ice, bouncy: !!flags.bouncy, mover: flags.mover || null, local: c, finish: !!flags.finish, level: flags.level, cp: flags.checkpoint };
  if (c.t === 'box') { w.hx = c.hx; w.hz = c.hz; w.yaw = oyaw + (c.yaw || 0); w.c = Math.cos(w.yaw); w.s = Math.sin(w.yaw); w.br = Math.hypot(c.hx, c.hz); }
  else { w.r = c.r; w.br = c.r; }
  w.top = y + c.hy; w.bottom = y - c.hy;
  return w;
}

export class World {
  constructor(scene, route, opts = {}) {
    this.scene = scene; this.route = route; this.opts = opts;
    this.root = new THREE.Group(); scene.add(this.root);
    this.levels = []; this.colliders = []; this.movers = []; this.signs = []; this.hubs = [];
    this.lightsMeshes = [];
    this.time = 0;
    this.buildGround();
    this.buildLevels();
    this.buildSummit();
    this.buildIslands();
    this.collectChunks();
  }

  // Static geometry is merged in vertical slices; remember each slice's bounds so it can be skipped when it is
  // too far away to be seen through the fog (which also removes it from the shadow pass).
  collectChunks() {
    this.chunks = []; this.fineDist = 60; this.moverDist = 140;
    this.root.traverse((o) => {
      if (!o.userData.chunk || !o.geometry) return;
      const bs = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
      this.chunks.push({ mesh: o, x: bs.center.x, y: bs.center.y, z: bs.center.z, r: bs.radius, fine: !!o.userData.fine });
    });
  }
  cull(cam, density) {
    const far = 2.1 / Math.max(0.002, density);
    const fine = Math.min(far, this.fineDist), mov = Math.min(far + 6, this.moverDist);
    for (const c of this.chunks) c.mesh.visible = Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z) - c.r < (c.fine ? fine : far);
    for (const m of this.movers) m.group.visible = Math.hypot(m.x - cam.x, m.y - cam.y, m.z - cam.z) < mov;
  }

  // ------------------------------------------------------------ levels
  buildLevels() {
    const r = this.route;
    const byLevel = LEVELS.map(() => ({ statics: [], decor: [] }));
    for (const s of r.all) byLevel[Math.min(s.level, LEVELS.length - 1)].statics.push(s);
    for (const lv of r.levels) byLevel[lv.index].decor.push(...lv.decor);

    for (let li = 0; li < LEVELS.length; li++) {
      const group = new THREE.Group(); group.name = 'level' + li;
      this.root.add(group);
      const b = new Builder();
      const level = { index: li, group, y0: r.levels[li].y0, y1: r.levels[li].y1, cols: [] };
      for (const s of [...byLevel[li].statics, ...byLevel[li].decor]) this.placeProp(s, b, group, level);
      if (r.levels[li].tree) this.buildTrunk(b, r.levels[li].tree);
      b.finish(group);
      this.buildStringLights(li, group);
      this.levels.push(level);
    }
    // signs on every checkpoint
    for (let i = 0; i < r.all.length; i++) {
      const s = r.all[i];
      if (s.checkpoint === undefined) continue;
      const prev = r.all[i - 1], next = r.all.find((o, k) => k > i && !o.decor);
      this.hubs.push({ spec: s, index: s.checkpoint });
      if (s.checkpoint >= LEVELS.length) continue;
      const avoid = [prev, next].filter(Boolean).map((o) => Math.atan2(o.z - s.z, o.x - s.x));
      if (next) avoid.push(Math.atan2(next.z - s.z, next.x - s.x) + PI); // where the camera usually sits
      let best = 0, bestD = -1;
      for (let a = 0; a < TAU; a += 0.1) { const d = Math.min(...avoid.map((v) => Math.abs(((a - v + PI * 3) % TAU) - PI)), PI); if (d > bestD) { bestD = d; best = a; } }
      this.addSign(s, best, s.checkpoint);
    }
  }

  placeProp(s, b, group, level) {
    const fn = PROPS[s.kind]; if (!fn) return;
    const rnd = mulberry32(s.seed);
    const isMover = !!(s.move && typeof s.move === 'object');
    const theme = HUB_THEME[Math.min(LEVELS.length - 1, (s.checkpoint ?? s.level))];
    let res;
    if (isMover) {
      const mb = new Builder({ band: 0 });
      res = fn(mb, s, rnd, theme);
      const g = new THREE.Group(); g.position.set(s.x, s.y, s.z); g.rotation.y = s.yaw;
      const inner = new THREE.Group(); g.add(inner);
      mb.finish(inner);
      group.add(g);
      fixture(b, s);
      const mover = { spec: s, group: g, inner, cols: [], x: s.x, y: s.y, z: s.z, yaw: s.yaw, dx: 0, dy: 0, dz: 0, dyaw: 0 };
      if (res.rope) {
        const L = s.move.len || 6;
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L, 6), mat('twine'));
        rope.geometry.translate(0, L / 2, 0); rope.castShadow = true;
        inner.add(rope); mover.rope = rope;
      }
      for (const c of res.colliders) { const w = makeCollider(c, s.x, s.y, s.z, s.yaw, { ...s, ...res, mover, level: level.index }); mover.cols.push(w); this.colliders.push(w); level.cols.push(w); }
      this.movers.push(mover);
    } else {
      b.push(s.x, s.y, s.z, 0, s.yaw, 0);
      res = fn(b, s, rnd, theme);
      b.pop();
      for (const c of res.colliders) { const w = makeCollider(c, s.x, s.y, s.z, s.yaw, { ...s, ...res, level: level.index }); this.colliders.push(w); level.cols.push(w); }
    }
    if (s.finish) for (const c of level.cols.slice(-res.colliders.length)) c.finish = true;
  }

  buildTrunk(b, t) {
    const H = t.y1 - t.y0;
    b.cyl(1.0, 1.9, H, 'bark', t.x, t.y0 + H / 2, t.z, 0, 0, 0, 16);
    // dense dark foliage core so the boughs read as one giant fir
    const tiers = 9;
    for (let i = 0; i < tiers; i++) {
      const k = i / tiers, y = t.y0 + 6 + k * (H - 6), r = 3.4 * (1 - k * 0.55);
      b.cone(r, 6, 'pine', t.x, y, t.z, 0, i, 0, 14);
    }
    this.colliders.push(makeCollider({ t: 'cyl', x: 0, y: H / 2, z: 0, r: 1.4, hy: H / 2 }, t.x, t.y0, t.z, 0, { level: LEVELS.length - 1 }));
  }

  addSign(s, angle, cp) {
    const def = LEVELS[cp];
    const tex = signTexture(def.name, `Level ${cp + 1}`, ['#b3121f', '#1f6e3c', '#c2307a', '#1f6aa8', '#8a3b12', '#a0522d', '#3b2a8a', '#14502e'][cp], '#f4c64e');
    const r = s.r - 0.2;
    const x = s.x + Math.cos(angle) * r, z = s.z + Math.sin(angle) * r;
    const g = new THREE.Group(); g.position.set(x, s.y, z); g.rotation.y = PI / 2 - angle;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.12 }));
    board.position.y = 2.5; board.rotation.y = PI;
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.3, 0.08), mat('wood'));
    back.position.set(0, 2.5, 0.05);
    g.add(board, back);
    for (const sx of [-1.45, 1.45]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.1, 8), mat('candy')); p.position.set(sx, 1.55, 0.05); g.add(p); }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.16, 0.4), mat('snow')); cap.position.set(0, 3.2, 0.05); g.add(cap);
    for (const m of g.children) { m.castShadow = true; m.receiveShadow = true; }
    this.levels[Math.max(0, cp - 1)]?.group.add(g) ?? this.root.add(g);
    this.signs.push(g);
    for (const sx of [-1.45, 1.45]) {
      const lx = sx * Math.cos(g.rotation.y), lz = -sx * Math.sin(g.rotation.y);
      this.colliders.push(makeCollider({ t: 'cyl', x: 0, y: 1.55, z: 0, r: 0.12, hy: 1.55 }, x + lx, s.y, z + lz, 0, { level: Math.max(0, cp - 1) }));
    }
  }

  // garlands of glowing bulbs strung between neighbouring platforms
  buildStringLights(li, group) {
    const route = this.route, pts = [], cols = [];
    const steps = route.all.filter((s) => s.level === li);
    const rnd = mulberry32(900 + li);
    for (let i = 0; i < route.all.length - 1; i++) {
      const a = route.all[i], c = route.all[i + 1];
      if (a.level !== li || a.move || c.move || a.kind === 'plaza') continue;
      if (rnd() < 0.3) continue;
      const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz); if (d < 1) continue;
      const ux = dx / d, uz = dz / d;
      const ea = support(a, ux, uz) * 0.95, ec = support(c, -ux, -uz) * 0.95;
      const p0 = new THREE.Vector3(a.x + ux * ea, a.y - 0.3, a.z + uz * ea), p1 = new THREE.Vector3(c.x - ux * ec, c.y - 0.3, c.z - uz * ec);
      const len = p0.distanceTo(p1), n = Math.max(3, Math.floor(len / 0.4)), sag = 0.35 + len * 0.12;
      const off = Math.floor(rnd() * 6);
      for (let k = 0; k <= n; k++) { const t = k / n; const p = p0.clone().lerp(p1, t); p.y -= Math.sin(t * PI) * sag; pts.push(p); cols.push(BULB_COLORS[(k + off) % BULB_COLORS.length]); }
    }
    void steps;
    if (!pts.length) return;
    const geo = new THREE.SphereGeometry(0.075, 8, 6); geo.scale(1, 1.35, 1);
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const im = new THREE.InstancedMesh(geo, m, pts.length);
    const mtx = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < pts.length; i++) { mtx.makeTranslation(pts[i].x, pts[i].y, pts[i].z); im.setMatrixAt(i, mtx); col.set(cols[i]).multiplyScalar(2.6); im.setColorAt(i, col); }
    im.userData.base = cols.map((c) => new THREE.Color(c));
    im.frustumCulled = true; im.computeBoundingSphere();
    group.add(im); this.lightsMeshes.push(im);
    // the wire itself
    const wire = new THREE.BufferGeometry().setFromPoints(pts.flatMap((p, i) => (i && pts[i - 1].distanceTo(p) < 0.8 ? [pts[i - 1], p] : [])));
    group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#16331f' })));
  }

  // ------------------------------------------------------------ ground & scenery
  buildGround() {
    const geo = new THREE.RingGeometry(0, 520, 128, 72);
    geo.rotateX(-PI / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      const k = Math.max(0, (r - 55) / 120);
      const h = k * k * (Math.sin(x * 0.03) * 6 + Math.cos(z * 0.025) * 7 + Math.sin((x + z) * 0.011) * 9 + 8);
      p.setY(i, h - 0.02);
      uv.setXY(i, x / 6, z / 6);
    }
    geo.computeVertexNormals();
    const snow = mat('snow').clone(); snow.normalMap = mat('snow').normalMap.clone(); snow.normalMap.repeat.set(1, 1); snow.emissiveMap = mat('snow').emissiveMap;
    const ground = new THREE.Mesh(geo, snow); ground.receiveShadow = true; ground.name = 'ground';
    this.root.add(ground);
    this.groundHeight = (x, z) => { const r = Math.hypot(x, z); const k = Math.max(0, (r - 55) / 120); return k * k * (Math.sin(x * 0.03) * 6 + Math.cos(z * 0.025) * 7 + Math.sin((x + z) * 0.011) * 9 + 8); };

    // village houses and trees on the ground beyond the decor ring, plus mountains and a pine forest
    const b = new Builder(), rnd = mulberry32(77);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rnd() * 0.15, rr = 46 + rnd() * 10;
      const s = { kind: 'house', hx: 2.2 + rnd() * 0.4, hz: 1.7 + rnd() * 0.3, h: 3.0, yaw: -a + PI / 2 };
      b.push(Math.cos(a) * rr, 3.0, Math.sin(a) * rr, 0, s.yaw, 0); PROPS.house(b, s, rnd); b.pop();
    }
    for (let i = 0; i < 18; i++) { const a = rnd() * TAU, rr = 60 + rnd() * 40; const h = 6 + rnd() * 5; b.push(Math.cos(a) * rr, this.groundHeight(Math.cos(a) * rr, Math.sin(a) * rr) + h, Math.sin(a) * rr); PROPS.tree(b, { h }, rnd); b.pop(); }
    b.finish(this.root);

    // mountains
    const mg = [], rock = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + rnd() * 0.1, rr = 330 + rnd() * 120, h = 90 + rnd() * 150, w = 90 + rnd() * 70;
      const c = new THREE.ConeGeometry(w, h, 7, 6); const cp = c.attributes.position;
      for (let k = 0; k < cp.count; k++) { const y = cp.getY(k); if (y < h / 2 - 1) { cp.setX(k, cp.getX(k) * (0.85 + rnd() * 0.3)); cp.setZ(k, cp.getZ(k) * (0.85 + rnd() * 0.3)); } }
      c.computeVertexNormals(); c.translate(Math.cos(a) * rr, h / 2 - 10, Math.sin(a) * rr);
      (i % 3 ? mg : rock).push(c.toNonIndexed());
    }
    const mount = new THREE.Mesh(mergeAll(mg), new THREE.MeshStandardMaterial({ color: '#dfe8f5', roughness: 0.9, flatShading: true }));
    const mount2 = new THREE.Mesh(mergeAll(rock), new THREE.MeshStandardMaterial({ color: '#b8c4d8', roughness: 0.9, flatShading: true }));
    this.root.add(mount, mount2);

    // instanced pine forest
    const tg = [];
    for (let i = 0; i < 4; i++) { const c = new THREE.ConeGeometry(2.6 - i * 0.55, 3.2, 8); c.translate(0, 2 + i * 1.7, 0); tg.push(c.toNonIndexed()); }
    const trunk = new THREE.CylinderGeometry(0.3, 0.4, 2, 6).toNonIndexed(); trunk.translate(0, 0.8, 0);
    const pineGeo = mergeAll([...tg]);
    const N = 520, pines = new THREE.InstancedMesh(pineGeo, mat('pine'), N), trunks = new THREE.InstancedMesh(trunk, mat('bark'), N);
    const snowCap = (() => { const l = []; for (let i = 0; i < 4; i++) { const c = new THREE.ConeGeometry((2.6 - i * 0.55) * 0.75, 1.4, 8); c.translate(0, 2.95 + i * 1.7, 0); l.push(c.toNonIndexed()); } return mergeAll(l); })();
    const caps = new THREE.InstancedMesh(snowCap, mat('snow'), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = rnd() * TAU, rr = 62 + Math.pow(rnd(), 0.7) * 230, x = Math.cos(a) * rr, z = Math.sin(a) * rr, s = 1 + rnd() * 1.6;
      pos.set(x, this.groundHeight(x, z) - 0.3, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * TAU); sc.set(s, s * (0.9 + rnd() * 0.4), s);
      m4.compose(pos, q, sc); pines.setMatrixAt(i, m4); trunks.setMatrixAt(i, m4); caps.setMatrixAt(i, m4);
    }
    pines.castShadow = false; pines.receiveShadow = true;
    this.root.add(pines, trunks, caps);
    for (const m of [pines, trunks, caps]) m.computeBoundingSphere();
  }

  buildIslands() {
    // floating snowy islands with little firs, drifting round the tower at every level for depth
    const rnd = mulberry32(4242), b = new Builder();
    const top = this.route.height;
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, rr = 70 + rnd() * 70, y = 12 + rnd() * (top + 10), r = 4 + rnd() * 7;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      b.push(x, y, z, 0, rnd() * TAU, 0);
      b.cyl(r, r * 0.8, 1.2, 'snow', 0, -0.6, 0, 0, 0, 0, 12);
      b.cone(r * 0.82, r * 1.4, 'stone', 0, -1.2 - r * 0.7, 0, PI, 0, 0, 9);
      for (let k = 0; k < 3 + r / 2; k++) {
        const ta = rnd() * TAU, tr = rnd() * r * 0.75, th = 2 + rnd() * 3;
        b.cone(th * 0.4, th, 'pine', Math.cos(ta) * tr, th / 2, Math.sin(ta) * tr, 0, 0, 0, 8);
        b.cone(th * 0.3, th * 0.45, 'snow', Math.cos(ta) * tr, th * 0.72, Math.sin(ta) * tr, 0, 0, 0, 8);
      }
      if (rnd() < 0.4) { b.rbox(2.4, 2, 2, 0.1, 'ginger', 0, 1, 0); b.rbox(2.8, 0.3, 2.4, 0.1, 'icing', 0, 2.1, 0); b.box(0.6, 0.6, 0.02, 'window', 0, 1, 1.01); }
      b.pop();
    }
    const meshes = b.finish(this.root, { shadows: false });
    this.islands = meshes;
  }

  buildSummit() {
    const top = this.route.top;
    const g = new THREE.Group(); g.position.set(top.x, top.y + 4.2, top.z);
    const b = new Builder();
    b.extrude(starShapeLocal(2.2, 0.95), 0.6, 'gold', 0.14, 0, 0, 0);
    b.sphere(0.5, 'glow:gold', 0, 0, 0, 1, 1, 1, 12);
    b.finish(g, { shadows: false });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: '#ffd76a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(9, 9, 1); halo.material.opacity = 0.7; g.add(halo);
    const light = new THREE.PointLight('#ffd27a', 18, 24, 1.8); g.add(light);
    this.levels[LEVELS.length - 1].group.add(g);
    this.star = g;
    // a soft beam so the goal is visible from far below
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.6, 80, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe7a0', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(top.x, top.y + 44, top.z); this.root.add(beam); this.beam = beam;
  }

  // ------------------------------------------------------------ per frame
  update(t, dt, camY) {
    this.time = t;
    for (const m of this.movers) {
      const p = pose(m.spec, t);
      const nx = m.spec.x + p.x, ny = m.spec.y + p.y, nz = m.spec.z + p.z, nyaw = m.spec.yaw + p.yaw;
      m.dx = nx - m.x; m.dy = ny - m.y; m.dz = nz - m.z; m.dyaw = nyaw - m.yaw; m.px = m.x; m.pz = m.z;
      m.x = nx; m.y = ny; m.z = nz; m.yaw = nyaw;
      m.group.position.set(nx, ny, nz); m.group.rotation.y = nyaw;
      if (m.rope && p.tilt !== undefined) {
        // the rope runs from the bell's crown to the fixed pivot above the swing's centre
        const L = m.spec.move.len, ax = m.spec.move.ax, az = m.spec.move.az;
        const vx = -ax * Math.sin(p.tilt) * L, vy = Math.cos(p.tilt) * L, vz = -az * Math.sin(p.tilt) * L;
        const inv = -nyaw, lx = vx * Math.cos(inv) + vz * Math.sin(inv), lz = -vx * Math.sin(inv) + vz * Math.cos(inv);
        m.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(lx, vy, lz).normalize());
        m.inner.rotation.set(0, 0, 0);
      }
      for (const c of m.cols) {
        const l = c.local, co = Math.cos(nyaw), so = Math.sin(nyaw);
        c.x = nx + l.x * co + l.z * so; c.z = nz - l.x * so + l.z * co; c.y = ny + l.y;
        c.top = c.y + l.hy; c.bottom = c.y - l.hy;
        if (c.t === 'box') { c.yaw = nyaw + (l.yaw || 0); c.c = Math.cos(c.yaw); c.s = Math.sin(c.yaw); }
      }
    }
    if (this.star) { this.star.rotation.y = t * 0.8; this.star.position.y = this.route.top.y + 4.2 + Math.sin(t * 1.6) * 0.3; }
    // only draw levels near the camera; fog hides the rest
    for (const lv of this.levels) lv.group.visible = camY > lv.y0 - 70 && camY < lv.y1 + 45;
    // twinkle a few bulbs
    if ((this.twk = (this.twk || 0) + dt) > 0.12) {
      this.twk = 0;
      const c = new THREE.Color();
      for (const im of this.lightsMeshes) {
        if (!im.parent.visible) continue;
        for (let k = 0; k < 6; k++) { const i = Math.floor(Math.random() * im.count); c.copy(im.userData.base[i]).multiplyScalar(Math.random() < 0.3 ? 0.6 : 2.6); im.setColorAt(i, c); }
        im.instanceColor.needsUpdate = true;
      }
    }
  }

  // colliders near a point (cheap broad phase on height and plan distance)
  near(x, y, z, pad = 3) {
    const out = this._near || (this._near = []); out.length = 0;
    for (const c of this.colliders) {
      if (y > c.top + pad + 2 || y + 2 < c.bottom - pad) continue;
      const dx = x - c.x, dz = z - c.z, rr = c.br + pad + (c.mover ? 4 : 0);
      if (dx * dx + dz * dz > rr * rr) continue;
      out.push(c);
    }
    return out;
  }

  spawnPoint(checkpoint, slot = 0) {
    const s = checkpoint === 0 ? this.route.all[0] : this.hubs.find((h) => h.index === checkpoint)?.spec || this.route.all[0];
    const a = slot * (PI / 2) + 0.4, r = checkpoint === 0 ? 2.5 : 1.6;
    const next = this.route.all[this.route.all.indexOf(s) + 1];
    const face = next ? Math.atan2(next.x - s.x, next.z - s.z) : 0;
    return { x: s.x + Math.cos(a) * r, y: s.y + 0.05, z: s.z + Math.sin(a) * r, yaw: face };
  }
}

function mergeAll(list) {
  // lightweight merge for plain non-indexed geometries with matching attributes
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    const gg = g.index ? g.toNonIndexed() : g;
    if (!gg.attributes.normal) gg.computeVertexNormals();
    pos.set(gg.attributes.position.array, o * 3); nor.set(gg.attributes.normal.array, o * 3);
    if (gg.attributes.uv) uv.set(gg.attributes.uv.array, o * 2);
    o += gg.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

function starShapeLocal(outer, inner) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + PI / 2, r = i % 2 ? inner : outer; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath(); return s;
}
