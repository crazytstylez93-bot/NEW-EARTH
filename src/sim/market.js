// Prices (ROADMAP Phase 12, step 63): what a thing is worth in Eden follows how scarce it is. A thing the village
// has little of and needs much of costs more; a heap of it in the sheds makes it cheap. The price decides which
// work camp a crew goes to, what traders bring home from the colonies, and how people judge a barter.
// G.market = { mult: {good: ×}, prev: {good: ×} (a season ago, for the arrows), imports: {from: {good: n}},
//              year: {from: n} (this year), total (everything ever brought from beyond the sea) }
import { clamp } from '../core/util.js';
import { DAY, YEAR } from '../core/time.js';
import { G, age } from '../state.js';
import { FOOD } from '../data/registry.js';
import { byType } from '../world/objects.js';

// What things are worth when there is neither too much nor too little, in a day's handful of berries.
export const VALUE = { cooked: 3, meat: 3, fish: 2, berries: 1, fruit: 1, crop: 2, smoked: 4, dried: 3, salted: 4, wood: 1, stone: 1, seeds: 1, herbs: 2, clay: 1, salt: 2, jar: 6, spear: 8,
  copper_ore: 4, tin: 5, iron_ore: 4, gold: 12, obsidian: 3, amber: 6, furs: 4, coin: 1 };   // from beyond the sea (Phase 5)
// The goods that get a price of their own; every food shares the price of food.
export const PRICED = ['food', 'wood', 'stone', 'salt', 'herbs', 'furs', 'clay'];
export const GOOD_LABEL = { food: 'food', wood: 'wood', stone: 'stone', salt: 'salt', herbs: 'herbs', furs: 'furs', clay: 'clay' };

const inStore = k => (byType.storage || []).reduce((s, o) => s + (o.inv[k] || 0), 0);
const held = k => G.people.reduce((s, p) => s + (p.inv[k] || 0), 0);
export const stockOf = g => g === 'food' ? FOOD.reduce((s, k) => s + inStore(k) + held(k), 0) : inStore(g) + held(g);

// How much the village wants of each good to feel safe.
export function demandOf(g) {
  const pop = G.people.length, v = G.village || {};
  switch (g) {
    case 'food': return pop * 14;                                                         // about half a year of meals
    case 'wood': return (v.wood ? v.wood.want : 0) + 25 + 1.5 * pop;
    case 'stone': { let s = 0; for (const o of byType.site || []) s += Math.max(0, (o.need.stone || 0) - (o.have.stone || 0)); return s + 10 + .3 * pop; }
    case 'salt': return G.people.some(p => p.know.includes('salting')) ? 5 + .15 * pop : 1;
    case 'herbs': return 3 + 2 * G.people.filter(p => p.ill || p.injury).length + .05 * pop;
    case 'furs': return 2 + .1 * G.people.filter(p => age(p) >= 3).length;
    case 'clay': return G.people.some(p => p.know.includes('pottery')) ? 4 + .05 * pop : 1;
    default: return 2;
  }
}
// How scarce a good is: 1 is normal, up to 3 when badly short, down to about a third when there is plenty.
export function scarcity(g) {
  if (g !== 'food' && FOOD.includes(g)) g = 'food';
  if (!PRICED.includes(g)) return 1;                   // tools, jars, ores: worth what they are always worth
  if (G.market && G.market.mult[g] != null) return G.market.mult[g];
  return measure(g);
}
const measure = g => clamp(Math.sqrt((demandOf(g) + 2) / (stockOf(g) + 2)), .35, 3);
export const priceOf = (k, n = 1) => (VALUE[k] || 1) * n * scarcity(k);

export function initMarket() { G.market = { mult: {}, prev: {}, prevT: 0, imports: {}, year: {}, yearOf: 0, total: 0 }; updatePrices(); }
// Once a day: prices move a third of the way to what the stocks say, so one big delivery does not swing them.
export function updatePrices() {
  const M = G.market || initMarket() || G.market;
  for (const g of PRICED) { const m = measure(g); M.mult[g] = M.mult[g] == null ? m : +(M.mult[g] + (m - M.mult[g]) / 3).toFixed(3); }
  if (G.T - (M.prevT || 0) >= 9 * DAY) { M.prev = Object.assign({}, M.mult); M.prevT = G.T; }
  const y = Math.floor(G.T / YEAR); if (M.yearOf !== y) { M.yearOf = y; M.year = {}; }
}
// Goods that came from beyond the sea: from = 'camp', 'colony' or 'ore'.
export function noteImport(from, goods) {
  const M = G.market || (initMarket(), G.market); let n = 0;
  const I = M.imports[from] || (M.imports[from] = {});
  for (const [k, v] of Object.entries(goods || {})) { if (!(v > 0)) continue; I[k] = (I[k] || 0) + v; n += v; }
  M.year[from] = (M.year[from] || 0) + n; M.total += n;
  return n;
}
// For the panel: each good with its price against normal and which way it moved over the last season.
export function priceBoard() {
  const M = G.market; if (!M) return [];
  return PRICED.map(g => { const m = M.mult[g] ?? 1, p = M.prev[g] ?? m; return { g, label: GOOD_LABEL[g], mult: m, have: stockOf(g), want: Math.round(demandOf(g)), trend: m > p * 1.08 ? 1 : m < p / 1.08 ? -1 : 0 }; });
}
