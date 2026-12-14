// Actions added in Phase 1: keeping food (step 7), healing (step 9), the priest's preaching (step 8) and
// children's play (step 12); in Phase 2: teaching and experimenting (steps 13 and 14).
// Registered with defineAction like the rest; AI minds see those with a `doc`.
import { W, rnd, ri, pick } from '../core/util.js';
import { YEAR, isNight, seasonIdx } from '../core/time.js';
import { G, age, personById, remember, chron, hooks } from '../state.js';
import { PRESERVE } from '../data/registry.js';
import { KNOWLEDGE, knowsAll, learn, withinReach } from '../data/knowledge.js';
import { nearFire, byType, objById, addObj, keepsWaysOpen, nearBuilt } from '../world/objects.js';
import { occ, free, walk } from '../world/terrain.js';
import { treeCap } from './ecology.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { inv, addInv, bumpRel, nearbyPeople, pathToNearest } from './people.js';
import { defineAction, fail, speak, faceTo } from './actions.js';
import { skill, SKILLS } from './skills.js';
import { treat } from './health.js';
import { personFx, villageFx } from './tech.js';
import { tryIdea } from './research.js';
import { rulePlans } from './work.js';

const canPreserve = (p, how) => PRESERVE[how] && knowsAll(p, PRESERVE[how].requires);

// Turn raw food into food that keeps: drying in the sun, smoking over a lit fire, packing in salt.
defineAction('preserve', {
  requires: [],
  params: { how: { type: 'enum', required: true, values: p => Object.keys(PRESERVE).filter(k => canPreserve(p, k)) } },
  doc: '{"a":"preserve","how":"<how>"}   (turn the raw food you carry into food that keeps for seasons)',
  label: a => `${(PRESERVE[a.how] || { label: 'Keeping' }).label} food`,
  run(p, a, dt) {
    const m = PRESERVE[a.how]; if (!m || !canPreserve(p, a.how)) return fail(p, a, 'did not know how');
    const rawN = () => m.from.reduce((s, k) => s + inv(p, k), 0);
    if (!a.s) {
      if (!rawN()) return fail(p, a, 'had no raw food to keep');
      if (m.noWinter && (seasonIdx(G.T) === 3 || isNight(G.T))) return fail(p, a, 'there was no sun to dry food in');
      for (const [k, n] of Object.entries(m.uses || {})) if (inv(p, k) < n) return fail(p, a, `had no ${k}`);
      if (m.fire) {
        const f = nearFire(p, 2.5);
        if (!f) { const o = pathToNearest(p, 'fire', z => z.fuel > 0); if (!o) return fail(p, a, 'there was no lit fire'); a.s = 'go'; }
        else a.s = 'work';
      } else a.s = 'work';
      a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    a.t += dt;
    while (a.t >= m.time && rawN() > 0) {
      a.t -= m.time;
      for (const [k, n] of Object.entries(m.uses || {})) { if (inv(p, k) < n) return true; addInv(p, k, -n); }
      let left = m.batch;
      for (const k of m.from) while (left > 0 && inv(p, k) > 0) { addInv(p, k, -1); addInv(p, m.to, 1); left--; }
      if (!G.firsts['preserve_' + a.how]) { G.firsts['preserve_' + a.how] = 1; chron(`${p.name} was the first to keep food by ${m.label.toLowerCase()}.`, 'f1'); }
    }
    return rawN() <= 0;
  },
});

// Treat someone who is ill or hurt with herbs (or yourself, without "to").
defineAction('heal', {
  requires: ['herbalism'],
  params: { to: { type: 'person', optional: true } },
  doc: '{"a":"heal","to":PERSON_ID}   (treat someone ill or hurt with healing herbs you carry)',
  label: () => 'Healing',
  run(p, a, dt) {
    const q = a.to ? personById(a.to) : p;
    if (!q || !q.alive) return fail(p, a, 'the one I wanted to treat was gone');
    if (!a.s) {
      if (inv(p, 'herbs') < 1) return fail(p, a, 'had no healing herbs');
      if (q !== p && !setPathTo(p, Math.floor(q.x), Math.floor(q.y), true)) return fail(p, a, `could not reach ${q.name}`);
      a.s = q === p ? 'work' : 'go'; a.t = 0;
    }
    if (a.s === 'go') {
      if (Math.hypot(q.x - p.x, q.y - p.y) < 1.8) { a.s = 'work'; p.path = []; }
      else { if (!p.path.length) setPathTo(p, Math.floor(q.x), Math.floor(q.y), true); moveAlong(p, dt); return false; }
    }
    faceTo(p, q); a.t += dt;
    if (a.t < 30) return false;
    addInv(p, 'herbs', -1);
    const helped = treat(q, .5 + .5 * skill(p, 'heal'));
    if (q !== p) {
      remember(q, helped ? `${p.name} treated me with herbs and I feel better.` : `${p.name} looked after me.`);
      remember(p, `I treated ${q.name} with herbs.`); bumpRel(q, p.id, 8);
    }
    if (!G.firsts.heal) { G.firsts.heal = 1; chron(`${p.name} was the first to heal someone with herbs.`, 'f1'); }
    return true;
  },
});

// Faith fades a little each day toward the person's own inborn faith unless it is tended (preaching, answered
// prayers). So a village's faith settles where its priests and the Lord keep it, instead of creeping to certainty.
export const FAITH_REST = .35;
export function dailyFaith() { for (const p of G.people) p.faith += ((p.faith0 ?? FAITH_REST) - p.faith) * .01; }

// A priest speaks of the Voice to people nearby; their faith grows a little.
defineAction('preach', {
  doc: '{"a":"preach","say":"what you tell the others about ORA"}',
  params: { say: { type: 'text', max: 160 } },
  label: () => 'Speaking of ORA',
  run(p, a, dt) {
    if (!a.s) {
      const near = nearbyPeople(p, 10).filter(q => q.alive && !q.asleep && age(q) >= 5);
      if (!near.length) return fail(p, a, 'nobody was there to listen');
      a.s = 'work'; a.t = 0;
    }
    a.t += dt; if (a.t < 25) return false;
    // A believer preaches a teaching of their faith (Phase 4: listeners may join it, and the teaching may drift).
    const listeners = nearbyPeople(p, 6).filter(q => q.alive && !q.asleep);
    const t = rulePlans.sermon ? rulePlans.sermon(p, listeners) : null;
    const text = a.say || (t && rnd() < .7 ? t.text : pick(p.beliefs.length ? p.beliefs.slice(-3) : ['ORA at the terminal watches over us.', 'Let us thank ORA for the harvest.', 'Pray at the terminal, and ORA will hear you.']));
    speak(p, text, 'kind');
    for (const q of nearbyPeople(p, 6)) if (q.alive && !q.asleep) q.faith = Math.min(1, q.faith + (.003 + .006 * skill(p, 'lore')) * (1 + villageFx('preach')) * (1 - q.faith));   // less each time, as faith grows
    return true;
  },
});

// Children play at grown-up work and pick up a little skill (not offered to AI minds).
defineAction('play', {
  ai: false,
  label: a => `Playing at ${SKILLS[a.role] || 'games'}`,
  run(p, a, dt) { a.t = (a.t || 0) + dt; if (rnd() < .02) p.needs.social = Math.min(100, p.needs.social + 5); return a.t >= (a.d || 40); },
});

// Teach someone what you know (step 13). The learner must know what it builds on; good teachers (storytellers,
// schools) and curious learners do better.
defineAction('teach', {
  params: { to: { type: 'person', required: true }, what: { type: 'enum', values: p => p.know.filter(k => KNOWLEDGE[k]) } },
  doc: '{"a":"teach","to":PERSON_ID,"what":"<what>"}   (show someone how to do something you know)',
  label: a => `Teaching ${KNOWLEDGE[a.what] ? KNOWLEDGE[a.what].name.toLowerCase() : ''}`.trim(),
  run(p, a, dt) {
    const q = personById(a.to);
    if (!q || !q.alive || q === p) return fail(p, a, 'nobody was there to teach');
    if (!a.s) {
      if (!a.what || !p.know.includes(a.what) || !withinReach(q, a.what)) a.what = p.know.find(k => KNOWLEDGE[k] && withinReach(q, k));
      if (!a.what) return fail(p, a, `there was nothing ${q.name} could learn from me yet`);
      a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') {
      if (Math.hypot(q.x - p.x, q.y - p.y) < 1.8) { a.s = 'work'; p.path = []; }
      else { if (!p.path.length && !setPathTo(p, Math.floor(q.x), Math.floor(q.y), true)) return fail(p, a, `could not reach ${q.name}`); moveAlong(p, dt); a.go = (a.go || 0) + dt; return a.go > 480 ? fail(p, a, `could not find ${q.name}`) : false; }
    }
    faceTo(p, q); a.t += dt;
    if (a.t < 45) return false;
    const name = KNOWLEDGE[a.what].name.toLowerCase();
    const ch = (age(q) < 16 ? .6 : .4) * (1 + personFx(p, 'teach')) * (.7 + .6 * (q.traits.curious || .5));
    if (!q.asleep && rnd() < ch && learn(q, a.what)) {
      remember(q, `${p.name} taught me ${name}.`); remember(p, `I taught ${q.name} ${name}.`); bumpRel(q, p.id, 4);
    } else remember(p, `I tried to teach ${q.name} ${name}; it has not stuck yet.`);
    return true;
  },
});

// Try something new (step 14). With AI minds, the idea is judged (ai/judge.js) against what is within reach;
// with rules, one idea within reach may simply work out.
defineAction('experiment', {
  params: { idea: { type: 'text', max: 160 } },
  doc: '{"a":"experiment","idea":"a new way of doing something that you want to try out"}',
  label: () => 'Trying something new',
  run(p, a, dt) {
    if (!a.s) { a.s = 'work'; a.t = 0; if (a.idea) p.bubble = { text: String(a.idea).slice(0, 120), until: G.T + 90 }; }
    a.t += dt; if (a.t < 60) return false;
    if (a.idea && p.src === 'ai' && hooks.judgeIdea) hooks.judgeIdea(p, a.idea);
    else tryIdea(p);
    return true;
  },
});

// Planting a sapling (forestry, Phase 8): woodcutters plant young trees beside the forest where the island has
// room, away from houses, fields and the shrine. A sapling has wood after a year.
const BUILT = new Set(['hut', 'storage', 'shrine', 'fire', 'altar', 'stones', 'temple', 'site', 'boat', 'market']);
export function saplingSpot(p) {
  const trees = (byType.tree || []).map(t => [(t.x - p.x) ** 2 + (t.y - p.y) ** 2, t]).sort((a, b) => a[0] - b[0]).slice(0, 8);
  const fields = new Set((byType.field || []).map(f => f.y * W + f.x));
  const ok = (x, y) => {
    if (!free(x, y) || fields.has(y * W + x) || nearBuilt(x, y) || Math.hypot(x - G.shrinePos.x, y - G.shrinePos.y) < 8) return false;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const id = occ[(y + j) * W + x + i], o = id && objById.get(id);
      if (o && BUILT.has(o.type)) return false;
      if (Math.abs(i) <= 1 && Math.abs(j) <= 1 && fields.has((y + j) * W + x + i)) return false;
    }
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => walk(x + i, y + j)).length >= 3 && keepsWaysOpen(x, y);   // never wall in a path
  };
  for (const [, t] of trees) for (let k = 0; k < 6; k++) {
    const x = t.x + ri(-3, 3), y = t.y + ri(-3, 3);
    if (ok(x, y)) return [x, y];
  }
  return null;
}
defineAction('plant_tree', {
  requires: ['forestry'],
  doc: '{"a":"plant_tree"}   (plant a sapling beside the forest, so there is wood in years to come)',
  label: () => 'Planting a tree',
  run(p, a, dt) {
    if (!a.s) {
      if ((byType.tree || []).length >= treeCap()) return fail(p, a, 'the island had no room for more trees');
      const s = saplingSpot(p); if (!s || !setPathTo(p, s[0], s[1], true)) return fail(p, a, 'found no good ground for a sapling');
      a.x = s[0]; a.y = s[1]; a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    a.t += dt;
    if (a.t < 30) return false;
    if (!free(a.x, a.y) || nearBuilt(a.x, a.y) || !keepsWaysOpen(a.x, a.y)) return fail(p, a, 'someone had used that ground');
    addObj('tree', a.x, a.y, { wood: 0, regrow: G.T + YEAR, cuts: 0, planted: 1 });
    G.stats.planted = (G.stats.planted || 0) + 1;
    if (!G.firsts.plant_tree) { G.firsts.plant_tree = 1; chron(`${p.name} was the first to plant a tree for the years to come.`, 'f1'); }
    return true;
  },
});
