// The village as it grows (Phase 13), drawn on the ground before the buildings: the paved square around the
// shrine, and the colony fence (walls until Phase 20) with its gap at the gatehouse. Both come from sim/growth.js.
import { TS, W, H } from '../core/util.js';
import { ter, T_WATER, T_SEA } from '../world/terrain.js';
import { G } from '../state.js';
import { byType, builtOn } from '../world/objects.js';
import { squareRadius, walled, wallRadius } from '../sim/growth.js';

const h2 = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

export function drawGround(c, tm, view) {
  const sh = G.shrinePos; if (!sh) return;
  const cx = (sh.x + .5) * TS, cy = (sh.y + .5) * TS;
  const sq = squareRadius();
  if (sq) {
    const R = sq * TS;
    c.fillStyle = 'rgba(201,184,154,.88)'; c.beginPath(); c.ellipse(cx, cy, R, R * .8, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(150,132,104,.55)'; c.lineWidth = 1;
    for (let y = -sq; y <= sq; y++) for (let x = -sq; x <= sq; x++) {
      const dx = x * TS, dy = y * TS * .8; if (dx * dx + (dy / .8) * (dy / .8) > (R - 8) * (R - 8)) continue;
      const o = h2(x, y) * 8; c.strokeRect(cx + dx - TS / 2 + o / 2, cy + dy - TS * .4, TS * .55, TS * .4); c.strokeRect(cx + dx + o / 4, cy + dy, TS * .45, TS * .36);
    }
    c.strokeStyle = 'rgba(120,104,80,.8)'; c.lineWidth = 3; c.beginPath(); c.ellipse(cx, cy, R, R * .8, 0, 0, 7); c.stroke();
  }
  if (walled()) {
    const R = wallRadius() * TS, g = (byType.gate || [])[0];
    const ga = g ? Math.atan2((g.y + .5) * TS - cy, ((g.x + .5) * TS - cx)) : Math.PI / 2;
    const n = Math.max(40, Math.round(R * 2 * Math.PI / 12));
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2; let d = Math.abs(a - ga); d = Math.min(d, Math.PI * 2 - d);
      if (d < 26 / R) continue;                                                 // the gate
      const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R * .9;
      if (view && (x < view[0] || x > view[1] || y < view[2] || y > view[3])) continue;
      const tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      const tt = ter[ty * W + tx]; if (tt === T_WATER || tt === T_SEA) continue;   // no wall across the river or the sea
      if (builtOn(tx, ty)) continue;   // nor through a building (Phase 20)
      // The colony fence (Phase 20): panels of hull plate, a post with a light at every third, a humming wire on top.
      const k = h2(i, 7);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x - 6, y + 2, 13, 4);
      c.fillStyle = k < .5 ? '#8593a2' : '#7a8896'; c.fillRect(x - 6, y - 10, 13, 12);
      c.fillStyle = '#5d6b7c'; c.fillRect(x - 6, y - 4, 13, 1);
      c.fillStyle = `rgba(127,247,224,${.45 + .25 * Math.sin(tm * 2 + i * .7)})`; c.fillRect(x - 6, y - 13, 13, 1.5);
      if (i % 3 === 0) { c.fillStyle = '#5d6b7c'; c.fillRect(x - 1.5, y - 18, 3, 18); c.fillStyle = Math.sin(tm * 3 + i) > 0 ? '#7ff7e0' : '#2a6f66'; c.fillRect(x - 1.5, y - 20, 3, 3); }
    }
  }
}
