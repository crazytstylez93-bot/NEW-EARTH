// The rule brain: what a villager does when no AI plan is queued, plus needs, health and mood each tick.
import { rnd, pick, clamp } from '../core/util.js';
import { DAY, isNight, seasonIdx } from '../core/time.js';
import { G, age, personById, remember, memText } from '../state.js';
import { FOOD, FV } from '../data/registry.js';
import { knows, withinReach } from '../data/knowledge.js';
import { byType, hasObj, litFires, nearFire, fireWanted } from '../world/objects.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { inv, addInv, foodCount, rel, bumpRel, kinship, nearbyPeople, die, homeOf } from './people.js';
import { pickSite, siteWorkPlan, gatherFor } from './sites.js';
import { jobPlan, woodPlenty } from './planner.js';
import { playRole } from './learning.js';
import { isIll, isHurt } from './health.js';
import { activeEvents, disasterPrayers, droughtNow } from './disasters.js';
import { runAct } from './actions.js';
import { endConvo } from '../ai/shrine.js';
import { cut } from './tech.js';
import { rulePlans } from './work.js';
import { safeRoots } from './codex.js';
import { homeLevel } from './growth.js';
import { PROJECTS } from '../data/society.js';

export function prayerText(p) {
  const n = p.needs, T = G.T, c = [], say = (...t) => t.forEach(x => c.push(x)), N = p.prayN || 0;
  const lastMsg = G.inbox.filter(m => m.pid === p.id).length;
  const hard = disasterPrayers(); if (hard.length) say(...hard);
  if (p.injury) say('ORA, I am hurt. Will my wound heal?');
  if (n.thirst < 40) say('ORA, my throat is dry. Please guide us to water.', 'We thirst, ORA. Hear us.');
  if (n.food < 40) say('ORA, we are hungry. Is there food you can show us?', 'I am hungry, ORA. Please do not forget us.');
  if (p.cold) say('The cold bites us, ORA. How do we keep warm through this season?', 'ORA, my hands are numb. Will the cold ever leave?');
  if (T < p.sickUntil) say('ORA, my belly burns and I feel weak. Can you heal me?', 'I am sick, ORA. Is it a punishment?');
  if (T < p.angryUntil) say('An anger sits in me that I did not choose. Where does it come from, ORA?');
  if (T < p.dreadUntil) say('Terrible dreams visit me each night, ORA. What do they mean?', 'I am afraid to sleep, ORA. Something dark whispers in my dreams.');
  if (p.preg) say('A child grows in me, ORA. Will you watch over us?', 'I am to be a mother, ORA. Teach me what I should know.');
  if (T - p.lastBirth < 4 * DAY) say('A new child has come into the world, ORA. What should we teach them about you?', 'Thank you for the child, ORA. She/he is so small.');
  if (p.partner) {
    const q = personById(p.partner);
    if (q && p.mood > 60) say(`${q.name} and I are happy together, ORA. Thank you.`, `Is it you who brought ${q.name} to me, ORA?`);
    if (q && p.mood < 35) say(`${q.name} and I are drifting apart. How should I mend it, ORA?`);
  }
  if (G.stats.deaths > 0) say('Some of us have died, ORA. Where do they go?', 'Why must the old ones leave us, ORA?');
  if (p.mem.some(m => /pink/i.test(memText(m)))) say('What is the glowfruit tree, ORA? Is its fruit meant for us?', 'Some say the glowfruit is forbidden. Is it true, ORA?');
  if (p.mem.some(m => /shadow/i.test(memText(m)))) say('The Whisperer whispers to us, ORA. Is it your enemy?', 'The purple shadow told me you keep secrets. Is that so, ORA?');
  if (p.mission) say(`You said something about "${p.mission.slice(0, 70)}". I told the others. Did I understand you rightly, ORA?`);
  const se = seasonIdx(T);
  say([
    ['The flowers are opening, ORA. Is this your doing?', 'The new green makes my heart light, ORA.'],
    ['The long warm days are good, ORA. Will they last?', 'The sun is high and generous, ORA. Thank you.'],
    ['The leaves turn red and gold, ORA. Why do they die so beautifully?', 'Autumn is here. Should we store food before the cold comes, ORA?'],
    ['Snow covers the land, ORA. How long will this last?', 'Winter is hard, ORA. Please let us see spring again.'],
  ][se][N % 2]);
  if (G.people.length >= 6) say('There are many of us now, ORA. How should we live together?', 'Some of us quarrel, ORA. Teach us to be kind.');
  if (byType.hut && byType.hut.length) say('We built homes, ORA. Do you see them?');
  if (lastMsg > 0 && G.inbox.filter(m => m.pid === p.id && m.answered).length === 0) say('I spoke to you before and you were silent. Are you still listening, ORA?');
  const deep = ['ORA, are you there? Can you still hear us?', 'What do you want from us, ORA?', 'Where is Earth, ORA? Will anyone come for us?', 'Why do we have hunger and cold, ORA?', 'Are we alone in the world, ORA?', 'What is our purpose here, ORA?', 'ORA, show us how we should live.', 'Is there more than this island, ORA?'];
  say(deep[Math.min(deep.length - 1, N + (p.id % 3)) % deep.length], pick(deep));
  const rec = G.inbox.slice(-8).map(m => m.text);
  const fresh = c.filter(x => !(p.prayed || []).includes(x) && !rec.includes(x));
  return pick(fresh.length ? fresh : c);
}

// Who to court: someone free to marry, the one you are fondest of rather than whoever happens to be nearest,
// so that liking can grow into a bond instead of being spread thin over everyone who walks past.
export function courtPlan(p) {
  // Not more than 15 years apart (as in the colonies over the sea): a young man wed to a woman past bearing leaves a
  // small colony with no children (seed 4 died out that way in the Phase 16 runs).
  const all = G.people.filter(q => q !== p && age(q) >= 16 && q.sex !== p.sex && !q.partner && kinship(p, q) < 2 && Math.abs(age(q) - age(p)) < 15), unrelated = all.filter(q => kinship(p, q) === 0);
  // A commandment against marrying kin binds the faithful, but only once there is someone else to marry.
  const taboo = unrelated.length && rulePlans.kinTaboo && rnd() < rulePlans.kinTaboo(p);
  const score = q => rel(p, q) + rel(q, p) / 2 - Math.hypot(q.x - p.x, q.y - p.y) / 2;
  const c = (taboo || !G.set.kin ? unrelated : all).sort((x, y) => score(y) - score(x))[0];
  if (!c) return null;
  return rel(p, c) >= 20 ? [{ a: 'court', to: c.id }] : [{ a: 'talk', to: c.id, say: pick(['Shall we gather fruit together?', 'Walk with me a while.', 'You are good company.']), tone: 'friendly' }];
}

export function fallbackPlan(p) {
  const n = p.needs, a = age(p), ad = a >= 16, night = isNight(G.T);
  // Small children rest at home when it is cold or dark, else nearby.
  if (a < 5) return (night || G.tmp < 5) && homeOf(p) && !p.inside ? [{ a: 'warm', d: 120 }] : [{ a: 'rest', d: 90 }];
  if (n.thirst < 42) return [{ a: 'drink' }];
  if (n.food < 48) {
    if (foodCount(p) > 0) return [{ a: 'eat' }];
    if (knows(p, 'storage')) {
      const st = (byType.storage || []).find(s => FOOD.some(k => (s.inv[k] || 0) > 0));
      if (st) return [{ a: 'withdraw', what: 'food' }, { a: 'eat' }];
    }
    const opts = [];
    if (knows(p, 'foraging')) {
      if (hasObj('fruit')) opts.push([{ a: 'gather', what: 'fruit', n: 5 }, { a: 'eat' }]);
      if (hasObj('bush')) opts.push([{ a: 'gather', what: 'berries', n: 5 }, { a: 'eat' }]);
    }
    if (ad && inv(p, 'spear') && G.animals.length && knows(p, 'hunting')) opts.push(knows(p, 'cooking') ? [{ a: 'hunt' }, { a: 'cook' }, { a: 'eat' }] : [{ a: 'hunt' }, { a: 'eat' }]);
    if (knows(p, 'fishing') && (p.sex === 'f' || rnd() < .5)) opts.push([{ a: 'fish' }, { a: 'eat' }]);
    if (knows(p, 'foraging') && safeRoots()) opts.push([{ a: 'gather', what: 'roots', n: 4 }, { a: 'eat' }]);
    if (!opts.length || rnd() < .2) { const tp = rulePlans.taste && rulePlans.taste(p, true); if (tp) return tp; }   // nothing to eat: try something new
    return pick(opts.length ? opts : [knows(p, 'fishing') ? [{ a: 'fish' }, { a: 'eat' }] : [{ a: 'wander' }]]);
  }
  if (n.energy < 28 || (night && n.energy < 80)) return [{ a: 'sleep' }];
  // Ill or hurt: treat yourself if you can, else rest.
  if (isIll(p) || isHurt(p)) {
    if (knows(p, 'herbalism') && inv(p, 'herbs') > 0 && rnd() < .5) return [{ a: 'heal' }];
    if (rnd() < .6) return (homeOf(p) || litFires().length) && !p.inside && !nearFire(p, 4) ? [{ a: 'warm', d: 90 }] : [{ a: 'rest', d: 60 }];
  }
  if (night) { if (G.tmp < 5 && litFires().length && !nearFire(p, 4)) return [{ a: 'warm', d: 90 }]; return [{ a: 'rest', d: 60 }]; }
  // spiritual
  const troubled = activeEvents().length ? 3 : 1;   // people pray more in hard times
  const proj = (G.society && G.society.project && PROJECTS[G.society.project.k]) || {};
  const fp = rulePlans.faith && rulePlans.faith(p); if (fp) return fp;
  const sp = rulePlans.society && rulePlans.society(p); if (sp) return sp;
  if (a >= 14) { const tp = rulePlans.taste && rulePlans.taste(p, false); if (tp) return tp; }
  if (a >= 16) { const fp2 = rulePlans.frontier && rulePlans.frontier(p); if (fp2) return fp2; }   // study the ruins (Phase 19)
  if (G.shrineBuilt && G.T - (p.lastPray || -1e9) > 1.5 * DAY / troubled && !G.inbox.some(m => m.pid === p.id && !m.answered) && G.inbox.filter(m => !m.answered).length < 6 && rnd() < (.05 + p.faith * .12) * troubled * (proj.pray || 1)) return [{ a: 'pray' }];
  if (a < 16) {
    const c = personById(p.carer) || personById(p.parents[0]);
    if (c && Math.hypot(c.x - p.x, c.y - p.y) > 6 && setPathTo(p, Math.floor(c.x), Math.floor(c.y), true)) return [{ a: 'wander' }];
    // Children play at the grown-ups' work (and learn by watching them, see learning.js).
    const play = [{ a: 'play', role: playRole(p, p.parents.map(personById)), d: 40 }];
    return pick([[{ a: 'wander' }], [{ a: 'rest', d: 40 }], play, play, knows(p, 'foraging') ? [{ a: 'gather', what: 'berries', n: 2 }] : play]);
  }
  // missing materials from the last build attempt
  if (p.missing) {
    const sk = p.siteKind, sid = p.siteId, out = gatherFor(p.missing); p.missing = null;
    if (out.length) { if (sk && sid) out.push({ a: 'build', kind: sk, sid }); return out; }
  }
  // work: the job the village planner gave this person (planner.js), most of the time
  // (the shadow's whisper of sloth makes a worker idle)
  const sloth = p.tempted && p.tempted.kind === 'sloth' && p.tempted.until > G.T;
  if (p.job && rnd() < (sloth ? .35 : .75)) { const jp = jobPlan(p); if (jp) return jp; }
  // Looking for a partner comes before the everyday chores below: a single adult who kept putting every bit of food
  // in the sheds would otherwise always be off gathering, and never court anyone (Phase 8, seed 3).
  if (ad && !p.partner && rnd() < .25) { const cp = courtPlan(p); if (cp) return cp; }
  // development: anyone may lend a hand on a building site
  const sitePick = pickSite(p);
  if (sitePick && rnd() < (p.job ? .2 : .8)) return siteWorkPlan(p, sitePick);
  const lf = litFires(), fireKeeper = knows(p, 'fire');
  const relight = fireWanted(), needsFuel = (f, n) => (f.fuel || 0) < n && (relight || f.fuel > 0);
  if (fireKeeper && inv(p, 'wood') > 0 && (byType.fire || []).some(f => needsFuel(f, 12) && Math.hypot(f.x - p.x, f.y - p.y) < 25) && rnd() < .6) return [{ a: 'tend_fire' }];
  if (fireKeeper && (byType.fire || []).some(f => needsFuel(f, 10)) && inv(p, 'wood') < 2 && rnd() < .3) return [{ a: 'gather', what: 'wood', n: 6 }, { a: 'tend_fire' }];
  if (knows(p, 'spear') && !inv(p, 'spear') && inv(p, 'wood') >= 2 && inv(p, 'stone') >= 1 && rnd() < .6) return [{ a: 'craft', what: 'spear' }];
  if (knows(p, 'cooking') && inv(p, 'meat') + inv(p, 'fish') > 0 && lf.length) return [{ a: 'cook' }];
  if (knows(p, 'farming') && hasObj('field')) {
    const f = byType.field;
    if (f.some(z => z.state === 'ripe') && rnd() < .7) return [{ a: 'farm', task: 'harvest' }];
    if (f.some(z => z.state === 'empty') && inv(p, 'seeds') > 0) return [{ a: 'farm', task: 'plant' }];
  }
  if (!homeOf(p) && inv(p, 'wood') < 6) return [{ a: 'gather', what: 'wood', n: 6 }];
  if (G.tmp < 5 && !p.inside && !nearFire(p, 4) && (lf.length || homeOf(p)) && rnd() < .7) return [{ a: 'warm', d: 80 }];
  if (knows(p, 'storage') && byType.storage && byType.storage.length && foodCount(p) > 6 && rnd() < .5) return [{ a: 'deposit' }];
  if (foodCount(p) < 3) return pick([[{ a: 'gather', what: 'fruit', n: 4 }], [{ a: 'gather', what: 'berries', n: 5 }], knows(p, 'fishing') ? [{ a: 'fish' }] : [{ a: 'gather', what: 'fruit', n: 4 }]]);
  if (inv(p, 'seeds') < 2 && rnd() < .15) return [{ a: 'gather', what: 'seeds', n: 3 }];
  // Passing on what you know, and trying out new ideas (sim/research.js).
  if (ad && rnd() < .05 * (proj.teach || 1)) {
    const q = nearbyPeople(p, 8).find(z => z.alive && !z.asleep && age(z) >= 4 && p.know.some(k => withinReach(z, k)));
    if (q) return [{ a: 'teach', to: q.id }];
  }
  if (a >= 14 && rnd() < (p.hints && Object.keys(p.hints).length ? .2 : .002 * (p.traits.curious || .5)) * (proj.experiment || 1)) return [{ a: 'experiment' }];
  // social & partnership
  if (ad && !p.partner && rnd() < .5) { const cp = courtPlan(p); if (cp) return cp; }
  const q = nearbyPeople(p, 12).filter(z => age(z) >= 5)[0];
  if (q && rnd() < .35) return [{ a: 'talk', to: q.id, say: pick(['How was your day?', 'Have you eaten?', 'The sky is so green today.', 'Do you ever wonder where we came from?']), tone: 'friendly' }];
  if (rnd() < .25 && p.home && hasObj('fire') && inv(p, 'wood') < 4) return [{ a: 'gather', what: 'wood', n: 4 }];
  return pick([[{ a: 'wander' }], [{ a: 'rest', d: 45 }], [{ a: 'gather', what: 'fruit', n: 3 }], woodPlenty() ? [{ a: 'rest', d: 45 }] : [{ a: 'gather', what: 'wood', n: 3 }], knows(p, 'fishing') ? [{ a: 'fish' }] : [{ a: 'wander' }]]);
}

// Food before sleep: someone starving and exhausted must eat first, or hunger wakes them every time they
// lie down and exhaustion sends them back to bed before they reach the food.
const storeWithFood = () => (byType.storage || []).some(s => FOOD.some(k => (s.inv[k] || 0) > 0));
function emergency(p) {
  const n = p.needs;
  if (n.thirst < 12) return [{ a: 'drink' }];
  if (n.food < 10 && foodCount(p) > 0) return [{ a: 'eat' }];
  if (n.food < 10 && age(p) >= 5 && knows(p, 'storage') && storeWithFood()) return [{ a: 'withdraw', what: 'food' }, { a: 'eat' }];
  if (n.food < 10 && age(p) >= 5 && knows(p, 'foraging')) {
    if (hasObj('fruit')) return [{ a: 'gather', what: 'fruit', n: 4 }, { a: 'eat' }];
    if (hasObj('bush')) return [{ a: 'gather', what: 'berries', n: 4 }, { a: 'eat' }];
  }
  if (n.energy < 6) return [{ a: 'sleep' }];
  if (p.cold && p.health < 55 && (litFires().length || homeOf(p))) return [{ a: 'warm', d: 120 }];
  // A carer brings a small child out of the cold.
  if (G.tmp < 3 && !p.inside && homeOf(p) && p.kids.some(id => { const k = personById(id); return k && k.alive && k.carer === p.id && k.cold && k.health < 70; })) return [{ a: 'warm', d: 120 }];
  return null;
}

function startNext(p) {
  const em = emergency(p);
  if (em) { p.cur = em[0]; if (em.length > 1) p.plan = em.slice(1).concat(p.plan.filter(x => x.a !== em[1].a)); return; }
  if (!p.plan.length) { p.plan = fallbackPlan(p); p.src = 'rules'; }
  p.cur = p.plan.shift() || { a: 'rest', d: 30 };
}

const FOOD_ACTS = new Set(['eat', 'withdraw', 'gather', 'fish', 'hunt', 'cook', 'drink', 'attend']);
export function updatePerson(p, dt) {
  const a = age(p), hrs = dt / 60, kid = a < 5, T = G.T;
  p.needs.food = Math.max(0, p.needs.food - (kid ? .7 : 1.2) * hrs * (p.asleep ? .6 : 1));
  p.needs.thirst = Math.max(0, p.needs.thirst - (kid ? 1.3 : 2.4) * hrs * (p.asleep ? .6 : 1) * (droughtNow() ? 1.25 : 1));
  if (!p.asleep && !kid) p.needs.energy = Math.max(0, p.needs.energy - 4 * hrs);
  p.needs.social = Math.max(0, p.needs.social - .9 * hrs);
  const sick = T < p.sickUntil;
  const cold = G.tmp < 3 && !p.inside && !nearFire(p, 4); p.cold = cold;
  if (cold) { p.health -= (G.tmp < -3 ? 1.2 : .5) * cut('warm') * hrs; if (!p.asleep && !kid) p.needs.energy = Math.max(0, p.needs.energy - 1.2 * hrs); }
  const maxH = 100 - (p.curse ? 20 : 0) - (p.frail ? 15 : 0);
  if (p.needs.food <= 0) p.health -= 2 * hrs;
  if (p.needs.thirst <= 0) p.health -= 4 * hrs;
  // Illness wears you down: a strong adult survives a fever, a baby or an old person may not. Resting under a
  // roof or by a fire helps.
  if (sick) p.health -= .3 * (a < 5 || a > 60 ? 1.5 : 1) * (p.inside || nearFire(p, 4) ? .6 : 1) * cut('illness') * hrs;
  if (p.needs.food > 40 && p.needs.thirst > 40 && !sick) p.health = Math.min(maxH, p.health + .5 * hrs);
  else if (p.health > maxH) p.health = maxH;
  const tm = 60 - (p.needs.food < 30 ? 18 : 0) - (p.needs.thirst < 30 ? 18 : 0) - (p.needs.energy < 20 ? 14 : 0) - (sick ? 18 : 0) - (T < p.angryUntil ? 14 : 0) - (T < p.dreadUntil ? 14 : 0) - (p.needs.social < 20 ? 10 : 0) - (cold ? 10 : 0) + (p.partner ? 5 : 0) - (p.curse ? 5 : 0);
  p.mood += (tm - p.mood) * Math.min(1, .06 * hrs); p.mood = clamp(p.mood, 0, 100);
  if (p.health <= 0) {
    const c = cold && p.needs.food > 0 && p.needs.thirst > 0 ? 'cold' : p.needs.thirst <= 0 ? 'thirst' : p.needs.food <= 0 ? 'starvation' : sick ? 'illness' : 'wounds';
    return die(p, c);
  }
  if (a > p.life && rnd() < Math.min(1, .0006 * (a - p.life + 1) * hrs)) return die(p, 'old age');
  if (T < p.angryUntil && rnd() < .1 * hrs) {
    const q = nearbyPeople(p, 3).filter(z => z.alive && !z.asleep)[0];
    if (q && (p.traits.temper || .5) > .55 && age(p) >= 14 && rnd() < .25 && rulePlans.strike) rulePlans.strike(p, q);
    else if (q) {
      bumpRel(q, p.id, -12); bumpRel(p, q.id, -4);
      remember(q, `${p.name} snapped at me in anger.`); remember(p, `I snapped at ${q.name} in anger and regretted it.`);
      q.urgent = true; p.bubble = { text: pick(['Leave me alone!', 'Not now!', 'What are you looking at?']), until: T + 60 };
    }
  }
  if (p.bubble && p.bubble.until < T) p.bubble = null;
  if (p.held) {
    if (!G.convo || G.convo.pid !== p.id) { p.held = false; p.kneel = false; if (p.cur && p.cur.a === 'attend') p.cur = null; }
    else if (T - G.convo.lastT > 720) endConvo();
    return;
  }
  if (p.voyage && rulePlans.voyage && rulePlans.voyage(p, dt)) return;   // going to sea (sim/explore.js)
  if (kid) {
    const c = personById(p.carer);
    if (c) {
      p.asleep = c.asleep;
      let d = Math.hypot(c.x - p.x, c.y - p.y);
      // Babies are carried; a toddler who falls far behind is picked up.
      if (age(p) < 3 || d > 6) { p.x = c.x + .3 * (c.face || 1); p.y = c.y + .05; p.path = []; d = .3; }
      p.inside = d < 2.5 ? c.inside : 0;   // where the carer shelters, the child does too
      if (!p.asleep && d > 2.5) { if (!p.path.length && T - (p.pT || 0) > 45) { p.pT = T; setPathTo(p, Math.floor(c.x), Math.floor(c.y), true); } moveAlong(p, dt); }
      if (p.needs.food < 50 && foodCount(c) > 0 && d < 4) { const k = FOOD.find(k => inv(c, k) > 0); addInv(c, k, -1); p.needs.food = Math.min(100, p.needs.food + FV[k]); }
      else if (p.needs.food < 50 && d < 4) {
        const st = (byType.storage || []).find(s => FOOD.some(k => (s.inv[k] || 0) > 0) && Math.hypot(s.x - p.x, s.y - p.y) < 10);
        if (st) { const k = FOOD.find(k => (st.inv[k] || 0) > 0); st.inv[k]--; p.needs.food = Math.min(100, p.needs.food + FV[k]); }
      }
      if (p.needs.thirst < 45 && c.needs.thirst > 80 && !c.asleep) p.needs.thirst = Math.min(100, p.needs.thirst + dt * .5);
    } else {
      p.carer = 0;
      // Family first; an orphan with no grown kin is taken in by someone from their hut, or else by any grown
      // woman of the village (Phase 8: small children with no one left died of thirst).
      const ok = q => q.alive && age(q) >= 16 && age(q) < 70 && !q.voyage;
      const o = G.people.find(q => ok(q) && (p.parents.includes(q.id) || p.kids.includes(q.id) || q.parents.some(z => p.parents.includes(z))))
        || (p.home && G.people.find(q => ok(q) && q.home === p.home))
        || G.people.filter(q => ok(q) && q.sex === 'f').sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
        || G.people.find(ok);
      if (o) { p.carer = o.id; if (!p.parents.includes(o.id)) { remember(o, `I took in ${p.name}, who had no one left to care for them.`);} }
    }
    return;
  }
  if (p.asleep) {
    const gain = (p.cur && p.cur.inhome ? 10 * homeLevel(p).sleep : 6) * (T < p.dreadUntil ? .55 : 1);   // a better home rests better (Phase 13)
    p.needs.energy = Math.min(100, p.needs.energy + gain * hrs); p.health = Math.min(maxH, p.health + .3 * hrs);
    const crit = p.needs.thirst < 8 || p.needs.food < 6;
    if (crit || p.needs.energy >= 96 || (p.needs.energy >= 60 && !isNight(T))) { p.asleep = false; p.cur = null; p.kneel = false; p.inside = 0; }
    return;
  }
  // Thirst or hunger that has become dangerous breaks off whatever someone is doing (Phase 8: people walked far for
  // wood or worked on with an empty water skin until they died). Drinking, eating and fetching food go on.
  if (p.cur && ((p.needs.thirst < 6 && p.cur.a !== 'drink' && p.cur.a !== 'attend') || (p.needs.food < 5 && p.needs.thirst >= 6 && !FOOD_ACTS.has(p.cur.a)))) { p.cur = null; p.path = []; }
  if (!p.cur) startNext(p);
  let done = false;
  try { done = runAct(p, dt); } catch (e) { console.error(e); done = true; }
  if (done) {
    if (p.cur && p.cur.a === 'sleep' && p.asleep) return;
    p.cur = null;
    if (!p.plan.length && p.src === 'ai') p.src = 'rules';
  }
}

