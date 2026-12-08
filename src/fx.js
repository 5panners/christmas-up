// Particle bursts: snow puffs on landing, sparkles at checkpoints, fireworks and confetti at the star.
import * as THREE from 'three';
import { glow } from './textures.js';

export class FX {
  constructor(scene, cap = 2400) {
    this.cap = cap; this.n = 0;
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.size = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.grav = new Float32Array(cap); this.base = new Float32Array(cap);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: glow() }, scale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * scale / -mv.z; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.a * 2.0, t.a); }',
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.geo = g;
    g.setDrawRange(0, 0);
    scene.add(this.points);
  }
  emit(x, y, z, count, { colors = ['#ffffff'], speed = 4, up = 2, gravity = 6, life = 1, size = 0.25, spread = 0.3 } = {}) {
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      let k = this.n < this.cap ? this.n++ : Math.floor(Math.random() * this.cap);
      const a = Math.random() * Math.PI * 2, e = Math.acos(Math.random() * 2 - 1), s = speed * (0.4 + Math.random() * 0.6);
      this.pos[k * 3] = x + (Math.random() - 0.5) * spread; this.pos[k * 3 + 1] = y + (Math.random() - 0.5) * spread; this.pos[k * 3 + 2] = z + (Math.random() - 0.5) * spread;
      this.vel[k * 3] = Math.sin(e) * Math.cos(a) * s; this.vel[k * 3 + 1] = Math.cos(e) * s * 0.6 + up; this.vel[k * 3 + 2] = Math.sin(e) * Math.sin(a) * s;
      c.set(colors[Math.floor(Math.random() * colors.length)]);
      this.col[k * 3] = c.r; this.col[k * 3 + 1] = c.g; this.col[k * 3 + 2] = c.b;
      this.life[k] = this.max[k] = life * (0.6 + Math.random() * 0.6); this.grav[k] = gravity; this.base[k] = size * (0.6 + Math.random() * 0.8);
    }
  }
  firework(x, y, z) {
    const pal = [['#ff4d5e', '#ffd0d6'], ['#4ee37a', '#d6ffe2'], ['#41b8ff', '#d0eeff'], ['#ffc93c', '#fff2c4'], ['#c07bff', '#f0deff']][Math.floor(Math.random() * 5)];
    this.emit(x, y, z, 140, { colors: pal, speed: 11, up: 0, gravity: 3, life: 1.6, size: 0.35, spread: 0.2 });
  }
  update(dt) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      const l = this.life[i] - dt; if (l <= 0) continue;
      const j = w;
      if (j !== i) {
        for (let a = 0; a < 3; a++) { this.pos[j * 3 + a] = this.pos[i * 3 + a]; this.vel[j * 3 + a] = this.vel[i * 3 + a]; this.col[j * 3 + a] = this.col[i * 3 + a]; }
        this.max[j] = this.max[i]; this.grav[j] = this.grav[i]; this.base[j] = this.base[i];
      }
      this.life[j] = l;
      this.vel[j * 3 + 1] -= this.grav[j] * dt;
      const drag = Math.exp(-dt * 1.2);
      this.vel[j * 3] *= drag; this.vel[j * 3 + 2] *= drag;
      this.pos[j * 3] += this.vel[j * 3] * dt; this.pos[j * 3 + 1] += this.vel[j * 3 + 1] * dt; this.pos[j * 3 + 2] += this.vel[j * 3 + 2] * dt;
      const f = l / this.max[j];
      this.size[j] = this.base[j] * Math.min(1, f * 3) * (0.7 + 0.3 * Math.sin(l * 30 + j));
      w++;
    }
    this.n = w;
    this.geo.setDrawRange(0, w);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
  }
}
