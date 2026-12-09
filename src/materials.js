// Shared material library. Props ask for materials by key; geometry is merged per key per level, so a
// whole level draws in a few dozen calls however many presents, canes and baubles it holds.
import * as THREE from 'three';
import * as T from './textures.js';

const lib = new Map();
let quality = 'high';
export function setMaterialQuality(q) { quality = q; }

function std(o) { return new THREE.MeshStandardMaterial(o); }
function phys(o) { return quality === 'low' || quality === 'medium' ? new THREE.MeshStandardMaterial(Object.fromEntries(Object.entries(o).filter(([k]) => !/^(clearcoat|sheen|transmission|ior|thickness|iridescence)/.test(k)))) : new THREE.MeshPhysicalMaterial(o); }

const PAINT = { red: '#c8202c', green: '#1f8a4c', blue: '#2a5fc0', yellow: '#f1bf2c', white: '#f4efe6', pink: '#f08bb4', purple: '#7d46c0', teal: '#1ea6a0', black: '#1a1a1f', orange: '#ee7a22', cream: '#f6e7c8', brown: '#6e3f1f', navy: '#1b2a5c', mint: '#9ee6c5' };
const BAUBLE = { red: '#d1192d', gold: '#e0a92e', blue: '#2361d8', green: '#1f9c56', silver: '#d8dde8', purple: '#8e3cd6', pink: '#ef5aa1', teal: '#15b5b0' };
export const BAUBLE_COLORS = Object.keys(BAUBLE);
export const PAINT_COLORS = Object.keys(PAINT);
export const BULB_COLORS = ['#ff3b3b', '#3bff6a', '#3b8bff', '#ffd23b', '#ff7be0', '#ffffff'];

function make(key) {
  const [kind, arg] = key.split(':');
  switch (kind) {
    case 'paper': return std({ map: T.paper(arg), roughness: 0.55, metalness: 0.05 });
    case 'ribbon': return phys({ color: PAINT[arg] || BAUBLE[arg] || arg, roughness: 0.32, metalness: arg === 'gold' || arg === 'silver' ? 0.7 : 0.1, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.4, ...(arg === 'gold' ? { color: '#e6b33c' } : {}) });
    case 'snow': return std({ color: '#f7fbff', roughness: 0.82, normalMap: T.snowNormal(), normalScale: new THREE.Vector2(0.55, 0.55), emissive: '#ffffff', emissiveMap: T.glitter(), emissiveIntensity: 0.55 });
    case 'icing': return std({ color: '#fffdf8', roughness: 0.45, emissive: '#1a1a22', emissiveIntensity: 0.4 });
    case 'ginger': return std({ map: T.gingerbread(), roughness: 0.78 });
    case 'brick': return std({ map: T.brick(), roughness: 0.85 });
    case 'wood': return std({ map: T.wood(arg ? '#' + arg : '#8a5a34'), roughness: 0.7 });
    case 'paint': return phys({ color: PAINT[arg] || arg, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    case 'matte': return std({ color: PAINT[arg] || arg, roughness: 0.85 });
    case 'gold': return std({ color: '#f0c050', roughness: 0.22, metalness: 1 });
    case 'silver': return std({ color: '#e4e8f0', roughness: 0.18, metalness: 1 });
    case 'brass': return std({ color: '#c89a48', roughness: 0.35, metalness: 1 });
    case 'iron': return std({ color: '#26282e', roughness: 0.5, metalness: 0.7 });
    case 'candy': return phys({ map: T.candyStripes(), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    case 'candyb': return phys({ map: T.candyStripes('#2b9a56', '#fff8f0', 5, false), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    case 'mint': return phys({ map: T.peppermint(), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'mintg': return phys({ map: T.peppermint('#25a35a'), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'swirl': return phys({ map: T.peppermint(arg === 'b' ? '#7d46c0' : '#ef5aa1', '#fff2b8', 6), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'hardcandy': return phys({ color: '#fffaf2', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'gum': return phys({ color: PAINT[arg] || arg, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.6, emissive: '#ffffff', emissiveMap: T.glitter(), emissiveIntensity: 0.35, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
    case 'wrapper': return std({ color: '#e8f4ff', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
    case 'ice': return phys({ color: '#bfe9ff', map: T.ice(), roughness: 0.08, metalness: 0, transparent: true, opacity: 0.78, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.31, emissive: '#0d3550', emissiveIntensity: 0.6, depthWrite: true });
    case 'icecore': return std({ color: '#e6f7ff', roughness: 0.6, emissive: '#5fb8e8', emissiveIntensity: 0.25 });
    case 'crystal': return phys({ color: '#7fe8ff', roughness: 0.1, emissive: '#2ab8e0', emissiveIntensity: 1.1, clearcoat: 1, transparent: true, opacity: 0.9 });
    case 'crystalp': return phys({ color: '#d8a8ff', roughness: 0.1, emissive: '#9a4ae8', emissiveIntensity: 1.1, clearcoat: 1, transparent: true, opacity: 0.9 });
    case 'coal': return std({ color: '#141418', roughness: 0.9 });
    case 'carrot': return std({ color: '#f07a1a', roughness: 0.6 });
    case 'fabric': return std({ map: T.fabric(PAINT[arg] || arg), roughness: 0.92 });
    case 'fur': return std({ map: T.fur(), roughness: 1 });
    case 'hay': return std({ map: T.hay(), roughness: 0.95 });
    case 'twine': return std({ color: '#8a6a3a', roughness: 0.9 });
    case 'cloud': return std({ color: '#ffffff', roughness: 0.95, emissive: '#b8c8ff', emissiveIntensity: 0.18 });
    case 'cloudpink': return std({ color: '#ffe8f4', roughness: 0.95, emissive: '#ff9ad0', emissiveIntensity: 0.15 });
    case 'cookie': return std({ map: T.cookieTop(), roughness: 0.8 });
    case 'cookieside': return std({ color: '#b97738', roughness: 0.85 });
    case 'cocoa': return phys({ map: T.cocoa(), roughness: 0.25, clearcoat: 0.6 });
    case 'ceramic': return phys({ color: PAINT[arg] || arg, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
    case 'frosting': return phys({ color: PAINT[arg] || arg, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
    case 'cake': return std({ color: '#c88a50', roughness: 0.85 });
    case 'marsh': return std({ color: arg === 'pink' ? '#ffd7e6' : '#fffaf4', roughness: 0.9, emissive: '#ffffff', emissiveIntensity: 0.06 });
    case 'bauble': return phys({ color: BAUBLE[arg] || arg, roughness: 0.12, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: arg === 'silver' ? 0.6 : 0 });
    case 'glitter': return std({ color: BAUBLE[arg] || '#e0a92e', roughness: 0.4, metalness: 0.9, emissive: BAUBLE[arg] || '#e0a92e', emissiveMap: T.glitter(), emissiveIntensity: 1.2 });
    case 'pine': return std({ color: arg === 'l' ? '#2b7a45' : '#1c5a34', roughness: 0.9 });
    case 'bark': return std({ map: T.wood('#5a3a22'), roughness: 0.95 });
    case 'skin': return std({ color: '#f2c9a5', roughness: 0.7 });
    case 'beard': return std({ map: T.fur('#f4f2ee'), roughness: 1 });
    case 'glow': return std({ color: '#000000', emissive: PAINT[arg] || BAUBLE[arg] || arg, emissiveIntensity: 2.6, roughness: 1 });
    case 'window': return std({ color: '#2a1a08', emissive: '#ffb84a', emissiveIntensity: 2.2, roughness: 0.4 });
    case 'abc': { const [letter, bg, fg] = arg.split('-'); return std({ map: T.abcFace(letter, '#' + bg, '#' + fg), roughness: 0.6 }); }
    case 'emblem': return std({ map: T.peppermint('#b9d6f5', '#eef5ff', 12), roughness: 0.85, emissive: '#ffffff', emissiveMap: T.glitter(), emissiveIntensity: 0.25 });
    case 'stone': return std({ color: '#8d93a3', roughness: 0.85 });
    case 'hubring': return phys({ color: arg ? '#' + arg : '#c8202c', roughness: 0.35, clearcoat: 0.8 });
  }
  console.warn('material?', key);
  return std({ color: '#ff00ff' });
}

export function mat(key) {
  let m = lib.get(key);
  if (!m) { m = make(key); m.name = key; lib.set(key, m); }
  return m;
}
