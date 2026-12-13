// The island: terrain grid, occupancy grid, shores. Pure data, no drawing (see render/terrain.js).
import { W, H } from '../core/util.js';

export const T_GRASS = 0, T_WATER = 1, T_SAND = 2, T_FORD = 4, T_SEA = 5;

export const ter = new Uint8Array(W * H);
export const occ = new Int32Array(W * H);      // id of the solid object on a tile, 0 if none
export const seaDist = new Float32Array(W * H);
export const shore = [];                       // land tiles next to fresh water
export const seaShore = [];                    // land tiles next to the sea

export const tAt = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? T_SEA : ter[y * W + x];
export const isWat = t => t === T_WATER || t === T_FORD || t === T_SEA;
export const walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ter[y * W + x] !== T_SEA && ter[y * W + x] !== T_WATER && !occ[y * W + x];
export const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ter[y * W + x] === T_GRASS && !occ[y * W + x];

export function riverPt(u) { return { x: 30 + 26 * u + Math.sin(u * 7) * 4, y: 18 + 32 * u }; }

export function genTerrain() {
  ter.fill(T_SEA);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + .5 - 40, dy = y + .5 - 40, an = Math.atan2(dy, dx);
    const R = 31 + 2.6 * Math.sin(3 * an + 1) + 2 * Math.sin(5 * an + 2.3) + 1.5 * Math.sin(2 * an + 4) + 1.2 * Math.sin(x * .4 + y * .3);
    if (Math.hypot(dx, dy) < R) ter[y * W + x] = T_GRASS;
  }
  const carve = (cx, cy, r) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (Math.hypot(x + .5 - cx, y + .5 - cy) <= r && ter[y * W + x] === T_GRASS) ter[y * W + x] = T_WATER;
    }
  };
  for (let u = 0; u <= 1; u += .002) { const p = riverPt(u); carve(p.x, p.y, 1.3 + .5 * Math.sin(u * 13) + (u > .85 ? .9 : 0)); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dd = Math.hypot(x + .5 - 56, y + .5 - 50);
    if (dd < 6 + 1.1 * Math.sin(x * .5) + 1.1 * Math.cos(y * .45) && ter[y * W + x] === T_GRASS) ter[y * W + x] = T_WATER;
  }
  carve(24, 52, 3.1);
  for (const u of [.3, .55, .74]) {
    const p = riverPt(u);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = Math.round(p.x) + dx, y = Math.round(p.y) + dy;
      if (x >= 0 && y >= 0 && x < W && y < H && ter[y * W + x] === T_WATER && Math.hypot(dx, dy) <= 2.4) ter[y * W + x] = T_FORD;
    }
  }
  // beaches: one ring round all water, two rings round the sea
  const ring = pred => {
    const s = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (ter[y * W + x] !== T_GRASS) continue;
      let n = false;
      for (let dy = -1; dy <= 1 && !n; dy++) for (let dx = -1; dx <= 1; dx++) if (pred(tAt(x + dx, y + dy))) { n = true; break; }
      if (n) s.push(y * W + x);
    }
    for (const i of s) ter[i] = T_SAND;
  };
  ring(isWat);
  const s2 = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (ter[y * W + x] !== T_GRASS) continue;
    let n = false;
    for (let dy = -2; dy <= 2 && !n; dy++) for (let dx = -2; dx <= 2; dx++) if (tAt(x + dx, y + dy) === T_SEA) { n = true; break; }
    if (n) s2.push(y * W + x);
  }
  for (const i of s2) ter[i] = T_SAND;
  shore.length = 0; seaShore.length = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ter[y * W + x];
    if (t === T_WATER || t === T_SEA) continue;
    if (tAt(x + 1, y) === T_WATER || tAt(x - 1, y) === T_WATER || tAt(x, y + 1) === T_WATER || tAt(x, y - 1) === T_WATER) shore.push([x, y]);
    if (tAt(x + 1, y) === T_SEA || tAt(x - 1, y) === T_SEA || tAt(x, y + 1) === T_SEA || tAt(x, y - 1) === T_SEA) seaShore.push([x, y]);
  }
  // distance of sea tiles from land, for colour
  seaDist.fill(99);
  const q = [];
  for (let i = 0; i < W * H; i++) if (ter[i] !== T_SEA) { seaDist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (seaDist[j] > seaDist[i] + 1) { seaDist[j] = seaDist[i] + 1; q.push(j); }
    }
  }
}
