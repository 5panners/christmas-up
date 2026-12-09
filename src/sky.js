// Night sky: deep blue gradient, twinkling stars and a faint galaxy band, a cratered moon with halo, and
// layered aurora curtains that snake across the sky and grow brighter the higher you climb. Plus the
// snowfall that follows the camera.
import * as THREE from 'three';

const SKY_VS = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const COMMON = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 3.7); a *= 0.5; } return s; }

// one aurora curtain seen through a stack of thin horizontal sheets
vec3 curtain(vec3 d, float seed, float off, float t) {
  vec3 acc = vec3(0.0);
  float dy = max(d.y, 0.02);
  for (int k = 0; k < STEPS; k++) {
    float fk = float(k) / float(STEPS);
    float h = 1.0 + fk * 1.35;
    vec2 uv = d.xz / dy * h * 0.55 + vec2(seed * 13.0, seed * 7.0);
    float wob = sin(uv.x * 0.32 + t * 0.06 + seed * 4.0) * 1.1 + fbm(uv * vec2(0.18, 0.32) + vec2(t * 0.025, -t * 0.015)) * 2.6;
    float line = uv.y + wob - off;
    float band = exp(-abs(line) * (4.5 - fk * 2.0));
    float rays = 0.45 + 0.55 * vnoise(vec2(uv.x * 4.0 + line * 0.6 + t * 0.35, fk * 2.0));
    float fade = (1.0 - fk) * (1.0 - fk) * smoothstep(0.0, 0.12, fk + 0.05);
    vec3 col = mix(vec3(0.12, 1.0, 0.52), vec3(0.18, 0.85, 1.0), smoothstep(0.1, 0.45, fk));
    col = mix(col, vec3(0.78, 0.3, 1.0), smoothstep(0.45, 0.95, fk));
    acc += col * band * rays * fade;
  }
  return acc / float(STEPS) * 5.5;
}

`;

const SKY_FS = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform float uTime, uAlt, uAurora;
uniform vec3 uMoonDir, uTop, uHorizon, uGlow;
#ifdef AURORA_TEX
uniform sampler2D uAuroraTex;
#endif
#ifndef STEPS
#define STEPS 22
#endif

${COMMON}
void main() {
  vec3 d = normalize(vDir);
  float up = d.y;
  // sky gradient with a little warmth near the horizon (village lights far away)
  vec3 col = mix(uHorizon, uTop, pow(clamp(up * 1.25 + 0.06, 0.0, 1.0), 0.55));
  col += uGlow * exp(-max(up, 0.0) * 14.0) * 0.55;
  col = mix(col, uHorizon * 0.55, smoothstep(0.0, -0.25, up));

  // galaxy band
  vec3 bandN = normalize(vec3(0.35, 0.25, 0.9));
  float gb = exp(-pow(dot(d, bandN) * 5.0, 2.0)) * smoothstep(-0.05, 0.25, up);
  if (gb > 0.004) col += vec3(0.35, 0.38, 0.6) * gb * (0.12 + 0.18 * fbm(d.xy * 9.0 + d.z * 3.0));

  // stars, twinkling
  if (up > -0.02) {
    vec3 sp = d * 380.0;
    vec3 cell = floor(sp);
    float r = h31(cell);
    if (r > 0.985) {
      vec3 c = cell + 0.5 + (vec3(h31(cell + 1.3), h31(cell + 2.7), h31(cell + 5.1)) - 0.5) * 0.6;
      float dd = length(sp - c);
      float tw = 0.6 + 0.4 * sin(uTime * (1.5 + r * 6.0) + r * 60.0);
      float s = smoothstep(0.55, 0.0, dd) * tw * (r - 0.985) * 66.0;
      vec3 sc = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), h31(cell + 9.0));
      col += sc * s * smoothstep(-0.02, 0.15, up) * (1.0 + gb * 1.5);
    }
  }

  // moon with soft craters and halo
  float md = dot(d, uMoonDir);
  float disc = smoothstep(0.99935, 0.9996, md);
  if (disc > 0.0) {
    vec3 tang = normalize(cross(uMoonDir, vec3(0, 1, 0)));
    vec3 bit = cross(tang, uMoonDir);
    vec2 mp = vec2(dot(d, tang), dot(d, bit)) * 40.0;
    float cr = fbm(mp * 1.6 + 3.0);
    col = mix(col, vec3(1.0, 0.98, 0.92) * (0.82 + 0.3 * cr) * 2.2, disc);
  }
  col += vec3(0.6, 0.7, 1.0) * pow(max(md, 0.0), 900.0) * 0.8 + vec3(0.35, 0.45, 0.8) * pow(max(md, 0.0), 40.0) * 0.12;

  // aurora
  if (up > 0.0 && uAurora > 0.0) {
    #ifdef AURORA_TEX
    // aurora pre-rendered at low resolution (equirectangular, upper hemisphere) a few times a second
    vec3 a = texture2D(uAuroraTex, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, 0.0, 1.0)) * 0.63661977)).rgb;
    #else
    float t = uTime;
    vec3 a = curtain(d, 0.0, 1.5, t) + curtain(d, 1.7, -2.4, t * 1.1) * 0.8 + curtain(d, 3.1, 5.0, t * 0.9) * 0.55;
    #endif
    float horizonFade = smoothstep(0.0, 0.18, up);
    col += a * horizonFade * uAurora * (1.0 + uAlt * 0.8);
    // the sky itself picks up a little green glow under bright curtains
    col += vec3(0.02, 0.09, 0.06) * length(a) * horizonFade * uAurora;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// renders the three aurora curtains into a small equirectangular texture (longitude 0..2pi, latitude 0..90 deg)
const AURORA_VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const AURORA_FS = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uTime;
${COMMON}
void main() {
  float lon = (vUv.x - 0.5) * 6.2831853, lat = vUv.y * 1.5707963;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  float t = uTime;
  vec3 a = curtain(d, 0.0, 1.5, t) + curtain(d, 1.7, -2.4, t * 1.1) * 0.8 + curtain(d, 3.1, 5.0, t * 0.9) * 0.55;
  gl_FragColor = vec4(a, 1.0);
}`;

export class Sky {
  constructor(scene, { mobile = false, cache = false, renderer = null } = {}) {
    this.moonDir = new THREE.Vector3(-0.45, 0.42, -0.78).normalize();
    this.uniforms = {
      uTime: { value: 0 }, uAlt: { value: 0 }, uAurora: { value: 1 },
      uMoonDir: { value: this.moonDir },
      uTop: { value: new THREE.Color('#040716') }, uHorizon: { value: new THREE.Color('#1a2c5e') }, uGlow: { value: new THREE.Color('#5a3a5e') },
    };
    const defines = { STEPS: mobile ? 12 : 22 };
    this.renderer = renderer; this.frame = 0;
    if (cache && renderer) {
      defines.AURORA_TEX = 1;
      this.rt = new THREE.WebGLRenderTarget(640, 160, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
      this.uniforms.uAuroraTex = { value: this.rt.texture };
      this.auroraScene = new THREE.Scene();
      this.auroraMat = new THREE.ShaderMaterial({ vertexShader: AURORA_VS, fragmentShader: AURORA_FS, uniforms: { uTime: { value: 0 } }, defines: { STEPS: 18 }, depthTest: false, depthWrite: false });
      this.auroraScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.auroraMat));
      this.auroraCam = new THREE.Camera();
    }
    const mat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, defines });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    // drawn after the opaque scene: it sits at the far plane, so the depth test skips every pixel the tower covers
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
    scene.add(this.mesh);
    this.snow = new Snow(scene, mobile ? 1400 : 3200);
  }
  update(t, camera, alt) {
    this.uniforms.uTime.value = t;
    this.uniforms.uAlt.value = alt;
    if (this.rt && (this.frame++ % 3 === 0 || this.frame < 3)) {
      const r = this.renderer, prev = r.getRenderTarget();
      this.auroraMat.uniforms.uTime.value = t;
      r.setRenderTarget(this.rt); r.render(this.auroraScene, this.auroraCam); r.setRenderTarget(prev);
    }
    this.mesh.position.copy(camera.position);
    this.snow.update(t, camera);
  }
}

class Snow {
  constructor(scene, n) {
    const B = 46;
    const pos = new Float32Array(n * 3), rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * B; pos[i * 3 + 1] = Math.random() * B; pos[i * 3 + 2] = Math.random() * B; rnd[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    this.uniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uB: { value: B }, uScale: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float rnd; uniform float uTime, uB, uScale; uniform vec3 uCam; varying float vA; varying float vR;
        void main() {
          vec3 p = position;
          p.y -= uTime * (0.9 + rnd * 0.9);
          p.x += sin(uTime * 0.6 + rnd * 40.0) * 0.8 + uTime * 0.35;
          p.z += cos(uTime * 0.5 + rnd * 23.0) * 0.6;
          p = mod(p - uCam + uB * 0.5, uB) + uCam - uB * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = uScale * (0.6 + rnd * 1.4) * 70.0 / d;
          vA = smoothstep(uB * 0.5, uB * 0.25, length(p - uCam)) * smoothstep(0.3, 2.0, d);
          vR = rnd;
        }`,
      fragmentShader: /* glsl */`
        varying float vA; varying float vR;
        void main() {
          vec2 c = gl_PointCoord - 0.5; float r = length(c);
          float a = smoothstep(0.5, 0.1, r) * vA * 0.85;
          vec3 col = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.9, 0.6), step(0.94, vR));
          gl_FragColor = vec4(col * a, a);
        }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(t, camera) { this.uniforms.uTime.value = t; this.uniforms.uCam.value.copy(camera.position); }
}
