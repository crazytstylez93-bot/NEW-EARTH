// Every verb a villager can perform, declared in one place with defineAction():
//   requires  knowledge needed (data/knowledge.js)
//   ai        whether AI minds may put it in a plan
//   params    what an AI plan may set; used to validate plans (ai/plan.js) and to write the prompt
//   doc       prompt line; <name> is replaced by the allowed values of param `name` for that person
//   label     short text for the UI ("Gathering wood")
//   run       (p, a, dt) -> true when finished
import { W, H, CAP, rnd, rr, ri, pick, clamp } from '../core/util.js';
import { DAY } from '../core/time.js';
import { G, hooks, age, personById, chron, remember } from '../state.js';
import { BUILDINGS, RECIPES, FOOD, FV, GIVEABLE, GATHER_KNOW, itemCap, LEVELS } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { occ, shore, seaShore, isWat, tAt, walk } from '../world/terrain.js';
import { objById, byType, nearFire, openSites, fireWanted } from '../world/objects.js';
import { setPathTo, setPathToNearest, moveAlong } from '../world/path.js';
import { inv, addInv, foodCount, rel, bumpRel, kinship, isFertile, nearbyPeople, pathToNearest, homeOf } from './people.js';
import { createSite, completeSite, canBuild, siteUnreachable } from './sites.js';
import { prayerText } from './behaviour.js';
import { convoArrived } from '../ai/shrine.js';
import { skillFor, practice, workSpeed, skill } from './skills.js';
import { rulePlans, afterWork } from './work.js';
import { householdsNeedingHuts } from './housing.js';
import { hum } from './factions.js';
import { personFx, villageFx } from './tech.js';
import { emit } from './life.js';
import { feed } from './power.js';
import { isSafe, note } from './codex.js';
import { ANIMAL_SPECIES, SPECIES } from '../data/species.js';
import { injure } from './health.js';

export const ACTIONS = {};
export function defineAction(verb, def) {
  ACTIONS[verb] = Object.assign({ verb, requires: [], ai: true, params: {}, doc: null, label: () => verb }, def);
}
// Old verbs still accepted from AI output and old saves.
export const ALIASES = { craft_spear: { a: 'craft', what: 'spear' } };

// Run the current action. Skilled people get more done per minute of work (walking is not sped up).
// When an action finishes without failing it trains its skill, and finished work can be watched, risky or
// lead to a discovery (sim/learning.js, sim/health.js).
export function runAct(p, dt) {
  const a = p.cur, def = ACTIONS[a.a];
  if (!def) return true;
  if (!knowsAll(p, def.requires)) return fail(p, a, 'did not know how');
  const sk = skillFor(a);
  const done = def.run(p, a, !sk || a.s === 'go' ? dt : dt * workSpeed(p, sk));
  if (done && !(p.lastFail && p.lastFail.t === G.T && p.lastFail.a === a.a)) {
    practice(p, sk);
    for (const f of afterWork) f(p, a);
  }
  return done;
}

export function actLabel(a) { const d = a && ACTIONS[a.a]; return d ? d.label(a) : (a ? a.a : ''); }

/* ---------- shared helpers ---------- */
export function faceTo(p, o) { if (o && Math.abs(o.x + .5 - p.x) > .05) p.face = o.x + .5 < p.x ? -1 : 1; }
export function fail(p, a, msg) { if (msg) remember(p, `Tried to ${a.a} but ${msg}.`); p.lastFail = { a: a.a, msg: msg || '', t: G.T }; return true; }

function nearestFreeTile(p, list) {
  let best = null, bd = 1e9;
  for (const [x, y] of list) { if (occ[y * W + x]) continue; const d = (x + .5 - p.x) ** 2 + (y + .5 - p.y) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
  return best;
}
// Where people can drink: the river bank, and beside every well (Phase 13). Kept as one list while the wells
// stay the same, so the tile set for it is made once.
let _wt = null, _wsig = '', _wshore = null;
export function waterTiles() {
  const ws = byType.well || []; if (!ws.length) return shore;
  const sig = ws.map(o => o.id + ':' + (o.lvl || 0)).join(',');
  if (_wt && sig === _wsig && _wshore === shore) return _wt;
  _wsig = sig; _wshore = shore;
  // A pump has drinking places all round it (Phase 20).
  const round = o => LEVELS.well[o.lvl || 0].spots > 4 ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [[-1, 0], [1, 0], [0, 1], [0, -1]];
  _wt = shore.concat(ws.flatMap(o => round(o).map(([i, j]) => [o.x + i, o.y + j])).filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H));
  return _wt;
}
// Walk to the nearest reachable tile in `list`. Sets a.s='go'; returns false if unreachable.
// The nearest in a straight line is tried first (cheap); if there is no way there, the nearest by the way there.
const onList = new WeakMap();
function tileSet(list) {
  let s = onList.get(list);
  if (!s || s.n !== list.length) { s = new Uint8Array(W * H); s.n = list.length; for (const [x, y] of list) s[y * W + x] = 1; onList.set(list, s); }
  return s;
}
function goToShore(p, a, list) {
  const best = nearestFreeTile(p, list);
  if (!best) return false;
  if (!setPathTo(p, best[0], best[1], false)) {
    const set = tileSet(list);
    if (!setPathToNearest(p, (x, y) => set[y * W + x] === 1 && !occ[y * W + x])) return false;
  }
  a.s = 'go'; return true;
}

function salvaged(p, o) {
  if (!G.firsts.salvage) { G.firsts.salvage = 1; chron(`${p.name} cuts the first hull plates from the wreck of the Asterion.`, 'f1'); remember(p, 'I cut hull plates from the wreck. It still smells of burnt metal.'); }
  if (o.metal <= 0) chron(`Nothing more can be taken from a ${o.part === 'debris' ? 'piece of debris' : o.part === 'pod' ? 'sleeper pod' : `${o.part} of the Asterion`}.`, '');
}

export function eatPink(p) {
  p.needs.food = Math.min(100, p.needs.food + 30);
  const r = rnd(), nm = p.name;
  if (r < .35) { p.sickUntil = G.T + ri(2, 4) * DAY; remember(p, 'I ate the glowfruit. It was sweet, then my belly burned and I fell sick.'); chron(`${nm} ate the glowfruit and fell ill.`, 'pk'); }
  else if (r < .6) { p.angryUntil = G.T + ri(1, 3) * DAY; p.mood -= 25; remember(p, 'I ate the glowfruit. A hot anger rose in me that I cannot explain.'); chron(`${nm} ate the glowfruit and was seized by anger.`, 'pk'); }
  else if (r < .85) { p.dreadUntil = G.T + ri(2, 5) * DAY; p.mood -= 15; remember(p, 'I ate the glowfruit. Since then my sleep is full of terrible dreams.'); chron(`${nm} ate the glowfruit and is plagued by nightmares.`, 'pk'); }
  else { if (!p.curse) { p.curse = 1; p.life -= 10; } p.mood -= 20; remember(p, 'I ate the glowfruit and felt something cold settle in me, as if I were marked.'); chron(`${nm} ate the glowfruit and was marked by a curse.`, 'pk'); }
  p.urgent = true; hum(p, .15, 'since I ate the glowfruit');
  for (const q of nearbyPeople(p, 8)) if (q.alive) { remember(q, `I saw ${nm} eat the glowfruit.`); q.urgent = true; }
}

export function speak(p, text, tone, toId) {
  text = String(text || '').slice(0, 160); if (!text) return;
  p.bubble = { text, until: G.T + 80 };
  const tg = toId ? personById(toId) : null;
  for (const q of nearbyPeople(p, 6)) {
    if (!q.alive || q.asleep) continue;
    const isT = tg && q === tg;
    remember(q, `${p.name}${tg && !isT ? ' (to ' + tg.name + ')' : ''} said: "${text.slice(0, 110)}"`);
    if (isT || !tg) {
      const d = { friendly: 4, kind: 6, neutral: 1, hostile: -8, flirt: isFertile(q) || isFertile(p) ? 5 : 2 }[tone || 'neutral'] ?? 1;
      bumpRel(q, p.id, isT ? d : d / 2);
      if (isT) { q.urgent = true; q.needs.social = Math.min(100, q.needs.social + 15); bumpRel(p, q.id, d > 0 ? Math.abs(d) / 2 + 1 : d / 2); }
    }
  }
  p.needs.social = Math.min(100, p.needs.social + 10);
}

/* ---------- gathering sources ---------- */
export const GATHER = {
  fruit: { type: 'fruit', ok: o => o.fruit > 0, time: 15, n: 4, label: 'fruit tree', take(p, o) { o.fruit--; addInv(p, 'fruit', 1); if (rnd() < .2) addInv(p, 'seeds', 1); } },
  berries: { type: 'bush', ok: o => o.berries > 0, time: 10, n: 5, label: 'berry bush', take(p, o) { o.berries--; addInv(p, 'berries', 1); if (rnd() < .15) addInv(p, 'seeds', 1); } },
  wood: { type: 'tree', ok: o => o.wood > 0, coppice: o => o.wood > 1, time: 35, n: 4, label: 'tree', take(p, o) { o.wood--; addInv(p, 'wood', 1); if (o.wood <= 0) { o.cuts = (o.cuts || 0) + 1; o.regrow = G.T + Math.min(15, 3 * (1 + .6 * o.cuts)) / (1 + villageFx('forest')) * DAY; } } },
  stone: { type: 'rock', ok: o => o.stone > 0, time: 45, n: 2, label: 'rock', take(p, o) { o.stone--; addInv(p, 'stone', 1); } },
  // Salvage (Phase 14): hull plates cut from the wreck; now and then a part worth keeping comes loose.
  metal: { type: 'wreck', ok: o => o.metal > 0 && o.found !== false, time: 30, n: 3, label: 'wreck', take(p, o) { o.metal--; addInv(p, 'metal', 1); if (o.parts > 0 && rnd() < .15) { o.parts--; addInv(p, 'parts', 1); } salvaged(p, o); } },
  // Phase 17: once the colony knows mechanics it can take the ship's parts out on purpose (for the shipyard).
  parts: { type: 'wreck', ok: o => o.parts > 0 && o.found !== false, time: 60, n: 1, label: 'wreck', take(p, o) { o.parts--; addInv(p, 'parts', 1); salvaged(p, o); } },
  pink_fruit: { type: 'pinktree', ok: o => o.fruit > 0 && (G.T - o.bornT) > 180, time: 8, n: 1, label: 'glowfruit tree', take(p, o) { o.fruit--; eatPink(p); } },
  // Phase 16: plants of Eden the colony has learned are safe (sim/codex.js): only once somebody has tasted them.
  roots: { type: 'plant', codex: 'sweetroot', ok: o => o.sp === 'sweetroot' && o.n > 0, time: 20, n: 4, label: 'sweetroot', take(p, o) { o.n--; addInv(p, 'roots', 1); } },
  bloodcap: { type: 'plant', codex: 'bloodcap', ok: o => o.sp === 'bloodcap' && o.n > 0, time: 15, n: 2, label: 'bloodcap', take(p, o) { o.n--; addInv(p, 'herbs', 1); } },
  // Found in a place rather than on an object: in the grass anywhere, on the sea shore, at the river bank.
  seeds: { spot: 'grass', item: 'seeds', time: 20, n: 3 },
  biomass: { spot: 'grass', item: 'biomass', time: 6, n: 8 },
  herbs: { spot: 'grass', item: 'herbs', time: 25, n: 2 },
  salt: { spot: 'sea', item: 'salt', time: 30, n: 2 },
  clay: { spot: 'river', item: 'clay', time: 25, n: 3 },
};
const canGather = (p, what) => what in GATHER && knowsAll(p, GATHER_KNOW[what]) && (!GATHER[what].codex || isSafe(GATHER[what].codex));

/* ---------- parameter shapes reused by several actions ---------- */
const TONE = { type: 'enum', values: ['friendly', 'kind', 'neutral', 'hostile', 'flirt'], default: 'neutral' };
const TO = { type: 'person', required: true };
const SAY160 = { type: 'text', max: 160 };

/* ---------- the actions ---------- */
defineAction('say', {
  params: { text: SAY160 }, label: () => 'Speaking',
  run(p, a) { speak(p, a.text, a.tone); return true; },
});

defineAction('gather', {
  params: { what: { type: 'enum', required: true, values: p => Object.keys(GATHER).filter(k => canGather(p, k)) }, n: { type: 'int', min: 1, max: 8, optional: true } },
  doc: '{"a":"gather","what":"<what>","n":1-8}',
  label: a => `Gathering ${a.what || ''}`,
  run(p, a, dt) {
    if (!canGather(p, a.what)) return fail(p, a, 'did not know how');
    const gi = GATHER[a.what];
    if (gi.spot) {
      if (!a.s) {
        a.n = clamp(a.n || gi.n, 1, 8); a.got = 0; a.t = 0;
        if (gi.spot === 'grass') a.s = 'work';
        else if (!goToShore(p, a, gi.spot === 'sea' ? seaShore : shore)) return fail(p, a, 'could not reach the shore');
      }
      if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
      a.t += dt;
      while (a.t >= gi.time && a.got < a.n) { a.t -= gi.time; a.got++; addInv(p, gi.item, 1); }
      return a.got >= a.n;
    }
    if (!a.s) {
      // Coppicing (forestry): take from trees with wood to spare and leave each one standing, so it grows again
      // without being felled. Only when no such tree is near is one cut down.
      const cop = gi.coppice && villageFx('forest') > 0;
      let o = cop ? pathToNearest(p, gi.type, gi.coppice) : null;
      a.cop = !!o;
      if (!o && a.hops) return a.got > 0 || fail(p, a, `found no ${gi.label} with wood to spare`);   // moving on from a coppiced tree: never fell one to fill the load
      if (!o) o = pathToNearest(p, gi.type, gi.ok);
      if (!o) return a.got > 0 || fail(p, a, `found no ${gi.label} to use`);
      a.oid = o.id; a.want = clamp(a.n || gi.n, 1, 8); a.got = a.got || 0; a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    const o = objById.get(a.oid);
    if (!o || !gi.ok(o)) return a.got > 0 || fail(p, a, 'it was already used up');
    faceTo(p, o); a.t += dt;
    const more = () => a.cop ? gi.coppice(o) : gi.ok(o);
    while (a.t >= gi.time && more() && a.got < a.want) {
      a.t -= gi.time;
      if (a.what !== 'pink_fruit' && inv(p, a.what) >= itemCap(a.what)) { a.got = a.want; break; }
      gi.take(p, o); a.got++;
    }
    // A coppiced tree has given what it can spare: go on to the next one (up to three) to fill the load.
    if (a.cop && !more() && a.got < a.want && (a.hops = (a.hops || 0) + 1) <= 3) { a.s = null; return false; }
    return a.got >= a.want || !more();
  },
});

defineAction('drink', {
  doc: '{"a":"drink"}', label: () => 'Drinking',
  run(p, a, dt) {
    if (!a.s) {
      if (inv(p, 'water') > 0) { a.s = 'work'; a.t = 0; }
      else if (!goToShore(p, a, waterTiles())) return fail(p, a, 'could not reach water');
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    if (a.s === 'work') {
      if (inv(p, 'water') > 0 && p.needs.thirst < 80) { p.needs.thirst = Math.min(100, p.needs.thirst + 25 * inv(p, 'water')); delete p.inv.water; }
      p.needs.thirst = Math.min(100, p.needs.thirst + dt * 3);
      if (p.needs.thirst >= 98) { for (const q of nearbyPeople(p, 3)) if (q.carer === p.id) q.needs.thirst = 100; return true; }
    }
    return false;
  },
});

defineAction('collect_water', {
  doc: '{"a":"collect_water"}', label: () => 'Fetching water',
  run(p, a, dt) {
    if (!a.s && !goToShore(p, a, waterTiles())) return fail(p, a, 'could not reach water');
    if (a.s === 'go') { if (moveAlong(p, dt)) { a.s = 'work'; a.t = 0; } else return false; }
    a.t += dt; if (a.t >= 15) { p.inv.water = 4; return true; }
    return false;
  },
});

defineAction('eat', {
  doc: '{"a":"eat"}', label: () => 'Eating',
  run(p, a, dt) {
    if (!a.s) { if (foodCount(p) <= 0) return fail(p, a, 'had nothing to eat'); a.s = 1; a.t = 0; }
    a.t += dt;
    while (a.t >= 12 && p.needs.food < 92) {
      const k = FOOD.find(k => inv(p, k) > 0); if (!k) return true;
      a.t -= 12; addInv(p, k, -1); p.needs.food = Math.min(100, p.needs.food + FV[k]);
      if ((k === 'meat' || k === 'fish') && rnd() < .1) { p.sickUntil = Math.max(p.sickUntil, G.T + 1 * DAY); remember(p, 'The raw meat made me sick.'); }
    }
    if (p.needs.food >= 92 || foodCount(p) <= 0) {
      for (const q of nearbyPeople(p, 3)) if (q.carer === p.id && q.needs.food < 60) q.needs.food = Math.min(100, q.needs.food + 25);
      return true;
    }
    return false;
  },
});

defineAction('fish', {
  requires: ['fishing'], doc: '{"a":"fish"}', label: () => 'Fishing',
  run(p, a, dt) {
    if (!a.s) { if (!goToShore(p, a, shore.concat(seaShore))) return fail(p, a, 'could not reach water'); a.t = 0; }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    if (!a.wf) {
      a.wf = 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isWat(tAt(Math.floor(p.x) + dx, Math.floor(p.y) + dy))) { if (dx) p.face = dx; break; }
    }
    a.t += dt;
    if (a.t >= 60) {
      if (rnd() < .45 + skill(p, 'fish') * .4) { const n = Math.max(1, Math.round(ri(1, 2) * (1 + personFx(p, 'yield', 'fish')) + rnd() - .5)); addInv(p, 'fish', n); remember(p, `I caught ${n} fish.`); }
      else remember(p, 'The fish got away.');
      return true;
    }
    return false;
  },
});

defineAction('hunt', {
  requires: ['hunting'], doc: '{"a":"hunt"}', label: () => 'Hunting',
  run(p, a, dt) {
    if (!a.s) {
      let best = null, bd = 1e9;
      for (const an of G.animals) { if (an.kind === 'stalker') continue; const d = (an.x - p.x) ** 2 + (an.y - p.y) ** 2; if (d < bd) { bd = d; best = an; } }   // nobody goes after a stalker on purpose
      if (!best) return fail(p, a, 'saw no animals');
      a.aid = best.id; a.s = 'go'; a.t = 0; a.rp = 0;
      if (!setPathTo(p, Math.floor(best.x), Math.floor(best.y), true)) return fail(p, a, 'could not reach the animal');
    }
    const an = G.animals.find(z => z.id === a.aid); if (!an) return fail(p, a, 'the animal was gone');
    if (a.s === 'go') {
      a.rp += dt;
      if (Math.hypot(an.x - p.x, an.y - p.y) < 1.8) { a.s = 'work'; a.t = 0; }
      else {
        if (a.rp > 20 || !p.path.length) { a.rp = 0; if (!setPathTo(p, Math.floor(an.x), Math.floor(an.y), true)) return fail(p, a, 'lost the animal'); }
        moveAlong(p, dt); a.hunt = (a.hunt || 0) + dt;
        if (a.hunt > 360) return fail(p, a, 'the animal ran too far');
        return false;
      }
    }
    a.t += dt;
    if (a.t >= 30) {
      const sp = inv(p, 'spear') > 0;
      const ch = (sp ? .55 : .2) + skill(p, 'hunt') * .3 - (an.kind === 'rabbit' ? .05 : an.kind === 'shellback' ? .25 : 0) + (age(p) < 16 ? -.15 : 0);
      const kind = ANIMAL_SPECIES[an.kind], name = kind ? SPECIES[kind].name.toLowerCase() : an.kind;
      if (rnd() < ch) {
        G.animals.splice(G.animals.indexOf(an), 1); const meat = Math.round(an.meat * (1 + personFx(p, 'yield', 'hunt'))); addInv(p, 'meat', meat);
        remember(p, `I hunted a ${name} and got ${meat} meat.`); if (kind) { note(kind, SPECIES[kind].desc, p.name); note(kind, `Hunted for ${SPECIES[kind].food || 'meat'}.`); }
        if (!G.firsts.hunt) { G.firsts.hunt = 1; chron(`${p.name} made the first kill with a hunt.`, 'f1'); }
      } else {
        an.flee = G.T + 240; an.fx = an.x - p.x; an.fy = an.y - p.y; remember(p, `The ${name} escaped me.`);
        if (an.kind === 'shellback' && rnd() < .3) { injure(p, 3, 'The shellback swung its tail and struck me down.'); note('shellback', 'Its tail can break a hunter\'s leg: hunt it with care.'); }
      }
      return true;
    }
    return false;
  },
});

const canCraft = (p, what) => !!RECIPES[what] && knowsAll(p, RECIPES[what].requires);
defineAction('craft', {
  params: { what: { type: 'enum', required: true, values: p => Object.keys(RECIPES).filter(k => canCraft(p, k)) } },
  doc: '{"a":"craft","what":"<what>"}',
  label: a => `Making a ${(RECIPES[a.what] || {}).label || a.what || 'thing'}`,
  run(p, a, dt) {
    const r = RECIPES[a.what]; if (!r || !canCraft(p, a.what)) return fail(p, a, 'did not know how to make that');
    if (!a.s) {
      if (Object.entries(r.in).some(([k, n]) => inv(p, k) < n)) return fail(p, a, `lacked ${Object.entries(r.in).map(([k, n]) => n + ' ' + k).join(' and ')} for a ${r.label}`);
      a.s = 1; a.t = 0;
    }
    a.t += dt;
    if (a.t >= r.time) {
      for (const [k, n] of Object.entries(r.in)) addInv(p, k, -n);
      for (const [k, n] of Object.entries(r.out)) { if (r.unique) p.inv[k] = 1; else addInv(p, k, n); }
      remember(p, `I made a ${r.label}.`);
      if (!G.firsts[a.what]) { G.firsts[a.what] = 1; chron(`${p.name} made the first ${r.label}.`, 'f1'); }
      return true;
    }
    return false;
  },
});

defineAction('cook', {
  requires: ['cooking'], doc: '{"a":"cook"}', label: () => 'Cooking',
  run(p, a, dt) {
    if (!a.s) {
      if (inv(p, 'meat') + inv(p, 'fish') <= 0) return fail(p, a, 'had no raw meat or fish to cook');
      const o = pathToNearest(p, 'fire', f => f.fuel > 0); if (!o) return fail(p, a, 'there was no lit fire');
      a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    a.t += dt;
    while (a.t >= 20 && (inv(p, 'meat') + inv(p, 'fish')) > 0) { a.t -= 20; const k = inv(p, 'meat') > 0 ? 'meat' : 'fish'; addInv(p, k, -1); addInv(p, 'cooked', 1); }
    return inv(p, 'meat') + inv(p, 'fish') <= 0;
  },
});

defineAction('build', {
  params: {
    kind: { type: 'enum', required: true, values: p => Object.keys(BUILDINGS).filter(k => canBuild(p, k)) },
    sid: { type: 'site' },
    near: { type: 'enum', values: ['home', 'shrine', 'river', 'here'] },
  },
  doc: '{"a":"build","kind":"<kind>","sid":SITE_ID_optional,"near":"<near>"}',
  label: a => `Building a ${a.kind || ''}`,
  run(p, a, dt) {
    const kind = a.kind, b = BUILDINGS[kind];
    if (!b || !canBuild(p, kind)) return fail(p, a, 'did not know how to build that');
    if (!a.s) {
      let site = a.sid && objById.get(a.sid);
      if (a.sid && (!site || site.type !== 'site')) return true;   // that site is finished or gone: nothing to do
      if (!site) {
        let bd = 1e9;
        for (const z of openSites(kind)) { const d = Math.hypot(z.x - p.x, z.y - p.y); if (d < bd) { bd = d; site = z; } }
      }
      // A new hut only for a household that has none (otherwise it would stand empty and fall into ruin).
      if (!site && kind === 'hut' && !householdsNeedingHuts().some(g => g.includes(p.id))) return fail(p, a, 'already had a home, and nobody needs a new hut');
      if (!site) {
        let ax = G.shrinePos.x, ay = G.shrinePos.y + 3; const home = homeOf(p);
        if (a.near === 'home' && home) { ax = home.x; ay = home.y; }
        else if (a.near === 'here') { ax = p.x; ay = p.y; }
        else if (a.near === 'river' && shore.length) { const sh = pick(shore); ax = sh[0]; ay = sh[1]; }
        const forIds = kind === 'hut' ? [p.id, p.partner].filter(Boolean).concat(p.kids.filter(k => personById(k) && age(personById(k)) < 16)) : [];
        site = createSite(kind, forIds, ax, ay); if (!site) return fail(p, a, 'found no good place');
      }
      a.sid = site.id;
      if (!setPathTo(p, site.x, site.y, true)) { siteUnreachable(site); return fail(p, a, 'could not reach the building place'); }
      a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) { a.s = 'work'; a.dl = 0; } else return false; }
    const st = objById.get(a.sid); if (!st || st.type !== 'site') return true;
    faceTo(p, st);
    if (!a.dl) {
      a.dl = 1;
      for (const k in st.need) { const g = Math.min(inv(p, k), st.need[k] - (st.have[k] || 0)); if (g > 0) { addInv(p, k, -g); st.have[k] = (st.have[k] || 0) + g; } }
    }
    const miss = {};
    for (const k in st.need) { const m = st.need[k] - (st.have[k] || 0); if (m > 0) miss[k] = m; }
    if (Object.keys(miss).length) { p.missing = miss; p.siteId = st.id; p.siteKind = kind; return true; }
    st.prog += dt * (age(p) < 16 ? .5 : 1) / BUILDINGS[st.kind].time; st.work = G.T;
    if (st.prog >= 1) { completeSite(st, p); return true; }
    return false;
  },
});

defineAction('farm', {
  requires: ['farming'],
  params: { task: { type: 'enum', values: ['plant', 'harvest'], default: 'plant' } },
  doc: '{"a":"farm","task":"<task>"}',
  label: a => a.task === 'harvest' ? 'Harvesting' : 'Planting',
  run(p, a, dt) {
    const planting = a.task !== 'harvest';
    if (!a.s) {
      if (planting && inv(p, 'seeds') < 1) return fail(p, a, 'had no seeds');
      const ok = f => walk(f.x, f.y) && (planting ? f.state === 'empty' : f.state === 'ripe');
      // Worn-out fields are left fallow while there are rested ones to plant.
      const rested = f => ok(f) && (f.fert ?? 1) >= .5;
      const o = (planting && (byType.field || []).some(rested) && pathToNearest(p, 'field', rested, false)) || pathToNearest(p, 'field', ok, false);
      if (!o) return fail(p, a, planting ? 'there was no empty field' : 'nothing was ripe');
      a.fid = o.id; a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    const f = objById.get(a.fid); if (!f) return fail(p, a, 'the field vanished');
    faceTo(p, f); a.t += dt;
    if (a.t >= 40) {
      if (planting && f.state === 'empty' && inv(p, 'seeds') > 0) {
        addInv(p, 'seeds', -1); f.state = 'planted'; f.plantT = G.T; f.grow = 0;
        if (!G.firsts.plant) { G.firsts.plant = 1; chron(`${p.name} planted the first crop.`, 'f1'); }
      } else if (!planting && f.state === 'ripe') {
        addInv(p, 'crop', Math.max(1, Math.round((6 + skill(p, 'farm') * 3) * (f.fert ?? 1) * (1 + personFx(p, 'yield', 'farm'))))); addInv(p, 'seeds', 2); f.state = 'empty'; f.fert = Math.max(.3, (f.fert ?? 1) - .08 / (1 + villageFx('soil'))); remember(p, 'I harvested the field.');
        if (!G.firsts.harvest) { G.firsts.harvest = 1; chron(`${p.name} brought in the first harvest.`, 'f1'); }
      }
      return true;
    }
    return false;
  },
});

const RAW_FOOD = ['meat', 'fish', 'fruit', 'berries'];
function storageRun(p, a, dt) {
  if (!a.s) {
    // Fetching goes to the nearest shed that has what was asked for (not just anything).
    const w = a.what || 'food';
    const has = s => w === 'food' ? FOOD.some(k => (s.inv[k] || 0) > 0) : w === 'raw' ? RAW_FOOD.some(k => (s.inv[k] || 0) > 0) : (s.inv[w] || 0) > 0;
    const o = pathToNearest(p, 'storage', a.a === 'withdraw' ? has : null);
    if (!o) return fail(p, a, 'there was no storage with what I needed');
    a.sid = o.id; a.s = 'go'; a.t = 0;
  }
  if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
  const s = objById.get(a.sid); if (!s) return true;
  a.t += dt; if (a.t < 20) return false;
  if (a.a === 'deposit') {
    let keep = 2;
    for (const k of FOOD) {
      const n = inv(p, k), mv = Math.max(0, n - (keep > 0 ? Math.min(keep, n) : 0));
      keep -= Math.min(keep, n);
      if (mv > 0) { s.inv[k] = (s.inv[k] || 0) + mv; addInv(p, k, -mv); }
    }
    const KEEP = { wood: 4, stone: 4, seeds: 2, herbs: 3, salt: 2, clay: 0, metal: 6, parts: 0 };   // ship parts all go to the shed (Phase 15)
    for (const k in KEEP) { const n = inv(p, k) - KEEP[k]; if (n > 0) { s.inv[k] = (s.inv[k] || 0) + n; addInv(p, k, -n); } }
    if (inv(p, 'jar') > 0) { s.jars = (s.jars || 0) + inv(p, 'jar'); delete p.inv.jar; }   // jars stay in the shed and keep its food
  } else {
    const w = a.what || 'food';
    if (w === 'food' || w === 'raw') {   // raw: what spoils and can be preserved
      const kinds = w === 'raw' ? RAW_FOOD : FOOD; let n = w === 'raw' ? 6 : 5;
      for (const k of kinds) while (n > 0 && (s.inv[k] || 0) > 0 && foodCount(p) < CAP) { s.inv[k]--; addInv(p, k, 1); n--; }
    }
    else { const n = Math.min(s.inv[w] || 0, 6); if (n > 0) { s.inv[w] -= n; addInv(p, w, n); } }
  }
  return true;
}
defineAction('deposit', { requires: ['storage'], doc: '{"a":"deposit"}', label: () => 'Storing goods', run: storageRun });
defineAction('withdraw', {
  requires: ['storage'],
  params: { what: { type: 'enum', values: ['food', 'raw', 'wood', 'stone', 'seeds', 'herbs', 'salt', 'clay', 'metal'], default: 'food' } },
  doc: '{"a":"withdraw","what":"<what>"}', label: () => 'Fetching from storage', run: storageRun,
});

defineAction('tend_fire', {
  requires: ['fire'], doc: '{"a":"tend_fire"}', label: () => 'Tending the fire',
  run(p, a, dt) {
    if (!a.s) {
      if (inv(p, 'wood') < 1) return fail(p, a, 'had no wood for the fire');
      let best = null, bd = 1e9;
      const relight = fireWanted();   // in warm weather a cold fire pit is left cold unless more fires are needed
      for (const f of byType.fire || []) { const d = Math.hypot(f.x - p.x, f.y - p.y); if ((f.fuel || 0) < 30 && (relight || f.fuel > 0) && d < bd) { bd = d; best = f; } }
      if (!best) return true;
      a.fid = best.id;
      if (!setPathTo(p, best.x, best.y, true)) return fail(p, a, 'could not reach the fire');
      a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    const f = objById.get(a.fid); if (!f) return true;
    faceTo(p, f); a.t += dt;
    if (a.t >= 15) {
      const n = Math.min(inv(p, 'wood'), 3); addInv(p, 'wood', -n); f.fuel = Math.min(40, (f.fuel || 0) + 8 * n);
      if (f.fuel >= 8) remember(p, 'I fed the fire.');
      return true;
    }
    return false;
  },
});

defineAction('warm', {
  doc: '{"a":"warm"}', label: a => a.inHut ? 'Sheltering in the hut' : 'Warming by the fire',
  run(p, a, dt) {
    if (!a.s) {
      // Your own hut or a lit fire, whichever is closer: small children and the sick go home to shelter.
      const f = nearFire(p, 40), home = homeOf(p);
      const dist = o => Math.hypot(o.x + .5 - p.x, o.y + .5 - p.y);
      const hut = home && (!f || age(p) < 5 || p.ill || G.T < (p.sickUntil || 0) || dist(home) <= dist(f) + 4);
      const tg = hut ? home : f;
      if (!tg) return true;
      a.inHut = !!hut; if (!setPathTo(p, tg.x, tg.y, true)) return true; a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) { a.s = 'work'; if (a.inHut && homeOf(p)) p.inside = homeOf(p).id; } else return false; }
    a.t += dt; p.needs.social = Math.min(100, p.needs.social + dt * .03);
    if (a.t >= (a.d || 80)) { if (a.inHut) p.inside = 0; return true; }
    return false;
  },
});

defineAction('sleep', {
  doc: '{"a":"sleep"}', label: () => 'Going to sleep',
  run(p, a, dt) {
    if (!a.s) {
      const home = homeOf(p); const tg = home || nearFire(p, 30);
      if (tg && Math.hypot(tg.x + .5 - p.x, tg.y + .5 - p.y) > 1.6) a.s = setPathTo(p, tg.x, tg.y, true) ? 'go' : 'sleep';
      else a.s = 'sleep';
    }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'sleep'; else return false; }
    if (a.s === 'sleep') {
      p.asleep = true; p.path = []; a.s = 'z';
      const home = homeOf(p);
      a.inhome = !!home && Math.hypot(home.x + .5 - p.x, home.y + .5 - p.y) < 2.4;
      p.inside = a.inhome ? home.id : 0;
      a.warm = !!nearFire(p, 5);
    }
    return false;
  },
});

defineAction('rest', {
  doc: '{"a":"rest"}', label: () => 'Resting',
  run(p, a, dt) { a.t = (a.t || 0) + dt; p.needs.energy = Math.min(100, p.needs.energy + dt * .05); return a.t >= (a.d || 60); },
});

defineAction('wander', {
  doc: '{"a":"wander"}', label: () => 'Wandering',
  run(p, a, dt) {
    if (!a.s) {
      for (let k = 0; k < 12; k++) { const x = Math.floor(p.x + rr(-9, 9)), y = Math.floor(p.y + rr(-9, 9)); if (walk(x, y) && setPathTo(p, x, y, false, 300)) { a.s = 'go'; break; } }
      if (!a.s) return true;
    }
    return moveAlong(p, dt);
  },
});

function socialRun(p, a, dt) {
  const q = personById(a.to); if (!q || !q.alive || q === p) return fail(p, a, 'that person was not there');
  if (!a.s) { a.s = 'go'; a.t = 0; a.rp = 0; }
  if (a.s === 'go') {
    a.rp += dt;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= 1.6) a.s = 'work';
    else {
      if (!p.path.length || a.rp > 30) { a.rp = 0; if (!setPathTo(p, Math.floor(q.x), Math.floor(q.y), true)) return fail(p, a, 'could not reach ' + q.name); }
      moveAlong(p, dt); a.go = (a.go || 0) + dt;
      if (a.go > 480) return fail(p, a, 'could not find ' + q.name);
      return false;
    }
  }
  a.t += dt; if (a.t < 20) return false;
  if (a.a === 'talk') speak(p, a.say || 'Hello.', a.tone, q.id);
  else if (a.a === 'give') {
    const it = a.item || 'fruit', n = Math.min(clamp(a.n || 2, 1, 6), inv(p, it));
    if (n <= 0) return fail(p, a, `had no ${it} to give`);
    addInv(p, it, -n); addInv(q, it, n); bumpRel(q, p.id, 8); bumpRel(p, q.id, 3);
    remember(q, `${p.name} gave me ${n} ${it}.`); remember(p, `I gave ${n} ${it} to ${q.name}.`); q.urgent = true;
    if (a.say) speak(p, a.say, 'kind', q.id);
  } else {
    speak(p, a.say || 'I enjoy being near you.', 'flirt', q.id);
    const ka = kinship(p, q), ok = !p.partner && !q.partner && age(p) >= 16 && age(q) >= 16 && Math.abs(age(p) - age(q)) < 20 && p.sex !== q.sex && ka < 2 && (ka === 0 || G.set.kin);
    if (ok && rel(p, q) >= 20 && rel(q, p) >= 15 && rnd() < .45 + rel(q, p) / 200) {
      p.partner = q.id; q.partner = p.id; bumpRel(p, q.id, 15); bumpRel(q, p.id, 15); p.mood += 15; q.mood += 15;
      remember(p, `${q.name} and I are partners now.`); remember(q, `${p.name} and I are partners now.`);
      chron(`${p.name} and ${q.name} became partners.`, 'b1'); emit('partners', p, q);
      p.urgent = q.urgent = true;   // where they live together is decided by sim/housing.js
    } else if (ok) bumpRel(q, p.id, 3);
  }
  return true;
}
defineAction('talk', { params: { to: TO, say: SAY160, tone: TONE }, doc: '{"a":"talk","to":ID,"say":"words","tone":"<tone>"}', label: () => 'Talking', run: socialRun });
defineAction('give', {
  params: { to: TO, item: { type: 'enum', required: true, values: GIVEABLE }, n: { type: 'int', min: 1, max: 6, default: 1 }, say: SAY160, tone: TONE },
  doc: '{"a":"give","to":ID,"item":"<item>","n":1-6}', label: () => 'Sharing', run: socialRun,
});
defineAction('court', { params: { to: TO, say: SAY160, tone: TONE }, doc: '{"a":"court","to":ID,"say":"words"}', label: () => 'Courting', run: socialRun });

defineAction('pray', {
  params: { say: { type: 'text', max: 200 } },
  doc: '{"a":"pray","say":"what you say to the terminal"}', label: () => 'Praying',
  run(p, a, dt) {
    if (!a.s) {
      const s = byType.shrine && byType.shrine[0];
      if (!s || !s.built) return fail(p, a, 'there was no terminal');
      // An altar nearer than the terminal will do (Phase 4): messages said there reach ORA too.
      const al = (byType.altar || []).filter(o => Math.hypot(o.x - p.x, o.y - p.y) + 6 < Math.hypot(s.x - p.x, s.y - p.y))
        .sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
      const to = al || s; a.at = al ? 'altar' : '';
      if (!setPathTo(p, to.x, to.y, true)) return fail(p, a, 'could not reach the terminal');
      a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') {
      if (!moveAlong(p, dt)) return false;
      a.s = 'work'; p.kneel = true;
      // A typed question (Phase 4: grief, a dispute, a decision, the world) or an everyday prayer.
      const typed = !a.say && rulePlans.typedPrayer ? rulePlans.typedPrayer(p) : null;
      const txt = String(a.say || (typed ? typed.text : prayerText(p))).slice(0, 220);
      p.bubble = { text: txt, until: G.T + 120 };
      G.inbox = G.inbox.filter(m => m.answered || m.pid !== p.id);
      G.inbox.push({ id: G.nextId++, pid: p.id, name: p.name, text: txt, t: G.T, answered: false, kind: typed ? typed.kind : 'other', ref: typed ? typed.ref : null, at: a.at || '' });
      p.lastPray = G.T; (p.prayed = p.prayed || []).push(txt); if (p.prayed.length > 14) p.prayed.shift();
      p.prayN = (p.prayN || 0) + 1; if (G.inbox.length > 60) G.inbox.shift();
      remember(p, 'I called ORA at the terminal.'); p.mood += 4;
      hooks.prayer(p);
    }
    a.t += dt; if (a.t >= 90) { p.kneel = false; return true; }
    return false;
  },
});

defineAction('other', {
  params: { text: { type: 'text', max: 120, default: 'something' } },
  doc: '{"a":"other","text":"anything else you decide to try, described briefly"}',
  label: a => a.text || 'Doing something',
  run(p, a, dt) {
    a.t = (a.t || 0) + dt;
    if (!a.s) { a.s = 1; p.bubble = { text: String(a.text || '…').slice(0, 120), until: G.T + 90 }; }
    if (a.t < 30) return false;
    // The world judge says what came of it (ai/judge.js, checked in sim/freeform.js); without it, the rules.
    if (a.text && p.src === 'ai' && hooks.judgeAction) hooks.judgeAction(p, a.text);
    else { remember(p, `I tried: ${String(a.text || 'something').slice(0, 100)}`, 3); p.mood += 1; }
    return true;
  },
});

// Feeding the reactor (Phase 15): bring biomass to the wreck and put it in. The reactor charges ORA's cells.
defineAction('fuel_reactor', {
  params: {},
  doc: '{"a":"fuel_reactor"}   (carry the biomass you have to the reactor in the wreck and feed it in: it powers ORA and the lights)',
  label: () => 'Feeding the reactor',
  run(p, a, dt) {
    const sh = byType.shrine && byType.shrine[0]; if (!sh) return fail(p, a, 'there was no reactor');
    if (inv(p, 'biomass') <= 0) return fail(p, a, 'had no biomass');
    if (!a.s) { if (!setPathTo(p, sh.x + 1, sh.y + 1, true)) return fail(p, a, 'could not reach the reactor'); a.s = 'go'; }
    if (a.s === 'go') { if (p.path.length && !moveAlong(p, dt)) return false; a.s = 'work'; a.t = 0; }
    a.t = (a.t || 0) + dt; if (a.t < 15) return false;
    const n = feed(p, inv(p, 'biomass'));
    if (n > 0) { addInv(p, 'biomass', -n); remember(p, `I fed ${n} biomass into the reactor. It hummed louder.`, 2); p.mood += 1; }
    else remember(p, 'The reactor was full: it could take no more biomass.', 2);
    return true;
  },
});

/* ---------- scripted actions (never chosen by AI) ---------- */
defineAction('raise', {
  ai: false, label: () => 'Repairing the terminal',
  run(p, a, dt) {
    const s = byType.shrine && byType.shrine[0]; if (!s || s.built) return true;
    if (!a.s) { if (!setPathTo(p, s.x, s.y, true)) return fail(p, a, 'could not reach the terminal'); a.s = 'go'; }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    s.prog += dt / 360;
    if (s.prog >= 1) {
      s.built = true; s.prog = 1; G.shrineBuilt = true; emit('built', s, p);
      chron('The crew brought the ship\'s terminal back online. ORA may now speak.', 'f1');
      hooks.toast('The terminal is online. You may now speak to them.');
      remember(p, 'We brought the ship\'s terminal back online. It hums quietly.'); p.mood += 10; p.urgent = true;
      return true;
    }
    return false;
  },
});

defineAction('attend', {
  ai: false, label: () => 'Walking to the terminal',
  run(p, a, dt) {
    if (!a.s) { const s = byType.shrine && byType.shrine[0]; if (!s || !s.built) return true; if (!setPathTo(p, s.x, s.y, true)) return true; a.s = 'go'; p.kneel = false; }
    if (a.s === 'go') {
      if (!moveAlong(p, dt)) return false;
      a.s = 'wait'; p.kneel = true; a.t = 0; p.path = [];
      if (G.convo && G.convo.pid === p.id) convoArrived();
    }
    if (a.s === 'wait') {
      p.held = true; a.t += dt;
      if (a.t > 900 || !G.convo || G.convo.pid !== p.id) { p.held = false; p.kneel = false; return true; }
    }
    return false;
  },
});
