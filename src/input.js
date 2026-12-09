// Controls: keyboard + mouse on desktop, a floating thumbstick, look-drag and big buttons on phones, and
// any standard gamepad. Produces a camera-relative move vector, jump state and look deltas each frame.
export class Input {
  constructor(el, touchUi) {
    this.el = el; this.ui = touchUi;
    this.keys = new Set(); this.move = { x: 0, y: 0 }; this.look = { x: 0, y: 0 };
    this.jump = false; this.jumpPressed = false; this.respawnPressed = false; this.zoom = 0;
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.stick = null; this.lookTouch = null; this.jumpTouch = null; this.enabled = true;
    this.lastLookAt = 0; this.lmb = false;
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (!this.keys.has(e.code) && (e.code === 'Space')) this.jumpPressed = true;
      if (e.code === 'KeyR') this.respawnPressed = true;
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    // mouse: drag to look (or pointer lock after a click while playing)
    let drag = false;
    // left button is also jump (hold for a higher jump); dragging with either button still looks around
    el.addEventListener('mousedown', (e) => { if (e.button === 0 || e.button === 2) drag = true; if (e.button === 0) { this.lmb = true; this.jumpPressed = true; } });
    addEventListener('mouseup', (e) => { drag = false; if (e.button === 0) this.lmb = false; });
    addEventListener('blur', () => (this.lmb = false));
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === el || drag) { this.look.x += e.movementX * 0.0032; this.look.y += e.movementY * 0.0032; this.lastLookAt = performance.now(); }
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    el.addEventListener('dblclick', () => { if (!this.touch) el.requestPointerLock?.(); });

    if (touchUi) this.bindTouch(touchUi);
  }

  bindTouch(ui) {
    const stickBase = ui.querySelector('.stick'), knob = ui.querySelector('.knob'), jumpBtn = ui.querySelector('.jump'), resp = ui.querySelector('.respawn');
    const R = 56;
    const opts = { passive: false };
    jumpBtn.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); this.jump = true; this.jumpPressed = true; this.jumpTouch = e.changedTouches[0].identifier; jumpBtn.classList.add('down'); }, opts);
    const endJump = (e) => { for (const t of e.changedTouches) if (t.identifier === this.jumpTouch) { this.jump = false; this.jumpTouch = null; jumpBtn.classList.remove('down'); } };
    jumpBtn.addEventListener('touchend', endJump); jumpBtn.addEventListener('touchcancel', endJump);
    resp?.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); this.respawnPressed = true; }, opts);
    resp?.addEventListener('click', () => (this.respawnPressed = true));

    ui.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.45 && !this.stick) {
          this.stick = { id: t.identifier, x: t.clientX, y: t.clientY };
          stickBase.style.left = t.clientX + 'px'; stickBase.style.top = t.clientY + 'px'; stickBase.classList.add('on');
          knob.style.transform = 'translate(-50%,-50%)';
        } else if (!this.lookTouch) this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    }, opts);
    ui.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (this.stick && t.identifier === this.stick.id) {
          let dx = t.clientX - this.stick.x, dy = t.clientY - this.stick.y; const l = Math.hypot(dx, dy);
          if (l > R) { // drag the base along so the stick never "runs out"
            this.stick.x += (dx / l) * (l - R); this.stick.y += (dy / l) * (l - R); dx = (dx / l) * R; dy = (dy / l) * R;
            stickBase.style.left = this.stick.x + 'px'; stickBase.style.top = this.stick.y + 'px';
          }
          knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
          const m = Math.min(1, Math.hypot(dx, dy) / R);
          const dead = 0.12, k = m < dead ? 0 : (m - dead) / (1 - dead);
          const ang = Math.atan2(dy, dx);
          this.move.x = Math.cos(ang) * k; this.move.y = -Math.sin(ang) * k;
        } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
          this.look.x += (t.clientX - this.lookTouch.x) * 0.0062; this.look.y += (t.clientY - this.lookTouch.y) * 0.0052;
          this.lookTouch.x = t.clientX; this.lookTouch.y = t.clientY; this.lastLookAt = performance.now();
        }
      }
    }, opts);
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (this.stick && t.identifier === this.stick.id) { this.stick = null; this.move.x = this.move.y = 0; stickBase.classList.remove('on'); }
        if (this.lookTouch && t.identifier === this.lookTouch.id) this.lookTouch = null;
      }
    };
    ui.addEventListener('touchend', end); ui.addEventListener('touchcancel', end);
  }

  // called once per frame; returns a snapshot and clears edge-triggered state
  poll() {
    let mx = 0, my = 0, jump = this.jump, jp = this.jumpPressed;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('Space') || this.lmb) jump = true;
    const walk = k.has('ShiftLeft') || k.has('ShiftRight');
    let l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    if (walk) { mx *= 0.45; my *= 0.45; }
    if (this.stick) { mx = this.move.x; my = this.move.y; }
    // gamepad
    const pads = navigator.getGamepads?.() || [];
    for (const p of pads) {
      if (!p) continue;
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
      const gx = dz(p.axes[0] || 0), gy = dz(p.axes[1] || 0);
      if (Math.abs(gx) + Math.abs(gy) > 0) { mx = gx; my = -gy; }
      const lx = dz(p.axes[2] || 0), ly = dz(p.axes[3] || 0);
      if (lx || ly) { this.look.x += lx * 0.045; this.look.y += ly * 0.035; this.lastLookAt = performance.now(); }
      const a = p.buttons[0]?.pressed;
      if (a && !this.padA) jp = true;
      this.padA = a; if (a) jump = true;
      if (p.buttons[3]?.pressed && !this.padY) this.respawnPressed = true;
      this.padY = p.buttons[3]?.pressed;
    }
    const out = { mx, my, jump, jumpPressed: jp, lookX: this.look.x, lookY: this.look.y, respawn: this.respawnPressed, zoom: this.zoom, lookRecent: performance.now() - this.lastLookAt < 1200 };
    this.jumpPressed = false; this.respawnPressed = false; this.look.x = this.look.y = 0; this.zoom = 0;
    if (!this.enabled) { out.mx = out.my = 0; out.jump = out.jumpPressed = false; }
    return out;
  }
}
