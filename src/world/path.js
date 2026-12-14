// A* pathfinding on the tile grid, and walking along a path.
import { W, H } from '../core/util.js';
import { G, age } from '../state.js';
import { walk } from './terrain.js';
import { roadLvl, wear, ROAD_SPEED, ROAD_COST } from '../sim/roads.js';

const GS = new Float32Array(W * H), ST = new Uint32Array(W * H), FR = new Int32Array(W * H), CL = new Uint32Array(W * H);
let AST = 0;
const HF = new Float32Array(8192), HI = new Int32Array(8192);
let HN = 0;

function hpush(f, i) {
  let k = HN++;
  if (k >= 8190) { HN--; return; }
  while (k > 0) { const pr = (k - 1) >> 1; if (HF[pr] <= f) break; HF[k] = HF[pr]; HI[k] = HI[pr]; k = pr; }
  HF[k] = f; HI[k] = i;
}
function hpop() {
  const top = HI[0]; HN--;
  if (HN > 0) {
    const f = HF[HN], i = HI[HN]; let k = 0;
    for (;;) {
      let l = 2 * k + 1; if (l >= HN) break;
      if (l + 1 < HN && HF[l + 1] < HF[l]) l++;
      if (HF[l] >= f) break;
      HF[k] = HF[l]; HI[k] = HI[l]; k = l;
    }
    HF[k] = f; HI[k] = i;
  }
  return top;
}

export function astar(sx, sy, goal, hx, hy) {
  AST++; HN = 0;
  const s = sy * W + sx; GS[s] = 0; ST[s] = AST; FR[s] = -1; hpush(0, s);
  let iter = 0;
  while (HN > 0 && iter++ < 2600) {
    const i = hpop(); if (CL[i] === AST) continue; CL[i] = AST;
    const x = i % W, y = (i / W) | 0;
    if (goal(x, y)) { const path = []; let k = i; while (k !== s) { path.push([k % W, (k / W) | 0]); k = FR[k]; } path.reverse(); return path; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!walk(nx, ny)) continue;
      if (dx && dy && (!walk(x + dx, y) || !walk(x, y + dy))) continue;
      const j = ny * W + nx; if (CL[j] === AST) continue;
      const g = GS[i] + (dx && dy ? 1.414 : 1) * ROAD_COST[roadLvl[j]];
      if (ST[j] !== AST || g < GS[j]) { ST[j] = AST; GS[j] = g; FR[j] = i; hpush(g + 2.2 * Math.hypot(nx - hx, ny - hy), j); }
    }
  }
  return null;
}

// adj: stopping next to the target is enough (for objects that block their own tile).
export function setPathTo(p, tx, ty, adj) {
  const sx = Math.floor(p.x), sy = Math.floor(p.y);
  if (adj ? Math.max(Math.abs(sx - tx), Math.abs(sy - ty)) <= 1 : (sx === tx && sy === ty)) { p.path = []; return true; }
  const path = astar(sx, sy, adj ? (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1 : (x, y) => x === tx && y === ty, tx, ty);
  if (!path) return false;
  p.path = path; return true;
}

export function spd(p) { const a = age(p); let s = a < 16 ? .6 + .4 * a / 16 : a > 60 ? .8 : 1; if (G.T < p.sickUntil) s *= .6; if (p.injury) s *= .7; return s; }

export function moveAlong(p, dt) {
  let d = .15 * dt * spd(p) * ROAD_SPEED[roadLvl[Math.floor(p.y) * W + Math.floor(p.x)] || 0];
  while (d > 0 && p.path.length) {
    const n = p.path[0], nx = n[0] + .5, ny = n[1] + .5, dx = nx - p.x, dy = ny - p.y, L = Math.hypot(dx, dy);
    if (dx) p.face = dx < 0 ? -1 : 1;
    if (L <= d) { p.x = nx; p.y = ny; d -= L; p.path.shift(); if (G.roads) wear(n[1] * W + n[0]); } else { p.x += dx / L * d; p.y += dy / L * d; d = 0; }
  }
  return p.path.length === 0;
}
