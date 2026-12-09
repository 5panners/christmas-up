// All sound is synthesised: sleigh-bell jingles, boing jumps, soft landings, checkpoint chimes, countdown,
// fanfare, wind that rises with altitude, and a cosy original music-box waltz with bells.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.musicOn = true; this.muted = false; }
  // Must run inside a tap/click. Phones need three things: create + resume the context in the gesture, play a
  // silent <audio> clip so iOS treats the page as media (otherwise the ring/silent switch mutes WebAudio), and
  // resume again after interruptions (see resume()).
  unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
    this.keepAlive();
    if (this.ctx) { this.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = (this.ctx = new C());
    ctx.resume?.();
    // a short silent blip inside the gesture fully starts the context on older iOS
    const blip = ctx.createBufferSource(); blip.buffer = ctx.createBuffer(1, 1, 22050); blip.connect(ctx.destination); blip.start(0);
    // master -> gentle compressor -> speakers: lets effects be loud on small phone speakers without clipping
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol; this.master.connect(comp);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 1.7; this.sfx.connect(this.master);
    this.mus = ctx.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.master);
    // reverb from a decaying noise impulse
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.startWind();
    this.startMusic();
  }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume?.().catch?.(() => {}); this.keepAlive(); }
  keepAlive() {
    if (!this.keep) {
      // 1 s of silence as a WAV (8 kHz, 8-bit mono)
      const n = 8000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), w = (o, t) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
      const a = (this.keep = document.createElement('audio'));
      a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); a.loop = true; a.volume = 0.01; a.setAttribute('playsinline', '');
    }
    if (this.keep.paused) this.keep.play().catch(() => {});
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : this.vol; }

  tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, attack = 0.005, glide = 0, out = this.sfx, verb = 0.2 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(out); if (verb) { const s = ctx.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verb); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  // a small bell: inharmonic partials
  bell(freq, at = 0, vol = 0.18, out = this.sfx) {
    for (const [m, v, d] of [[1, 1, 1.2], [2.76, 0.45, 0.7], [5.4, 0.25, 0.4], [8.93, 0.12, 0.25]]) this.tone(freq * m, d, { vol: vol * v, at, out, verb: 0.5 });
  }
  jingle(at = 0, vol = 0.12, out = this.sfx) {
    if (!this.ctx) return;
    for (let i = 0; i < 5; i++) {
      const ctx = this.ctx, t = ctx.currentTime + at + i * 0.018 + Math.random() * 0.01;
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1 + Math.random();
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 6000 + Math.random() * 3000; f.Q.value = 18;
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, 0.3);
    }
  }
  noiseHit(freq, dur, vol, at = 0, q = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + at;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random() * 0.5, dur + 0.05);
  }

  play(name, k = 1) {
    if (!this.ctx) return;
    switch (name) {
      case 'jump': this.tone(330, 0.18, { type: 'triangle', vol: 0.16, glide: 2.1, verb: 0.05 }); this.jingle(0, 0.05); break;
      case 'bounce': this.tone(180, 0.35, { type: 'sine', vol: 0.35, glide: 3.2 }); this.tone(90, 0.2, { type: 'triangle', vol: 0.3, glide: 0.6 }); this.jingle(0.02, 0.08); break;
      case 'land': this.noiseHit(900, 0.12, 0.25 * k); break;
      case 'thud': this.noiseHit(400, 0.35, 0.6); this.tone(70, 0.3, { vol: 0.4, glide: 0.5 }); break;
      case 'step': this.noiseHit(2400, 0.05, 0.05 * k, 0, 2); break;
      case 'checkpoint': [784, 988, 1175, 1568].forEach((f, i) => this.bell(f, i * 0.09, 0.14)); this.jingle(0, 0.1); this.jingle(0.2, 0.08); break;
      case 'count': this.bell(k ? 1046 : 784, 0, 0.22); break;
      case 'go': [523, 659, 784, 1046].forEach((f) => this.bell(f, 0, 0.12)); this.jingle(0, 0.15); this.jingle(0.12, 0.12); break;
      case 'finish': [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.bell(f, i * 0.11, 0.18)); for (let i = 0; i < 8; i++) this.jingle(i * 0.1, 0.1); break;
      case 'respawn': this.tone(880, 0.25, { glide: 0.5, vol: 0.12 }); this.jingle(0, 0.08); break;
      case 'ui': this.bell(1318, 0, 0.08); break;
      case 'join': this.bell(988, 0, 0.12); this.bell(1318, 0.1, 0.12); break;
      case 'firework': this.noiseHit(3000, 0.6, 0.3); this.tone(1200 + Math.random() * 800, 0.6, { vol: 0.05, glide: 0.4 }); break;
    }
  }

  startWind() {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.0;
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
    this.wind = { f, g };
  }
  setWind(alt01, speed) {
    if (!this.wind) return;
    const t = this.ctx.currentTime;
    this.wind.g.gain.setTargetAtTime(0.02 + alt01 * 0.07 + Math.min(0.12, speed * 0.004), t, 0.4);
    this.wind.f.frequency.setTargetAtTime(380 + alt01 * 500 + speed * 18, t, 0.4);
  }

  // an original little waltz in F major for music box, bells and soft pad
  startMusic() {
    const ctx = this.ctx;
    const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const mel = [
      [72, 1], [77, 1], [79, 1], [81, 2], [79, 1], [77, 2], [74, 1], [72, 3],
      [74, 1], [77, 1], [81, 1], [84, 2], [82, 1], [81, 3], [79, 3],
      [77, 1], [81, 1], [84, 1], [86, 2], [84, 1], [82, 2], [79, 1], [77, 3],
      [79, 1], [81, 1], [82, 1], [81, 2], [79, 1], [77, 3], [0, 3],
    ];
    const chords = [[53, 57, 60], [53, 57, 60], [58, 62, 65], [53, 57, 60], [50, 53, 57], [58, 62, 65], [48, 52, 55], [48, 52, 55], [53, 57, 60], [58, 62, 65], [55, 58, 62], [48, 52, 55], [58, 62, 65], [48, 52, 55], [53, 57, 60], [53, 57, 60]];
    const beat = 0.42;
    let next = ctx.currentTime + 0.5, mi = 0, bar = 0, beatInBar = 0, melT = 0;
    const tick = () => {
      if (!this.ctx) return;
      while (next < ctx.currentTime + 0.6) {
        if (this.musicOn) {
          const at = Math.max(0, next - ctx.currentTime);
          const ch = chords[bar % chords.length];
          if (beatInBar === 0) { this.tone(N(ch[0] - 12), beat * 2.6, { type: 'triangle', vol: 0.11, out: this.mus, verb: 0.3, attack: 0.02, at }); }
          else { for (const n of ch) this.tone(N(n), beat * 0.9, { type: 'sine', vol: 0.03, out: this.mus, verb: 0.3, attack: 0.01, at }); }
          if (melT <= 0) {
            const [n, d] = mel[mi % mel.length]; mi++;
            if (n) { this.tone(N(n), beat * d * 1.4, { type: 'sine', vol: 0.07, out: this.mus, verb: 0.6, attack: 0.002, at }); this.tone(N(n + 12), beat * d * 0.6, { type: 'sine', vol: 0.025, out: this.mus, verb: 0.6, at }); }
            melT = d;
          }
          if (beatInBar === 0 && bar % 2 === 0) this.jingle(at, 0.035, this.mus);
          if (beatInBar === 2) this.jingle(at, 0.02, this.mus);
        }
        melT--; beatInBar = (beatInBar + 1) % 3; if (beatInBar === 0) bar++;
        next += beat;
      }
      setTimeout(tick, 150);
    };
    tick();
  }
}
