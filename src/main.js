// Christmas Up: app shell. Renderer and post, loading, menus, room login and lobby, race lifecycle
// (countdown, checkpoints, finish, results), remote players, HUD and the main loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildRoute, LEVELS, levelAt } from './route.js';
import { World } from './world.js';
import { Sky } from './sky.js';
import { Player } from './player.js';
import { Character, CHARACTERS, SLOT_COLORS } from './characters.js';
import { FollowCam } from './camera.js';
import { Director } from './director.js';
import { Input } from './input.js';
import { Net } from './net.js';
import { Audio } from './audio.js';
import { FX } from './fx.js';
import { setMaterialQuality } from './materials.js';
import { Builder } from './builder.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const MOBILE = matchMedia('(pointer: coarse)').matches;
// where phones go to join: the published page (override with ?join= when testing elsewhere)
const JOIN_URL = params.get('join') || 'https://5panners.github.io/christmas-up/';
// pr: max pixel ratio; shadow: shadow map size (0 = none); bloom + bloomRes: glow pass and its resolution scale;
// msaa: samples; detail: tessellation of curved props; skyCache: render the aurora at low resolution and reuse it
const QUALITY = {
  low: { pr: 0.75, shadow: 0, bloom: false, bloomRes: 0, msaa: 0, detail: 0.5, skyCache: true },
  medium: { pr: 1.25, shadow: 1024, bloom: true, bloomRes: 0.4, msaa: 0, detail: 0.65, skyCache: true },
  high: { pr: 1.75, shadow: 2048, bloom: true, bloomRes: 0.5, msaa: 4, detail: 0.9, skyCache: false },
  ultra: { pr: 2.5, shadow: 4096, bloom: true, bloomRes: 0.5, msaa: 4, detail: 1, skyCache: false },
};
const FOG = ['#2b3669', '#2e2859', '#3d2657', '#1e3e66', '#272c59', '#402d57', '#1d1b48', '#152548'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => setTimeout(r, 16));
const fmt = (ms) => { const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60); return `${m}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadProfile() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem('tinsel.profile') || '{}'); } catch { /* private mode */ }
  return { name: p.name || '', char: CHARACTERS[p.char] ? p.char : 'elf', quality: QUALITY[p.quality] ? p.quality : MOBILE ? 'medium' : 'high', music: p.music !== false, sound: p.sound !== false };
}
function saveProfile(p) { try { localStorage.setItem('tinsel.profile', JSON.stringify(p)); } catch { /* ignore */ } }

class Game {
  constructor() {
    this.profile = loadProfile();
    if (params.get('q') && QUALITY[params.get('q')]) this.profile.quality = params.get('q');
    this.q = QUALITY[this.profile.quality];
    setMaterialQuality(this.profile.quality);
    Builder.detail = this.q.detail;
    this.mode = 'menu'; this.solo = false; this.round = -1; this.role = null; this.hostPw = '';
    this.remotes = new Map();
    this.audio = new Audio(); this.net = new Net();
    this.clock = new THREE.Clock(); this.tMenu = 0;
    this.prScale = 1; this.frameAvg = 16;
    this.fogColors = FOG.map((c) => new THREE.Color(c)); this.hemiLow = new THREE.Color('#9ab8ff'); this.hemiHigh = new THREE.Color('#b8ffe0');
  }

  async boot() {
    const bar = $('loadBar'), msg = $('loadMsg');
    let t0 = performance.now();
    const step = async (pct, text) => { console.log(`[boot] ${(performance.now() - t0).toFixed(0)} ms → ${text}`); t0 = performance.now(); bar.style.width = pct + '%'; msg.textContent = text; await frame(); };
    await step(5, 'Warming up the cocoa…');
    this.initRenderer();
    await step(15, 'Charting the climb…');
    this.route = buildRoute();
    await step(25, 'Wrapping presents and baking gingerbread…');
    this.world = new World(this.scene, this.route);
    await step(70, 'Hanging the lights…');
    this.sky = new Sky(this.scene, { mobile: MOBILE || this.profile.quality === 'low', cache: this.q.skyCache, renderer: this.renderer });
    this.fx = new FX(this.scene);
    this.player = new Player(this.world);
    this.cam = new FollowCam(this.camera, this.world);
    this.dir = new Director(this.camera, this.world);
    this.input = new Input($('game'), MOBILE ? $('touch') : null);
    if (!MOBILE) $('touch').remove();
    await step(80, 'Painting the climbers…');
    this.portraits = renderPortraits();
    this.setLocalChar(this.profile.char);
    await step(92, 'Switching on the aurora…');
    // compile shaders once, before the title shows
    this.camera.position.set(30, 20, 30); this.camera.lookAt(0, 10, 0);
    this.renderer.compile(this.scene, this.camera);
    this.composer.render();
    await step(100, 'Ready!');
    await sleep(150);
    $('loading').classList.remove('on');
    this.bindUi();
    this.bindNet();
    if (params.has('solo')) this.startSolo(+params.get('lvl') || 0);
    else this.show('title');
    this.clock.start();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  // ---------------------------------------------------------------- rendering
  initRenderer() {
    const canvas = $('game');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.q.bloom, powerPreference: 'high-performance', stencil: false }));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.FogExp2(FOG[0], 0.0085);
    this.camera = new THREE.PerspectiveCamera(MOBILE ? 68 : 62, innerWidth / innerHeight, 0.1, 1500);

    // lighting: moonlight with shadows, a cool sky fill and a warm lantern glow that follows the player
    this.hemi = new THREE.HemisphereLight('#9ab8ff', '#4a3450', 1.25); scene.add(this.hemi);
    scene.add(new THREE.AmbientLight('#3a4a8a', 0.35));
    const moon = (this.moon = new THREE.DirectionalLight('#d6e2ff', 2.4));
    moon.castShadow = this.q.shadow > 0;
    if (moon.castShadow) {
      moon.shadow.mapSize.set(this.q.shadow, this.q.shadow);
      const c = moon.shadow.camera; c.left = -18; c.right = 18; c.top = 18; c.bottom = -18; c.near = 4; c.far = 82; // light sits ~43 m away: only nearby casters are drawn
      moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.035;
    }
    scene.add(moon, moon.target);
    this.lantern = new THREE.PointLight('#ffb36b', 6, 8, 1.8); scene.add(this.lantern);

    // environment for reflections: night gradient, aurora band, a few warm lamps
    const envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float y = vP.y; vec3 c = mix(vec3(0.10,0.12,0.28), vec3(0.02,0.03,0.09), clamp(y,0.0,1.0)); c += vec3(0.1,0.55,0.35) * exp(-pow((y-0.45)*6.0,2.0)) * (0.6+0.4*sin(vP.x*6.0)); c += vec3(0.35,0.22,0.3) * exp(-abs(y)*8.0); if (y < 0.0) c = mix(c, vec3(0.55,0.6,0.75), clamp(-y*3.0,0.0,1.0)); gl_FragColor = vec4(c,1.0); }',
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), envMat));
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.2) })); const a = (i / 6) * Math.PI * 2; m.position.set(Math.cos(a) * 30, 6 + (i % 2) * 10, Math.sin(a) * 30); envScene.add(m); }
    const moonBall = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.2, 3.6) })); moonBall.position.set(-18, 18, -32); envScene.add(moonBall);
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(envScene, 0.03).texture;
    pm.dispose();

    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: this.q.msaa });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.5, 0.92);
    this.bloom.enabled = this.q.bloom;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 300));
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    const pr = Math.min(devicePixelRatio || 1, this.q.pr) * this.prScale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.bloom.resolution.set(w * pr * (this.q.bloomRes || 0.5), h * pr * (this.q.bloomRes || 0.5));
    this.camera.aspect = w / h; this.camera.fov = w < h ? 78 : MOBILE ? 68 : 62; this.camera.updateProjectionMatrix();
  }
  setQuality(q) {
    if (!QUALITY[q]) return;
    this.profile.quality = q; saveProfile(this.profile);
    this.q = QUALITY[q]; this.prScale = 1;
    this.bloom.enabled = this.q.bloom;
    const shadows = this.q.shadow > 0;
    if (shadows !== this.renderer.shadowMap.enabled || (shadows && this.moon.shadow.mapSize.x !== this.q.shadow)) {
      this.renderer.shadowMap.enabled = shadows; this.moon.castShadow = shadows;
      if (shadows) { this.moon.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.moon.shadow.map?.dispose(); this.moon.shadow.map = null; }
      this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
    }
    this.resize();
    this.toast(q === 'low' ? 'Low graphics: reload the page to use simpler materials too' : `Graphics: ${q}`);
  }

  // ---------------------------------------------------------------- UI
  show(id) {
    for (const s of ['title', 'hostSetup', 'join', 'hostLobby', 'lobby', 'results', 'pause']) $(s).classList.toggle('on', s === id);
    const playing = id === null;
    $('hud').classList.toggle('on', this.mode === 'race' || this.mode === 'countdown');
    $('touch')?.classList.toggle('on', playing && this.role !== 'host' && (this.mode === 'race' || this.mode === 'countdown'));
    document.body.classList.toggle('playing', playing);
    this.input && (this.input.enabled = playing);
    $('chkMusic').parentElement.style.display = this.role === 'player' ? 'none' : '';
    this.screen = id;
  }
  toast(text, ms = 2200) {
    const t = $('toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.remove('on'), ms);
  }
  banner(sub, title, ms = 3000) {
    const b = $('banner'); b.querySelector('small').textContent = sub; b.querySelector('b').textContent = title;
    b.classList.add('on'); clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('on'), ms);
  }

  bindUi() {
    const p = this.profile;
    $('inName').value = p.name;
    // character pickers: on the join screen and again in the lobby, so you can switch right up until the host starts
    const pickers = [$('chars'), $('chars2')];
    for (const el of pickers) el.innerHTML = Object.entries(CHARACTERS).map(([k, c]) => `<div class="char${k === p.char ? ' on' : ''}" data-k="${k}"><img src="${this.portraits[k]}" alt="">${c.short}</div>`).join('');
    for (const el of pickers) el.addEventListener('click', (e) => {
      const c = e.target.closest('.char'); if (!c) return;
      for (const q of pickers) q.querySelectorAll('.char').forEach((x) => x.classList.toggle('on', x.dataset.k === c.dataset.k));
      p.char = c.dataset.k; saveProfile(p); this.setLocalChar(p.char); this.audio.unlock(); this.audio.play('ui');
      if (this.net.room) this.net.profile(p.name, p.char);
    });
    const opts = LEVELS.map((l, i) => `<option value="${i}">${i + 1}. ${l.name}</option>`).join('');
    $('selLevel').innerHTML = opts;
    // music only plays on the host screen (and in solo practice); phones get sound effects only
    const unlock = (music = false) => { this.audio.unlock(); this.audio.musicOn = music && p.music; this.audio.setMuted(!p.sound); };
    for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, () => this.audio.resume(), { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.audio.resume(); });
    const nameNow = () => { p.name = $('inName').value.trim() || CHARACTERS[p.char].short; saveProfile(p); return p.name; };
    $('btnGoHost').onclick = () => { unlock(true); this.fullscreen(); $('hostErr').textContent = ''; this.show('hostSetup'); setTimeout(() => $('inHostPw').focus(), 50); };
    $('btnGoJoin').onclick = () => { unlock(); this.fullscreen(); $('loginErr').textContent = ''; this.show('join'); };
    $('btnBackH').onclick = () => this.show('title');
    $('btnBackJ').onclick = () => this.show('title');
    $('btnSolo').onclick = () => { unlock(true); this.fullscreen(); nameNow(); this.startSolo(0); };

    // join as a player on a phone
    $('btnJoin').onclick = async () => {
      unlock(false); this.fullscreen(); nameNow();
      const pass = $('inPass').value.trim();
      $('loginErr').textContent = '';
      if (pass.length < 3) { $('loginErr').textContent = 'Type the game password from the host (at least 3 characters).'; return; }
      $('btnJoin').disabled = true; $('btnJoin').textContent = 'Connecting…';
      this.role = 'player'; this.solo = false;
      try { await this.net.join(pass, p.name, p.char); }
      catch (e) { this.role = null; $('loginErr').textContent = e.message; }
      $('btnJoin').disabled = false; $('btnJoin').textContent = 'Join';
    };
    for (const id of ['inName', 'inPass']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });

    // host the game on the big screen
    $('btnOpen').onclick = async () => {
      unlock(true);
      const pw = $('inHostPw').value.trim();
      $('hostErr').textContent = '';
      if (pw.length < 3) { $('hostErr').textContent = 'Pick a password with at least 3 characters.'; return; }
      $('btnOpen').disabled = true; $('btnOpen').textContent = 'Opening…';
      this.hostPw = pw; this.role = 'host'; this.solo = false; this.round = -1; this.clearRemotes();
      document.body.classList.add('host');
      try { await this.net.host(pw); }
      catch (e) { this.role = null; document.body.classList.remove('host'); $('hostErr').textContent = e.message; }
      $('btnOpen').disabled = false; $('btnOpen').textContent = 'Open game';
    };
    $('inHostPw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnOpen').click(); });
    const sendSettings = () => this.net.settings({ mode: $('selMode').value, level: +$('selLevel').value, checkpoints: $('chkCp').checked });
    $('selMode').onchange = sendSettings; $('selLevel').onchange = sendSettings; $('chkCp').onchange = sendSettings;
    $('btnStart').onclick = () => { this.audio.play('ui'); this.net.start(); };
    $('btnClose').onclick = () => this.leaveGame();
    $('btnHostEnd').onclick = () => this.net.end();
    $('btnPw').onclick = () => { this.pwShown = !this.pwShown; $('btnPw').textContent = this.pwShown ? this.hostPw : '••••••'; };
    $('joinUrl').textContent = JOIN_URL.replace(/^https?:\/\//, '');
    this.drawQr(JOIN_URL);

    $('btnLeave').onclick = () => this.leaveGame();
    $('btnResOk').onclick = () => { if (this.solo) { this.startSolo(this.soloLevel || 0); } else this.afterResults(); };

    $('btnMenu').onclick = () => this.show('pause');
    $('btnResume').onclick = () => this.show(null);
    $('btnRespawn').onclick = () => { this.show(null); this.respawn(); };
    $('selQ').value = p.quality; $('selQ').onchange = () => this.setQuality($('selQ').value);
    $('chkMusic').checked = p.music; $('chkMusic').onchange = () => { p.music = $('chkMusic').checked; this.audio.musicOn = p.music && this.role !== 'player'; saveProfile(p); };
    $('chkSound').checked = p.sound; $('chkSound').onchange = () => { p.sound = $('chkSound').checked; this.audio.setMuted(!p.sound); saveProfile(p); };
    $('btnEnd').onclick = () => { this.show(null); this.startSolo(this.soloLevel || 0); };
    $('btnQuit').onclick = () => this.leaveGame();
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.role !== 'host' && (this.mode === 'race' || this.mode === 'countdown')) this.show(this.screen === 'pause' ? null : 'pause'); });
  }
  leaveGame() {
    this.net.leave(); this.clearRemotes(); this.solo = false; this.role = null; this.mode = 'menu';
    document.body.classList.remove('host'); this.sendT = 0; this.show('title');
  }
  drawQr(text) {
    const box = $('qr');
    if (typeof qrcode === 'undefined') { box.style.display = 'none'; return; } // library blocked: the written URL still works
    const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    const n = qr.getModuleCount(), quiet = 1, sz = Math.ceil(480 / (n + quiet * 2)), size = (n + quiet * 2) * sz;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, size, size); cx.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) cx.fillRect((c + quiet) * sz, (r + quiet) * sz, sz, sz);
    box.replaceChildren(cv);
  }
  fullscreen() { if (MOBILE && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); }

  // ---------------------------------------------------------------- networking
  bindNet() {
    const n = this.net;
    n.on('error', (m) => { if (this.screen === 'join') $('loginErr').textContent = m; else this.toast(m, 4000); });
    n.on('disconnected', () => {
      if (this.role !== 'player') return;
      this.clearRemotes(); this.role = null; this.mode = 'menu'; this.show('join'); $('loginErr').textContent = 'The host closed the game or the connection dropped.';
    });
    n.on('room', (room, prev) => this.onRoom(room, prev));
    n.on('left', (id) => { const r = this.remotes.get(id); if (r) this.toast(`${r.name} left`); this.dropRemote(id); });
    n.on('msg', (from, m) => this.onPeer(from, m));
  }
  onRoom(room, prev) {
    if (!room) return;
    if (this.role === 'host') return this.onHostRoom(room, prev);
    if (!prev) { this.audio.play('join'); this.solo = false; }
    this.syncRemotes(room);
    const me = room.players.find((p) => p.id === this.net.id);
    this.slot = me ? me.slot : 0;
    if (room.state === 'race' && room.round !== this.round) { this.round = room.round; this.startRace(room); return; }
    if (room.state === 'race') { this.updateFinishes(room); return; }
    // lobby
    if (this.mode === 'race' || this.mode === 'countdown') { this.mode = 'lobby'; this.showResults(room, true); }
    else if (this.screen !== 'results') { this.mode = 'lobby'; this.show('lobby'); }
    this.renderLobby(room);
  }
  slotCards(room) {
    return [0, 1, 2, 3].map((s) => {
      const p = room.players.find((x) => x.slot === s);
      if (!p) return `<div class="slot empty" style="--c:${SLOT_COLORS[s]}">Waiting for player…</div>`;
      return `<div class="slot" style="--c:${SLOT_COLORS[s]}"><img src="${this.portraits[p.char] || ''}" alt=""><div><div class="nm">${esc(p.name)}</div><div class="sub">${CHARACTERS[p.char]?.name || ''}${p.id === this.net.id ? ' · you' : ''}</div></div></div>`;
    }).join('');
  }
  modeText(s) { return s.mode === 'full' ? 'The Great Climb' : `Short Climb · to the top of ${esc(LEVELS[s.level].name)}`; }
  renderLobby(room) {
    $('slots').innerHTML = this.slotCards(room);
    const s = room.settings;
    $('guestSet').innerHTML = `Minigame: <b>${this.modeText(s)}</b> · checkpoints ${s.checkpoints ? 'on' : 'off'}<br>Watch the big screen. The host starts the game.`;
  }
  // ---- host (big screen) lobby and race
  onHostRoom(room) {
    this.syncRemotes(room);
    if (room.state === 'race' && room.round !== this.round) { this.round = room.round; this.startHostRace(room); return; }
    if (room.state === 'race') { this.updateFinishes(room); return; }
    // lobby
    if (this.mode === 'race' || this.mode === 'countdown') { // the race was ended early: show the standings for a few seconds
      this.mode = 'lobby'; this.showResults(room, true);
      clearTimeout(this.resT); this.resT = setTimeout(() => { if (this.screen === 'results') this.show('hostLobby'); }, 8000);
    } else { clearTimeout(this.resT); this.mode = 'lobby'; this.show('hostLobby'); } // includes: results of a finished race are done
    this.renderHostLobby(room);
  }
  renderHostLobby(room) {
    $('slotsH').innerHTML = this.slotCards(room);
    const s = room.settings, n = room.players.length;
    $('selMode').value = s.mode; $('selLevel').value = s.level; $('chkCp').checked = s.checkpoints;
    $('lvlWrap').style.display = s.mode === 'level' ? '' : 'none';
    $('btnStart').disabled = n === 0;
    $('btnStart').textContent = n === 0 ? 'Waiting for players…' : `Start with ${n} player${n > 1 ? 's' : ''}!`;
  }
  syncRemotes(room) {
    const ids = new Set();
    for (const p of room.players) {
      if (p.id === this.net.id) continue;
      ids.add(p.id);
      let r = this.remotes.get(p.id);
      if (r && r.charKind !== p.char) { this.dropRemote(p.id); r = null; }
      if (!r) {
        const ch = new Character(p.char, SLOT_COLORS[p.slot]);
        this.scene.add(ch.root, ch.blob);
        const el = document.createElement('div'); el.className = 'nm'; $('names').appendChild(el);
        r = { id: p.id, ch, charKind: p.char, buf: [], el, x: 0, y: -100, z: 0, yaw: 0, a: 0, maxY: 0, cp: 0, speed: 0, falls: 0, yh: [], fallCool: 0 };
        const sp = this.world.spawnPoint(0, p.slot); Object.assign(r, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw });
        this.remotes.set(p.id, r);
      }
      r.name = p.name; r.slot = p.slot; r.el.textContent = p.name; r.el.style.setProperty('--c', SLOT_COLORS[p.slot]);
    }
    for (const id of [...this.remotes.keys()]) if (!ids.has(id)) this.dropRemote(id);
  }
  dropRemote(id) { const r = this.remotes.get(id); if (!r) return; this.scene.remove(r.ch.root, r.ch.blob); r.el.remove(); this.remotes.delete(id); }
  clearRemotes() { for (const id of [...this.remotes.keys()]) this.dropRemote(id); }
  onPeer(from, m) {
    const r = this.remotes.get(from); if (!r || !m) return;
    if (m.t === 's') {
      r.buf.push({ k: m.k, x: m.p[0], y: m.p[1], z: m.p[2], yaw: m.r, a: m.a, s: m.v });
      if (r.buf.length > 30) r.buf.shift();
      r.maxY = Math.max(r.maxY, m.m || 0); r.cp = m.c || 0;
    } else if (m.t === 'cp') {
      const where = LEVELS[m.c]?.name || 'a checkpoint';
      if (this.role === 'host') { this.feed(`${r.name} reached Level ${m.c + 1} · ${where}`, r.slot); this.dir.cue('level', r.id, 5); }
      else this.toast(`${r.name} reached ${where}!`);
    }
  }

  // ---------------------------------------------------------------- race
  setLocalChar(kind) {
    if (this.me) this.scene.remove(this.me.root, this.me.blob);
    this.me = new Character(kind, SLOT_COLORS[this.slot || 0]);
    this.scene.add(this.me.root, this.me.blob);
  }
  startSolo(level) {
    this.solo = true; this.soloLevel = level; this.clearRemotes(); this.slot = 0;
    this.settings = { mode: 'full', level, checkpoints: true };
    this.raceStartLocal = performance.now() + 3600;
    this.beginRace(level, () => performance.now(), this.raceStartLocal);
  }
  startRace(room) {
    this.settings = room.settings;
    this.finishes = room.finishes || [];
    this.beginRace(0, () => this.net.now(), room.startAt);
  }
  beginRace(startCp, clockFn, startAt) {
    this.clock_ = clockFn; this.startAt = startAt;
    this.cp = startCp; this.startCp = startCp; this.finished = false; this.finishTime = 0; this.shownLevel = -1; this.respawnAt = 0;
    // everyone starts on the ground; a Short Climb ends at the chosen level's top checkpoint
    const lvl = this.settings.level | 0;
    this.target = this.settings.mode === 'level' && lvl < LEVELS.length - 1 ? lvl + 1 : 99;
    this.me.root.visible = this.me.blob.visible = true;
    this.player.place(this.world.spawnPoint(startCp, this.slot || 0));
    this.player.maxY = this.player.y;
    this.cam.snap(this.player, this.player.yaw);
    for (const r of this.remotes.values()) { r.buf.length = 0; r.maxY = 0; const sp = this.world.spawnPoint(startCp, r.slot); Object.assign(r, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw }); }
    this.mode = 'countdown'; this.lastCount = 99;
    $('touch')?.classList.toggle('nocp', !this.settings.checkpoints);
    $('btnRespawn').style.display = this.settings.checkpoints ? '' : 'none';
    $('btnEnd').style.display = this.solo ? '' : 'none';
    $('btnEnd').textContent = 'Restart climb';
    this.show(null);
    const lv = LEVELS[lvl];
    this.banner(this.settings.mode === 'level' ? `Short Climb · finish level ${lvl + 1}` : this.solo ? 'Practice' : 'The Great Climb', this.settings.mode === 'level' ? lv.name : 'Reach the Star!', 3200);
  }
  respawn() {
    if (!(this.mode === 'race' || this.mode === 'countdown')) return;
    if (!this.settings.checkpoints && !this.solo) { this.toast('Checkpoints are off: no going back!'); return; }
    const sp = this.world.spawnPoint(this.cp, this.slot || 0);
    this.player.place(sp); this.cam.snap(this.player, sp.yaw);
    this.fx.emit(sp.x, sp.y + 1, sp.z, 40, { colors: ['#ffffff', '#bfe6ff', '#ffd76a'], speed: 3, up: 2, gravity: 2, life: 1 });
    this.audio.play('respawn');
  }
  reachCheckpoint(c) {
    this.cp = c; this.audio.play('checkpoint');
    const sp = this.world.hubs.find((h) => h.index === c)?.spec;
    if (sp) this.fx.emit(sp.x, sp.y + 1.5, sp.z, 120, { colors: ['#ffd76a', '#ffffff', '#ff4d5e', '#4ee37a'], speed: 7, up: 4, gravity: 5, life: 1.6, size: 0.3 });
    if (!this.solo) this.net.toAll('r', { t: 'cp', c });
    if (c >= this.target) this.finish();
  }
  finish() {
    if (this.finished) return;
    this.finished = true; this.finishTime = this.clock_() - this.startAt;
    this.audio.play('finish');
    this.banner('You made it!', fmt(this.finishTime), 4000);
    const p = this.player;
    for (let i = 0; i < 6; i++) setTimeout(() => { this.fx.firework(p.x + (Math.random() - 0.5) * 16, p.y + 8 + Math.random() * 8, p.z + (Math.random() - 0.5) * 16); this.audio.play('firework'); }, i * 350);
    if (this.solo) setTimeout(() => this.showResults(null), 3500);
    else this.net.finish();
  }
  updateFinishes(room) {
    const prev = this.finishes || [];
    this.finishes = room.finishes || [];
    for (const f of this.finishes) {
      if (prev.some((x) => x.id === f.id) || f.id === this.net.id) continue;
      const r = this.remotes.get(f.id); if (!r) continue;
      const i = this.finishes.indexOf(f), nth = `${i + 1}${['st', 'nd', 'rd', 'th'][Math.min(3, i)]}`;
      if (this.role === 'host') {
        this.feed(`${r.name} reached the star! ${nth} · ${fmt(f.time)}`, r.slot); this.dir.cue('finish', r.id, 7);
        for (let k = 0; k < 5; k++) setTimeout(() => { this.fx.firework(r.x + (Math.random() - 0.5) * 14, r.y + 7 + Math.random() * 7, r.z + (Math.random() - 0.5) * 14); this.audio.play('firework'); }, k * 350);
        this.audio.play('finish');
      } else this.toast(`${r.name} reached the star! (${nth})`, 3000);
    }
    if (this.role === 'host') { if (room.players.length && this.finishes.length >= room.players.length) this.showResults(room); }
    else if (this.finished && this.finishes.length === room.players.length) this.showResults(room);
  }
  ranking(room) {
    const list = [];
    const finishes = room ? room.finishes : this.finished ? [{ id: 'me', time: this.finishTime }] : [];
    const players = room ? room.players : [{ id: 'me', name: this.profile.name, char: this.profile.char, slot: 0 }];
    for (const p of players) {
      const meId = room ? this.net.id : 'me';
      const isMe = p.id === meId;
      const f = finishes.find((x) => x.id === p.id);
      const h = isMe ? this.player.maxY : this.remotes.get(p.id)?.maxY || 0;
      list.push({ ...p, isMe, time: f ? f.time : null, order: f ? finishes.indexOf(f) : 99, h });
    }
    list.sort((a, b) => a.order - b.order || b.h - a.h);
    return list;
  }
  showResults(room, toLobbyAfter = false) {
    const list = this.ranking(room);
    const medal = ['🥇', '🥈', '🥉', '4'];
    $('resList').innerHTML = list.map((p, i) => `<li style="--c:${SLOT_COLORS[p.slot] || '#888'}"><span class="pos">${medal[i]}</span><img src="${this.portraits[p.char] || ''}" alt=""><span>${esc(p.name)}${p.isMe ? ' (you)' : ''}</span><span class="t">${p.time != null ? fmt(p.time) : Math.round(p.h) + ' m'}</span></li>`).join('');
    $('resTitle').textContent = list[0]?.isMe && list[0].time != null ? 'You win! 🎄' : list[0]?.time != null ? `${list[0].name} wins!` : 'Time!';
    $('resHint').textContent = this.solo ? 'Nice climbing! Go again?' : toLobbyAfter ? 'Back in the lobby. The host can start another round.' : 'Waiting for everyone else… back to the lobby soon.';
    $('btnResOk').textContent = this.solo ? 'Climb again' : 'OK';
    $('btnResOk').style.display = this.role === 'host' ? 'none' : '';
    if (this.role === 'host') $('resHint').textContent = toLobbyAfter ? 'Back to the lobby in a moment…' : 'Everyone is home! Back to the lobby in a moment…';
    if (this.role === 'host' || (!this.solo && toLobbyAfter)) this.mode = 'lobby';
    this.show('results');
    this.audio.play('ui');
  }
  afterResults() {
    const room = this.net.room;
    if (room && room.state === 'lobby') { this.mode = 'lobby'; this.show('lobby'); this.renderLobby(room); }
    else if (room && room.state === 'race') { this.show(null); }
    else this.show('title');
  }

  // ---------------------------------------------------------------- host: spectate the race
  startHostRace(room) {
    this.settings = room.settings; this.finishes = []; this.clock_ = () => this.net.now(); this.startAt = room.startAt;
    this.mode = 'countdown'; this.lastCount = 99; this.finished = false; this.cardT = 0;
    for (const r of this.remotes.values()) { r.buf.length = 0; r.maxY = 0; r.cp = 0; r.falls = 0; r.yh = []; r.fallCool = 0; const sp = this.world.spawnPoint(0, r.slot); Object.assign(r, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw }); }
    this.dir.reset(); this.me.root.visible = this.me.blob.visible = false;
    $('hFeed').innerHTML = '';
    this.show(null);
    const lvl = this.settings.level | 0;
    this.banner(this.settings.mode === 'level' ? `Short Climb · finish level ${lvl + 1}` : 'The Great Climb', this.settings.mode === 'level' ? LEVELS[lvl].name : 'Reach the Star!', 3600);
  }
  updateSpectate(dt, now) {
    const elapsed = now - this.startAt;
    this.tickCountdown(elapsed);
    const racing = this.mode === 'race', list = [];
    for (const r of this.remotes.values()) {
      if (racing) {
        // a big drop from the highest point of the last 3 seconds is a tumble: count it and cut to it
        r.yh.push([now, r.y]); while (r.yh.length && now - r.yh[0][0] > 3000) r.yh.shift();
        r.fallCool = Math.max(0, r.fallCool - dt);
        let hi = -1e9; for (const h of r.yh) hi = Math.max(hi, h[1]);
        if (r.fallCool <= 0 && hi - r.y > 7 && !this.finishes.some((f) => f.id === r.id)) {
          r.falls++; r.fallCool = 5; this.feed(`${r.name} took a tumble! −${Math.round(hi - r.y)} m`, r.slot); this.dir.cue('fall', r.id, 4.5);
        }
      }
      list.push({ id: r.id, x: r.x, y: r.y, z: r.z, yaw: r.yaw });
    }
    this.dir.update(dt, list, racing);
    this.cam.target.copy(this.dir.focus);
    this.updateHostHud(elapsed, dt);
  }
  feed(text, slot) {
    const f = $('hFeed'), d = document.createElement('div');
    d.textContent = text; d.style.setProperty('--c', SLOT_COLORS[slot] ?? '#ffcf4a'); f.appendChild(d);
    while (f.children.length > 3) f.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 4500); setTimeout(() => d.remove(), 5300);
  }
  updateHostHud(elapsed, dt) {
    $('timer').textContent = fmt(Math.max(0, elapsed));
    $('hShot').textContent = 'Overview';
    this.setPins([...this.remotes.values()].map((r) => ({ id: r.id, y: r.y, c: SLOT_COLORS[r.slot], n: r.name })));
    if ((this.cardT = (this.cardT || 0) - dt) > 0) return;
    this.cardT = 0.2;
    const H = this.route.height, fin = (id) => this.finishes.findIndex((f) => f.id === id);
    const rows = [...this.remotes.values()].sort((a, b) => (fin(a.id) < 0 ? 99 : fin(a.id)) - (fin(b.id) < 0 ? 99 : fin(b.id)) || b.y - a.y);
    $('hCards').innerHTML = rows.map((r, i) => {
      const fi = fin(r.id), li = levelAt(this.route, r.y), pct = fi >= 0 ? 100 : Math.max(0, Math.min(100, (r.y / H) * 100));
      const head = fi >= 0 ? fmt(this.finishes[fi].time) : `${Math.max(0, Math.round(r.y))}<small>m</small>`;
      return `<div class="hc${fi >= 0 ? ' fin' : ''}" style="--c:${SLOT_COLORS[r.slot]}"><img src="${this.portraits[r.charKind] || ''}" alt=""><div class="nm">${esc(r.name)}<small>Lv ${li + 1} · ${esc(LEVELS[li].name)}</small></div><div class="h">${head}</div><div class="bar"><i style="width:${pct}%"></i></div><div class="st"><span>Best <b>${Math.round(r.maxY)} m</b></span><span><b>${r.speed.toFixed(1)}</b> m/s</span><span><b>${r.falls}</b> fall${r.falls === 1 ? '' : 's'}</span><span>${fi >= 0 ? '★ finished' : `${Math.max(0, Math.round(H - r.y))} m to go`}</span></div><div class="pos">#${i + 1}</div></div>`;
    }).join('');
  }

  // ---------------------------------------------------------------- frame
  tick() {
    const dtRaw = this.clock.getDelta(), dt = Math.min(dtRaw, 1 / 20);
    this.frameAvg += (dtRaw * 1000 - this.frameAvg) * 0.05;
    this.autoResolution();
    const playing = this.mode === 'race' || this.mode === 'countdown';
    const now = playing ? this.clock_() : performance.now();
    const tWorld = playing ? (now - this.startAt) / 1000 + 100 : performance.now() / 1000;
    this.world.update(tWorld, dt, this.camera.position.y);

    if (playing && this.role === 'host') this.updateSpectate(dt, now);
    else if (playing) this.updatePlay(dt, now);
    else this.updateAttract(dt);

    this.updateRemotes(dt);
    this.fx.update(dt);
    const alt = Math.max(0, Math.min(1, this.camera.position.y / this.route.height));
    this.sky.update(performance.now() / 1000, this.camera, alt);
    // fog colour and thickness follow the level band you're in
    const li = levelAt(this.route, this.camera.position.y);
    this.scene.fog.color.lerp(this.fogColors[li], Math.min(1, dt * 1.5));
    this.scene.fog.density = 0.0105 - alt * 0.0062;
    this.hemi.color.copy(this.hemiLow).lerp(this.hemiHigh, alt * 0.25);
    this.world.cull(this.camera.position, this.scene.fog.density);
    // moon shadow follows the focus point
    const host = this.role === 'host', f = playing && !host ? this.player : this.cam.target;
    this.moon.position.set(f.x - 17, f.y + 32, f.z - 26); this.moon.target.position.set(f.x, f.y, f.z);
    const lf = host ? this.cam.target : this.player;
    this.lantern.position.set(lf.x, lf.y + 2.3, lf.z);
    this.audio.setWind(alt, playing ? Math.abs(this.player.vy) : 0);
    if (this.q.bloom) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  autoResolution() {
    // keep phones smooth: trade pixels for frame rate, quickly down and slowly back up
    this.resN = (this.resN || 0) + 1;
    if (this.resN < 45) return;
    this.resN = 0;
    if (this.frameAvg > 20 && this.prScale > 0.5) { this.prScale = Math.max(0.5, this.prScale - 0.1); this.resize(); }
    else if (this.frameAvg < 13.5 && this.prScale < 1) { this.prScale = Math.min(1, this.prScale + 0.05); this.resize(); }
  }

  updatePlay(dt, now) {
    const elapsed = now - this.startAt;
    this.tickCountdown(elapsed);
    const inp = this.input.poll();
    const racing = this.mode === 'race' && this.screen === null;
    const mv = this.cam.moveVector(inp.mx, inp.my);
    const p = this.player;
    const yBefore = p.y;
    p.update(dt, racing && !this.finished ? { mx: mv.x, mz: mv.z, jump: inp.jump, jumpPressed: inp.jumpPressed } : { mx: 0, mz: 0, jump: false, jumpPressed: false });
    if (inp.respawn && racing) this.respawn();
    for (const e of p.events) {
      if (e === 'jump') this.audio.play('jump');
      else if (e === 'bounce') { this.audio.play('bounce'); this.fx.emit(p.x, p.y, p.z, 24, { colors: ['#ffd76a', '#ffffff', '#ff4d5e'], speed: 4, up: 3, gravity: 6, life: 0.8 }); }
      else if (e === 'land' || e === 'thud') {
        this.audio.play(e, p.landStrength); this.me.land(e === 'thud' ? 1 : p.landStrength);
        this.fx.emit(p.x, p.y + 0.05, p.z, e === 'thud' ? 40 : 10, { colors: ['#ffffff', '#dcecff'], speed: e === 'thud' ? 5 : 2.5, up: 1.5, gravity: 7, life: 0.7, size: 0.18 });
      } else if (e === 'finish' && this.mode === 'race' && this.target >= 99) this.finish();
    }
    // checkpoints and level banners
    if (p.grounded && p.ground && p.ground.cp !== undefined && p.ground.cp > this.cp && this.mode === 'race') this.reachCheckpoint(p.ground.cp);
    const li = levelAt(this.route, p.y);
    if (p.grounded && li > this.shownLevel) { this.shownLevel = li; if (li > this.startCp || this.mode === 'race') this.banner(`Level ${li + 1}`, LEVELS[li].name, 2600); }
    // fell a long way below the checkpoint: back you go
    const cpY = this.cp === 0 ? 0 : this.world.hubs.find((h) => h.index === this.cp)?.spec.y ?? 0;
    if ((this.settings.checkpoints || this.solo) && p.grounded && p.y < cpY - 10 && !this.respawnAt && this.mode === 'race') { this.respawnAt = now + 1300; this.toast('Whoops! Back to your checkpoint…', 1300); }
    if (this.respawnAt && now >= this.respawnAt) { this.respawnAt = 0; this.respawn(); }
    // footsteps
    if (p.state === 1) { this.stepT = (this.stepT || 0) + dt * p.speed; if (this.stepT > 1.6) { this.stepT = 0; this.audio.play('step', 1); } }
    void yBefore;

    this.cam.update(dt, p, this.screen === null ? inp : { lookX: 0, lookY: 0, zoom: 0, lookRecent: true });
    this.placeChar(this.me, p.x, p.y, p.z, p.yaw, this.finished ? 5 : p.state, p.speed, dt, p.y - p.groundBelow());

    // network: 20 Hz state
    if (!this.solo && (this.sendT = (this.sendT || 0) + dt) > 0.05) {
      this.sendT = 0;
      const r2 = (v) => Math.round(v * 100) / 100;
      this.net.toAll('u', { t: 's', k: this.net.now(), p: [r2(p.x), r2(p.y), r2(p.z)], r: r2(p.yaw), a: this.finished ? 5 : p.state, v: r2(p.speed), m: r2(p.maxY), c: this.cp });
    }
    this.updateHud(elapsed);
  }
  tickCountdown(elapsed) {
    if (this.mode !== 'countdown') return;
    const left = Math.ceil(-elapsed / 1000);
    if (left !== this.lastCount && left <= 3 && left > 0) { this.lastCount = left; this.center(String(left)); this.audio.play('count', 0); }
    if (elapsed >= 0) { this.mode = 'race'; this.center('GO!'); this.audio.play('go'); setTimeout(() => this.center(''), 900); }
  }
  center(t) { const c = $('center'); c.textContent = t; c.classList.remove('pop'); void c.offsetWidth; if (t) c.classList.add('pop'); }

  placeChar(ch, x, y, z, yaw, state, speed, dt, gd = 0) {
    ch.root.position.set(x, y, z); ch.root.rotation.y = yaw;
    ch.animate(dt, state, speed, gd);
    ch.blob.position.set(x, y - gd + 0.03, z);
  }

  updateRemotes(dt) {
    const renderT = (this.solo ? 0 : this.net.now()) - 110;
    for (const r of this.remotes.values()) {
      const b = r.buf;
      if (b.length) {
        let i = b.length - 1; while (i > 0 && b[i - 1].k > renderT) i--;
        const a = b[Math.max(0, i - 1)], c = b[i];
        let t = c.k === a.k ? 1 : (renderT - a.k) / (c.k - a.k); t = Math.max(0, Math.min(1.2, t));
        const ix = a.x + (c.x - a.x) * t, iy = a.y + (c.y - a.y) * t, iz = a.z + (c.z - a.z) * t;
        let dy = c.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const k = 1 - Math.exp(-dt * 20);
        r.x += (ix - r.x) * k; r.y += (iy - r.y) * k; r.z += (iz - r.z) * k;
        const ty = a.yaw + dy * t; let d = ty - r.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); r.yaw += d * k;
        r.a = c.a; r.speed = c.s || 0;
      }
      const visible = this.mode !== 'menu';
      r.ch.root.visible = r.ch.blob.visible = visible;
      if (!visible) { r.el.style.display = 'none'; continue; }
      const gd = Math.max(0, r.y - this.groundUnder(r.x, r.y, r.z));
      this.placeChar(r.ch, r.x, r.y, r.z, r.yaw, this.mode === 'lobby' ? 0 : r.a, r.speed, dt, gd);
      // name tag
      const v = new THREE.Vector3(r.x, r.y + 2.1, r.z).project(this.camera);
      const show = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && (this.mode === 'race' || this.mode === 'countdown' || (this.role === 'host' && this.mode === 'lobby' && this.screen === 'hostLobby'));
      r.el.style.display = show ? '' : 'none';
      if (show) { r.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; r.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px'; }
    }
  }
  groundUnder(x, y, z) {
    const save = [this.player.x, this.player.y, this.player.z];
    this.player.x = x; this.player.y = y; this.player.z = z;
    const g = this.player.groundBelow();
    [this.player.x, this.player.y, this.player.z] = save;
    return g;
  }

  setPins(pins) {
    const H = this.route.height, track = $('altTrack');
    for (const pin of pins) {
      let el = track.querySelector(`[data-id="${pin.id}"]`);
      if (!el) { el = document.createElement('div'); el.className = 'pin' + (pin.me ? ' me' : ''); el.dataset.id = pin.id; el.style.setProperty('--c', pin.c); el.textContent = (pin.n || '?')[0].toUpperCase(); track.appendChild(el); }
      el.style.top = (100 - Math.max(0, Math.min(1, pin.y / H)) * 100) + '%';
    }
    for (const el of [...track.children]) if (!pins.some((p) => String(p.id) === el.dataset.id)) el.remove();
  }
  updateHud(elapsed) {
    const t = this.finished ? this.finishTime : Math.max(0, elapsed);
    $('timer').textContent = fmt(t);
    const H = this.route.height;
    // altitude pins
    const pins = [{ id: 'me', y: this.player.y, c: SLOT_COLORS[this.slot || 0], me: true, n: this.profile.name }];
    for (const r of this.remotes.values()) pins.push({ id: r.id, y: r.y, c: SLOT_COLORS[r.slot], n: r.name });
    this.setPins(pins);
    $('altVal').textContent = `${Math.max(0, Math.round(this.player.y))} m`;
    // place by height (finishers first)
    if (!this.solo) {
      const order = pins.map((p) => ({ ...p, f: (this.finishes || []).findIndex((f) => f.id === (p.me ? this.net.id : p.id)) })).sort((a, b) => (a.f < 0 ? 99 : a.f) - (b.f < 0 ? 99 : b.f) || b.y - a.y);
      const place = order.findIndex((p) => p.me) + 1;
      $('place').textContent = `${place}${['st', 'nd', 'rd', 'th'][Math.min(3, place - 1)]} of ${pins.length} · Level ${levelAt(this.route, this.player.y) + 1}`;
    } else $('place').textContent = `Level ${levelAt(this.route, this.player.y) + 1} · best ${Math.round(this.player.maxY)} m`;
  }

  // menus: a slow cinematic orbit of the tower; the lobby looks at the climbers in the plaza
  updateAttract(dt) {
    this.tMenu += dt;
    const t = this.tMenu;
    if (this.mode === 'lobby') {
      const room = this.net.room;
      const a = t * 0.12, host = this.role === 'host';
      this.camera.position.set(Math.cos(a) * 9, 3.2, Math.sin(a) * 9);
      this.camera.lookAt(0, 1.4, 0);
      if (host) { // host screen: the control panel is on the left, so frame the climbers on the right
        const o = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(2.6);
        this.camera.lookAt(o.x, 1.4 + o.y, o.z);
      }
      this.cam.target.set(0, 1, 0);
      const ids = room ? room.players : [];
      for (const p of ids) {
        const sp = this.world.spawnPoint(0, p.slot);
        const face = Math.atan2(this.camera.position.x - sp.x, this.camera.position.z - sp.z);
        if (p.id === this.net.id) { this.player.place({ ...sp, yaw: face }); this.placeChar(this.me, sp.x, sp.y, sp.z, face, Math.sin(t + p.slot) > 0.85 ? 5 : 0, 0, dt); }
        else { const r = this.remotes.get(p.id); if (r) { r.x = sp.x; r.y = sp.y; r.z = sp.z; r.yaw = face; r.buf.length = 0; r.a = Math.sin(t + p.slot) > 0.85 ? 5 : 0; } }
      }
      this.me.root.visible = this.me.blob.visible = this.role !== 'host';
      return;
    }
    // title: rise and fall along the tower
    const H = this.route.height;
    const y = 6 + (0.5 - 0.5 * Math.cos(t * 0.045)) * (H - 4);
    const a = t * 0.09, R = 38 + Math.sin(t * 0.07) * 8;
    this.camera.position.set(Math.cos(a) * R, y + 6, Math.sin(a) * R);
    this.camera.lookAt(0, y + 2, 0);
    this.cam.target.set(0, y, 0);
    this.me.root.visible = this.me.blob.visible = false;
  }
}

// portraits of the four climbers for the menus, rendered once with a small separate renderer
function renderPortraits() {
  const out = {};
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(192, 192); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#4a3450', 2.2));
  const key = new THREE.DirectionalLight('#fff3e0', 2.5); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight('#9fdcff', 2.0); rim.position.set(-3, 2, -3); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(1.0, 1.35, 3.4); cam.lookAt(0, 0.85, 0);
  for (const k of Object.keys(CHARACTERS)) {
    const c = new Character(k); c.root.rotation.y = 0.35; scene.add(c.root);
    c.animate(0.016, 0, 0); r.render(scene, cam);
    out[k] = r.domElement.toDataURL('image/png');
    scene.remove(c.root);
  }
  r.dispose(); r.forceContextLoss?.();
  return out;
}

const game = new Game();
window.__game = game;
game.boot().catch((e) => { console.error(e); $('loadMsg').textContent = 'Something went wrong: ' + e.message; });
