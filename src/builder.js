// Geometry builder: props are modelled with a small turtle-like API (box, cyl, sphere, tube, lathe, extrude)
// inside a transform stack, and every piece is collected per material key. finish() merges each material's
// pieces into one mesh, so a level of hundreds of detailed props costs a few dozen draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './materials.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

function normalise(g) {
  let geo = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((geo.attributes.position.count) * 2), 2));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.morphAttributes = {};
  geo.clearGroups();
  return geo;
}

export class Builder {
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.tris = 0; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    this.stack.push(this.top.clone().multiply(_m));
    return this;
  }
  pushMatrix(m) { this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { if (this.stack.length > 1) this.stack.pop(); return this; }

  // add an arbitrary geometry under the current transform with an optional local placement
  add(geo, key, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const g = normalise(geo);
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(this.top.clone().multiply(_m));
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    this.tris += g.attributes.position.count / 3;
    return g;
  }

  box(w, h, d, key, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), key, x, y, z, rx, ry, rz); }
  rbox(w, h, d, r, key, x, y, z, rx, ry, rz, uvScale = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
    if (uvScale) scaleUV(g, Math.max(w, d) * uvScale, h * uvScale);
    return this.add(g, key, x, y, z, rx, ry, rz);
  }
  cyl(rt, rb, h, key, x, y, z, rx, ry, rz, seg = 20, open = false) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), key, x, y, z, rx, ry, rz); }
  sphere(r, key, x, y, z, sx = 1, sy = sx, sz = sx, seg = 16) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.75 | 0)), key, x, y, z, 0, 0, 0, sx, sy, sz); }
  cone(r, h, key, x, y, z, rx, ry, rz, seg = 14) { return this.add(new THREE.ConeGeometry(r, h, seg), key, x, y, z, rx, ry, rz); }
  torus(R, r, key, x, y, z, rx, ry, rz, arc = Math.PI * 2, seg = 28, tseg = 10) { return this.add(new THREE.TorusGeometry(R, r, tseg, seg, arc), key, x, y, z, rx, ry, rz); }
  tube(points, r, key, seg = 32, rseg = 10, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed);
    return this.add(new THREE.TubeGeometry(curve, seg, r, rseg, closed), key);
  }
  lathe(profile, key, x, y, z, seg = 28, sx = 1, sy = 1, sz = 1) { return this.add(new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a, b)), seg), key, x, y, z, 0, 0, 0, sx, sy, sz); }
  extrude(shape, depth, key, bevel = 0.05, x, y, z, rx, ry, rz, uvScale = 1) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 });
    g.translate(0, 0, -depth / 2);
    if (uvScale !== 1) scaleUV(g, uvScale, uvScale);
    return this.add(g, key, x, y, z, rx, ry, rz);
  }
  plane(w, h, key, x, y, z, rx, ry, rz) { return this.add(new THREE.PlaneGeometry(w, h), key, x, y, z, rx, ry, rz); }
  circle(r, key, x, y, z, rx = -Math.PI / 2, ry = 0, rz = 0, seg = 32) { return this.add(new THREE.CircleGeometry(r, seg), key, x, y, z, rx, ry, rz); }

  // merge every material's pieces into one mesh each, parented to `parent`
  finish(parent, { shadows = true, receive = true } = {}) {
    const meshes = [];
    for (const [key, list] of this.parts) {
      if (!list.length) continue;
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!geo) { console.warn('merge failed', key); continue; }
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const m = mat(key);
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = shadows && !m.transparent && !key.startsWith('glow') && !key.startsWith('window');
      mesh.receiveShadow = receive;
      mesh.name = key;
      if (m.transparent) mesh.renderOrder = 2;
      parent.add(mesh); meshes.push(mesh);
      for (const g of list) if (g !== geo) g.dispose();
    }
    this.parts.clear();
    return meshes;
  }
}

export function scaleUV(g, su, sv) {
  const uv = g.attributes.uv; if (!uv) return g;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true; return g;
}

export function starShape(outer, inner, points = 5, round = 0.12) {
  const s = new THREE.Shape();
  const pts = [];
  for (let i = 0; i < points * 2; i++) { const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : outer; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  // soften the tips with quadratic corners
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    const p1 = [p[0] + (a[0] - p[0]) * round, p[1] + (a[1] - p[1]) * round], p2 = [p[0] + (b[0] - p[0]) * round, p[1] + (b[1] - p[1]) * round];
    if (i === 0) s.moveTo(...p1); else s.lineTo(...p1);
    s.quadraticCurveTo(p[0], p[1], ...p2);
  }
  s.closePath();
  return s;
}

export function gingerManShape(sc = 1) {
  const right = [[0.3, 1.47], [0.43, 1.15], [0.3, 0.86], [0.58, 0.74], [1.0, 0.68], [1.2, 0.47], [1.06, 0.25], [0.52, 0.2], [0.5, -0.18], [0.82, -0.92], [0.72, -1.24], [0.42, -1.2], [0.12, -0.7], [0, -0.62]];
  const pts = [[0, 1.56], ...right];
  for (let i = right.length - 2; i >= 0; i--) pts.push([-right[i][0], right[i][1]]);
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0] * sc, pts[0][1] * sc);
  sh.splineThru([...pts.slice(1), pts[0]].map(([x, y]) => new THREE.Vector2(x * sc, y * sc)));
  return sh;
}
