// How well the village is fed. Births follow it (a hungry village has fewer children); the Village tab shows it.
//  - foodYears(): how long the food in storage and in people's hands would last, in years of eating.
//  - foodBalance(): this year's harvests and hunting against what everyone ate (1 = just enough), measured from
//    how the stock changed over the last year. It warns of trouble long before the sheds are empty.
import { G, age } from '../state.js';
import { FOOD, FV } from '../data/registry.js';
import { byType } from '../world/objects.js';
import { YD, YEAR } from '../core/time.js';

// Food points one person eats in a day (needs.food falls 1.2/h awake, less asleep; small children eat less).
const DAILY = { adult: 22, child: 13 };
// Food spoils (spoil.js), so a village cannot hoard for years: half a year put by is safe.
const SAFE_YEARS = .75;        // below this much put by, fewer children
const SMALL_BAND = 12;       // below this many people, the mother's own hunger decides
const PLENTY_YEARS = 3;        // above this, a bad year does not matter
const SAMPLE = YEAR / 4;       // how often the stock is written down

export function foodValue(inv) { let v = 0; for (const k of FOOD) v += (inv[k] || 0) * FV[k]; return v; }

function stockAndNeed() {
  let stock = 0, need = 0;
  for (const s of byType.storage || []) stock += foodValue(s.inv);
  for (const p of G.people) { stock += foodValue(p.inv); need += age(p) < 5 ? DAILY.child : DAILY.adult; }
  return { stock, need: need * YD };   // need per year
}

export function foodYears() {
  if (!G.people.length) return 0;
  const { stock, need } = stockAndNeed();
  return stock / need;
}

// Called every game hour; writes the stock down four times a year and keeps two years of it.
export function recordFood() {
  const h = G.foodHist || (G.foodHist = []);
  if (h.length && G.T - h[h.length - 1].t < SAMPLE) return;
  h.push({ t: G.T, v: Math.round(stockAndNeed().stock) });
  while (h.length > 9) h.shift();
}

// Food gained per food eaten over the last year: above 1 the stock grows, below 1 it shrinks.
// null until there is a year of history.
export function foodBalance() {
  const h = G.foodHist || [];
  const old = h.find(e => G.T - e.t >= YEAR - 1); if (!old || !G.people.length) return null;
  const { stock, need } = stockAndNeed();
  const years = (G.T - old.t) / YEAR;
  return 1 - (old.v - stock) / years / need;
}

// Chance multiplier for a pregnancy, from 1 down to almost nothing. A village without storage judges by the
// mother's hunger. The brake has to be strong: a growing village has many young couples, so even a tenth of
// the usual births keeps it growing past what its fields can feed.
const LOW = .02;
export function fertilityFactor(f) {
  // A small band lives from what it gathers each day: it judges by how well fed the mother is, not by stores.
  const own = f.needs.food > 60 ? 1 : f.needs.food > 40 ? .6 : .2;
  if (!(byType.storage || []).length) return f.needs.food > 60 ? 1 : .4;
  const v = villageFactor();
  return G.people.length < SMALL_BAND ? Math.max(v, own) : v;
}
function villageFactor() {
  const y = foodYears();
  const byStock = y >= SAFE_YEARS ? 1 : LOW + (1 - LOW) * (Math.max(0, y) / SAFE_YEARS) ** 2;   // falls fast when the stores are nearly empty
  const b = foodBalance();
  if (b === null || y >= PLENTY_YEARS) return byStock;
  // The stock is shrinking (harvests no longer cover eating and spoilage): fewer children, the faster it
  // shrinks the fewer. A stock that holds steady is fine: spoilage keeps it from growing for ever.
  const byBalance = b >= 1 ? 1 : b <= .85 ? LOW : LOW + (1 - LOW) * (b - .85) / .15;
  return Math.min(byStock, byBalance);
}

// Beyond food (Phase 8): with every adult able to find a partner, a woman could have a child every two and a half
// years from 16 to 42, and a big village grew children faster than hands to feed them (seed 2: 286 children to 267
// working adults at year 115, then a famine). So:
//  - a mother with several small children is less likely to conceive again, and fewer children come after 35;
//  - when children begin to outnumber the working adults, the village has fewer.
// A village under 30 people is not held back by the second rule: it needs its children.
export function familyFactor(f) {
  const a = age(f), small = f.kids.reduce((n, id) => { const k = G.pmap.get(id); return n + (k && age(k) < 10 ? 1 : 0); }, 0);
  const own = (a > 35 ? .5 : 1) / (1 + .35 * small);
  if (G.people.length < 30) return own;
  let kids = 0, adults = 0;
  for (const p of G.people) { const b = age(p); if (b < 16) kids++; else if (b < 65) adults++; }
  const r = kids / Math.max(1, adults);
  return own * (r <= .7 ? 1 : r >= 1.1 ? .1 : 1 - .9 * (r - .7) / .4);
}
