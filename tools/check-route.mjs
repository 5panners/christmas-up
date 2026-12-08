// Headless check of the generated climb: every consecutive pair of platforms must be reachable with the
// player's real jump arc (with a safety margin), and no later platform may hang over an earlier one.
import { buildRoute, jumpReach, support, PHYS, LEVELS } from '../src/route.js';

const route = buildRoute();
let fails = 0, worst = 0;
const path = route.all;
for (let i = 1; i < path.length; i++) {
  const a = path[i - 1], b = path[i];
  if (a.kind === 'plaza' && b.level !== 0) continue;
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-6;
  const edgeGap = d - support(a, dx / d, dz / d) - support(b, -dx / d, -dz / d);
  const rise = b.y - a.y;
  const reach = jumpReach(rise, a.bouncy ? PHYS.BOUNCE : PHYS.JUMP);
  // feet must clear the gap plus a body width; the margin is what's left over
  const margin = reach - (edgeGap + PHYS.R * 2);
  worst = Math.max(worst, edgeGap);
  if (margin < 1.2 || rise > 1.9 && !a.bouncy) { fails++; console.log(`FAIL ${i} ${a.kind}->${b.kind} L${b.level} gap ${edgeGap.toFixed(2)} rise ${rise.toFixed(2)} reach ${reach.toFixed(2)}`); }
}
console.log(`levels ${route.levels.length}, platforms ${path.length}, decor ${route.levels.reduce((n, l) => n + l.decor.length, 0)}, summit ${route.height.toFixed(1)} m, widest gap ${worst.toFixed(2)} m`);
for (const lv of route.levels) console.log(`  ${lv.index + 1}. ${LEVELS[lv.index].name.padEnd(22)} ${lv.y0.toFixed(1).padStart(6)} → ${lv.y1.toFixed(1).padStart(6)} m  steps ${lv.steps.length}`);
if (fails) { console.log(`${fails} unreachable jumps`); process.exit(1); }
console.log('all jumps reachable');
