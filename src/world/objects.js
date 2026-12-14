// World objects (trees, rocks, huts, sites…) and the indexes over them.
import { W, H, K, rnd, ri, pick, mulberry32 } from '../core/util.js';
import { G } from '../state.js';
import { seasonIdx, temperature } from '../core/time.js';
import { tempMod } from '../sim/disasters.js';
import { WRECK } from '../data/colony.js';
import { ter, occ, free, walk, riverPt, T_GRASS, seaShore } from './terrain.js';

export const SOLID = new Set(['tree', 'fruit', 'bush', 'rock', 'pinktree', 'shrine', 'hut', 'storage', 'fire', 'site', 'altar', 'stones', 'temple', 'boat', 'wreck', 'ruin']);

// Indexes are mutated in place (never reassigned) so every module sees the same objects.
export const objById = new Map();
export const byType = {};

// How much ground a building takes, in tiles (Phase 20): [tiles to each side of its tile, rows its picture rises
// above it]. Its ground is the row it stands on; its picture also covers the rows above. A new building keeps a
// tile of open ground round the ground of every other one, and its picture may not cover another's.
export const FOOT = {
  hut: [0, 1], storage: [0, 1], fire: [0, 0], well: [0, 1], altar: [0, 1], stones: [1, 1], temple: [1, 2], market: [1, 1],
  gate: [1, 1], rover: [1, 1], beacon: [0, 2], shipyard: [1, 2], shrine: [1, 1], wreck: [0, 1], ruin: [1, 1], field: [0, 0],
};
export const footOf = o => FOOT[o.type === 'site' ? o.kind : o.type];
// Where buildings stand, made again only when a building comes or goes. gnd: 1 a field, 2 a building's ground;
// vis: 1 a field, 2 under a building's picture.
let bver = 0, gver = -1;
const gnd = new Uint8Array(W * H), vis = new Uint8Array(W * H);
function claims() {
  if (gver === bver) return;
  gver = bver; gnd.fill(0); vis.fill(0);
  for (const o of G.objs) {
    const f = footOf(o); if (!f || (o.type === 'wreck' && o.found === false)) continue;
    const c = (o.type === 'field' || (o.type === 'site' && o.kind === 'field')) ? 1 : 2;
    for (let i = -f[0]; i <= f[0]; i++) {
      const x = o.x + i; if (x < 0 || x >= W) continue;
      if (o.y >= 0 && o.y < H) gnd[o.y * W + x] = Math.max(gnd[o.y * W + x], c);
      for (let j = 0; j <= f[1]; j++) { const y = o.y - j; if (y >= 0) vis[y * W + x] = Math.max(vis[y * W + x], c); }
    }
  }
}
// Whether a tile is under a building or its picture (fields count).
export function builtOn(x, y) { claims(); const k = y * W + x; return x >= 0 && y >= 0 && x < W && y < H && (gnd[k] > 0 || vis[k] > 0); }
// Whether a tile or any tile round it is under a building (trees and graves keep off: their pictures are wide).
export function nearBuilt(x, y) { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (builtOn(x + i, y + j)) return true; return false; }
// Whether a building of this kind fits at (x, y): its ground open, a tile of open ground round it, and its picture
// clear of other buildings and of trees and rocks.
export function fits(kind, x, y) {
  claims();
  const f = FOOT[kind] || [0, 0], fld = kind === 'field';
  for (let i = -f[0]; i <= f[0]; i++) {
    const gx = x + i;
    if (!free(gx, y) || gnd[y * W + gx] || vis[y * W + gx]) return false;
    for (let j = 1; j <= f[1]; j++) {
      const vy = y - j; if (vy < 0) return false;
      const k = vy * W + gx; if (vis[k] || gnd[k]) return false;
      const id = occ[k]; if (id && SOLID.has((objById.get(id) || {}).type)) return false;
    }
  }
  for (let j = -1; j <= 1; j++) for (let i = -f[0] - 1; i <= f[0] + 1; i++) {
    const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const g = gnd[yy * W + xx]; if (g === 2 || (g === 1 && !fld)) return false;   // fields may lie side by side
  }
  return true;
}

export function resetIndex() { objById.clear(); for (const k in byType) delete byType[k]; occ.fill(0); bver++; }
export function rebuildIndex() {
  resetIndex();
  for (const o of G.objs) {
    objById.set(o.id, o);
    (byType[o.type] || (byType[o.type] = [])).push(o);
    if (SOLID.has(o.type)) occ[o.y * W + o.x] = o.id;
  }
}

export function addObj(type, x, y, extra) {
  const o = Object.assign({ id: G.nextId++, type, x, y, v: rnd() }, extra || {});
  G.objs.push(o); objById.set(o.id, o);
  (byType[type] || (byType[type] = [])).push(o);
  if (SOLID.has(type)) occ[y * W + x] = o.id;
  if (FOOT[type] || type === 'site') bver++;
  return o;
}

export function delObj(o) {
  const i = G.objs.indexOf(o); if (i >= 0) G.objs.splice(i, 1);
  objById.delete(o.id);
  const a = byType[o.type]; if (a) { const j = a.indexOf(o); if (j >= 0) a.splice(j, 1); }
  if (occ[o.y * W + o.x] === o.id) occ[o.y * W + o.x] = 0;
  if (FOOT[o.type] || o.type === 'site') bver++;
}

export function hasObj(type) { return (byType[type] || []).length > 0; }
export const litFires = () => (byType.fire || []).filter(f => f.fuel > 0);
// Whether another fire should be lit (Phase 8: wood). Whenever a cold night is near (the next two days, or late in
// the year) as many as the village needs are kept going; in the warm weeks only enough for cooking and smoking,
// about one for every 25 people.
// How many fires a village keeps: one for every ten people up to 150, then one for every 25 more (a big village
// shares its fires; Phase 8: 74 fires for 737 people burned more than the island's forest grows).
export const firesWanted = pop => pop <= 150 ? Math.ceil(pop / 10) : 15 + Math.ceil((pop - 150) / 25);
let coldT = -1, coldWorld = null, coldNear = true;
export function fireWanted() {
  const h = Math.floor(G.T / 60);
  if (h !== coldT || coldWorld !== G) { coldT = h; coldWorld = G; coldNear = seasonIdx(G.T) >= 2; for (let k = 0; k <= 8 && !coldNear; k++) if (temperature(G.T + k * 360) + tempMod() < 6) coldNear = true; }
  let lit = 0; for (const f of byType.fire || []) if (f.fuel > 0) lit++;
  return lit < (coldNear ? firesWanted(G.people.length) : Math.ceil(G.people.length / 25) + 1);
}
export function nearFire(p, r) { for (const f of byType.fire || []) if (f.fuel > 0 && Math.abs(f.x + .5 - p.x) <= r && Math.hypot(f.x + .5 - p.x, f.y + .5 - p.y) <= r) return f; return null; }
export function openSites(kind) { return (byType.site || []).filter(s => !kind || s.kind === kind); }

export function findClear(cx, cy, r) {
  for (let rad = 0; rad < 30; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
    const x = Math.round(cx) + dx, y = Math.round(cy) + dy;
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r; i++) if (!free(x + i, y + j)) { ok = false; break; }
    if (ok) return [x, y];
  }
  return [Math.round(cx), Math.round(cy)];
}

// Whether open ground at (x, y) still leads out: a short walk from it (by legal steps, no squeezing between two
// corners) reaches at least `need` tiles. A pocket smaller than that is a trap.
function leadsOut(x, y, need = 24) {
  const seen = new Set([y * W + x]), q = [[x, y]];
  for (let h = 0; h < q.length; h++) {
    const [cx, cy] = q[h];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy, k = ny * W + nx;
      if (seen.has(k) || !walk(nx, ny) || (dx && dy && (!walk(nx, cy) || !walk(cx, ny)))) continue;
      seen.add(k); if (seen.size >= need) return true; q.push([nx, ny]);
    }
  }
  return false;
}
// Putting something solid on (x, y) must not shut any open tile next to it into a pocket (Phase 8: villagers died
// of thirst shut in by trees that had spread round them).
export function keepsWaysOpen(x, y) {
  const i = y * W + x, was = occ[i]; occ[i] = -1;
  const around = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && walk(x + dx, y + dy)) around.push((y + dy) * W + x + dx);
  // Every open tile around it must still reach every other one, by any way round (Phase 13: a 24-tile pocket shut in
  // by a new house passed the old test, which only asked for 24 tiles, and ten people in it died of thirst).
  const ok = around.length < 2 || joined(around);
  occ[i] = was; return ok;
}
const stamp = new Int32Array(W * H); let stampN = 0;
function joined(keys) {
  const want = new Set(keys.slice(1)), q = [keys[0]]; stampN++; stamp[keys[0]] = stampN;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], cx = k % W, cy = (k / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy, nk = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || stamp[nk] === stampN || !walk(nx, ny) || (dx && dy && (!walk(nx, cy) || !walk(cx, ny)))) continue;
      stamp[nk] = stampN; if (want.delete(nk) && !want.size) return true; q.push(nk);
    }
  }
  return false;
}
// Someone standing on (x, y) in a pocket too small to hold water or food (the land or the village grew shut round
// them): paths may then push through.
export const boxedIn = (x, y) => !leadsOut(x, y, 400);

// A place for a new building where it fits (see FOOT): fields keep off the shrine and need two open sides.
export function findSite(kind, ax, ay) {
  if (kind === 'boat') {
    // Boats are built on the shore by the sea, apart from each other.
    const boats = (byType.boat || []).concat((byType.site || []).filter(s => s.kind === 'boat'));
    const ok = ([x, y]) => walk(x, y) && !occ[y * W + x] && !boats.some(b => Math.abs(b.x - x) + Math.abs(b.y - y) < 4)
      && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => walk(x + i, y + j) && !occ[(y + j) * W + x + i]);
    const c = seaShore.filter(ok).sort((a, b) => Math.hypot(a[0] - ax, a[1] - ay) - Math.hypot(b[0] - ax, b[1] - ay));
    return c[0] || null;
  }
  // A field needs at least two open sides so it can always be reached.
  const openSides = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => walk(x + i, y + j)).length;
  for (let r = 1; r <= 16; r++) {
    const c = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = ax + dx, y = ay + dy;
      if (x < 7 || y < 7 || x > W - 8 || y > H - 8) continue;
      if (!fits(kind, x, y)) continue;
      if (kind === 'field' && (Math.hypot(x - G.shrinePos.x, y - G.shrinePos.y) < 3 || openSides(x, y) < 2)) continue;
      if (kind !== 'field' && !keepsWaysOpen(x, y)) continue;
      c.push([x, y]);
    }
    if (c.length) return pick(c);
  }
  return null;
}

// Saves from before findSite knew about fields can have fields under a building, two on one tile, or
// fields walled in on all four sides. Nobody can reach those: remove them.
export function removeBlockedFields() {
  const seen = new Set();
  const shut = f => ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => walk(f.x + i, f.y + j));
  for (const f of (byType.field || []).slice()) {
    const k = f.y * W + f.x;
    if (occ[k] || seen.has(k) || shut(f)) delObj(f); else seen.add(k);
  }
}

export function genObjects() {
  const R = mulberry32(G.seed || 1337), rx = (a, b) => a + R() * (b - a);
  const rp = riverPt(.5); const S = findClear(rp.x - 9 * K, rp.y + 1, 3); G.shrinePos = { x: S[0], y: S[1] };
  const near = (x, y) => Math.hypot(x - S[0], y - S[1]) < 9;   // the crash site is bare
  const tryPlace = (type, extra, pred) => {
    for (let k = 0; k < 40; k++) {
      const x = Math.floor(rx(6, W - 6)), y = Math.floor(rx(6, H - 6));
      if (!free(x, y) || near(x, y)) continue;
      if (pred && !pred(x, y)) continue;
      return addObj(type, x, y, extra());
    }
    return null;
  };
  const A = K * K;   // the land is K² times Eden's old island: as many more of everything
  const centers = []; for (let i = 0; i < 8 * A; i++) centers.push([rx(10, W - 10), rx(10, H - 10)]);
  for (const [cx, cy] of centers) for (let k = 0; k < 17; k++) {
    const x = Math.round(cx + (R() + R() + R() - 1.5) * 7), y = Math.round(cy + (R() + R() + R() - 1.5) * 7);
    if (free(x, y) && !near(x, y)) addObj('tree', x, y, { wood: 4 });
  }
  for (let i = 0; i < 26 * A; i++) tryPlace('tree', () => ({ wood: 4 }));
  for (let i = 0; i < 30 * A; i++) tryPlace('fruit', () => ({ fruit: ri(2, 5) }));
  for (let i = 0; i < 40 * A; i++) tryPlace('bush', () => ({ berries: ri(1, 4) }));
  for (let i = 0; i < 46 * A; i++) tryPlace('rock', () => ({ stone: ri(3, 6) }));
  const place = (type, extra, list, minD) => {
    for (const [dx, dy] of list) {
      const p = findClear(S[0] + dx, S[1] + dy, 0);
      if (free(p[0], p[1]) && (!minD || Math.hypot(p[0] - S[0], p[1] - S[1]) > minD)) addObj(type, p[0], p[1], extra);
    }
  };
  place('fruit', { fruit: 5 }, [[-7, 5], [-5, -7], [6, 7], [8, -2]], 3.5);
  place('bush', { berries: 4 }, [[-6, 2], [7, 4], [2, -8]]);
  place('rock', { stone: 6 }, [[9, 9], [-9, -3]]);
  place('tree', { wood: 4 }, [[-10, 6], [11, -1], [4, 10], [12, 3], [-3, 12]]);
  // The crash site (Phase 14): ORA's core in the ship's nose, and the pieces of the ship round it.
  addObj('shrine', S[0], S[1], { built: true, prog: 1 });
  for (const w of WRECK) { const p = findClear(S[0] + w.dx, S[1] + w.dy, 0); if (free(p[0], p[1]) && keepsWaysOpen(p[0], p[1])) addObj('wreck', p[0], p[1], { part: w.part, metal: w.metal, m0: w.metal, parts: w.parts }); }
  for (let i = 0; i < 20 * A; i++) spawnAnimal();
}

export function spawnAnimal() {
  for (let k = 0; k < 40; k++) {
    const x = ri(8, W - 9), y = ri(8, H - 9);
    if (!walk(x, y) || ter[y * W + x] !== T_GRASS) continue;
    const rab = rnd() < .5;
    G.animals.push({ id: G.nextId++, kind: rab ? 'rabbit' : 'deer', x: x + .5, y: y + .5, meat: rab ? 2 : 4, flee: 0, fx: 0, fy: 0, dir: rnd() * 6.28 });
    return;
  }
}
