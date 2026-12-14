// Practice (ROADMAP Phase 4, step 27): private prayer, offerings, mourning at the grave, pilgrimage to a holy
// site, the naming blessing of a newborn; and what commandments and the shadow's temptations make people do.
// `faithPlan` is the rule brain's side of it (sim/behaviour.js asks it before the usual choices).
import { rnd, pick } from '../core/util.js';
import { DAY, hourOf, doyOf, seasonIdx, isNight, yearOf } from '../core/time.js';
import { G, age, personById, remember, chron } from '../state.js';
import { FOOD } from '../data/registry.js';
import { byType } from '../world/objects.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { inv, addInv, foodCount, nearbyPeople, kinship } from './people.js';
import { defineAction, fail, speak, faceTo } from './actions.js';
import { afterWork, rulePlans } from './work.js';
import { on } from './life.js';
import { the, religionOf, holySite, heldBy, typedPrayer, sermon, tempted, noteAsk } from './faith.js';
import { openCase, witnesses, bumpRep } from './society.js';
import { createSite } from './sites.js';
import { villageKnows } from './tech.js';

const ADULT = 16;
const toward = (p, a, x, y, dt) => {
  if (!a.s) { a.s = 'go'; if (!setPathTo(p, Math.round(x), Math.round(y), true)) return 'fail'; }
  if (a.s === 'go') { if (p.path.length && !moveAlong(p, dt)) return false; a.s = 'work'; a.t = 0; }
  return true;
};

defineAction('worship', {
  params: { say: { type: 'text', max: 120 } },
  doc: '{"a":"worship","say":"a short prayer"}   (pray quietly where you are)',
  label: () => 'Praying quietly',
  run(p, a, dt) {
    a.t = (a.t || 0) + dt; p.kneel = true;
    if (a.t < 20) return false;
    p.kneel = false; p.lastWorship = Math.floor(G.T / DAY);
    p.faith = Math.min(1, p.faith + .004); p.mood = Math.min(100, p.mood + 2);
    if (a.say) p.bubble = { text: String(a.say).slice(0, 100), until: G.T + 40 };
    return true;
  },
});

defineAction('offer', {
  params: { item: { type: 'enum', values: p => Object.keys(p.inv).filter(k => p.inv[k] > 0 && k !== 'spear') } },
  doc: '{"a":"offer","item":"<item>"}   (bring a gift to the shrine for the Voice)',
  label: () => 'Bringing an offering',
  run(p, a, dt) {
    const sh = (byType.shrine || [])[0]; if (!sh || !sh.built) return fail(p, a, 'there was no shrine');
    const r = toward(p, a, sh.x, sh.y + 1, dt); if (r === 'fail') return fail(p, a, 'could not reach the shrine'); if (!r) return false;
    a.t += dt; p.kneel = true; if (a.t < 20) return false; p.kneel = false;
    const k = a.item && inv(p, a.item) ? a.item : FOOD.find(x => inv(p, x) > 0) || Object.keys(p.inv).find(x => p.inv[x] > 0 && x !== 'spear');
    if (!k) return fail(p, a, 'had nothing to give');
    const n = Math.min(2, inv(p, k)); addInv(p, k, -n);
    sh.offer = (sh.offer || 0) + n; G.faith.offerings += n; p.lastOffer = G.T;
    p.faith = Math.min(1, p.faith + .015); p.mood = Math.min(100, p.mood + 5); bumpRep(p, .3);
    remember(p, `I laid ${n} ${k} at the shrine for the Voice.`);
    if (!G.firsts.offering) { G.firsts.offering = 1; chron(`${p.name} lays a gift at the shrine: the first offering to the Voice.`, 'pk'); }
    return true;
  },
});

defineAction('mourn', {
  params: {},
  doc: '{"a":"mourn"}   (go to the grave of someone who died and mourn with the others)',
  label: () => 'Mourning',
  run(p, a, dt) {
    const m = G.faith.mourning; if (!m || m.until < G.T) return fail(p, a, 'there was nobody to mourn');
    const r = toward(p, a, m.x + Math.round((rnd() - .5) * 4), m.y + 1 + Math.round(rnd() * 2), dt); if (r === 'fail') return fail(p, a, 'could not reach the grave'); if (!r) return false;
    a.t += dt; if (a.t < 60) return false;
    p.mood = Math.min(100, p.mood + 10); p.faith = Math.min(1, p.faith + .005);
    p.needs.social = Math.min(100, p.needs.social + 20);
    remember(p, `We gathered at the grave of ${m.name} and remembered them.`);
    m.came = (m.came || 0) + 1;
    return true;
  },
});

defineAction('pilgrimage', {
  params: {},
  doc: '{"a":"pilgrimage"}   (walk to the holy place of your faith and pray there)',
  label: () => 'On pilgrimage',
  run(p, a, dt) {
    const s = holySite(religionOf(p)); if (!s) return fail(p, a, 'there was no holy place');
    const r = toward(p, a, s.x, s.y, dt); if (r === 'fail') return fail(p, a, `could not reach ${s.name}`); if (!r) return false;
    a.t += dt; p.kneel = true; if (a.t < 60) return false; p.kneel = false;
    p.faith = Math.min(1, p.faith + .05); p.mood = Math.min(100, p.mood + 10); p.pilgrim = yearOf(G.T);
    G.faith.pilgrims++;
    remember(p, `I walked to ${s.name} and prayed there.`);
    if (G.faith.pilgrims === 1) chron(`${p.name} walks to ${s.name} to pray: the first pilgrimage.`, 'pk');
    return true;
  },
});

defineAction('bless', {
  params: { to: { type: 'person', required: true } },
  doc: '{"a":"bless","to":CHILD_ID}   (give a newborn its blessing before the Voice)',
  label: () => 'Blessing a child',
  run(p, a, dt) {
    const kid = personById(a.to); if (!kid || !kid.alive) return fail(p, a, 'the child was not there');
    const r = toward(p, a, kid.x, kid.y, dt); if (r === 'fail') return fail(p, a, 'could not reach the child'); if (!r) return false;
    a.t += dt; if (a.t < 20) return false;
    kid.faith0 = Math.min(1, (kid.faith0 || .35) + .05); kid.blessed = G.T;
    if (!kid.religion && p.religion) kid.religion = p.religion;
    const rr = religionOf(p);
    speak(p, `Voice, watch over ${kid.name}.`, 'kind');
    for (const id of kid.parents) { const q = personById(id); if (q) { q.faith = Math.min(1, q.faith + .02); remember(q, `${p.name} blessed our child ${kid.name} before the Voice.`); } }
    if (!G.firsts.blessing) { G.firsts.blessing = 1; chron(`${p.name} blesses the newborn ${kid.name} before the Voice${rr ? `, as ${the(rr)} do` : ''}: the first naming rite.`, 'pk'); }
    return true;
  },
});

// ---- the rule brain's choices ----
export function faithPlan(p) {
  const a = age(p), T = G.T, h = hourOf(T), f = G.faith;
  if (!f || a < 10) return null;
  const r = religionOf(p);
  // Mourning: family, friends, and believers who hold the dead dear gather at a fresh grave.
  const m = f.mourning;
  if (m && m.until > T && !isNight(T) && !(p.mourned === m.id) && (m.kin.includes(p.id) || (villageKnows('burial') && rnd() < heldBy(p, 'dead') * .5))) { p.mourned = m.id; return [{ a: 'mourn' }]; }
  // The shadow's temptations.
  // (most who are tempted think better of it: the more devout, and the more the village forbids it, the likelier)
  if (tempted(p, 'pink') && (byType.pinktree || []).some(o => o.fruit > 0)) {
    p.tempted = null;
    if (rnd() < .35 * (1 - heldBy(p, 'pink')) * (1.2 - p.faith)) return [{ a: 'gather', what: 'pink_fruit', n: 1 }];
    remember(p, 'I wanted the pink fruit, but I turned away from it.');
  }
  if (a < ADULT) return null;
  // Priests bless newborns.
  if (p.job === 'priest' && f.toBless && f.toBless.length) { const id = f.toBless.shift(); if (personById(id)) return [{ a: 'bless', to: id }]; }
  if (!r) return null;
  // Commandments, kept as far as each person's faith goes.
  if (h >= 5 && h < 9 && p.lastWorship !== Math.floor(T / DAY) && rnd() < heldBy(p, 'pray')) return [{ a: 'worship' }];
  if (doyOf(T) % 9 === 8 && h >= 8 && h < 17 && rnd() < heldBy(p, 'rest') * .7) return [{ a: 'rest', d: 90 }];
  if (G.shrineBuilt && T - (p.lastOffer || -1e9) > 9 * DAY && foodCount(p) > 3 && rnd() < heldBy(p, 'offer') * .1) return [{ a: 'offer' }];
  if (foodCount(p) > 6 && rnd() < heldBy(p, 'share') * .3) {
    const q = nearbyPeople(p, 8).find(z => z.needs.food < 35 && !foodCount(z));
    if (q) return [{ a: 'give', to: q.id, item: FOOD.find(k => inv(p, k) > 0), n: 2, say: 'Eat. The Voice asks us to share.', tone: 'kind' }];
  }
  // Pilgrimage: the devout walk to their holy place once a year, in the warm seasons.
  if (p.faith > .7 && p.pilgrim !== yearOf(T) && seasonIdx(T) < 3 && !isNight(T) && rnd() < .003) return [{ a: 'pilgrimage' }];
  return null;
}

// Did anyone see someone eat the pink fruit, where it is forbidden?
afterWork.push((p, a) => {
  if (a.a !== 'gather' || a.what !== 'pink_fruit' || !(G.society && G.society.norms.pink)) return;
  const w = witnesses(p, null, 7);
  if (w.length) { openCase('sacrilege', p, null, { proven: true, wit: w.map(q => q.id), seenBy: w[0].name, about: 'ate the forbidden pink fruit' }); for (const q of w) remember(q, `I saw ${p.name} eat the forbidden pink fruit.`); }
});
// A death: kin and close friends mourn at the grave; a newborn is blessed.
on('death', p => {
  if (!G.faith || !villageKnows('burial')) return;
  const kin = G.people.filter(q => q !== p && (q.partner === p.id || kinship(q, p) > 0 || (q.rel[p.id] || 0) > 40)).map(q => q.id);
  G.faith.mourning = { id: p.id, name: p.name, x: Math.floor(p.x), y: Math.floor(p.y), until: G.T + 2 * DAY, kin, came: 0 };
});
on('birth', kid => { const f = G.faith; if (!f || !f.religions.length) return; const q = f.toBless || (f.toBless = []); q.push(kid.id); if (q.length > 10) q.shift(); });

// Holy places: an altar at a sect's holy site (or a distant place for a large faith), standing stones once the
// village knows how to raise them, a temple once it can build one.
export function holyBuildings() {
  const builders = G.people.some(p => age(p) >= ADULT);
  if (!builders || !G.shrineBuilt) return;
  const sites = kind => (byType.site || []).filter(s => s.kind === kind).length + (byType[kind] || []).length;
  for (const r of (G.faith.religions || []).filter(x => !x.gone && villageKnows('shelter'))) {
    const s = holySite(r); if (!s || s.name === 'the shrine') continue;
    if (!(byType.altar || []).some(o => Math.hypot(o.x - s.x, o.y - s.y) < 6) && !(byType.site || []).some(o => o.kind === 'altar' && Math.hypot(o.x - s.x, o.y - s.y) < 6)) createSite('altar', [], s.x + 1, s.y + 1);
  }
  const sh = (byType.shrine || [])[0];
  if (villageKnows('megaliths') && !sites('stones') && G.people.length >= 25) createSite('stones', [], sh.x + 6, sh.y - 3);
  if (villageKnows('temples') && !sites('temple') && G.people.length >= 60) createSite('temple', [], sh.x - 6, sh.y - 3);
}

rulePlans.faith = faithPlan;
rulePlans.typedPrayer = p => { const q = typedPrayer(p); const topic = p.needs.food < 40 ? 'food' : p.needs.thirst < 40 ? 'thirst' : p.cold ? 'cold' : p.ill || G.T < p.sickUntil ? 'sick' : p.injury ? 'hurt' : p.preg ? 'child' : (G.events || []).some(e => e.kind === 'drought' && e.until > G.T) ? 'rain' : null; if (topic) noteAsk(p, topic); return q; };
rulePlans.sermon = sermon;
rulePlans.kinTaboo = p => heldBy(p, 'kin');
