// Children and education (ROADMAP Phase 1, step 12), and the first discoveries.
// - Nobody is born knowing anything. People learn a skill of knowledge (fishing, cooking, drying food…) by
//   watching someone nearby do it (KNOWLEDGE[k].shownBy). Children learn much faster than adults, and faster
//   from their own family and from elders; curious people learn faster.
// - Children play at the work of the grown-ups around them (the play action), which gives a little skill.
// - Now and then someone works something out on their own while doing related work (KNOWLEDGE[k].discover).
//   Phase 2 grows this into the research tree.
import { rnd } from '../core/util.js';
import { G, age, remember, chron } from '../state.js';
import { KNOWLEDGE, knowsAll, learn } from '../data/knowledge.js';
import { afterWork, actTag } from './work.js';
import { kinship } from './people.js';
import { practice, skillFor } from './skills.js';

const WATCH_RANGE = 4;

// Which knowledge a visible activity shows: tag ("gather:fruit") → [knowledge ids].
const SHOWN = {};
for (const [k, d] of Object.entries(KNOWLEDGE)) for (const t of d.shownBy || []) (SHOWN[t] || (SHOWN[t] = [])).push(k);
const shows = a => { if (!a) return []; const t = actTag(a); return (SHOWN[t] || []).concat(t !== a.a ? SHOWN[a.a] || [] : []); };

const canLearn = (p, k) => !p.know.includes(k) && knowsAll(p, KNOWLEDGE[k].prereq);

// Every game hour: people near someone at work may pick up what they see.
export function learnByWatching() {
  const doers = [];
  for (const q of G.people) if (!q.asleep && q.cur && age(q) >= 12) { const ks = shows(q.cur).filter(k => q.know.includes(k)); if (ks.length) doers.push([q, ks]); }
  if (!doers.length) return;
  for (const p of G.people) {
    if (p.asleep || age(p) < 2) continue;
    for (const [q, ks] of doers) {
      if (q === p || Math.abs(q.x - p.x) > WATCH_RANGE || Math.abs(q.y - p.y) > WATCH_RANGE) continue;
      for (const k of ks) {
        if (!canLearn(p, k)) continue;
        const a = age(p);
        let ch = a < 16 ? .08 : .025;
        if (kinship(p, q) > 0) ch *= 1.5;
        if (age(q) >= 50) ch *= 1.3;
        ch *= .7 + .6 * (p.traits.curious || .5);
        if (rnd() < ch) {
          learn(p, k);
          remember(p, `I learned ${KNOWLEDGE[k].name.toLowerCase()} by watching ${q.name}.`);
          if (a >= 16) remember(q, `${p.name} learned ${KNOWLEDGE[k].name.toLowerCase()} from me.`);
        }
      }
      // Children also pick up a little of the skill itself just by watching.
      if (age(p) < 16) practice(p, skillFor(q.cur), .002);
    }
  }
}

// Once a day: families teach at home. A child may learn one thing a grown-up in the same hut knows; adults
// sometimes learn from the people they live with. This keeps rare knowledge (hut building, storage) from
// dying with the old.
export function teachAtHome() {
  const byHut = new Map();
  for (const p of G.people) if (p.home) (byHut.get(p.home) || byHut.set(p.home, []).get(p.home)).push(p);
  for (const house of byHut.values()) {
    const grown = house.filter(q => age(q) >= 16);
    for (const p of house) {
      if (age(p) < 4) continue;
      const ch = age(p) < 16 ? .05 : .012;
      if (rnd() >= ch * (.7 + .6 * (p.traits.curious || .5))) continue;
      const teachers = grown.filter(q => q !== p);
      const offer = [...new Set(teachers.flatMap(q => q.know))].filter(k => KNOWLEDGE[k] && canLearn(p, k));
      if (!offer.length) continue;
      const k = offer[Math.floor(rnd() * offer.length)], q = teachers.find(t => t.know.includes(k));
      learn(p, k);
      remember(p, `${q.name} taught me ${KNOWLEDGE[k].name.toLowerCase()} at home.`);
    }
  }
}

// Finished work can lead to a discovery.
afterWork.push((p, a) => {
  const t = actTag(a);
  for (const [k, d] of Object.entries(KNOWLEDGE)) {
    if (!d.discover || (d.discover.by !== t && d.discover.by !== a.a) || !canLearn(p, k)) continue;
    if (rnd() < d.discover.chance * (.5 + (p.traits.curious || .5))) discover(p, k);
  }
});

export function discover(p, k) {
  if (!learn(p, k)) return false;
  const d = KNOWLEDGE[k];
  remember(p, `I have worked out something new: ${d.name.toLowerCase()}. ${d.desc}`);
  chron(`${p.name} discovered ${d.name.toLowerCase()}: ${d.desc.charAt(0).toLowerCase() + d.desc.slice(1)}`, 'f1');
  (G.discoveries || (G.discoveries = [])).push({ k, t: G.T, by: p.id, name: p.name });
  p.urgent = true;
  return true;
}

// What a child plays at: the job of a parent, else whatever the grown-ups nearby do.
const PLAY_FROM_JOB = { farmer: 'farm', forager: 'forage', fisher: 'fish', hunter: 'hunt', woodcutter: 'woodcut', builder: 'build', firekeeper: 'cook', healer: 'heal', priest: 'lore', crafter: 'craft', keeper: 'preserve' };
export function playRole(p, parents) {
  const jobs = parents.map(q => q && PLAY_FROM_JOB[q.job]).filter(Boolean);
  return jobs.length ? jobs[Math.floor(rnd() * jobs.length)] : 'forage';
}
