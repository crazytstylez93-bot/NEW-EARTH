// A* pathfinding on the tile grid, and walking along a path.
import { W, H, K } from '../core/util.js';
import { G, age } from '../state.js';
import { ter, occ, T_SEA, T_WATER } from './terrain.js';
import { boxedIn, byType } from './objects.js';

// walk() for a tile index known to be on the map (the search's inner loop).
const open = j => { const t = ter[j]; return t !== T_SEA && t !== T_WATER && !occ[j]; };
import { roadLvl, wear, ROAD_SPEED, ROAD_COST } from '../sim/roads.js';

const GS = new Float32Array(W * H), ST = new Uint32Array(W * H), FR = new Int32Array(W * H), CL = new Uint32Array(W * H);
let AST = 0;
const HQ = W * H * 6;   // room for every entry a search across the whole land can need
const HF = new Float32Array(HQ), HI = new Int32Array(HQ);
let HN = 0;

function hpush(f, i) {
  let k = HN++;
  if (k >= HQ - 2) { HN--; return; }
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

// hw: how strongly the search heads for (hx, hy); 0 searches outward evenly, for the nearest of many goals.
// squeeze: someone shut in may push through trees and between huts, at a high cost per tile (Phase 8).
export function astar(sx, sy, goal, hx, hy, hw = 2.2, maxIter = 2600 * K, squeeze = false) {
  AST++; HN = 0;
  const s = sy * W + sx; GS[s] = 0; ST[s] = AST; FR[s] = -1; hpush(0, s);
  let iter = 0;
  while (HN > 0 && iter++ < maxIter) {
    const i = hpop(); if (CL[i] === AST) continue; CL[i] = AST;
    const x = i % W, y = (i / W) | 0;
    if (goal(x, y)) { const path = []; let k = i; while (k !== s) { path.push([k % W, (k / W) | 0]); k = FR[k]; } path.reverse(); return path; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (CL[j] === AST) continue;
      let extra = 0;
      if (!open(j) || (dx && dy && (!open(y * W + nx) || !open(ny * W + x)))) {
        if (!squeeze || ter[j] === T_SEA || ter[j] === T_WATER) continue;
        extra = 30;
      }
      const g = GS[i] + (dx && dy ? 1.414 : 1) * ROAD_COST[roadLvl[j]] + extra;
      if (ST[j] !== AST || g < GS[j]) { ST[j] = AST; GS[j] = g; FR[j] = i; hpush(hw ? g + hw * Math.hypot(nx - hx, ny - hy) : g, j); }
    }
  }
  return null;
}

// A search that found no way is remembered for a game hour, for that target from that part of the island
// (8 × 8 tiles), so a walled-in building site or bush does not cost a full search for everyone every tick
// (Phase 8; runtime only, not saved).
const FAIL_WAIT = 60;
const failed = new Map();
let failedWorld = null, failedSweep = 0;
// adj: stopping next to the target is enough (for objects that block their own tile).
export function setPathTo(p, tx, ty, adj, maxIter) {
  const sx = Math.floor(p.x), sy = Math.floor(p.y);
  if (adj ? Math.max(Math.abs(sx - tx), Math.abs(sy - ty)) <= 1 : (sx === tx && sy === ty)) { p.path = []; return true; }
  if (failedWorld !== G) { failed.clear(); failedWorld = G; }
  const key = ((ty * W + tx) * 2 + (adj ? 1 : 0)) * 128 + (sy >> 3) * 10 + (sx >> 3), until = failed.get(key);
  if (until !== undefined) { if (until > G.T) return false; failed.delete(key); }
  const goal = adj ? (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1 : (x, y) => x === tx && y === ty;
  let path = astar(sx, sy, goal, tx, ty, 2.2, maxIter);
  if (!path && boxedIn(sx, sy)) path = astar(sx, sy, goal, tx, ty, 2.2, W * H, true);   // shut in: push through
  if (!path) {
    failed.set(key, G.T + FAIL_WAIT);
    if (G.T > failedSweep) { failedSweep = G.T + 24 * 60; for (const [k, t] of failed) if (t <= G.T) failed.delete(k); }
    return false;
  }
  p.path = path; return true;
}

// The nearest tile, by the way there, that passes goal(x, y): for water, where the straight-line nearest may be
// across the river or walled in (Phase 8: people died of thirst trying the same unreachable bank again and again).
export function setPathToNearest(p, goal) {
  const sx = Math.floor(p.x), sy = Math.floor(p.y);
  if (goal(sx, sy)) { p.path = []; return true; }
  const path = astar(sx, sy, goal, sx, sy, 0, W * H) || (boxedIn(sx, sy) ? astar(sx, sy, goal, sx, sy, 0, W * H, true) : null);
  if (!path) return false;
  p.path = path; return true;
}

// Phase 19: with a rover in its shed, the far parts of the land are nearer (more than 25 tiles from the wreck).
const roverBoost = p => (byType.rover || []).length && G.shrinePos && Math.abs(p.x - G.shrinePos.x) + Math.abs(p.y - G.shrinePos.y) > 25 ? 1.5 : 1;
export function spd(p) { const a = age(p); let s = a < 16 ? .6 + .4 * a / 16 : a > 60 ? .8 : 1; if (G.T < p.sickUntil) s *= .6; if (p.injury) s *= .7; return s; }

export function moveAlong(p, dt) {
  let d = .15 * dt * spd(p) * ROAD_SPEED[roadLvl[Math.floor(p.y) * W + Math.floor(p.x)] || 0] * roverBoost(p);
  while (d > 0 && p.path.length) {
    const n = p.path[0], nx = n[0] + .5, ny = n[1] + .5, dx = nx - p.x, dy = ny - p.y, L = Math.hypot(dx, dy);
    if (dx) p.face = dx < 0 ? -1 : 1;
    if (L <= d) { p.x = nx; p.y = ny; d -= L; p.path.shift(); if (G.roads) wear(n[1] * W + n[0]); } else { p.x += dx / L * d; p.y += dy / L * d; d = 0; }
  }
  return p.path.length === 0;
}
