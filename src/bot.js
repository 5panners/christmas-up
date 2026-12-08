// Dev check: drives the real player controller from each platform to the next (running at the edge and
// jumping toward the next platform's centre, retrying at different moving-platform phases). In the browser:
//   const { runBot } = await import('/src/bot.js'); await runBot(__game)
import { support } from './route.js';

export function runBot(g, from = 1, to = Infinity) {
  const w = g.world, p = g.player, all = g.route.all, fails = [];
  const prevMode = g.mode; g.mode = 'menu';
  const pos = (s) => { const m = s.move && w.movers.find((m) => m.spec === s); return m ? { x: m.x, y: m.y, z: m.z } : s; };
  let t = 500;
  for (let i = Math.max(1, from); i < Math.min(all.length, to); i++) {
    const a = all[i - 1], b = all[i];
    let ok = false;
    for (let attempt = 0; attempt < 8 && !ok; attempt++) {
      let tt = t + attempt * 1.3; w.update(tt, 0, a.y);
      const A = pos(a), B = pos(b);
      let dx = B.x - A.x, dz = B.z - A.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const back = Math.max(0, support(a, -dx, -dz) - 0.6) * 0.6;
      p.place({ x: A.x - dx * back, y: A.y + 0.02, z: A.z - dz * back });
      let jumped = !!a.bouncy;
      for (let k = 0; k < 360; k++) {
        tt += 1 / 60; w.update(tt, 1 / 60, p.y);
        const T = { ...pos(b) };
        if (b.ring) { const ax = a.x - T.x, az = a.z - T.z, al = Math.hypot(ax, az) || 1; T.x += (ax / al) * 1.48; T.z += (az / al) * 1.48; }
        const ex = T.x - p.x, ez = T.z - p.z, el = Math.hypot(ex, ez) || 1;
        let jp = false;
        if (!jumped && p.grounded) {
          const sx = p.x, sz = p.z; p.x += (ex / el) * 0.45; p.z += (ez / el) * 0.45;
          const ahead = p.probe(0.25); p.x = sx; p.z = sz;
          const toEdge = el - (b.ring ? 0.5 : support(b, -ex / el, -ez / el));
          if (!ahead || ahead.top > p.y + 0.3 || (toEdge < 1.0 && T.y > p.y + 0.3)) { jp = true; jumped = true; }
        }
        const slow = el < 0.5 ? 0.15 : 1;
        p.update(1 / 60, { mx: (ex / el) * slow, mz: (ez / el) * slow, jump: jumped, jumpPressed: jp });
        if (jumped && p.grounded && p.ground && Math.abs(p.ground.top - T.y) < 0.08) { ok = true; break; }
        if (b.bouncy && p.events.includes('bounce') && Math.abs(p.y - T.y) < 0.3) { ok = true; break; }
        if (p.y < Math.min(a.y, b.y) - 5) break;
      }
    }
    if (!ok) fails.push(`${i} ${a.kind}->${b.kind} (L${b.level + 1})`);
    t += 37;
  }
  g.mode = prevMode;
  return { tested: Math.min(all.length, to) - Math.max(1, from), fails };
}
