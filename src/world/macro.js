// The wide world around Eden (ROADMAP Phase 5, steps 33 and 35): a grid of regions, each about the size of Eden's
// island, made from the seed in chunks of 8×8 as they are first needed, and pathfinding between regions.
//
// Region (x, y) is relative to Eden at (0, 0); north is negative y and colder. Eden is ringed by shallow sea;
// land begins two regions out. Ores lie far away (data/world.js RESOURCES `far`).
// Nothing here uses the simulation's random numbers: the same seed always makes the same world, and generating a
// chunk never changes what happens in the village.
import { BIOMES, RESOURCES, BOATS } from '../data/world.js';

export const R = 40;                 // the world runs from -R to R in both directions: 81 × 81 regions
export const CHUNK = 8;
export const key = (x, y) => `${x},${y}`;
export const unkey = k => k.split(',').map(Number);
export const inWorld = (x, y) => Math.abs(x) <= R && Math.abs(y) <= R;
export const dist = (x, y) => Math.max(Math.abs(x), Math.abs(y));

let SEED = 1, chunks = new Map(), cache = new Map(), sites = null;
export function setWorldSeed(seed) { if (seed !== SEED || !sites) { SEED = seed | 0 || 1; chunks = new Map(); cache = new Map(); sites = null; } }
export const chunkCount = () => chunks.size;

// ---- deterministic noise ----
function h(x, y, s) {
  let n = (x * 374761393 + y * 668265263 + (SEED + s * 1013) * 2246822519) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h(x0, y0, s), b = h(x0 + 1, y0, s), c = h(x0, y0 + 1, s), d = h(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => vnoise(x / 9, y / 9, s) * .55 + vnoise(x / 4, y / 4, s + 1) * .3 + vnoise(x / 2, y / 2, s + 2) * .15;

// ---- land and sea ----
function elevAt(x, y) {
  const d = dist(x, y);
  if (d === 0) return 1;            // Eden
  if (d === 1) return 0;            // the sea around it
  // Near Eden a few islands and shores within a raft's reach; further out, continents and open ocean.
  let e = fbm(x, y, 1) - .02 * Math.max(0, d - 30);
  if (d <= 3) e += (h(x, y, 9) < .45 ? .18 : -.05);
  return e;
}
export function landAt(x, y) {
  if (!inWorld(x, y)) return false;
  if (x === 0 && y === 0) return true;
  if (dist(x, y) === 1) return false;
  if (isNearLand(x, y)) return true;
  return elevAt(x, y) > .5;
}
// Two regions out, at least two pieces of land always lie within a raft's reach.
function isNearLand(x, y) {
  if (dist(x, y) !== 2) return false;
  const a = Math.floor(h(0, 0, 21) * 16), b = (a + 5 + Math.floor(h(0, 0, 22) * 6)) % 16;
  const ring = []; for (let i = -2; i <= 2; i++) ring.push([i, -2]); for (let i = -1; i <= 2; i++) ring.push([2, i]); for (let i = 1; i >= -2; i--) ring.push([i, 2]); for (let i = 1; i >= -1; i--) ring.push([-2, i]);
  return [a, b].some(i => ring[i][0] === x && ring[i][1] === y);
}
function baseBiome(x, y) {
  if (x === 0 && y === 0) return 'eden';
  if (!landAt(x, y)) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && landAt(x + dx, y + dy)) return 'sea';
    return dist(x, y) <= 2 ? 'sea' : 'deep';
  }
  let coastal = false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!landAt(x + dx, y + dy)) coastal = true;
  const e = elevAt(x, y), m = fbm(x + 300, y - 200, 5), cold = (-y / R) * .9 + (fbm(x, y, 7) - .5) * .3;
  if (cold > .55) return 'tundra';
  if (e > .76) return 'mountains';
  if (e > .67) return 'hills';
  if (coastal && h(x, y, 11) < .5) return 'coast';
  if (m < .36) return y > 12 ? 'desert' : 'steppe';
  if (m > .62) return h(x, y, 12) < .3 ? 'marsh' : 'forest';
  return m > .5 ? 'forest' : 'grass';
}

// ---- resources: a few sites of each, placed once per seed ----
function placeSites() {
  sites = new Map();
  for (const [rk, d] of Object.entries(RESOURCES)) {
    const n = rk === 'gold' ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const an = h(i, 1, 40 + rk.length) * Math.PI * 2, r = d.far + i * 2 + Math.floor(h(i, 2, 41 + rk.length) * 5);
      let x = Math.round(Math.cos(an) * r), y = Math.round(Math.sin(an) * r), best = null;
      for (let s = 0; s <= 4 && !best; s++) for (let dy = -s; dy <= s && !best; dy++) for (let dx = -s; dx <= s; dx++) {
        const X = x + dx, Y = y + dy; if (!inWorld(X, Y) || dist(X, Y) < d.far || !landAt(X, Y)) continue;
        if (d.in.includes(baseBiome(X, Y))) { best = [X, Y]; break; }
      }
      if (!best) {   // no such land near: the nearest land there becomes hills
        for (let s = 0; s <= 8 && !best; s++) for (let dy = -s; dy <= s && !best; dy++) for (let dx = -s; dx <= s; dx++) {
          const X = x + dx, Y = y + dy; if (inWorld(X, Y) && dist(X, Y) >= d.far && landAt(X, Y) && dist(X, Y) > 1) { best = [X, Y]; break; }
        }
      }
      if (!best) continue;
      const k = key(best[0], best[1]), s = sites.get(k) || { res: [], biome: null };
      s.res.push(rk); if (!d.in.includes(baseBiome(best[0], best[1]))) s.biome = d.in[0];
      sites.set(k, s);
    }
  }
}

// ---- regions, made a chunk at a time ----
function makeChunk(cx, cy) {
  const ck = key(cx, cy); if (chunks.has(ck)) return; chunks.set(ck, true);
  if (!sites) placeSites();
  for (let y = cy * CHUNK; y < cy * CHUNK + CHUNK; y++) for (let x = cx * CHUNK; x < cx * CHUNK + CHUNK; x++) {
    if (!inWorld(x, y)) continue;
    const k = key(x, y), s = sites.get(k);
    let b = baseBiome(x, y); if (s && s.biome) b = s.biome;
    const reg = { x, y, k, biome: b, land: b !== 'sea' && b !== 'deep', res: s ? s.res.slice() : [], food: b === 'eden' ? 1 : (BIOMES[b] || {}).food || 0 };
    cache.set(k, reg);
  }
}
export function region(x, y) {
  if (!inWorld(x, y)) return null;
  const k = key(x, y); let r = cache.get(k);
  if (!r) { makeChunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK)); r = cache.get(k); }
  return r;
}
export const regionK = k => { const [x, y] = unkey(k); return region(x, y); };
export const biomeOf = r => (r.biome === 'eden' ? { label: 'Eden', color: '#5fbf5a', cost: 1, food: 1, danger: 0 } : BIOMES[r.biome]);
export function neighbours(x, y) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && inWorld(x + dx, y + dy)) out.push(region(x + dx, y + dy));
  return out;
}
// All resource sites (for tests and the world map's legend); found ones are tracked in G.world.
export function resourceSites() { if (!sites) placeSites(); return [...sites.entries()].map(([k, s]) => ({ k, res: s.res })); }

// A small binary heap ordered by .f
function heap() {
  const a = [];
  return {
    get size() { return a.length; },
    push(n) { a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= n.f) break; a[i] = a[p]; i = p; } a[i] = n; },
    pop() {
      const top = a[0], last = a.pop();
      if (a.length) { let i = 0; for (;;) { let l = 2 * i + 1; if (l >= a.length) break; if (l + 1 < a.length && a[l + 1].f < a[l].f) l++; if (a[l].f >= last.f) break; a[i] = a[l]; i = l; } a[i] = last; }
      return top;
    },
  };
}
// The cost of stepping from one region into the next (null if this boat cannot), and the sea run after it.
function stepCost(cur, n, B, routes) {
  const b = biomeOf(n); let run = 0, c;
  if (!n.land) { if (!B || (b.deep && !B.deep)) return null; run = cur.run + 1; if (run > B.reach) return null; c = 1 / B.speed; } else c = b.cost;
  if (n.x !== cur.x && n.y !== cur.y) c *= 1.4;
  const r = routes && routes[[cur.k, n.k].sort().join('>')]; if (r && r.level) c *= r.level >= 2 ? .5 : .75;
  return [c, run];
}

// ---- step 35: pathfinding between regions ----
// The upper level of a two-level search: whole regions here, tiles inside Eden (world/path.js). Walking costs
// what the land costs; sea needs a boat, which can cross `reach` sea regions in a row (open sea only if it can);
// known routes (`routes`, from traffic) are cheaper. Returns { path: [keys from start to goal], days } or null.
export function macroPath(from, to, boat, routes, maxDays = 400) {
  const B = boat ? BOATS[boat] : null, [sx, sy] = unkey(from), [tx, ty] = unkey(to);
  if (!region(tx, ty) || !region(sx, sy)) return null;
  const S = s => s.k + '|' + s.run;
  const open = heap(), best = new Map([[from + '|0', 0]]), prev = new Map();
  open.push({ k: from, x: sx, y: sy, run: 0, g: 0, f: 0 });
  let iter = 0;
  while (open.size && iter++ < 60000) {
    const cur = open.pop();
    if (cur.g > best.get(S(cur))) continue;
    if (cur.k === to) {
      const path = []; let s = S(cur);
      while (s) { path.push(s.split('|')[0]); s = prev.get(s); }
      return { path: path.reverse(), days: cur.g };
    }
    if (cur.g > maxDays) continue;
    for (const n of neighbours(cur.x, cur.y)) {
      const st = stepCost(cur, n, B, routes); if (!st) continue;
      const g = cur.g + st[0], s = n.k + '|' + st[1];
      if (best.has(s) && best.get(s) <= g) continue;
      best.set(s, g); prev.set(s, S(cur));
      open.push({ k: n.k, x: n.x, y: n.y, run: st[1], g, f: g + Math.max(Math.abs(n.x - tx), Math.abs(n.y - ty)) * .5 });
    }
  }
  return null;
}
// Everything reachable from a region within some days (for choosing where to go): key → days.
export function reachable(from, boat, maxDays, routes) {
  const B = boat ? BOATS[boat] : null, [sx, sy] = unkey(from);
  const out = new Map([[from, 0]]), best = new Map([[from + '|0', 0]]), q = heap();
  q.push({ x: sx, y: sy, k: from, run: 0, g: 0, f: 0 });
  while (q.size) {
    const cur = q.pop();
    if (cur.g > best.get(cur.k + '|' + cur.run)) continue;
    for (const n of neighbours(cur.x, cur.y)) {
      const st = stepCost(cur, n, B, routes); if (!st) continue;
      const g = cur.g + st[0]; if (g > maxDays) continue;
      const s = n.k + '|' + st[1]; if (best.has(s) && best.get(s) <= g) continue;
      best.set(s, g); if (!out.has(n.k) || out.get(n.k) > g) out.set(n.k, g);
      q.push({ x: n.x, y: n.y, k: n.k, run: st[1], g, f: g });
    }
  }
  return out;
}
