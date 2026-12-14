// Actions added in Phase 1: keeping food (step 7), healing (step 9), the priest's preaching (step 8) and
// children's play (step 12). Registered with defineAction like the rest; AI minds see those with a `doc`.
import { rnd, pick } from '../core/util.js';
import { isNight, seasonIdx } from '../core/time.js';
import { G, age, personById, remember, chron } from '../state.js';
import { PRESERVE } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { nearFire } from '../world/objects.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { inv, addInv, bumpRel, nearbyPeople, pathToNearest } from './people.js';
import { defineAction, fail, speak, faceTo } from './actions.js';
import { skill, SKILLS } from './skills.js';
import { treat } from './health.js';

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
  doc: '{"a":"preach","say":"what you tell the others about the Voice"}',
  params: { say: { type: 'text', max: 160 } },
  label: () => 'Speaking of the Voice',
  run(p, a, dt) {
    if (!a.s) {
      const near = nearbyPeople(p, 10).filter(q => q.alive && !q.asleep && age(q) >= 5);
      if (!near.length) return fail(p, a, 'nobody was there to listen');
      a.s = 'work'; a.t = 0;
    }
    a.t += dt; if (a.t < 25) return false;
    const text = a.say || pick(p.beliefs.length ? p.beliefs.slice(-3) : ['The Voice at the shrine watches over us.', 'Let us thank the Voice for the harvest.', 'Pray at the shrine, and the Voice will hear you.']);
    speak(p, text, 'kind');
    for (const q of nearbyPeople(p, 6)) if (q.alive && !q.asleep) q.faith = Math.min(1, q.faith + (.003 + .006 * skill(p, 'lore')) * (1 - q.faith));   // less each time, as faith grows
    return true;
  },
});

// Children play at grown-up work and pick up a little skill (not offered to AI minds).
defineAction('play', {
  ai: false,
  label: a => `Playing at ${SKILLS[a.role] || 'games'}`,
  run(p, a, dt) { a.t = (a.t || 0) + dt; if (rnd() < .02) p.needs.social = Math.min(100, p.needs.social + 5); return a.t >= (a.d || 40); },
});
