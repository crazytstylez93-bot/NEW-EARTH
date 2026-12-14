// Ecology (ROADMAP Phase 1, step 10).
// - Animals breed in spring and summer, up to what the land can carry; hunted out, they are gone until a few
//   wander in again from far away. No more animals appearing from nowhere.
// - Herds move with the seasons: to the northern meadows in summer, to the southern lowlands in winter, so
//   hunters have to follow them.
// - Trees cut down again and again regrow more slowly (the gather action counts the cuts); forests spread a
//   little each year by seedlings, up to a limit, and recover from over-cutting over time.
// - Fields wear out: each harvest takes some fertility (the farm action), and a field left fallow recovers.
import { W, H, K, rnd, rr, ri } from '../core/util.js';
import { YEAR, seasonIdx, doyOf } from '../core/time.js';
import { G } from '../state.js';
import { ter, walk, free, T_GRASS } from '../world/terrain.js';
import { byType, addObj, keepsWaysOpen, nearBuilt } from '../world/objects.js';
import { villageFx } from './tech.js';

export const CARRY = { deer: 16 * K * K, rabbit: 22 * K * K, shellback: 5 * K * K, stalker: 2 * K * K };   // how many the land can feed
const BREED = { deer: .03, rabbit: .06, shellback: .012, stalker: .01 };   // chance per pair per day in the breeding seasons
const MEAT = { deer: 4, rabbit: 2, shellback: 10, stalker: 5 };

export function addAnimal(kind, x, y) {
  const a = { id: G.nextId++, kind, x: x + .5, y: y + .5, meat: MEAT[kind], flee: 0, fx: 0, fy: 0, dir: rnd() * 6.28 };
  G.animals.push(a); return a;
}
const grassNear = (x, y, r) => {
  for (let k = 0; k < 20; k++) { const nx = Math.floor(x) + ri(-r, r), ny = Math.floor(y) + ri(-r, r); if (walk(nx, ny) && ter[ny * W + nx] === T_GRASS) return [nx, ny]; }
  return null;
};

// Where herds want to be this season.
export function herdGoal(T) {
  const s = seasonIdx(T);
  return s === 1 ? { x: W * .5, y: H * .3 } : s === 3 ? { x: W * .5, y: H * .72 } : null;   // spring/autumn: anywhere
}

// Once a day.
export function dailyEcology() {
  const T = G.T, s = seasonIdx(T);
  // Animals: births in spring and summer, slowing as the land fills up; strays wander in if a kind is gone.
  for (const kind of Object.keys(CARRY)) {
    const herd = G.animals.filter(a => a.kind === kind), n = herd.length;
    if (s <= 1 && n >= 2) {
      const pairs = Math.floor(n / 2), room = Math.max(0, 1 - n / (CARRY[kind] * (1 + villageFx('herds'))));
      for (let i = 0; i < pairs; i++) if (rnd() < BREED[kind] * room) {
        const m = herd[Math.floor(rnd() * n)], spot = grassNear(m.x, m.y, 2);
        if (spot) addAnimal(kind, spot[0], spot[1]);
      }
    }
    if (n < 2 && rnd() < .02) {   // a few come from far away (the wild parts of the land, far from the people)
      const sh = G.shrinePos || { x: W / 2, y: H / 2 };
      for (let k = 0; k < 60; k++) {
        const x = ri(8, W - 9), y = ri(8, H - 9);
        if (Math.hypot(x - sh.x, y - sh.y) < 25 * K) continue;
        if (walk(x, y) && ter[y * W + x] === T_GRASS) { addAnimal(kind, x, y); if (n === 0) addAnimal(kind, x, y); break; }
      }
    }
  }
  // Fields left fallow recover (worn land never drops below 30%).
  // In winter nothing grows, so every field that is not ripe rests a little (the winter fallow).
  for (const f of byType.field || []) if ((f.state === 'empty' || (s === 3 && f.state !== 'ripe')) && (f.fert ?? 1) < 1) f.fert = Math.min(1, (f.fert ?? 1) + (f.state === 'empty' ? .03 : .02) * (1 + villageFx('soil')));
  // Once a year: forests spread a little, and old cuts are forgotten.
  if (doyOf(T) === 5) {
    const trees = byType.tree || [], forest = villageFx('forest'), cap = treeCap();
    // Old cuts heal: half of them are forgotten each year (Phase 8: one a year let a tree cut hundreds of times stay
    // slow to regrow for ever).
    for (const t of trees) if (t.cuts) t.cuts = Math.floor(t.cuts / 2);
    let grown = 0;
    for (const t of trees.slice()) {
      if (trees.length >= cap) break;
      if (rnd() < .06 * (1 + 2 * forest)) {   // tended forests are replanted
        for (let k = 0; k < 8; k++) {
          const x = t.x + ri(-3, 3), y = t.y + ri(-3, 3);
          if (free(x, y) && Math.hypot(x - G.shrinePos.x, y - G.shrinePos.y) > 5 && !nearBuilt(x, y) && keepsWaysOpen(x, y)) {   // never in a house's yard (Phase 20)
            addObj('tree', x, y, { wood: 0, regrow: T + YEAR, cuts: 0 }); grown++; break;   // a sapling: wood in a year
          }
        }
      }
    }
    if (grown) G.stats.saplings = (G.stats.saplings || 0) + grown;
  }
}

// How many trees the island holds: half as many again as at the start, twice that where the forest is tended
// (woodcutters who know forestry plant saplings up to this).
export function treeCap() {
  const n = (byType.tree || []).length;
  return Math.round((G.treeCap || (G.treeCap = Math.round(n * 1.6))) * (1 + villageFx('forest')));
}

// Animals wander, flee, and drift toward the season's grazing.
export function steerAnimal(an) {
  const g = herdGoal(G.T); if (!g) return;
  const dx = g.x - an.x, dy = g.y - an.y;
  if (dx * dx + dy * dy > 15 * 15 && rnd() < .3) an.dir = Math.atan2(dy, dx) + rr(-.5, .5);
}

export const animalCounts = () => { const c = { deer: 0, rabbit: 0, shellback: 0, stalker: 0 }; for (const a of G.animals) c[a.kind] = (c[a.kind] || 0) + 1; return c; };
