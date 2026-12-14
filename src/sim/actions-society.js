// Actions added in Phase 3 (society): trading, stealing, accusing, telling stories, painting, celebrating.
// Registered with defineAction like the rest; AI minds see those with a `doc`. `societyPlan` is the rule
// brain's side of it (sim/behaviour.js asks it before the usual idle choices).
import { rnd, pick } from '../core/util.js';
import { hourOf, isNight } from '../core/time.js';
import { G, age, personById, remember } from '../state.js';
import { FOOD } from '../data/registry.js';
import { byType, nearFire } from '../world/objects.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { inv, bumpRel, nearbyPeople, foodCount } from './people.js';
import { defineAction, fail, speak, faceTo } from './actions.js';
import { VALUE, barter, barterWish, marketDay, noteMarket } from './trade.js';
import { stealFrom, accuse, normW, bumpRep } from './society.js';
import { bumpClanRel } from './clans.js';
import { tellStory, storiesOf, makeArt, celebrating, festivalToday, gatheringPlace, song } from './culture.js';
import { PROJECTS } from '../data/society.js';
import { rulePlans } from './work.js';
import { strike } from './society.js';
import { heldBy, tempted } from './faith.js';

const ITEM = { type: 'enum', required: true, values: Object.keys(VALUE) };
// Walk up to q. Returns true when close, false while walking, or a fail result.
function approach(p, a, q, dt) {
  if (Math.hypot(q.x - p.x, q.y - p.y) < 1.8) { p.path = []; return true; }
  a.rp = (a.rp || 0) + dt;
  if (!p.path.length || a.rp > 30) { a.rp = 0; if (!setPathTo(p, Math.floor(q.x), Math.floor(q.y), true)) return fail(p, a, `could not reach ${q.name}`) && 'fail'; }
  moveAlong(p, dt); a.go = (a.go || 0) + dt;
  return a.go > 480 ? (fail(p, a, `could not find ${q.name}`) && 'fail') : false;
}

defineAction('barter', {
  params: { to: { type: 'person', required: true }, give: ITEM, n: { type: 'int', min: 1, max: 8, default: 1 }, want: ITEM, m: { type: 'int', min: 1, max: 8, default: 1 }, say: { type: 'text', max: 120 } },
  doc: '{"a":"barter","to":ID,"give":"<give>","n":1-8,"want":"<want>","m":1-8}   (offer some of what you carry for something they have; they may refuse)',
  label: a => `Trading ${a.give || ''} for ${a.want || ''}`.trim(),
  run(p, a, dt) {
    const q = personById(a.to); if (!q || !q.alive || q === p) return fail(p, a, 'nobody was there to trade with');
    const r = approach(p, a, q, dt); if (r === 'fail') return true; if (!r) return false;
    faceTo(p, q); a.t = (a.t || 0) + dt; if (a.t < 20) return false;
    if (a.say) speak(p, a.say, 'friendly', q.id);
    const out = barter(p, q, a.give, a.n || 1, a.want, a.m || 1);
    if (out !== 'done') return fail(p, a, out);
    return true;
  },
});

defineAction('steal', {
  params: { to: { type: 'person', required: true }, item: ITEM, n: { type: 'int', min: 1, max: 4, default: 1 } },
  doc: '{"a":"steal","to":ID,"item":"<item>","n":1-4}   (take something from someone without asking: if you are seen, the village will judge you)',
  label: () => 'Sneaking',
  run(p, a, dt) {
    const q = personById(a.to); if (!q || !q.alive || q === p) return fail(p, a, 'they were not there');
    if (!inv(q, a.item)) return fail(p, a, `${q.name} had no ${a.item}`);
    const r = approach(p, a, q, dt); if (r === 'fail') return true; if (!r) return false;
    const out = stealFrom(p, q, a.item, a.n || 1);
    if (!out) return fail(p, a, `${q.name} had nothing to take`);
    return true;
  },
});

defineAction('accuse', {
  params: { to: { type: 'person', required: true }, about: { type: 'text', max: 120 } },
  doc: '{"a":"accuse","to":ID,"about":"what they did"}   (bring a complaint against someone before the leaders; a false one costs you trust)',
  label: () => 'Making a complaint',
  run(p, a, dt) {
    const q = personById(a.to); if (!q || !q.alive || q === p) return fail(p, a, 'they were not there');
    a.t = (a.t || 0) + dt; if (a.t < 15) return false;
    accuse(p, q, a.about);
    p.bubble = { text: `${q.name} wronged me!`, until: G.T + 60 };
    return true;
  },
});

defineAction('tell', {
  requires: ['language'],
  params: {},
  doc: '{"a":"tell"}   (tell one of the stories you know to the people around you)',
  label: () => 'Telling a story',
  run(p, a, dt) {
    a.t = (a.t || 0) + dt; if (a.t < 30) return false;
    const ls = nearbyPeople(p, 5).filter(q => !q.asleep && age(q) >= 3);
    if (!ls.length) return fail(p, a, 'nobody was there to listen');
    if (!tellStory(p, ls)) return fail(p, a, 'I knew no story to tell');
    bumpRep(p, .3);
    return true;
  },
});

defineAction('paint', {
  requires: ['art'],
  params: {},
  doc: '{"a":"paint"}   (paint a picture on a rock with ash and ochre)',
  label: () => 'Painting',
  run(p, a, dt) {
    if (!a.s) { a.s = 'go'; const r = (byType.rock || []).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0]; if (r && !setPathTo(p, r.x, r.y, true)) return fail(p, a, 'could not reach a rock'); }
    if (a.s === 'go') { if (p.path.length && !moveAlong(p, dt)) return false; a.s = 'work'; a.t = 0; }
    a.t += dt; if (a.t < 90) return false;
    const art = makeArt(p);
    remember(p, `I painted ${art.text}.`); p.mood = Math.min(100, p.mood + 12); bumpRep(p, 1);
    for (const q of nearbyPeople(p, 6)) { q.mood = Math.min(100, q.mood + 4); if (age(q) >= 6) remember(q, `${p.name} painted ${art.text}.`); }
    return true;
  },
});

defineAction('celebrate', {
  params: {},
  doc: '{"a":"celebrate"}   (join the festival or feast at the gathering place: eat, sing, dance)',
  label: () => 'Celebrating',
  run(p, a, dt) {
    if (!festivalToday()) return fail(p, a, 'there was no feast today');
    if (!a.s) { const g = gatheringPlace(); a.s = 'go'; if (!setPathTo(p, g.x + Math.round((rnd() - .5) * 6), g.y + Math.round(rnd() * 3), true)) a.s = 'work'; }
    if (a.s === 'go') { if (p.path.length && !moveAlong(p, dt)) return false; a.s = 'work'; a.t = 0; }
    a.t = (a.t || 0) + dt;
    p.needs.social = Math.min(100, p.needs.social + dt * .4); p.mood = Math.min(100, p.mood + dt * .08);
    if ((a.t % 30) < dt) {
      for (const q of nearbyPeople(p, 4)) { bumpRel(p, q.id, 1); if (q.clan && p.clan && q.clan !== p.clan && rnd() < .2) bumpClanRel(p.clan, q.clan, 1); }
      if (p.needs.food < 80) { const st = (byType.storage || []).find(s => FOOD.some(k => (s.inv[k] || 0) > 0)); if (st) { const k = FOOD.find(k => (st.inv[k] || 0) > 0); st.inv[k]--; p.needs.food = Math.min(100, p.needs.food + 30); } }
      if (p.know.includes('music') && rnd() < .4) p.bubble = { text: song(p), until: G.T + 40 };
    }
    return a.t >= 120 || !celebrating();
  },
});

// ---- the rule brain's choices ----
// Called by sim/behaviour.js for adults (and older children for some) before the idle choices. Returns a plan or null.
export function societyPlan(p) {
  const a = age(p), T = G.T, proj = G.society && G.society.project && PROJECTS[G.society.project.k];
  if (celebrating() && a >= 5 && (p.cur || {}).a !== 'celebrate' && rnd() < .7) return [{ a: 'celebrate' }];
  if (a < 14) return null;
  // Theft: someone hungry with nothing to eat, cold-hearted or desperate, takes food from someone who has it.
  if (p.needs.food < 30 && !foodCount(p) && !(byType.storage || []).some(s => FOOD.some(k => (s.inv[k] || 0) > 0))) {
    const v = nearbyPeople(p, 10).find(q => foodCount(q) > 2);
    const ch = .35 * (1.2 - (p.traits.kind || .5)) * (1 - .8 * normW('steal')) * (1 - .5 * heldBy(p, 'steal')) * (1 - .3 * p.faith) * (p.needs.food < 15 ? 1.6 : 1) * (tempted(p, 'greed') ? 3 : 1);
    if (v && rnd() < ch) return [{ a: 'steal', to: v.id, item: FOOD.find(k => inv(v, k) > 0), n: 2 }, { a: 'eat' }];
  }
  // Envy: the cold-hearted sometimes take tools they lack.
  if (((p.traits.kind || .5) < .25 || tempted(p, 'greed') || tempted(p, 'envy')) && rnd() < .004 * (1 - normW('steal')) * (1 - .5 * heldBy(p, 'steal')) * (tempted(p, 'greed') ? 3 : 1)) {
    const v = nearbyPeople(p, 8).find(q => inv(q, 'spear') > 1 || inv(q, 'jar') > 1);
    if (v) return [{ a: 'steal', to: v.id, item: inv(v, 'spear') > 1 ? 'spear' : 'jar', n: 1 }];
  }
  // Trade what you have to spare for what you need; more on market days and when the leaders ask for crafts.
  noteMarket();
  const tradeCh = .25 * (marketDay() ? 3 : 1) * (proj && proj.barter ? proj.barter : 1);
  if (rnd() < tradeCh) { const w = barterWish(p); if (w) return [{ a: 'barter', ...w }]; }
  // Stories by the fire in the evening; paintings now and then.
  const h = hourOf(T);
  if (h >= 18 && h < 22 && p.know.includes('language') && storiesOf(p).length && nearFire(p, 6) && nearbyPeople(p, 5).length >= 2 && rnd() < .08) return [{ a: 'tell' }];
  if (!isNight(T) && p.know.includes('art') && rnd() < .00005 * (.5 + (p.traits.curious || .5))) return [{ a: 'paint' }];
  return null;
}

rulePlans.society = societyPlan;
rulePlans.strike = strike;
