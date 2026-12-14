// Trade (ROADMAP Phase 3, step 21): barter between people, market days, cheating.
// - Barter: someone who needs something (a hunter without a spear, a healer without herbs, a hungry person
//   with no food) offers what they have to spare to someone who has it to spare. Each judges the deal by what
//   things are worth to them: without counting the guesses are rough; with weights and measures, exact.
// - Cheating: a cold-hearted trader may hand over less than promised. The other may notice (more likely if they
//   can count) and complain: a case for the leaders (sim/society.js).
// - Market days: once the village knows markets, the fifth day of each season is market day, and many trade.
// - Between villages, and coins: once there are other settlements and metal (Phase 5).
import { rnd, rr, pick } from '../core/util.js';
import { doyOf, hourOf } from '../core/time.js';
import { G, age, remember, chron } from '../state.js';
import { FOOD, ITEMS, LEVELS } from '../data/registry.js';
import { inv, addInv, bumpRel, rel, foodCount } from './people.js';
import { villageKnows } from './tech.js';
import { openCase, bumpRep } from './society.js';
import { byType } from '../world/objects.js';

// What things are worth: VALUE when there is neither too much nor too little, times how scarce it is (Phase 12).
import { VALUE, scarcity } from './market.js';
export { VALUE };
// What someone keeps for themselves before they will trade it away.
const KEEP = { coin: 0, wood: 6, stone: 3, seeds: 3, herbs: 3, clay: 3, salt: 2, jar: 1, spear: 1 };
export const spare = (p, k) => Math.max(0, inv(p, k) - (FOOD.includes(k) ? Math.max(0, 6 - (foodCount(p) - inv(p, k))) : KEEP[k] ?? 2));

// How much p thinks n of k is worth: guesses are rough until people can count and measure.
export function worth(p, k, n) {
  const v = (VALUE[k] || 1) * n * (G.market ? Math.sqrt(scarcity(k)) : 1);   // habit first: scarcity moves it only partly
  const exact = (p.know.includes('measures') ? 0 : p.know.includes('counting') ? .15 : .4) * ((byType.market || []).length ? .5 * Math.min(...byType.market.map(o => LEVELS.market[o.lvl || 0].exact)) : 1);   // a marketplace calls out prices (a trading hall or exchange better, Phase 20)
  return v * (1 + rr(-exact, exact));
}

export const marketDay = () => villageKnows('markets') && doyOf(G.T) % 9 === 4 && hourOf(G.T) >= 8 && hourOf(G.T) < 15;

// What p needs now, and from whom: { want, from } or null.
export function barterWish(p) {
  const wants = [];
  if (p.job === 'hunter' && !inv(p, 'spear')) wants.push('spear');
  if (p.job === 'healer' && !inv(p, 'herbs')) wants.push('herbs');
  if (p.job === 'crafter' && inv(p, 'clay') < 2) wants.push('clay');
  if (p.job === 'keeper' && !inv(p, 'salt') && p.know.includes('salting')) wants.push('salt');
  if (p.needs.food < 45 && !foodCount(p)) wants.push(...FOOD.filter(k => ITEMS[k].food >= 20));
  if (!wants.length) return null;
  const range = marketDay() ? 40 : 12;
  for (const want of wants) {
    const q = G.people.filter(q => q !== p && age(q) >= 12 && !q.asleep && spare(q, want) > 0 && Math.hypot(q.x - p.x, q.y - p.y) < range)
      .sort((a, b) => rel(p, b) - rel(p, a))[0];
    if (!q) continue;
    const give = Object.keys(VALUE).filter(k => k !== want && spare(p, k) > 0).sort((a, b) => VALUE[b] * spare(p, b) - VALUE[a] * spare(p, a))[0];
    if (!give) continue;
    const m = want === 'spear' || want === 'jar' ? 1 : Math.min(3, spare(q, want));
    const n = Math.min(spare(p, give), Math.max(1, Math.ceil(VALUE[want] * m / VALUE[give])));
    return { to: q.id, give, n, want, m };
  }
  return null;
}

// The barter itself, when p reaches q. Returns a short outcome.
export function barter(p, q, give, n, want, m) {
  n = Math.min(n, inv(p, give)); m = Math.min(m, spare(q, want) || inv(q, want));
  if (n <= 0) return 'had nothing to give';
  if (m <= 0) return `${q.name} had no ${want} to spare`;
  const offer = worth(q, give, n), ask = worth(q, want, m) * (1 - Math.max(-30, Math.min(60, rel(q, p))) / 200);
  if (offer < ask * .85) { remember(p, `${q.name} would not give ${m} ${want} for ${n} ${give}.`); return 'refused'; }
  // A cold trader may hand over less than promised.
  const cheat = n > 1 && ((p.traits.kind || .5) < .3 || (p.tempted && p.tempted.kind === 'greed' && p.tempted.until > G.T)) && !(p.know.includes('measures') && q.know.includes('measures')) && rnd() < .35;
  const handed = cheat ? n - 1 : n;
  addInv(p, give, -handed); addInv(q, give, handed); addInv(q, want, -m); addInv(p, want, m);
  bumpRel(p, q.id, 3); bumpRel(q, p.id, 2); bumpRep(p, .3); bumpRep(q, .3);
  G.trades = (G.trades || 0) + 1;
  if (!G.firsts.trade) { G.firsts.trade = 1; chron(`${p.name} trades ${n} ${give} with ${q.name} for ${m} ${want}: the first trade in the village.`, 'f1'); }
  remember(p, `I traded ${handed} ${give} to ${q.name} for ${m} ${want}.`); remember(q, `${p.name} traded me ${handed} ${give} for ${m} ${want}.`);
  if (cheat) {
    const noticed = rnd() < (q.know.includes('counting') ? .6 : .25);
    if (noticed) {
      bumpRel(q, p.id, -20);
      remember(q, `${p.name} promised me ${n} ${give} but gave only ${handed}. A cheat!`);
      openCase('cheating', p, q, { item: give, n: 1, proven: true, wit: [] });
    } else remember(p, `I gave ${q.name} one ${give} less than I said. They did not notice.`);
  }
  return 'done';
}

// The first market day.
export function noteMarket() {
  if (marketDay() && !G.firsts.market) { G.firsts.market = 1; chron('The first market day: people bring what they have to spare and trade.', 'f1'); }
}
