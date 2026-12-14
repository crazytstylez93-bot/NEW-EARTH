// Food that spoils (ROADMAP Phase 1, step 7). Once a day every food item may go bad, at the rate in
// ITEMS[k].spoil: raw fish and meat within days, fruit within weeks, grain over seasons, and dried, smoked or
// salted food hardly at all. Cold slows it down (half in winter). Clay jars in a storage shed protect the
// food in that shed: each jar keeps about 30 items, cutting their losses by 60%.
import { rnd } from '../core/util.js';
import { seasonIdx } from '../core/time.js';
import { G } from '../state.js';
import { ITEMS, FOOD, LEVELS } from '../data/registry.js';
import { byType } from '../world/objects.js';
import { cut } from './tech.js';

const JAR_HOLDS = 30, JAR_PROTECT = .6;

// Remove a random share of n items at rate r (whole items; small piles still spoil now and then).
function lose(n, r) { const x = n * r; const k = Math.floor(x); return Math.min(n, k + (rnd() < x - k ? 1 : 0)); }

export function spoilDaily() {
  const cold = seasonIdx(G.T) === 3 ? .5 : 1;
  let lost = 0;
  for (const s of byType.storage || []) {
    const total = FOOD.reduce((t, k) => t + (s.inv[k] || 0), 0); if (!total) continue;
    const covered = Math.min(1, ((s.jars || 0) * JAR_HOLDS) / total);
    const f = cold * (1 - JAR_PROTECT * covered) * cut('spoil') * LEVELS.storage[s.lvl || 0].spoil;   // granaries, baskets, kilns; silos and cold stores
    for (const k of FOOD) { const n = s.inv[k] || 0; if (!n) continue; const l = lose(n, ITEMS[k].spoil * f); s.inv[k] = n - l; lost += l; }
  }
  for (const p of G.people) for (const k of FOOD) { const n = p.inv[k] || 0; if (!n) continue; const l = lose(n, ITEMS[k].spoil * cold); if (l) { p.inv[k] = n - l; if (!p.inv[k]) delete p.inv[k]; lost += l; } }
  G.stats.spoiled = (G.stats.spoiled || 0) + lost;
  return lost;
}

// Raw, quickly spoiling food in the sheds: what a food keeper should preserve.
export const RAW_KINDS = FOOD.filter(k => ITEMS[k].spoil >= .04 && k !== 'cooked');
export const rawInStorage = () => (byType.storage || []).reduce((t, s) => t + RAW_KINDS.reduce((u, k) => u + (s.inv[k] || 0), 0), 0);
