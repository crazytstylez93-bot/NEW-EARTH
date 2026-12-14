// Health (ROADMAP Phase 1, step 9): injuries from risky work, illnesses that spread between people who are
// close, herbal treatment, and a lifespan that grows with what the village knows.
//   p.ill    = { kind, until }   a contagious illness (also sets p.sickUntil, which drains health and slows)
//   p.injury = { until, sev }    a wound: drains health slowly and slows walking
//   p.immune = { kind: until }   no catching the same illness again for a while after recovering
import { rnd, pick } from '../core/util.js';
import { DAY, YEAR, seasonIdx } from '../core/time.js';
import { G, age, remember, chron } from '../state.js';
import { byType } from '../world/objects.js';
import { afterWork } from './work.js';
import { skillFor } from './skills.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { cut } from './tech.js';
import { homeLevel } from './growth.js';
import { nearbyPeople } from './people.js';

export const ILLNESSES = {
  fever: { name: 'fever', days: [3, 6], spread: .025, winter: 2, immune: YEAR },
  cough: { name: 'cough', days: [2, 4], spread: .04, winter: 3, immune: YEAR / 2 },
  flux: { name: 'belly flux', days: [2, 5], spread: .015, winter: .6, immune: YEAR },
};

// Work that can hurt you: chance per finished task, how bad (days to heal), and what happened.
const RISK = {
  hunt: [.04, 3, 'A deer kicked me while I hunted.'],
  build: [.01, 2, 'I hurt my hand badly while building.'],
  woodcut: [.006, 2, 'The axe slipped while I cut wood.'],
  mason: [.006, 2, 'A stone fell on my foot.'],
};
afterWork.push((p, a) => {
  const r = RISK[skillFor(a)];
  if (r && rnd() < r[0] * (age(p) < 16 ? 1.5 : 1)) injure(p, r[1], r[2]);
});

export function injure(p, sev, why) {
  const days = sev * (1 + rnd());
  p.injury = { until: Math.max(p.injury ? p.injury.until : 0, G.T + days * DAY), sev };
  p.health -= 6 * sev; p.urgent = true;
  remember(p, why || 'I am hurt.');
}

export function catchIll(p, kind) {
  const d = ILLNESSES[kind]; if (!d || p.ill || (p.immune && p.immune[kind] > G.T)) return false;
  const days = d.days[0] + rnd() * (d.days[1] - d.days[0]);
  p.ill = { kind, until: G.T + days * DAY };
  p.sickUntil = Math.max(p.sickUntil || 0, p.ill.until);
  remember(p, `I have caught ${d.name}.`); p.urgent = true;
  return true;
}

// Herbs: an illness passes faster (by `power` of what is left), wounds close faster, and some health returns.
export function treat(q, power) {
  let helped = false;
  if (q.ill) { q.ill.until = G.T + (q.ill.until - G.T) * (1 - power); q.sickUntil = q.ill.until; helped = true; }
  else if (q.sickUntil > G.T) { q.sickUntil = G.T + (q.sickUntil - G.T) * (1 - power); helped = true; }
  if (q.injury) { q.injury.until = G.T + (q.injury.until - G.T) * (1 - power); helped = true; }
  if (helped || q.health < 70) { q.health = Math.min(100, q.health + 10 + 10 * power); helped = true; }
  return helped;
}

export const isIll = p => !!p.ill || G.T < (p.sickUntil || 0);
export const isHurt = p => !!p.injury;
export const needsCare = p => p.alive && (isIll(p) || isHurt(p) || p.health < 50);

// Every game hour: illnesses run their course and spread; wounds drain and heal.
export function updateHealth() {
  const T = G.T, winter = seasonIdx(T) === 3;
  const sick = [];
  for (const p of G.people) {
    if (p.ill && T >= p.ill.until) {
      (p.immune || (p.immune = {}))[p.ill.kind] = T + ILLNESSES[p.ill.kind].immune;
      remember(p, `The ${ILLNESSES[p.ill.kind].name} has left me.`); p.ill = null;
    }
    if (p.injury) { if (T >= p.injury.until) { p.injury = null; remember(p, 'My wound has healed.'); } else p.health -= .07 * p.injury.sev; }
    if (p.ill) sick.push(p);
  }
  // Spreading: people close by (or sleeping in the same hut) can catch it.
  // (Phase 8: only those near or under the same roof are looked at, not the whole village for every sick person.)
  if (!sick.length) return;
  const byRoof = new Map();
  for (const q of G.people) if (q.inside) { const l = byRoof.get(q.inside); if (l) l.push(q); else byRoof.set(q.inside, [q]); }
  for (const s of sick) {
    const d = ILLNESSES[s.ill.kind], ch = d.spread * (winter ? d.winter : 1);
    const near = nearbyPeople(s, 2), roof = s.inside ? byRoof.get(s.inside) || [] : [];
    for (const q of roof.length ? [...new Set(near.concat(roof))] : near) {
      if (q === s || q.ill) continue;
      const sameHut = s.inside && s.inside === q.inside;
      if (!sameHut && Math.abs(q.x - s.x) + Math.abs(q.y - s.y) > 2) continue;
      if (rnd() < ch * (sameHut ? 1.5 : 1) * (q.health < 50 ? 1.5 : 1)) catchIll(q, s.ill.kind);
    }
  }
}

// Once a day: now and then someone falls ill by themselves (more in winter, in full huts, when weak or hungry).
export function dailyHealth() {
  const winter = seasonIdx(G.T) === 3;
  const crowd = new Map(); for (const p of G.people) if (p.home) crowd.set(p.home, (crowd.get(p.home) || 0) + 1);
  for (const p of G.people) {
    let ch = .0012 * cut('illness') * (winter ? 2.5 : 1) * ((crowd.get(p.home) || 0) > 6 ? 1.5 : 1) * (p.health < 50 || p.needs.food < 25 ? 2 : 1);
    if (age(p) < 3 || age(p) > 60) ch *= 1.5;
    ch *= homeLevel(p).ill;                       // brick walls and a tiled roof keep illness away (Phase 13)
    if (rnd() < ch) {
      const kind = winter ? pick(['cough', 'cough', 'fever']) : pick(['fever', 'flux', 'cough']);
      if (catchIll(p, kind) && !G.firsts['ill_' + kind]) { G.firsts['ill_' + kind] = 1; chron(`${p.name} fell ill with ${ILLNESSES[kind].name}. It is the first time the village has seen it.`, 'd1'); }
    }
  }
}

// Years of life the village's knowledge adds to a newborn: cooked, kept and clean food, and medicine.
export function lifeBonus(know) {
  const k = new Set(know);
  let y = k.has('smoking') || k.has('drying') || k.has('salting') ? 2 : 0;   // any way of keeping food
  for (const id of k) y += (KNOWLEDGE[id] && KNOWLEDGE[id].fx && KNOWLEDGE[id].fx.life) || 0;   // cooking, herbs, pottery, medicine
  return y;
}

// For the Village tab.
export function healthCounts() {
  let ill = 0, hurt = 0; for (const p of G.people) { if (p.ill) ill++; if (p.injury) hurt++; }
  return { ill, hurt, healers: G.people.filter(p => p.job === 'healer').length, herbs: (byType.storage || []).reduce((s, o) => s + (o.inv.herbs || 0), 0) };
}
