// Children and education (ROADMAP Phase 1, step 12), and the first discoveries.
// - Nobody is born knowing anything. People learn a skill of knowledge (fishing, cooking, drying food…) by
//   watching someone nearby do it (KNOWLEDGE[k].shownBy). Children learn much faster than adults, and faster
//   from their own family and from elders; curious people learn faster.
// - Children play at the work of the grown-ups around them (the play action), which gives a little skill.
// - Discoveries, loss and writing are in sim/research.js.
import { rnd } from '../core/util.js';
import { G, age, remember, chron } from '../state.js';
import { KNOWLEDGE, learn, withinReach } from '../data/knowledge.js';
import { actTag } from './work.js';
import { personFx } from './tech.js';
import { kinship } from './people.js';
import { practice, skillFor } from './skills.js';

const WATCH_RANGE = 4;

// Which knowledge a visible activity shows: tag ("gather:fruit") → [knowledge ids].
const SHOWN = {};
for (const [k, d] of Object.entries(KNOWLEDGE)) for (const t of d.shownBy || []) (SHOWN[t] || (SHOWN[t] = [])).push(k);
const shows = a => { if (!a) return []; const t = actTag(a); return (SHOWN[t] || []).concat(t !== a.a ? SHOWN[a.a] || [] : []); };

const canLearn = withinReach;

// Every game hour: people near someone at work may pick up what they see.
export function learnByWatching() {
  const doers = [];
  for (const q of G.people) if (!q.asleep && q.cur && age(q) >= 12) { const ks = shows(q.cur).filter(k => q.know.includes(k)); if (ks.length) doers.push([q, ks]); }
  if (!doers.length) return;
  // Doers by area (8 × 8 tiles; WATCH_RANGE is less than a cell), so each watcher only looks at the cells round them.
  const cells = new Map(), cell = (x, y) => (y >> 3) * 16 + (x >> 3);
  for (const d of doers) { const c = cell(Math.floor(d[0].x), Math.floor(d[0].y)); (cells.get(c) || cells.set(c, []).get(c)).push(d); }
  for (const p of G.people) {
    if (p.asleep || age(p) < 2) continue;
    const cx = Math.floor(p.x) >> 3, cy = Math.floor(p.y) >> 3, near = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const l = cells.get((cy + j) * 16 + cx + i); if (l && cx + i >= 0 && cy + j >= 0) near.push(...l); }
    for (const [q, ks] of near) {
      if (q === p || Math.abs(q.x - p.x) > WATCH_RANGE || Math.abs(q.y - p.y) > WATCH_RANGE) continue;
      for (const k of ks) {
        if (!canLearn(p, k)) continue;
        const a = age(p);
        let ch = a < 16 ? .08 : .025;
        if (kinship(p, q) > 0) ch *= 1.5;
        if (age(q) >= 50) ch *= 1.3;
        ch *= (.7 + .6 * (p.traits.curious || .5)) * (1 + personFx(q, 'teach'));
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
      const teachers = grown.filter(q => q !== p); if (!teachers.length) continue;
      const ch = (age(p) < 16 ? .05 : .012) * (1 + Math.max(...teachers.map(q => personFx(q, 'teach'))));   // storytellers, schools
      if (rnd() >= ch * (.7 + .6 * (p.traits.curious || .5))) continue;
      const offer = [...new Set(teachers.flatMap(q => q.know))].filter(k => KNOWLEDGE[k] && canLearn(p, k));
      if (!offer.length) continue;
      const k = offer[Math.floor(rnd() * offer.length)], q = teachers.find(t => t.know.includes(k));
      learn(p, k);
      remember(p, `${q.name} taught me ${KNOWLEDGE[k].name.toLowerCase()} at home.`);
    }
  }
}

// What a child plays at: the job of a parent, else whatever the grown-ups nearby do.
const PLAY_FROM_JOB = { farmer: 'farm', forager: 'forage', fisher: 'fish', hunter: 'hunt', woodcutter: 'woodcut', builder: 'build', firekeeper: 'cook', healer: 'heal', priest: 'lore', crafter: 'craft', keeper: 'preserve' };
export function playRole(p, parents) {
  const jobs = parents.map(q => q && PLAY_FROM_JOB[q.job]).filter(Boolean);
  return jobs.length ? jobs[Math.floor(rnd() * jobs.length)] : 'forage';
}
