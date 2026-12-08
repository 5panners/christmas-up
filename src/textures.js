// Procedural canvas textures: wrapping papers, candy stripes, gingerbread, brick, wood, snow, ice, cookies,
// peppermint swirls, cloth. Everything is drawn once at start-up; no image files.
import * as THREE from 'three';
import { mulberry32 } from './route.js';

const cache = new Map();
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { repeat = [1, 1], srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function once(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }

function star(g, x, y, r, n = 5, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
function snowflake(g, x, y, r, lw = 2) {
  g.lineWidth = lw; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + cx * r, y + cy * r); g.stroke();
    for (const k of [0.45, 0.72]) {
      const bx = x + cx * r * k, by = y + cy * r * k, br = r * 0.28;
      for (const s of [-1, 1]) { const b = a + s * 0.8; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(b) * br, by + Math.sin(b) * br); g.stroke(); }
    }
  }
}
function grain(g, w, h, amt, seed = 1, size = 1) {
  const r = mulberry32(seed), img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}

// six wrapping papers; repeat is set per box so the pattern stays the same size on every gift
export const PAPERS = ['redStars', 'greenDots', 'blueFlakes', 'candyStripe', 'goldDiamond', 'purplePlaid'];
export function paper(name) {
  return once('paper:' + name, () => {
    const c = canvas(512), g = c.getContext('2d'), S = 512;
    switch (name) {
      case 'redStars': {
        g.fillStyle = '#b3121f'; g.fillRect(0, 0, S, S);
        g.fillStyle = '#c41a28'; for (let i = 0; i < S; i += 32) g.fillRect(0, i, S, 3);
        g.fillStyle = '#f4c64e';
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) star(g, x * 128 + 64 + (y % 2) * 64, y * 128 + 64, 30);
        g.fillStyle = '#fff6d6'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) star(g, x * 128 + (y % 2) * 64, y * 128 + 2, 9);
        break;
      }
      case 'greenDots': {
        g.fillStyle = '#16703c'; g.fillRect(0, 0, S, S);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
          g.fillStyle = (x + y) % 3 ? '#f3f1e6' : '#e23b3b';
          g.beginPath(); g.arc(x * 64 + 32 + (y % 2) * 32, y * 64 + 32, (x + y) % 3 ? 11 : 15, 0, 7); g.fill();
        }
        break;
      }
      case 'blueFlakes': {
        const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#1d4f9b'); gr.addColorStop(1, '#173f82');
        g.fillStyle = gr; g.fillRect(0, 0, S, S); g.strokeStyle = '#e8f3ff';
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) snowflake(g, x * 128 + 64 + (y % 2) * 64, y * 128 + 64, 34, 5);
        g.strokeStyle = '#9cc6f2'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) snowflake(g, x * 128 + (y % 2) * 64, y * 128, 14, 3);
        break;
      }
      case 'candyStripe': {
        g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, S, S);
        g.save(); g.translate(S / 2, S / 2); g.rotate(Math.PI / 4); g.translate(-S, -S);
        for (let i = 0; i < S * 2; i += 90) { g.fillStyle = '#d0142c'; g.fillRect(i, 0, 40, S * 2); g.fillStyle = '#2e9a55'; g.fillRect(i + 52, 0, 12, S * 2); }
        g.restore();
        break;
      }
      case 'goldDiamond': {
        g.fillStyle = '#d6a632'; g.fillRect(0, 0, S, S);
        g.strokeStyle = '#a8231d'; g.lineWidth = 6;
        for (let i = -S; i < S * 2; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke(); g.beginPath(); g.moveTo(i + S, 0); g.lineTo(i, S); g.stroke(); }
        g.fillStyle = '#fff1b8'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 64 + 32, y * 64 + 32, 5, 0, 7); g.fill(); }
        break;
      }
      case 'purplePlaid': {
        g.fillStyle = '#5b2a86'; g.fillRect(0, 0, S, S);
        g.globalAlpha = 0.5;
        for (let i = 0; i < S; i += 128) { g.fillStyle = '#7d45b0'; g.fillRect(i + 20, 0, 48, S); g.fillRect(0, i + 20, S, 48); }
        g.fillStyle = '#d9d2f0'; for (let i = 0; i < S; i += 128) { g.fillRect(i + 90, 0, 5, S); g.fillRect(0, i + 90, S, 5); }
        g.globalAlpha = 1; break;
      }
    }
    grain(g, S, S, 10, name.length);
    return tex(c);
  });
}

export function candyStripes(a = '#d8132c', b = '#fff8f0', stripes = 6, green = true) {
  return once(`candy:${a}:${b}:${stripes}:${green}`, () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256;
    g.fillStyle = b; g.fillRect(0, 0, S, S);
    // diagonal bands so the stripe spirals round a tube (u runs round, v runs along)
    for (let k = -stripes; k < stripes * 2; k++) {
      g.beginPath();
      const w = S / stripes;
      g.moveTo(k * w, 0); g.lineTo(k * w + w * 0.45, 0); g.lineTo(k * w + w * 0.45 + S, S); g.lineTo(k * w + S, S); g.closePath();
      g.fillStyle = a; g.fill();
      if (green) { g.beginPath(); g.moveTo(k * w + w * 0.6, 0); g.lineTo(k * w + w * 0.68, 0); g.lineTo(k * w + w * 0.68 + S, S); g.lineTo(k * w + w * 0.6 + S, S); g.closePath(); g.fillStyle = '#2b9a56'; g.fill(); }
    }
    return tex(c);
  });
}

export function gingerbread() {
  return once('ginger', () => {
    const c = canvas(512), g = c.getContext('2d'), S = 512, r = mulberry32(7);
    g.fillStyle = '#a0602c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2400; i++) { g.fillStyle = r() < 0.5 ? 'rgba(80,40,15,0.18)' : 'rgba(210,150,90,0.16)'; g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 4, 0, 7); g.fill(); }
    grain(g, S, S, 16, 3);
    return tex(c);
  });
}

export function brick() {
  return once('brick', () => {
    const c = canvas(512), g = c.getContext('2d'), S = 512, r = mulberry32(11);
    g.fillStyle = '#e9e1d8'; g.fillRect(0, 0, S, S);
    const bh = 32, bw = 64;
    for (let y = 0; y < S / bh; y++) for (let x = -1; x < S / bw + 1; x++) {
      const ox = (y % 2) * bw / 2, l = 0.8 + r() * 0.3;
      g.fillStyle = `rgb(${Math.floor(150 * l)},${Math.floor(52 * l)},${Math.floor(40 * l)})`;
      g.fillRect(x * bw + ox + 3, y * bh + 3, bw - 6, bh - 6);
    }
    grain(g, S, S, 18, 5);
    return tex(c);
  });
}

export function wood(base = '#8a5a34') {
  return once('wood:' + base, () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256, r = mulberry32(19);
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(40,20,5,${0.05 + r() * 0.12})`; g.lineWidth = 1 + r() * 3;
      const y = r() * S; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 4);
      g.stroke();
    }
    grain(g, S, S, 12, 9);
    return tex(c);
  });
}

export function snowNormal() {
  return once('snowN', () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256, r = mulberry32(23);
    const img = g.createImageData(S, S), d = img.data;
    const hgt = new Float32Array(S * S);
    for (let k = 0; k < 900; k++) { const cx = r() * S, cy = r() * S, rad = 2 + r() * 9, a = r() * 0.6; for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const dd = (x * x + y * y) / (rad * rad); if (dd < 1) { const ix = (Math.floor(cx + x) + S) % S, iy = (Math.floor(cy + y) + S) % S; hgt[iy * S + ix] += (1 - dd) * a; } } }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hL = hgt[y * S + ((x - 1 + S) % S)], hR = hgt[y * S + ((x + 1) % S)], hD = hgt[((y - 1 + S) % S) * S + x], hU = hgt[((y + 1) % S) * S + x];
      let nx = (hL - hR) * 1.5, ny = (hD - hU) * 1.5, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * S + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return tex(c, { srgb: false, repeat: [1, 1] });
  });
}

// sparkle map: tiny bright specks for snow glitter (used as emissive map)
export function glitter() {
  return once('glitter', () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256, r = mulberry32(29);
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { const v = 150 + r() * 105; g.fillStyle = `rgb(${v},${v},${v + 20 > 255 ? 255 : v + 20})`; g.fillRect(r() * S, r() * S, 1.4, 1.4); }
    return tex(c, { repeat: [1, 1] });
  });
}

export function ice() {
  return once('ice', () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256, r = mulberry32(31);
    const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#bfe7ff'); gr.addColorStop(1, '#8fd0f6');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 40; i++) { g.lineWidth = 0.5 + r() * 1.5; g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.4})`; g.beginPath(); g.arc(r() * S, r() * S, r() * 2.5, 0, 7); g.fill(); }
    return tex(c);
  });
}

export function peppermint(colA = '#d8132c', colB = '#fffaf2', n = 8) {
  return once(`mint:${colA}:${n}`, () => {
    const c = canvas(512), g = c.getContext('2d'), S = 512, C = S / 2;
    g.fillStyle = colB; g.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      g.beginPath(); g.moveTo(C, C);
      for (let t = 0; t <= 1.001; t += 0.05) { const a = a0 + t * 0.9, rr = t * C; g.lineTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr); }
      for (let t = 1; t >= 0; t -= 0.05) { const a = a0 + Math.PI / n + t * 0.9, rr = t * C; g.lineTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr); }
      g.closePath(); g.fillStyle = colA; g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 10; g.beginPath(); g.arc(C, C, C - 8, 0, 7); g.stroke();
    return tex(c, { repeat: [1, 1] });
  });
}

export function cookieTop() {
  return once('cookie', () => {
    const c = canvas(512), g = c.getContext('2d'), S = 512, C = S / 2, r = mulberry32(41);
    g.fillStyle = '#c98a4b'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(110,60,20,0.22)' : 'rgba(240,190,120,0.2)'; g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 3, 0, 7); g.fill(); }
    // icing: a wavy ring and a snowflake
    g.strokeStyle = '#fffaf4'; g.lineWidth = 14; g.lineCap = 'round';
    g.beginPath(); for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.05) { const rr = C * 0.78 + Math.sin(a * 14) * 10; g.lineTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr); } g.stroke();
    g.strokeStyle = '#fffaf4'; snowflake(g, C, C, C * 0.48, 12);
    g.fillStyle = '#e0303c'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.arc(C + Math.cos(a) * C * 0.62, C + Math.sin(a) * C * 0.62, 9, 0, 7); g.fill(); }
    return tex(c, { repeat: [1, 1] });
  });
}

export function cocoa() {
  return once('cocoa', () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256, C = S / 2;
    const gr = g.createRadialGradient(C, C, 10, C, C, C); gr.addColorStop(0, '#6b3a1e'); gr.addColorStop(1, '#3d1f0e');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(200,150,110,0.35)'; g.lineWidth = 4;
    g.beginPath(); for (let t = 0; t < 30; t += 0.1) { const rr = t * 3.5; g.lineTo(C + Math.cos(t) * rr, C + Math.sin(t) * rr); } g.stroke();
    return tex(c, { repeat: [1, 1] });
  });
}

export function fabric(base = '#c0262e', trim = null) {
  return once(`fab:${base}:${trim}`, () => {
    const c = canvas(128), g = c.getContext('2d'), S = 128, r = mulberry32(53);
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.04})`; g.fillRect(0, i, S, 1); g.fillRect(i, 0, 1, S); }
    grain(g, S, S, 14, 2);
    return tex(c, { repeat: [3, 3] });
  });
}

export function fur(base = '#f4f2ee') {
  return once('fur:' + base, () => {
    const c = canvas(128), g = c.getContext('2d'), S = 128, r = mulberry32(57);
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { const x = r() * S, y = r() * S; g.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + 3 + r() * 4); g.stroke(); }
    return tex(c, { repeat: [2, 2] });
  });
}

export function hay() {
  return once('hay', () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256, r = mulberry32(61);
    g.fillStyle = '#d8b25a'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) { const x = r() * S, y = r() * S, a = (r() - 0.5) * 0.6; g.strokeStyle = r() < 0.5 ? 'rgba(130,90,30,0.35)' : 'rgba(255,230,150,0.4)'; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); g.stroke(); }
    return tex(c);
  });
}

export function abcFace(letter, bg, fg) {
  return once(`abc:${letter}:${bg}`, () => {
    const c = canvas(256), g = c.getContext('2d'), S = 256;
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 12; g.strokeRect(18, 18, S - 36, S - 36);
    g.fillStyle = fg; g.font = 'bold 170px "Arial Rounded MT Bold", "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(letter, S / 2, S / 2 + 10);
    grain(g, S, S, 10, letter.charCodeAt(0));
    return tex(c, { repeat: [1, 1] });
  });
}

// soft round glow sprite used for lights, the moon halo and sparkles
export function glow() {
  return once('glow', () => {
    const c = canvas(128), g = c.getContext('2d'), C = 64;
    const gr = g.createRadialGradient(C, C, 0, C, C, C);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

export function signTexture(title, sub, colA = '#b3121f', colB = '#f4c64e') {
  const c = canvas(1024, 384), g = c.getContext('2d');
  g.fillStyle = '#3a1d0e'; roundRect(g, 0, 0, 1024, 384, 60); g.fill();
  g.fillStyle = colA; roundRect(g, 18, 18, 988, 348, 46); g.fill();
  g.strokeStyle = colB; g.lineWidth = 10; g.setLineDash([26, 18]); roundRect(g, 40, 40, 944, 304, 34); g.stroke(); g.setLineDash([]);
  g.textAlign = 'center'; g.fillStyle = '#fff8ea';
  g.font = '600 54px "Trebuchet MS", sans-serif'; g.fillText(sub.toUpperCase(), 512, 130);
  g.font = 'bold 104px "Trebuchet MS", sans-serif'; g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 12; g.fillText(title, 512, 260, 900);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
