// The alien world (ROADMAP Phase 16): the living things of Eden beyond the grazers of Phase 1.
// - Plants nobody has eaten: sweetroot (food), ashpod (poison), bloodcap (medicine), and snarevine, which cuts the
//   legs of whoever walks through it. Someone has to taste a plant before the colony knows what it is (taste),
//   unless ORA scans it first.
// - Shellbacks: big, slow, armoured grazers; much meat, and dangerous to hunt.
// - Night stalkers: predators. They hunt the grazers, and at night anyone alone in the dark, away from fire and
//   electric light. A spear may drive one off or kill it. ORA's defence field keeps them away.
// - Glowmite swarms rise from the water on warm evenings, eat stored fruit and bite; smoke drives them off.
// Everything met goes into ORA's encyclopedia (sim/codex.js).
import { W, H, K, rnd, rr, ri, pick } from '../core/util.js';
import { DAY, isNight, seasonIdx } from '../core/time.js';
import { G, age, remember, chron } from '../state.js';
import { ter, walk, free, T_GRASS, T_WATER } from '../world/terrain.js';
import { byType, addObj, objById, nearFire } from '../world/objects.js';
import { moveAlong } from '../world/path.js';
import { SPECIES, PLANTS, ANIMAL_SPECIES, PLANT_COUNT } from '../data/species.js';
import { addAnimal } from './ecology.js';
import { injure, catchIll, treat } from './health.js';
import { die, inv, addInv, pathToNearest } from './people.js';
import { defineAction, fail } from './actions.js';
import { skill } from './skills.js';
import { emit } from './life.js';
import { litHomes, shielded, lightR } from './power.js';
import { rulePlans } from './work.js';
import { codex, note, known, isDanger, untested } from './codex.js';
import { attuned } from './factions.js';

const sp = k => SPECIES[k];
const plantsOf = s => (byType.plant || []).filter(o => o.sp === s);
const MAXN = { sweetroot: 4, ashpod: 3, bloodcap: 3, snarevine: 0 };

/* ---------- the land at the landing ---------- */
function placePlant(s, far) {
  const sh = G.shrinePos || { x: W / 2, y: H / 2 };
  for (let k = 0; k < 60; k++) {
    let x, y;
    if (s === 'bloodcap' && (byType.tree || []).length) { const t = pick(byType.tree); x = t.x + ri(-1, 1); y = t.y + ri(-1, 1); }   // in the shade of trees
    else { x = ri(6, W - 7); y = ri(6, H - 7); }
    if (!free(x, y) || Math.hypot(x - sh.x, y - sh.y) < (far ? 25 * K : 9)) continue;
    if ((byType.plant || []).some(o => o.x === x && o.y === y)) continue;
    const o = addObj('plant', x, y, { sp: s, n: MAXN[s] });
    if (s === 'snarevine') for (let j = 0; j < 3; j++) { const a = x + ri(-1, 1), b = y + ri(-1, 1); if (free(a, b) && !(byType.plant || []).some(q => q.x === a && q.y === b)) addObj('plant', a, b, { sp: s, n: 0 }); }   // vines come in patches
    return o;
  }
  return null;
}
function spawnFar(kind, minD) {
  const sh = G.shrinePos || { x: W / 2, y: H / 2 };
  for (let k = 0; k < 60; k++) {
    const x = ri(8, W - 9), y = ri(8, H - 9);
    if (Math.hypot(x - sh.x, y - sh.y) < minD) continue;
    if (walk(x, y) && ter[y * W + x] === T_GRASS) return addAnimal(kind, x, y);
  }
  return null;
}
export function genPlants() { const A = K * K; for (const s of PLANTS) for (let i = 0; i < PLANT_COUNT[s] * A; i++) placePlant(s); }
export function genWildlife() {
  const A = K * K;
  genPlants();
  for (let i = 0; i < 4 * A; i++) spawnFar('shellback', 15);
  for (let i = 0; i < A; i++) spawnFar('stalker', 35 * K);
}

/* ---------- moving the animals and swarms that hunt ---------- */
function stepToward(o, tx, ty, d) {
  const dx = tx - o.x, dy = ty - o.y, L = Math.hypot(dx, dy); if (L < .01) return;
  const s = Math.min(d, L), a0 = Math.atan2(dy, dx);
  // Straight on if the way is open, else a little to either side (round a hut or a tree).
  for (const da of [0, .7, -.7, 1.4, -1.4]) {
    const nx = o.x + Math.cos(a0 + da) * s, ny = o.y + Math.sin(a0 + da) * s;
    if (o.fly ? nx > 0 && ny > 0 && nx < W && ny < H : walk(Math.floor(nx), Math.floor(ny))) { o.x = nx; o.y = ny; o.dir = a0 + da; return; }
  }
  o.dir = a0;
}
const lightOn = () => litHomes().length > 0;
// Somewhere a stalker will not go: near a lit fire, in the electric light round the wreck, inside.
function safeSpot(p) {
  if (p.inside) return true;
  if (nearFire(p, 7)) return true;
  const sh = G.shrinePos; if (sh && lightOn() && Math.hypot(p.x - sh.x, p.y - sh.y) < lightR() * .8) return true;
  return false;
}
function alone(p) { for (const q of G.people) if (q !== p && !q.inside && Math.abs(q.x - p.x) < 4 && Math.hypot(q.x - p.x, q.y - p.y) < 4) return false; return true; }

function attack(s, p) {
  const k = 'stalker', armed = inv(p, 'spear') > 0 && age(p) >= 16;
  note(k, sp(k).desc, p.name);
  if (armed && rnd() < .3 + .35 * skill(p, 'hunt')) {
    G.animals.splice(G.animals.indexOf(s), 1); addInv(p, 'meat', 5);
    note(k, 'A spear can kill one: its meat is tough but good.');
    remember(p, 'A night stalker came at me in the dark. I killed it with my spear.', 8); p.mood += 5;
    chron(`${p.name} killed a night stalker with a spear.`, 'f1');
    G.stats.stalkers = (G.stats.stalkers || 0) + 1; emit('stalker', p, true);
    return;
  }
  injure(p, armed ? 2 : 3, 'A night stalker sprang at me out of the dark.');
  s.flee = G.T + 180; s.fx = s.x - p.x; s.fy = s.y - p.y; s.ate = G.T;
  note(k, 'It attacks people who are alone in the dark. Fire and light keep it away.');
  G.stats.mauled = (G.stats.mauled || 0) + 1;
  emit('stalker', p, false);
  if (p.health <= 0 || (p.health < 25 && rnd() < .5)) die(p, 'killed by a night stalker');
  else { chron(`A night stalker attacked ${p.name} in the dark.`, 'd1'); for (const q of G.people) if (q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 25) remember(q, `A night stalker attacked ${p.name} in the dark.`, 6); }
}

function hourlyStalkers() {
  const night = isNight(G.T), sh = G.shrinePos, field = shielded(), wary = isDanger('stalker') ? .5 : 1;
  for (const s of G.animals.slice()) {
    if (s.kind !== 'stalker') continue;
    if (field && sh && Math.hypot(s.x - sh.x, s.y - sh.y) < 30) { stepToward(s, s.x + (s.x - sh.x), s.y + (s.y - sh.y), 4); continue; }   // ORA's defence field
    if (s.flee > G.T) continue;
    if (night) {
      let v = null, bd = 12 * 12;
      for (const p of G.people) { const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2; if (d < bd && p.alive && !safeSpot(p) && alone(p) && !attuned(p)) { bd = d; v = p; } }
      if (v) { stepToward(s, v.x, v.y, 5); if (Math.hypot(v.x - s.x, v.y - s.y) < 2.5 && rnd() < .15 * wary) attack(s, v); continue; }
    }
    if (G.T - (s.ate || 0) > 9 * DAY) {   // hungry: hunt a grazer (about four a year)
      let g = null, bd = 18 * 18;
      for (const a of G.animals) { if (a.kind === 'stalker') continue; const d = (a.x - s.x) ** 2 + (a.y - s.y) ** 2; if (d < bd) { bd = d; g = a; } }
      if (g) { stepToward(s, g.x, g.y, 3); if (Math.hypot(g.x - s.x, g.y - s.y) < 1.5 && rnd() < .25) { G.animals.splice(G.animals.indexOf(g), 1); s.ate = G.T; } }
      else if (rnd() < .05) s.ate = G.T;   // nothing to hunt: it lives on what it finds
    }
  }
}

/* ---------- glowmite swarms ---------- */
const FRUITY = ['fruit', 'berries', 'roots', 'dried'];
function spawnSwarm() {
  const sh = G.shrinePos || { x: W / 2, y: H / 2 };
  for (let k = 0; k < 80; k++) {
    const x = Math.floor(sh.x + rr(-40, 40)), y = Math.floor(sh.y + rr(-40, 40));
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || ter[y * W + x] !== T_WATER) continue;
    G.swarms.push({ id: G.nextId++, x: x + .5, y: y + .5, until: G.T + rr(.6, 1.4) * DAY, fly: true, dir: 0 });
    return;
  }
}
function hourlySwarms() {
  const sw = G.swarms || (G.swarms = []), s = seasonIdx(G.T), hod = Math.floor(G.T / 60) % 24;
  if (s === 1 && hod === 19 && sw.length < 3 && rnd() < .3) spawnSwarm();
  for (const w of sw.slice()) {
    if (G.T > w.until || s === 3) { sw.splice(sw.indexOf(w), 1); continue; }
    if (nearFire(w, 4)) { sw.splice(sw.indexOf(w), 1); note('glowmite', 'Smoke from a fire drives them off.'); continue; }
    let st = null, bd = 30 * 30;
    for (const o of byType.storage || []) { if (!FRUITY.some(k => (o.inv[k] || 0) > 0)) continue; const d = (o.x - w.x) ** 2 + (o.y - w.y) ** 2; if (d < bd) { bd = d; st = o; } }
    if (st) stepToward(w, st.x + .5, st.y + .5, 2.5); else { w.dir += rr(-1, 1); stepToward(w, w.x + Math.cos(w.dir) * 3, w.y + Math.sin(w.dir) * 3, 1.5); }
    if (st && Math.hypot(st.x + .5 - w.x, st.y + .5 - w.y) < 2) {
      let lost = 0; for (const k of FRUITY) { const n = Math.ceil((st.inv[k] || 0) * .1); if (n) { st.inv[k] -= n; lost += n; } }
      if (lost) { note('glowmite', 'They swarm the food stores and eat the fruit and roots kept there.'); G.stats.swarmed = (G.stats.swarmed || 0) + lost; }
    }
    for (const p of G.people) {
      if (p.inside || Math.abs(p.x - w.x) > 2.5 || Math.hypot(p.x - w.x, p.y - w.y) > 2.5 || rnd() > .3) continue;
      p.health -= 3; note('glowmite', sp('glowmite').desc, p.name); note('glowmite', 'Their bites sting and itch for days.');
      remember(p, 'A cloud of glowmites bit me all over.', 3);
      if (rnd() < .05) catchIll(p, 'fever');
    }
  }
}

/* ---------- snarevines ---------- */
function hourlyVines() {
  const vines = plantsOf('snarevine'); if (!vines.length) return;
  const ch = isDanger('snarevine') ? .04 : .35;
  for (const p of G.people) {
    if (p.inside || !p.path || !p.path.length || attuned(p)) continue;   // only those walking; the vines let the attuned by (Phase 18)
    const fx = Math.floor(p.x), fy = Math.floor(p.y);
    if (!vines.some(v => v.x === fx && v.y === fy) || rnd() > ch) continue;
    note('snarevine', sp('snarevine').desc, p.name); note('snarevine', sp('snarevine').learnt);
    codex().snarevine.safe = false;
    injure(p, 1, 'Snarevine barbs caught my legs and cut them.');
  }
}

/* ---------- seeing new things ---------- */
function instances(k) {
  const s = sp(k);
  if (s.animal) return G.animals.filter(a => a.kind === s.animal);
  if (k === 'glowmite') return G.swarms || [];
  if (s.obj === 'plant') return plantsOf(s.sp);
  return byType[s.obj] || [];
}
function sightings() {
  const c = codex(), unseen = Object.keys(SPECIES).filter(k => !c[k]); if (!unseen.length) return;
  const ps = G.people.filter(p => !p.inside && age(p) >= 6); if (!ps.length) return;
  const sample = ps.length > 24 ? Array.from({ length: 24 }, () => pick(ps)) : ps;
  for (const k of unseen) {
    const list = instances(k); if (!list.length) continue;
    for (const p of sample) {
      if (!list.some(o => Math.abs(o.x - p.x) < 6 && Math.abs(o.y - p.y) < 6)) continue;
      note(k, sp(k).desc, p.name); remember(p, `I saw something new: ${sp(k).name.toLowerCase()}. ${sp(k).desc}`, 4);
      break;
    }
  }
}

/* ---------- tasting a plant nobody has eaten ---------- */
export function tasted(p, k) {
  const s = sp(k); if (!s || !s.test) return null;
  note(k, s.desc, p.name);
  const e = codex()[k], first = e.safe === undefined;
  if (s.test === 'food') { p.needs.food = Math.min(100, p.needs.food + 20); e.safe = true; p.mood += 3; }
  else if (s.test === 'poison') { if (!catchIll(p, 'flux')) p.sickUntil = Math.max(p.sickUntil || 0, G.T + 3 * DAY); p.health -= 20; e.safe = false; p.mood -= 8; }
  else if (s.test === 'medicine') { treat(p, .5); e.safe = true; e.med = true; }
  note(k, `${s.learnt}${first ? ` (first tasted by ${p.name})` : ''}`);
  remember(p, `I tasted ${s.name.toLowerCase()}. ${s.learnt}`, first ? 8 : 4);
  if (first) {
    chron(`${p.name} tasted ${s.name.toLowerCase()}, which nobody had eaten before. ${s.learnt}`, s.test === 'poison' ? 'd1' : 'f1');
    for (const q of G.people) if (q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 20) remember(q, `${p.name} tasted ${s.name.toLowerCase()}. ${s.learnt}`, 5);
    G.stats.tasted = (G.stats.tasted || 0) + 1;
  }
  emit('tasted', p, k, s.test);
  return s.test;
}
defineAction('taste', {
  params: { what: { type: 'enum', required: true, values: () => untested() } },
  doc: '{"a":"taste","what":"<plant>"}   (eat a little of a plant nobody has tried: it may feed, heal or poison you; what you learn goes into ORA\'s encyclopedia)',
  label: a => `Tasting ${sp(a.what) ? sp(a.what).name.toLowerCase() : 'a plant'}`,
  run(p, a, dt) {
    const s = sp(a.what); if (!s || !s.test) return fail(p, a, 'did not know that plant');
    if (!a.s) { const o = pathToNearest(p, 'plant', q => q.sp === s.sp); if (!o) return fail(p, a, `found no ${s.name.toLowerCase()}`); a.oid = o.id; a.s = 'go'; a.t = 0; }
    if (a.s === 'go') { if (moveAlong(p, dt)) a.s = 'work'; else return false; }
    if (!objById.get(a.oid)) return fail(p, a, 'the plant was gone');
    a.t += dt; if (a.t < 10) return false;
    tasted(p, a.what);
    return true;
  },
});
// The rule brain: now and then a curious adult tries a plant; a hungry one with nothing to eat tries sooner.
rulePlans.taste = (p, hungry) => {
  if (age(p) < 14) return null;
  const list = untested(); if (!list.length) return null;
  if (rnd() >= (hungry ? .1 : .0004 * (.5 + p.traits.curious))) return null;
  return [{ a: 'taste', what: pick(list) }];
};

/* ---------- ORA's scan reads the plants it covers ---------- */
export function scanLife(x, y, r) {
  const found = [];
  for (const o of byType.plant || []) {
    if (Math.hypot(o.x - x, o.y - y) > r) continue;
    const k = PLANTS.find(q => sp(q).sp === o.sp); if (!k || found.includes(k)) continue;
    found.push(k); note(k, sp(k).desc, 'ORA');
    const e = codex()[k];
    if (sp(k).test && e.safe === undefined) { e.safe = sp(k).test !== 'poison'; if (sp(k).test === 'medicine') e.med = true; note(k, `${sp(k).learnt} (ORA's scan)`); }
  }
  for (const a of G.animals) { if (Math.hypot(a.x - x, a.y - y) > r) continue; const k = ANIMAL_SPECIES[a.kind]; if (k && !known(k)) note(k, sp(k).desc, 'ORA'); }
  return found;
}

/* ---------- once an hour, once a day ---------- */
export function hourlyWildlife() {
  hourlyStalkers(); hourlySwarms(); hourlyVines();
  if (isNight(G.T) && rnd() < .15 && G.animals.some(a => a.kind === 'stalker')) emit('howl');   // far off, in the dark
  if (Math.floor(G.T / 60) % 3 === 0) sightings();
}
export function dailyWildlife() {
  const s = seasonIdx(G.T);
  if (s <= 1) for (const o of byType.plant || []) if (o.n < (MAXN[o.sp] || 0) && rnd() < .06) o.n++;
  // A plant that is gone from the land comes back from the wild parts, far from the people.
  for (const k of PLANTS) if (!plantsOf(sp(k).sp).length && rnd() < .05) for (let i = 0; i < 3; i++) placePlant(sp(k).sp, true);
}
export const plantCount = s => plantsOf(s).length;
