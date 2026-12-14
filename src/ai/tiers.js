// Tiered minds (ROADMAP Phase 6, step 40). An AI mind for everyone does not scale to hundreds of people, so each
// game day (and whenever you pick someone) the village is ranked by how much each person matters right now:
//   key      the few who shape the story (leaders, priests and prophets, those you speak to or watch, the
//            accused, explorers about to sail): AI minds at the usual pace, yearly AI reflections;
//   aware    the next ones: an AI mind now and then (four times less often);
//   routine  everyone else: the rules (they still work, love, pray and grieve; they just do not "think aloud").
// How many are key follows the setting G.set.keyMinds; the rest of the AI budget decides how often they think.
import { G, ui, age, personById } from '../state.js';
import { roleOf, openCases } from '../sim/society.js';
import { religionOf } from '../sim/faith.js';

export const TIERS = { key: 'key mind', aware: 'aware', routine: 'routine' };
export const keyCount = () => (G.set && G.set.keyMinds) || 6;
const AWARE = 12;

// Why someone matters right now: [score, reason].
export function importanceOf(p) {
  if (age(p) < 8) return [-10, 'a child'];
  let s = 0, why = '';
  const add = (n, w) => { s += n; if (!why || n >= 6) why = w; };
  if (G.convo && G.convo.pid === p.id) add(30, 'speaking with you');
  if (ui.sel === p.id || ui.follow === p.id) add(20, 'you are watching');
  const role = roleOf(p);
  if (role === 'chief') add(12, 'the chief'); else if (role === 'council') add(7, 'on the council'); else if (role === 'elder') add(4, 'an elder');
  const r = religionOf(p);
  if (r && r.high === p.id) add(9, 'high priest'); else if (p.prophet) add(7, 'a prophet'); else if (p.job === 'priest') add(3, 'a priest');
  if (r && r.founder === p.id) add(4, 'founder of a faith');
  if (p.heard) add(Math.min(p.heard, 5) * 1.5, 'has heard your voice');
  if (G.inbox && G.inbox.some(m => m.pid === p.id && !m.answered)) add(4, 'praying to you');
  if (openCases().some(c => c.a === p.id || c.b === p.id)) add(6, 'in a dispute before the leaders');
  if (p.voyage) add(5, 'about to sail');
  if (p.tempted && p.tempted.until > G.T) add(3, 'tempted by the shadow');
  if (p.whispered) add(Math.min(p.whispered, 4), 'the shadow whispers to them');
  const sel = personById(ui.sel);
  if (sel && sel !== p && (sel.partner === p.id || sel.kids.includes(p.id) || p.kids.includes(sel.id))) add(5, 'family of the one you watch');
  s += (p.traits.curious + p.traits.social) * 1.2 + (age(p) >= 16 && age(p) <= 60 ? 1 : 0);
  return [s, why || 'ordinary life'];
}

// Rank everyone and set p.tier and p.tierWhy. A small village (up to the key count of adults) is all key.
export function assignTiers() {
  const ranked = G.people.map(p => [p, ...importanceOf(p)]).sort((a, b) => b[1] - a[1]);
  const K = keyCount();
  ranked.forEach(([p, s, why], i) => {
    p.tier = s < -5 ? 'routine' : i < K ? 'key' : i < K + AWARE ? 'aware' : 'routine';
    p.tierWhy = why;
  });
  // Whoever you speak to or watch is always key.
  for (const id of [ui.sel, ui.follow, G.convo && G.convo.pid]) { const p = personById(id); if (p) { p.tier = 'key'; p.tierWhy = importanceOf(p)[1]; } }
  G.tiersAt = G.T;
  return ranked.length;
}
export const tierCounts = () => G.people.reduce((o, p) => (o[p.tier || 'routine']++, o), { key: 0, aware: 0, routine: 0 });
