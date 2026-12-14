// People: creation, inventory, relationships, family, birth and death.
import { W, H, rnd, rr, pick, clamp } from '../core/util.js';
import { G, ui, age, personById, chron, remember } from '../state.js';
import { itemCap, FOOD } from '../data/registry.js';
import { occ, walk } from '../world/terrain.js';
import { objById, byType, addObj, builtOn } from '../world/objects.js';
import { setPathTo } from '../world/path.js';
import { endConvo } from '../ai/shrine.js';
import { lifeBonus } from './health.js';
import { fillSkills } from './skills.js';
import { emit } from './life.js';

export const SKIN = ['#fde7d6', '#f9dcc4', '#f6d3b3', '#f1c7a5', '#ecbf9a'];   // light tones
export const HAIR = ['#2b1b12', '#5a3520', '#8a5a2b', '#d9a441', '#c2452d', '#e6e0d0', '#1a1a22'];
export const TUNIC = ['#d96a4a', '#5aa0d6', '#6cc070', '#e6b84a', '#a76bd1', '#e8e2c8', '#d6728f', '#4fc1b0'];

export function genName() {
  const on = ['b', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'r', 's', 't', 'v', 'z', 'br', 'kr', 'th', 'sh', 'ch', 'tr', 'gl'];
  const vo = ['a', 'e', 'i', 'o', 'u', 'ia', 'ea', 'ou', 'ai'];
  const en = ['', 'n', 'l', 'r', 's', 'k', 'm', 'th', 'na', 'ra', 'la', 'el', 'en'];
  for (let k = 0; k < 3000; k++) {
    let n = pick(on) + pick(vo) + (rnd() < .55 ? pick(on) + pick(vo) : '') + pick(en);
    n = n[0].toUpperCase() + n.slice(1);
    if (n.length < 3 || n.length > 9) continue;
    if (!G.names[n.toLowerCase()]) { G.names[n.toLowerCase()] = 1; return n; }
  }
  let i = 2, b = pick(on) + pick(vo) + pick(en); b = b[0].toUpperCase() + b.slice(1);
  while (G.names[(b + i).toLowerCase()]) i++;
  G.names[(b + i).toLowerCase()] = 1; return b + i;
}

export function mkPerson(o) {
  const p = Object.assign({
    id: G.nextId++, name: '', sex: 'm', born: G.T, x: 0, y: 0, path: [], plan: [], cur: null, src: 'rules',
    needs: { food: 90, thirst: 90, energy: 90, social: 60 }, health: 100, mood: 60,
    traits: { kind: rr(.15, .95), brave: rr(.15, .95), curious: rr(.15, .95), social: rr(.15, .95), temper: rr(.05, .85) }, faith: rr(.15, .65),
    know: [], inv: {}, mem: [], beliefs: [], rel: {}, parents: [], kids: [], partner: 0, home: 0, preg: null, lastBirth: -1e9, curse: 0, frail: 0,
    sickUntil: 0, angryUntil: 0, dreadUntil: 0, asleep: false, held: false, bubble: null, thought: '', mission: '', lastThink: -1e9, urgent: false,
    skin: pick(SKIN), hair: pick(HAIR), tunic: pick(TUNIC), life: 60 + rnd() * 30, carer: 0, alive: true, past: [], tier: 'routine', skill: fillSkills({}).skill, job: '', face: 1, hurtBy: '',
  }, o || {});
  if (!p.name) p.name = genName();
  if (typeof p.faith0 !== 'number') p.faith0 = p.faith;   // inborn faith: where it settles when not tended
  G.people.push(p); G.pmap.set(p.id, p);
  return p;
}

/* inventory */
export const inv = (p, k) => p.inv[k] || 0;
export function addInv(p, k, n) { p.inv[k] = clamp((p.inv[k] || 0) + n, 0, itemCap(k)); if (!p.inv[k]) delete p.inv[k]; }
export const foodCount = p => FOOD.reduce((s, k) => s + inv(p, k), 0);

/* relationships */
export function rel(p, q) { return p.rel[q.id || q] || 0; }
export function bumpRel(p, qid, d) { p.rel[qid] = clamp((p.rel[qid] || 0) + d, -100, 100); }
// 2 = parent/child or grandparent, 1 = siblings, 0 = not close kin
export function kinship(p, q) {
  if (p.parents.includes(q.id) || q.parents.includes(p.id)) return 2;
  if (p.parents.some(a => q.parents.includes(a))) return 1;
  for (const a of p.parents) { const pa = personById(a); if (pa && pa.parents.includes(q.id)) return 2; }
  for (const a of q.parents) { const pa = personById(a); if (pa && pa.parents.includes(p.id)) return 2; }
  return 0;
}
export function isFertile(p) { const a = age(p); return p.sex === 'f' && a >= 16 && a <= 42; }

/* surroundings */
// Who is near: people are put in 8 × 8 cells once per moment of game time (Phase 8: a big village asks this
// thousands of times a step). Someone may walk a few tiles during the step, so the cells searched reach a little
// further than r; the distance itself is always measured from where everyone stands now.
const CELL = 8, SLACK = 4;
let gridT = -1, gridWorld = null, gridN = -1;
const grid = new Map();
function buildGrid() {
  grid.clear(); gridT = G.T; gridWorld = G; gridN = G.people.length;
  for (const q of G.people) { const c = (Math.floor(q.y / CELL) + 1) * 64 + Math.floor(q.x / CELL) + 1; const l = grid.get(c); if (l) l.push(q); else grid.set(c, [q]); }
}
export function nearbyPeople(p, r) {
  if (gridT !== G.T || gridWorld !== G || gridN !== G.people.length) buildGrid();
  const out = [], R = r + SLACK;
  const x0 = Math.floor((p.x - R) / CELL), x1 = Math.floor((p.x + R) / CELL), y0 = Math.floor((p.y - R) / CELL), y1 = Math.floor((p.y + R) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const l = grid.get((cy + 1) * 64 + cx + 1); if (!l) continue;
    for (const q of l) if (q !== p && Math.abs(q.x - p.x) <= r && Math.abs(q.y - p.y) <= r && Math.hypot(q.x - p.x, q.y - p.y) <= r && G.pmap.get(q.id) === q) out.push(q);
  }
  return out;
}
export function nearestObj(p, type, ok, n) {
  // The n nearest, kept in a short sorted list as we go (no sort of the whole list: Phase 8, speed).
  const a = byType[type] || [], k = n || 1, best = [];
  for (const o of a) {
    const d = (o.x + .5 - p.x) ** 2 + (o.y + .5 - p.y) ** 2;
    if (best.length === k && d >= best[k - 1][0]) continue;
    if (ok && !ok(o)) continue;
    let i = best.length; while (i > 0 && best[i - 1][0] > d) i--;
    best.splice(i, 0, [d, o]); if (best.length > k) best.pop();
  }
  return best.map(v => v[1]);
}
// A target nobody could find a way to is skipped for a while, so one cut-off field or bush does not
// cost a full path search every tick (runtime only: not saved).
const NO_PATH_WAIT = 360;
const noPath = new Map();
let noPathWorld = null;   // the cache belongs to one world: ids start again at 1 in a new or loaded world
export function pathToNearest(p, type, ok, adj) {
  if (noPathWorld !== G) { noPath.clear(); noPathWorld = G; }
  const reachable = o => { const t = noPath.get(o.id); return !(t > G.T && t <= G.T + NO_PATH_WAIT) && (!ok || ok(o)); };
  for (const o of nearestObj(p, type, reachable, 3)) {
    if (setPathTo(p, o.x, o.y, adj !== false)) return o;
    noPath.set(o.id, G.T + NO_PATH_WAIT);
  }
  return null;
}

// Where someone lives. Moving in and out is decided by sim/housing.js.
export function homeOf(p) { const h = objById.get(p.home); return h && h.type === 'hut' ? h : null; }

/* life events */
export function birth(m) {
  const f = personById(m.preg.father);
  // A small village where the young are mostly of one sex has little future: the next child leans the other way,
  // the more so the more lopsided they are (Phase 8: seed 3 once had four women to eleven men). A big village
  // evens out by itself.
  const young = G.people.filter(q => age(q) < 30 && q !== m && q !== f), ms = young.filter(q => q.sex === 'm').length, fs = young.length - ms;
  const pM = young.length < 3 ? .5 : (!ms || !fs) ? (ms ? .15 : .85) : G.people.length < 60 ? .5 + .35 * (fs - ms) / young.length : .5;
  const kid = mkPerson({ sex: rnd() < pM ? 'm' : 'f', born: G.T, x: m.x, y: m.y, parents: [m.id].concat(f ? [f.id] : []) });
  const fa = f || m;
  for (const k in kid.traits) kid.traits[k] = clamp((m.traits[k] + fa.traits[k]) / 2 + rr(-.2, .2), .05, .98);
  kid.faith = kid.faith0 = clamp(((m.faith0 ?? m.faith) + (fa.faith0 ?? fa.faith)) / 2 + rr(-.15, .15), 0, 1);
  kid.skin = pick([m.skin, fa.skin]); kid.hair = pick([m.hair, fa.hair, pick(HAIR)]); kid.tunic = pick(TUNIC);
  kid.know = [];   // children learn by watching (sim/learning.js)
  kid.curse = (m.curse || fa.curse) && rnd() < .7 ? 1 : 0;
  kid.frail = f && kinship(m, f) === 1 ? 1 : 0;
  kid.life = 60 + rnd() * 30 - (kid.curse ? 10 : 0) - (kid.frail ? 6 : 0) + lifeBonus(m.know.concat(fa.know));
  kid.carer = m.id;
  kid.needs = { food: 70, thirst: 80, energy: 90, social: 60 }; kid.home = m.home; kid.rel[m.id] = 60; if (f) kid.rel[f.id] = 50;
  m.kids.push(kid.id); if (f) f.kids.push(kid.id);
  m.preg = null; m.lastBirth = G.T; G.stats.births++;
  remember(m, `I gave birth to ${kid.name}.`); m.mood += 15; m.urgent = true;
  if (f) { remember(f, `${m.name} gave birth to our child ${kid.name}.`); f.mood += 12; f.urgent = true; }
  chron(`${kid.name} is born to ${m.name}${f ? ' and ' + f.name : ''}.${kid.curse ? ' A shadow lies on the child.' : ''}`, 'b1');
  emit('birth', kid);
  // The only woman who could still bear children is spared more often: one unlucky birth should not end the island
  // in its first years (Phase 8: Eva died in childbirth in year 1 and seed 2 had only men left).
  const onlyMother = !G.people.some(q => q !== m && q.sex === 'f' && age(q) >= 12 && age(q) <= 42);
  if (rnd() < (.012 + (m.health < 50 ? .04 : 0)) * (onlyMother ? .1 : 1) && age(m) > 16) die(m, 'childbirth');
}

export function die(p, cause, away) {   // away: died beyond the sea (no grave here)
  if (!p.alive) return;
  p.alive = false; G.stats.deaths++;
  const a = age(p);
  chron(`${p.name} died at ${Math.floor(a)} (${cause})${away ? ' beyond the sea' : ''}.`, 'd1');
  G.dead.push({ id: p.id, name: p.name, born: p.born, died: G.T, cause, parents: p.parents, clan: p.clan || 0, gen: p.gen || 0 });
  if (G.dead.length > 400) G.dead.shift();
  emit('death', p, cause);
  // A grave where they fell, or on the nearest open ground that is no one's house or field (Phase 20).
  let gx = Math.floor(p.x), gy = Math.floor(p.y);
  if (!away && (occ[gy * W + gx] || builtOn(gx, gy))) { const g = graveSpot(gx, gy); if (g) [gx, gy] = g; }
  if (!away && !occ[gy * W + gx] && !builtOn(gx, gy) && G.objs.length < 4000 && G.dead.length < 200) addObj('grave', gx, gy, { name: p.name, y: Math.floor(a) });
  if (G.convo && G.convo.pid === p.id) endConvo(true);
  for (const q of G.people) {
    if (q === p || !q.alive) continue;
    if (q.partner === p.id) { q.partner = 0; q.mood -= 25; remember(q, `${p.name} died (${cause}). I am alone now.`); q.urgent = true; }
    else if (q.kids.includes(p.id) || p.kids.includes(q.id) || (q.rel[p.id] || 0) > 40) {
      q.mood -= 12; remember(q, `${p.name} died (${cause}).`);
      if (Math.hypot(q.x - p.x, q.y - p.y) < 14) q.urgent = true;
    }
    if (q.carer === p.id) q.carer = 0;
  }
  dropPerson(p);
}
function dropPerson(p) {
  const i = G.people.indexOf(p); if (i >= 0) G.people.splice(i, 1);
  G.pmap.delete(p.id);
  if (ui.sel === p.id) ui.sel = null;
  if (ui.follow === p.id) ui.follow = null;
}

// Someone leaves the village for good without dying (driven out). Their family stays and grieves.
export function leaveVillage(p, why) {
  if (!p.alive) return;
  p.alive = false;
  (G.gone || (G.gone = [])).push({ id: p.id, name: p.name, born: p.born, t: G.T, why, parents: p.parents, clan: p.clan || 0, gen: p.gen || 0 });
  if (G.gone.length > 100) G.gone.shift();
  if (G.convo && G.convo.pid === p.id) endConvo(true);
  for (const q of G.people) {
    if (q === p) continue;
    if (q.partner === p.id) { q.partner = 0; q.mood -= 20; remember(q, `${p.name} was ${why}. I am alone now.`); q.urgent = true; }
    else if (q.kids.includes(p.id) || p.kids.includes(q.id)) { q.mood -= 10; remember(q, `${p.name} was ${why}.`); }
    if (q.carer === p.id) q.carer = 0;
  }
  emit('left', p, why);
  dropPerson(p);
}


function graveSpot(x, y) {
  for (let r = 1; r <= 3; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++)
    if (Math.max(Math.abs(i), Math.abs(j)) === r && x + i > 0 && y + j > 0 && x + i < W - 1 && y + j < H - 1 && walk(x + i, y + j) && !occ[(y + j) * W + x + i] && !builtOn(x + i, y + j)) return [x + i, y + j];
  return null;
}
