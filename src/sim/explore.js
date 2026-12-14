// Beyond the sea (ROADMAP Phase 5, steps 34 and 36–38): boats, voyages, what the village knows of the world,
// colonies simulated at a lower level of detail, trade and quarrels between settlements, and coins.
//
// G.world = {
//   known { regionKey: { t, by [ids who saw it], home } }   the village's knowledge of the world (fog of war)
//   charted { regionKey: t }    drawn on maps: never forgotten (needs the maps knowledge)
//   names { regionKey: name }   lands the villagers named
//   found { regionKey: [resource] }   ores and riches they found
//   parties [Party]    people on a voyage: taken out of the village while away, their full selves kept here
//   settlements [Settlement]   colonies: whole villages simulated once a day as numbers and short records
//   routes { 'a>b': { n, level } }   ways between regions, worn by travel (step 39): trails, then roads
//   camps { 'regionKey|good': Camp }   work camps in the near lands (Phase 12): { k, good, name, level, trips, brought, founded, last }
//   nextId, voyages, trades, coins, anims (boats seen leaving and landing, for the screen)
// }
// A region is only known while someone alive who saw it remembers (or it is charted, or a colony is near):
// explorers who die take their knowledge with them unless the village can draw maps.
import { rnd, rr, pick, clamp, W, H } from '../core/util.js';
import { shielded } from './power.js';
import { DAY, YEAR, seasonIdx, hourOf, doyOf } from '../core/time.js';
import { G, ui, age, personById, chron, remember, hooks } from '../state.js';
import { BIOMES, RESOURCES, BOATS, BOAT_ORDER, PARTY_KINDS, LAND_FORMS, SETTLEMENT_FORMS, CAMPS, CAMP_PRICE, CAMP_DAYS } from '../data/world.js';
import { KNOWLEDGE, resources, learn } from '../data/knowledge.js';
import { FOOD } from '../data/registry.js';
import { PROJECTS } from '../data/society.js';
import { byType, objById, addObj, delObj } from '../world/objects.js';
import { seaShore, occ } from '../world/terrain.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { setWorldSeed, regionK, key, unkey, dist, macroPath, reachable, biomeOf } from '../world/macro.js';
import { villageKnows } from './tech.js';
import { mkPerson, die, genName, kinship } from './people.js';
import { word, addStory } from './culture.js';
import { rulePlans } from './work.js';
import { createSite } from './sites.js';
import { religionOf, religionById, mainReligion, followers, the } from './faith.js';
import { foodYears } from './food.js';
import { scarcity, priceOf, noteImport } from './market.js';
import { walled } from './growth.js';
import { forestThin } from './planner.js';

const ADULT = 16, EDEN = '0,0';
const Wd = () => G.world;
const ageAt = r => (G.T - r.born) / YEAR;
const names = ps => ps.length <= 2 ? ps.map(p => p.name).join(' and ') : `${ps.slice(0, 2).map(p => p.name).join(', ')} and ${ps.length - 2} more`;

export function initWorld() {
  G.world = { known: {}, charted: {}, names: {}, found: {}, parties: [], settlements: [], routes: {}, camps: {}, nextId: 1, voyages: 0, trades: 0, coins: 0, anims: [] };
  setWorldSeed(G.seed || 1337);
  see(EDEN, [], 1, true);
}
export function restoreWorldState() {
  if (!G.world) initWorld();
  setWorldSeed(G.seed || 1337);
  G.world.anims = [];
  if (!G.world.camps) G.world.camps = {};
}

// ---- what the village knows (step 36) ----
function see(k, ids, radius, home) {
  const [x, y] = unkey(k), K = Wd().known;
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const r = regionK(key(x + dx, y + dy)); if (!r) continue;
    const e = K[r.k] || (K[r.k] = { t: G.T, by: [] });
    if (home) e.home = true;
    for (const id of ids) if (!e.by.includes(id)) { e.by.push(id); if (e.by.length > 8) e.by.shift(); }
  }
}
export const isKnown = k => !!Wd().known[k];
export const knownCount = () => Object.keys(Wd().known).length;
function livingIds() {
  const s = new Set(G.people.map(p => p.id));
  for (const pt of Wd().parties) for (const p of pt.crew) s.add(p.id);
  for (const st of Wd().settlements) for (const r of st.people) s.add(r.id);
  return s;
}
// Regions nobody alive remembers are forgotten, unless they are charted or a colony lives nearby.
function forget() {
  const W_ = Wd(), alive = livingIds(), near = new Set();
  for (const s of W_.settlements) if (!s.gone) { const [x, y] = unkey(s.k); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) near.add(key(x + dx, y + dy)); }
  let lost = 0, named = null;
  for (const [k, e] of Object.entries(W_.known)) {
    if (e.home || W_.charted[k] || near.has(k)) continue;
    e.by = e.by.filter(id => alive.has(id));
    if (!e.by.length) { delete W_.known[k]; lost++; if (W_.names[k]) named = W_.names[k]; }
  }
  if (named) chron(`No one alive remembers the way to ${named} any more.`, '');
  return lost;
}

// ---- boats (step 37) ----
export function bestBoat() { let b = null; for (const k of BOAT_ORDER) if (villageKnows(BOATS[k].know)) b = k; return b; }
const boatObjs = () => byType.boat || [];
const idleBoat = n => boatObjs().filter(o => !o.party && BOATS[o.boat].crew >= n).sort((a, b) => BOATS[b.boat].crew - BOATS[a.boat].crew)[0] || null;
function wantBoat(type) {
  if ((byType.site || []).some(s => s.kind === 'boat')) return;
  const sh = (byType.shrine || [])[0]; if (!sh) return;
  const s = createSite('boat', [], sh.x, sh.y); if (!s) return;
  s.need = Object.assign({}, BOATS[type].cost); s.extra = { boat: type };
}

// ---- storage ----
const stores = () => byType.storage || [];
function takeFood(n) {
  let got = 0;
  for (const s of stores()) for (const k of FOOD) { const t = Math.min(n - got, s.inv[k] || 0); if (t > 0) { s.inv[k] -= t; got += t; } if (got >= n) return got; }
  return got;
}
function storeGoods(goods) {
  const s = stores()[0];
  for (const [k, n] of Object.entries(goods)) { if (!n) continue; if (s) s.inv[k] = (s.inv[k] || 0) + n; }
  return !!s;
}
export const villageHas = item => stores().some(s => (s.inv[item] || 0) > 0) || G.people.some(p => (p.inv[item] || 0) > 0)
  || Wd().settlements.some(s => !s.gone && s.goods && s.goods[item] > 0);
// Knowledge that `needs` an ore can be found once the ore is in the village (data/knowledge.js).
resources.has = needs => { const r = Object.entries(RESOURCES).find(([, d]) => d.unlocks === needs); return !!r && !!G.world && villageHas(r[1].item); };

// ---- parties ----
const BUDGET = { raft: 16, canoe: 26, sail: 60, galley: 90 };
function newParty(kind, boat, crew, target, extra) {
  const W_ = Wd();
  const pt = Object.assign({ id: W_.nextId++, kind, boat: boat.boat, boatId: boat.id, crew: [], wait: crew.map(p => p.id), target, path: null, step: 0, nextT: 0, state: 'gather', t: G.T, leg: 'out', seen: {}, found: [], goods: {}, migrants: [], dead: [] }, extra || {});
  boat.party = pt.id;
  for (const p of crew) { p.voyage = pt.id; p.aboard = false; p.plan = []; p.cur = null; p.path = []; remember(p, `I am to go over the water with the ${PARTY_KINDS[kind].label}.`); }
  W_.parties.push(pt);
  return pt;
}
// Crew walk to the boat and wait there (called from sim/behaviour.js before anything else they would do).
rulePlans.voyage = (p, dt) => {
  const pt = Wd().parties.find(x => x.id === p.voyage && x.state === 'gather');
  const b = pt && objById.get(pt.boatId);
  if (!pt || !b) { p.voyage = 0; p.aboard = false; return false; }
  p.asleep = false; p.inside = 0;
  if (p.aboard) return true;
  if (Math.max(Math.abs(p.x - b.x - .5), Math.abs(p.y - b.y - .5)) <= 1.6) { p.aboard = true; p.path = []; return true; }
  if (!p.path.length && !setPathTo(p, b.x, b.y, true)) { p.voyage = 0; return false; }
  moveAlong(p, dt); return true;
};

function depart(pt) {
  const b = objById.get(pt.boatId), kind = PARTY_KINDS[pt.kind];
  const crew = pt.wait.map(personById).filter(p => p && p.voyage === pt.id && p.aboard);
  for (const id of pt.wait) { const p = personById(id); if (p && !crew.includes(p)) { p.voyage = 0; p.aboard = false; } }
  const route = b && crew.length >= kind.min && macroPath(EDEN, pt.target, pt.boat, Wd().routes);
  if (!route) { for (const p of crew) { p.voyage = 0; p.aboard = false; } if (b) b.party = 0; pt.state = 'done'; return; }
  pt.path = route.path; pt.days = route.days;
  // Food for the way out and back (they forage where they land).
  pt.food = takeFood(Math.ceil(crew.length * Math.min(route.days * 2, 20) * .5));
  for (const p of crew) {
    for (const q of G.people) if (q.carer === p.id && !crew.includes(q)) q.carer = q.parents.map(personById).find(z => z && !crew.includes(z))?.id || 0;
    leaveForVoyage(p);
  }
  pt.crew = crew; pt.boatAt = { x: b.x, y: b.y }; b.party = 0; delObj(b);
  pt.state = 'away'; pt.step = 0; pt.nextT = G.T + stepDays(pt, 0) * DAY; pt.departed = G.T;
  anim(pt.boatAt, pt.boat, -1);
  const where = pt.kind === 'trade' || pt.kind === 'colony' && pt.toName ? pt.toName : Wd().names[pt.target];
  chron(`${names(crew)} ${kind.verb}${where ? ` (${where})` : ''} on ${BOATS[pt.boat].label === 'raft' ? 'a raft' : 'a ' + BOATS[pt.boat].label}.`, 'f1');
  if (!G.firsts.voyage) { G.firsts.voyage = 1; hooks.toast(`${crew[0].name} puts out to sea: the first voyage beyond Eden.`); }
}
function leaveForVoyage(p) {
  const i = G.people.indexOf(p); if (i >= 0) G.people.splice(i, 1);
  G.pmap.delete(p.id);
  if (ui.sel === p.id) ui.sel = null; if (ui.follow === p.id) ui.follow = null;
  p.path = []; p.cur = null; p.plan = []; p.inside = 0; p.siteId = 0; p.job = '';
}
function landPerson(p, x, y) {
  p.x = x + .5; p.y = y + .5; p.voyage = 0; p.aboard = false; p.path = []; p.cur = null; p.plan = []; p.urgent = true;
  p.needs.food = Math.max(p.needs.food, 55); p.needs.thirst = Math.max(p.needs.thirst, 55);
  G.people.push(p); G.pmap.set(p.id, p);
}
function stepDays(pt, i) {
  const a = regionK(pt.path[i]), b = regionK(pt.path[i + 1]); if (!b) return 0;
  const B = BOATS[pt.boat], r = Wd().routes[[a.k, b.k].sort().join('>')];
  let c = b.land ? biomeOf(b).cost : 1 / B.speed;
  if (a.x !== b.x && a.y !== b.y) c *= 1.4;
  if (r && r.level) c *= r.level >= 2 ? .5 : .75;
  return c;
}
function anim(at, boat, dir) { Wd().anims.push({ x: at.x, y: at.y, boat, dir, t: G.T }); if (Wd().anims.length > 6) Wd().anims.shift(); }

export function updateParties() {
  for (const pt of Wd().parties) {
    if (pt.state === 'gather') {
      const all = pt.wait.every(id => { const p = personById(id); return !p || p.voyage !== pt.id || p.aboard; });
      if ((all && hourOf(G.T) >= 6 && hourOf(G.T) < 18) || G.T - pt.t > DAY) depart(pt);
    } else if (pt.state === 'away' || pt.state === 'stay') {
      let guard = 0;
      while (pt.state !== 'done' && pt.nextT <= G.T && guard++ < 20) {
        if (pt.state === 'stay') { pt.state = 'away'; afterStay(pt); continue; }
        advance(pt);
      }
    }
  }
  Wd().parties = Wd().parties.filter(pt => pt.state !== 'done');
}
function advance(pt) {
  const W_ = Wd(), from = pt.path[pt.step]; pt.step++;
  const k = pt.path[pt.step], reg = regionK(k); pt.pos = k;
  const rk = [from, k].sort().join('>'), r = W_.routes[rk] || (W_.routes[rk] = { n: 0, level: 0 });
  r.n++; if (r.level === 0 && r.n >= 12) r.level = 1;
  hardships(pt, reg); if (pt.state === 'done') return;
  const rad = reg.biome === 'mountains' || reg.biome === 'hills' ? 2 : 1;
  const [x, y] = unkey(k);
  const spot = (n, res) => { if (!pt.found.some(f => f.k === n.k && f.res === res) && !(W_.found[n.k] || []).includes(res)) pt.found.push({ res, k: n.k }); };
  for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
    const n = regionK(key(x + dx, y + dy)); if (!n) continue;
    pt.seen[n.k] = 1;
    // Ore is found where they land, and sometimes spotted in the land they can see from there.
    if (n.land && n.res.length && (n === reg ? reg.land : rnd() < .25)) for (const res of n.res) spot(n, res);
  }
  if (pt.step >= pt.path.length - 1) arrive(pt);
  else pt.nextT += stepDays(pt, pt.step) * DAY;
}
// The sea and the wild: storms, wounds, sickness, old age.
function hardships(pt, reg) {
  const b = biomeOf(reg), B = BOATS[pt.boat], winter = seasonIdx(G.T) === 3 ? 2 : 1;
  const lose = (p, cause) => { pt.crew = pt.crew.filter(q => q !== p); pt.dead.push(p.name); die(p, cause, true); };
  if (!reg.land) {
    if (rnd() < B.risk * (reg.biome === 'deep' ? 1 : .2) * winter) {
      if (rnd() < .2) { const all = pt.crew.slice(); for (const p of all) lose(p, 'lost at sea'); }
      else if (pt.crew.length) lose(pick(pt.crew), 'drowned');
    }
  } else if (rnd() < b.danger * b.cost * winter) {
    const p = pick(pt.crew);
    if (p) { if (rnd() < .2) lose(p, b.label === 'desert' ? 'thirst' : 'wounds'); else { p.injury = { until: G.T + 6 * DAY, sev: 1 }; p.health -= 10; remember(p, `I was hurt in the ${b.label}.`); } }
  }
  for (const p of pt.crew.slice()) if (age(p) > p.life && rnd() < .02) lose(p, 'old age');
  if (!pt.crew.length) {
    pt.state = 'done';
    chron(`The ${PARTY_KINDS[pt.kind].label} who left on ${BOATS[pt.boat].label === 'raft' ? 'a raft' : 'a ' + BOATS[pt.boat].label} never came back.`, 'd1');
  }
}

function arrive(pt) {
  if (pt.leg === 'home') return returnHome(pt);
  const k = pt.target;
  if (pt.kind === 'explore') {
    const used = (G.T - pt.departed) / DAY, budget = BUDGET[pt.boat];
    const next = used < budget / 2 && frontier(k, pt.boat, budget / 2 - used, pt.seen);
    if (next) { const r = macroPath(k, next, pt.boat, Wd().routes); if (r) { pt.path = r.path; pt.step = 0; pt.target = next; pt.nextT = G.T + stepDays(pt, 0) * DAY; return; } }
    return goHome(pt);
  }
  if (pt.kind === 'colony') return foundSettlement(pt);
  if (pt.kind === 'trade') { const s = Wd().settlements.find(x => x.id === pt.to); if (s && !s.gone) tradeWith(pt, s); return stay(pt, 1); }
  if (pt.kind === 'ore') return stay(pt, 3);
  if (pt.kind === 'camp') return stay(pt, CAMP_DAYS);
  goHome(pt);
}
function stay(pt, days) { pt.state = 'stay'; pt.nextT = G.T + days * DAY; }
function afterStay(pt) {
  if (pt.kind === 'camp') campWork(pt);
  if (pt.kind === 'ore') {
    const reg = regionK(pt.target), res = (reg.res.find(r => r === pt.res) || reg.res[0]);
    if (res) { const n = pt.crew.length * 3; pt.goods[RESOURCES[res].item] = (pt.goods[RESOURCES[res].item] || 0) + n; for (const p of pt.crew) remember(p, `We dug ${RESOURCES[res].label} far from home.`); }
  }
  goHome(pt);
}
function goHome(pt) {
  const r = macroPath(pt.pos || pt.target, EDEN, pt.boat, Wd().routes);
  if (!r) { pt.state = 'done'; chron(`The ${PARTY_KINDS[pt.kind].label} could not find the way home and stayed beyond the sea.`, 'd1'); return; }
  pt.leg = 'home'; pt.path = r.path; pt.step = 0; pt.nextT = G.T + stepDays(pt, 0) * DAY;
  if (pt.path.length < 2) returnHome(pt);
}
function landingTile(near) {
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !occ[y * W + x];
  if (near && ok(near.x, near.y)) return near;
  const sh = (byType.shrine || [])[0] || { x: W / 2, y: H / 2 };
  return (seaShore.filter(([x, y]) => ok(x, y)).sort((a, b) => Math.hypot(a[0] - sh.x, a[1] - sh.y) - Math.hypot(b[0] - sh.x, b[1] - sh.y))[0] || [sh.x, sh.y + 2]).reduce((o, v, i) => (i ? (o.y = v) : (o.x = v), o), {});
}
function returnHome(pt) {
  const W_ = Wd(), at = landingTile(pt.boatAt);
  const b = addObj('boat', at.x, at.y, { boat: pt.boat });
  const land = landingTile(null), ids = pt.crew.map(p => p.id);
  for (const p of pt.crew) { landPerson(p, land.x, land.y); remember(p, `We came home over the water after ${Math.round((G.T - pt.departed) / DAY)} days.`); p.mood = Math.min(100, p.mood + 15); }
  for (const r of pt.migrants) { const p = fromRecord(r, true); p.x = land.x + .5; p.y = land.y + .5; remember(p, `I came to Eden from ${r.from}.`); }
  anim(at, pt.boat, 1);
  // What they saw becomes what the village knows; with maps it is drawn and kept.
  const newly = Object.keys(pt.seen).filter(k => !W_.known[k]);
  for (const k of Object.keys(pt.seen)) { see(k, ids, 0); if (villageKnows('maps')) W_.charted[k] = G.T; }
  const finds = [];
  for (const f of pt.found) { const l = W_.found[f.k] || (W_.found[f.k] = []); if (!l.includes(f.res)) { l.push(f.res); finds.push(f); nameLand(f.k); } }
  const firstLand = newly.map(regionK).find(r => r && r.land);
  if (firstLand) nameLand(firstLand.k);
  storeGoods(pt.goods);
  if (Object.values(pt.goods).some(n => n > 0)) noteImport(pt.kind === 'trade' ? 'colony' : pt.kind === 'camp' ? 'camp' : 'ore', pt.goods);
  W_.voyages++;
  pt.state = 'done';
  const days = Math.round((G.T - pt.departed) / DAY), who = pt.crew.length ? names(pt.crew) : 'No one';
  let msg = `${who} came home after ${days} days beyond the sea`;
  if (pt.dead.length) msg += `; ${pt.dead.join(', ')} did not`;
  if (newly.length) msg += `. They saw ${newly.length} lands and waters no one knew`;
  if (finds.length) msg += `, and found ${finds.map(f => `${RESOURCES[f.res].label} in ${W_.names[f.k]}`).join(', ')}`;
  const g = Object.entries(pt.goods).filter(([, n]) => n > 0);
  if (g.length) msg += `. They brought ${g.map(([k, n]) => `${n} ${k.replace('_', ' ')}`).join(', ')}`;
  chron(msg + '.', 'f1');
  if (finds.length || (firstLand && W_.voyages <= 3)) {
    const place = finds.length ? W_.names[finds[0].k] : W_.names[firstLand.k];
    if (pt.crew[0] && place) addStory('voyage', { who: pt.crew[0].name, n: String(days), thing: place });
  }
  if (pt.crew.length) hooks.toast(`${pt.crew[0].name} and the ${PARTY_KINDS[pt.kind].label} are home${finds.length ? ' with news of ' + RESOURCES[finds[0].res].label : ''}.`);
}
// A name for a land, in the village's own words.
export function nameLand(k) {
  const W_ = Wd(); if (k === EDEN) return 'Eden'; if (W_.names[k]) return W_.names[k];
  const reg = regionK(k); if (!reg || !reg.land) return null;
  const form = { coast: 1, forest: 3, hills: 2, mountains: 6, marsh: 7, grass: 5, steppe: 5 }[reg.biome];
  const f = form != null ? LAND_FORMS[form] : pick(LAND_FORMS);
  const w = word(2); W_.names[k] = f.replace('{w}', w[0].toUpperCase() + w.slice(1));
  return W_.names[k];
}

// ---- choosing where to go ----
function frontier(from, boat, maxDays, extraSeen) {
  const re = reachable(from, boat, maxDays, Wd().routes), K = Wd().known;
  let best = null, bs = 1e9;
  for (const [k, d] of re) {
    if (K[k] || (extraSeen && extraSeen[k])) continue;
    const reg = regionK(k); if (!reg.land) continue;
    const s = d + rnd() * 3; if (s < bs) { bs = s; best = k; }
  }
  return best;
}
function neededOre() {
  const out = [];
  for (const [rk, d] of Object.entries(RESOURCES)) {
    if (!d.unlocks || villageHas(d.item)) continue;
    const k = Object.keys(KNOWLEDGE).find(x => KNOWLEDGE[x].needs === d.unlocks);
    if (k && !villageKnows(k) && G.people.some(p => KNOWLEDGE[k].prereq.every(q => p.know.includes(q)))) out.push(rk);
  }
  return out;
}
function oreTarget(boat) {
  const want = neededOre(); if (!want.length) return null;
  const re = reachable(EDEN, boat, BUDGET[boat] / 2, Wd().routes);
  let best = null;
  for (const [k, l] of Object.entries(Wd().found)) for (const res of l) if (want.includes(res) && re.has(k) && (!best || re.get(k) < best.d)) best = { k, res, d: re.get(k) };
  return best;
}
function colonySite(boat, crewN) {
  const re = reachable(EDEN, boat, BUDGET[boat] / 2, Wd().routes), taken = Wd().settlements.filter(s => !s.gone).map(s => unkey(s.k));
  let best = null, bs = -1e9;
  for (const [k, d] of re) {
    if (!isKnown(k) || k === EDEN) continue;
    const reg = regionK(k); if (!reg.land || dist(reg.x, reg.y) < 2) continue;
    if (taken.some(([x, y]) => Math.max(Math.abs(x - reg.x), Math.abs(y - reg.y)) < 3)) continue;
    const s = biomeOf(reg).food * 4 + reg.res.length * 1.5 + ((Wd().found[k] || []).length) - d * .15 + rnd();
    if (s > bs) { bs = s; best = k; }
  }
  return biomeOf(regionK(best || EDEN)).food >= .45 ? best : null;
}

// ---- work camps (Phase 12, step 61) ----
// A good the village is short of, from land it knows and can reach: { k, good, d } or null. A camp already in use
// is preferred (the way is known, the work is set up); wood counts as short while the island's forest is thin.
const campKnown = c => !c.know || villageKnows(c.know);
export function campWish(boat, extra) {
  const W_ = Wd(), want = {};
  for (const [g, c] of Object.entries(CAMPS)) {
    if (!campKnown(c)) continue;
    const sc = scarcity(CAMP_PRICE[g]) * (g === 'wood' && forestThin() ? 1.6 : 1);
    if (sc >= 1.25) want[g] = sc;
  }
  if (!Object.keys(want).length) return null;
  const re = reachable(EDEN, boat, BUDGET[boat] / 2, W_.routes);
  let best = null, bs = -1e9;
  for (const [k, d] of re) {
    if (!isKnown(k) || k === EDEN) continue;
    const reg = regionK(k); if (!reg.land) continue;
    if (liveSettlements().some(s => s.k === k)) continue;              // a colony lives there: trade with it instead
    for (const [g, sc] of Object.entries(want)) {
      if (!CAMPS[g].biomes.includes(reg.biome)) continue;
      if (W_.parties.some(pt => pt.kind === 'camp' && pt.target === k && pt.good === g)) continue;
      const s_ = sc * (W_.camps[k + '|' + g] ? 1.3 : 1) - d * .08 + (extra ? 0 : rnd() * .1);
      if (s_ > bs) { bs = s_; best = { k, good: g, d }; }
    }
  }
  return best;
}
export const campOf = (k, g) => Wd().camps[k + '|' + g];
export const liveCamps = () => Object.values((G.world && G.world.camps) || {});
export const campTitle = c => `${CAMPS[c.good].label} ${c.level >= 3 ? '(an outpost)' : c.level >= 2 ? '(a lodge)' : ''}`.trim();
function campWork(pt) {
  const W_ = Wd(), g = pt.good, C = CAMPS[g], key_ = pt.target + '|' + g;
  const c = W_.camps[key_] || (W_.camps[key_] = { k: pt.target, good: g, name: nameLand(pt.target), level: 0, trips: 0, brought: 0, founded: G.T, last: G.T });
  const n = Math.min(BOATS[pt.boat].cargo, Math.round(pt.crew.length * C.rate * CAMP_DAYS * (1 + .25 * c.level)));
  if (n > 0) pt.goods[g] = (pt.goods[g] || 0) + n;
  c.trips++; c.last = G.T; c.brought += n; if (c.trips % 3 === 0 && c.level < 4) c.level++;
  for (const p of pt.crew) remember(p, `We ${C.verb} in ${c.name} for ${CAMP_DAYS} days.`);
  if (c.trips === 1) chron(`${names(pt.crew)} set up a ${C.label} in ${c.name}, over the water.`, 'f1');
  else if (c.trips === 9) chron(`The ${C.label} in ${c.name} has become an outpost: crews go there every year.`, '');
}

// ---- crews ----
const ready = p => age(p) >= ADULT && age(p) <= 50 && !p.preg && !p.voyage && !p.injury && p.health > 60 && !(p.duty > G.T)
  && !G.people.some(q => q.carer === p.id && age(q) < 3);
function explorers(n) {
  return G.people.filter(ready).sort((a, b) => (b.traits.brave + b.traits.curious + (b.partner ? 0 : .5)) - (a.traits.brave + a.traits.curious + (a.partner ? 0 : .5))).slice(0, n);
}
// A work crew: grown, fit people who are not the village's healers or priests.
function workers(n) {
  return G.people.filter(p => ready(p) && p.job !== 'healer' && p.job !== 'priest').sort((a, b) => (b.traits.brave + (b.partner ? 0 : .3) + (b.job === 'woodcutter' ? .5 : 0)) - (a.traits.brave + (a.partner ? 0 : .3) + (a.job === 'woodcutter' ? .5 : 0))).slice(0, n);
}
// Settlers: families, led by someone with a reason to go.
// Never more than a third of the village (at least six): a galley holds 30, and a sect that took 28 of 32 people
// left Eden almost empty (found with a taught run in Phase 19).
function settlers(n, lead, religion) {
  n = Math.min(n, Math.max(6, Math.floor(G.people.length / 3)));
  const out = [], add = p => { if (p && !out.includes(p) && out.length < n && !p.voyage) out.push(p); };
  const fam = p => { add(p); add(personById(p.partner)); for (const id of p.kids) { const k = personById(id); if (k && age(k) < ADULT) add(k); } };
  if (lead) fam(lead);
  const pool = G.people.filter(p => age(p) >= ADULT && age(p) <= 45 && !p.voyage && !p.preg && p !== lead && (!religion || p.religion === religion))
    .sort((a, b) => (b.traits.brave + b.traits.curious + (!b.home ? 1 : 0)) - (a.traits.brave + a.traits.curious + (!a.home ? 1 : 0)));
  for (const p of pool) { if (out.length >= n) break; if (out.length + 2 + p.kids.length > n && p.partner) continue; fam(p); }
  return out;
}

// ---- deciding to go (once a day) ----
export function planVoyages() {
  const W_ = Wd(), boat = bestBoat(); if (!boat || !G.people.length) return;
  const adults = G.people.filter(p => age(p) >= ADULT).length; if (adults < 6) return;
  // Build a boat, and a better one when the village learns how.
  const have = boatObjs(), best = have.reduce((m, o) => Math.max(m, BOAT_ORDER.indexOf(o.boat)), -1);
  const away = W_.parties.filter(pt => pt.state !== 'done').length;
  const camps = Object.keys(W_.camps || {}).length;
  if ((have.length + away === 0 || (BOAT_ORDER.indexOf(boat) > best && have.length < 2) || (camps && have.length + away < 2)) && foodYears() > .3) wantBoat(boat);
  if (seasonIdx(G.T) === 3) return;
  const proj = G.society && G.society.project && PROJECTS[G.society.project.k] || {}, push = proj.explore || 1;
  if (away >= (BOATS[boat].deep ? 2 : 1) + (camps ? 1 : 0)) return;
  // Send a crew to a work camp when the village is short of something the near lands have (Phase 12).
  if (!W_.parties.some(pt => pt.kind === 'camp') && rnd() < .15 * push) {
    const b = idleBoat(2), cw = b && campWish(b.boat);
    if (cw && macroPath(EDEN, cw.k, b.boat, W_.routes)) {
      const n = Math.min(BOATS[b.boat].crew, 3 + Math.floor(adults / 30), 6), crew = workers(n);
      if (crew.length >= 2) { nameLand(cw.k); return newParty('camp', b, crew, cw.k, { good: cw.good }); }
    }
  }
  // Trade with a colony.
  const tradeTo = W_.settlements.find(s => !s.gone && s.rel > -30 && G.T - (s.lastTrade || s.founded) > (colonyHasWanted(s) ? .5 : 1) * YEAR && !W_.parties.some(pt => pt.to === s.id));
  if (tradeTo && rnd() < (colonyHasWanted(tradeTo) ? .1 : .03) * push) { const b = idleBoat(2); const crew = b && explorers(Math.min(4, BOATS[b.boat].crew)); if (b && crew.length >= 2 && macroPath(EDEN, tradeTo.k, b.boat, W_.routes)) return tradeTo.lastTrade = G.T, loadTrade(newParty('trade', b, crew, tradeTo.k, { to: tradeTo.id, toName: tradeTo.name }), tradeTo); }
  // Fetch ore the village needs.
  // (Roll first: finding the target searches the whole known sea, which was most of the run time once a village
  // had galleys; found in Phase 19.)
  const ore = rnd() < .02 * push ? oreTarget(boat) : null;
  if (ore) { const b = idleBoat(3); const crew = b && explorers(Math.min(BOATS[b.boat].crew, 5)); if (crew && crew.length >= 3) return newParty('ore', b, crew, ore.k, { res: ore.res }); }
  // Found a colony when the village is crowded.
  const homeless = G.people.filter(p => age(p) >= ADULT && !p.home).length;
  // One new colony every few years at most: a crowded village sends its young families out.
  if ((G.people.length > 80 || (G.people.length > 40 && homeless >= 3)) && G.T - (W_.lastColony || -1e12) > 3 * YEAR && rnd() < .006 * push) {
    const b = idleBoat(6); const site = b && colonySite(b.boat, BOATS[b.boat].crew);
    if (site) { const crew = settlers(BOATS[b.boat].crew, null, 0); if (crew.filter(p => age(p) >= ADULT).length >= 4) { W_.lastColony = G.T; return newParty('colony', b, crew, site); } }
  }
  // Go and see what lies beyond.
  const L = G.people.filter(p => age(p) >= ADULT);
  const curious = L.reduce((s, p) => s + (p.traits.curious || .5), 0) / L.length;
  if (rnd() < (W_.voyages ? .004 : .012) * push * (.5 + curious)) {
    const b = idleBoat(2); if (!b) return;
    const target = frontier(EDEN, b.boat, BUDGET[b.boat] / 2, null); if (!target) return;
    const crew = explorers(Math.min(BOATS[b.boat].crew, 4)); if (crew.length >= 2) return newParty('explore', b, crew, target);
  }
}
// A sect that has split off may leave to live by its own reading (step 26, colonies).
export function sectExodus() {
  const boat = bestBoat(); if (!boat || !BOATS[boat] || BOATS[boat].crew < 6 || seasonIdx(G.T) === 3) return;
  for (const r of (G.faith ? G.faith.religions : []).filter(x => !x.gone && x.parent && !x.left)) {
    const fs = followers(r.id).filter(p => age(p) >= ADULT); if (fs.length < 4 || rnd() > .003) continue;
    const b = idleBoat(6); if (!b) return;
    const site = colonySite(b.boat, BOATS[b.boat].crew); if (!site) return;
    const lead = personById(r.high) || fs[0];
    const crew = settlers(BOATS[b.boat].crew, lead, r.id); if (crew.filter(p => age(p) >= ADULT).length < 4) return;
    r.left = G.T; Wd().lastColony = G.T; newParty('colony', b, crew, site, { religion: r.id });
    chron(`${the(r)[0].toUpperCase() + the(r).slice(1)} will leave Eden to live by their own teaching beyond the sea.`, 'pk');
    return;
  }
}

// ---- colonies (step 34: a whole village kept as numbers and short records) ----
export function toRecord(p) {
  return { id: p.id, name: p.name, sex: p.sex, born: p.born, parents: p.parents.slice(), partner: p.partner, kids: p.kids.slice(), clan: p.clan || 0, gen: p.gen || 0,
    religion: p.religion || 0, faith: +p.faith.toFixed(2), traits: p.traits, skin: p.skin, hair: p.hair, tunic: p.tunic, life: p.life, lastBirth: p.lastBirth, curse: p.curse, frail: p.frail };
}
// A colonist as a full person again (coming to Eden, or speaking at an altar). With push, they join the village.
export function fromRecord(r, push, know) {
  const s = Wd().settlements.find(x => x.people.includes(r));
  const p = mkPerson({ id: r.id, name: r.name, sex: r.sex, born: r.born, parents: r.parents.slice(), partner: r.partner, kids: r.kids.slice(), clan: r.clan, gen: r.gen,
    religion: r.religion, faith: r.faith, traits: Object.assign({}, r.traits), skin: r.skin, hair: r.hair, tunic: r.tunic, life: r.life, lastBirth: r.lastBirth || -1e9,
    curse: r.curse || 0, frail: r.frail || 0, know: (know || (s ? s.know : [])).slice(), x: 0, y: 0 });
  if (!push) { G.people.splice(G.people.indexOf(p), 1); G.pmap.delete(p.id); }
  return p;
}
function foundSettlement(pt) {
  const W_ = Wd(), k = pt.target, reg = regionK(k);
  const lead = pt.crew.find(p => age(p) >= ADULT) || pt.crew[0];
  const w = word(2), nm = pick(SETTLEMENT_FORMS).replace('{w}', w[0].toUpperCase() + w.slice(1));
  const know = [...new Set(pt.crew.flatMap(p => p.know))];
  const rel = pt.religion || (mainReligion() ? (religionOf(lead) || {}).id || 0 : 0);
  const s = { id: W_.nextId++, name: nm, k, founded: G.T, founder: lead.id, founderName: lead.name, people: pt.crew.map(toRecord), know,
    religion: rel, food: 40, altar: false, rel: pt.religion ? 10 : 50, free: false, boats: 1, boat: pt.boat, lastTrade: G.T, goods: {}, peak: pt.crew.length, events: [] };
  W_.settlements.push(s);
  if (!W_.names[k]) W_.names[k] = nm;
  see(k, pt.crew.map(p => p.id), 1);
  pt.state = 'done';
  chron(`${names(pt.crew)} land in ${biomeOf(reg).label === 'coast' ? 'a coast' : 'the ' + biomeOf(reg).label} beyond the sea and found ${nm}${rel && religionById(rel) ? `, where they follow ${the(religionById(rel))}` : ''}.`, 'f1');
  addStory('colony', { who: lead.name, n: String(pt.crew.length), thing: nm });
  hooks.toast(`${nm} is founded beyond the sea.`);
}
export const liveSettlements = () => (G.world ? G.world.settlements.filter(s => !s.gone) : []);
export function dailySettlements() {
  for (const s of liveSettlements()) {
    const reg = regionK(s.k), b = biomeOf(reg), P = s.people;
    const ad = P.filter(r => ageAt(r) >= ADULT);
    const farm = s.know.includes('farming') ? 1.3 : 1, seasonF = [1, 1.2, 1.3, .3][seasonIdx(G.T)];
    s.food = Math.min(P.length * 60, s.food + ad.length * 2.1 * Math.max(.15, b.food) * farm * seasonF * (s.know.includes('storage') ? 1.05 : 1) - P.length * 1.4);
    const hungry = s.food < 0; if (hungry) s.food = 0;
    const cap = 25 + 70 * b.food * farm, crowd = clamp(1.4 - P.length / cap, .05, 1);
    // births
    for (const m of P) {
      const a = ageAt(m); if (m.sex !== 'f' || a < ADULT || a > 42 || !m.partner || G.T - (m.lastBirth || -1e12) < 2 * YEAR) continue;
      const f = P.find(r => r.id === m.partner); if (!f) continue;
      if (rnd() < .0035 * G.set.fert * (hungry ? .2 : 1) * crowd) {
        m.lastBirth = G.T;
        const kid = { id: G.nextId++, name: genName(), sex: rnd() < .5 ? 'm' : 'f', born: G.T, parents: [m.id, f.id], partner: 0, kids: [], clan: f.clan, gen: Math.max(m.gen, f.gen) + 1,
          religion: m.religion, faith: clamp((m.faith + f.faith) / 2 + rr(-.15, .15), 0, 1), traits: { kind: rr(.15, .95), brave: rr(.15, .95), curious: rr(.15, .95), social: rr(.15, .95), temper: rr(.05, .85) },
          skin: pick([m.skin, f.skin]), hair: pick([m.hair, f.hair]), tunic: m.tunic, life: 60 + rnd() * 30, lastBirth: -1e12, curse: 0, frail: kinship(m, f) === 1 ? 1 : 0 };
        m.kids.push(kid.id); f.kids.push(kid.id); P.push(kid);
      }
    }
    // partners
    if (Math.floor(G.T / DAY) % 9 === 0) {
      for (const r of P) {
        if (r.partner || ageAt(r) < ADULT) continue;
        const c = P.find(q => q !== r && !q.partner && q.sex !== r.sex && ageAt(q) >= ADULT && Math.abs(ageAt(q) - ageAt(r)) < 15 && kinship(r, q) < 2 && (kinship(r, q) === 0 || G.set.kin));
        if (c && rnd() < .3) { r.partner = c.id; c.partner = r.id; }
      }
    }
    // deaths
    for (const r of P.slice()) {
      const a = ageAt(r);
      const p = a > r.life ? .0006 * (a - r.life + 1) * 24 : hungry ? (a < 5 || a > 60 ? .004 : .0015) : a < 2 ? .0002 : 0;
      if (rnd() < p) colonistDies(s, r, a > r.life ? 'old age' : hungry ? 'hunger' : 'illness');   // a baby lost when food is plenty is not hunger
    }
    if (!s.people.length) { s.gone = G.T; chron(`No one lives in ${s.name} any more.`, 'd1'); continue; }
    s.peak = Math.max(s.peak, s.people.length);
    // learning on their own, slowly
    if (rnd() < .0012 * (1 + ad.length / 15)) {
      const ks = Object.keys(KNOWLEDGE).filter(k => !s.know.includes(k) && KNOWLEDGE[k].prereq.every(q => s.know.includes(q)) && KNOWLEDGE[k].era <= 3 && (!KNOWLEDGE[k].needs || reg.res.some(x => RESOURCES[x].unlocks === KNOWLEDGE[k].needs)));
      if (ks.length) { const k = pick(ks); s.know.push(k); s.events.push(`learned ${KNOWLEDGE[k].name.toLowerCase()}`); }
    }
    // a colony with a faith raises an altar, and prays to the Voice there (step 31)
    if (!s.altar && s.religion && P.length >= 8) { s.altar = true; chron(`${s.name} raises an altar to ORA.`, 'pk'); }
    if (s.altar && G.shrineBuilt && rnd() < .015) remotePrayer(s);
    // what they mine and gather, for trade
    for (const res of reg.res) { const it = RESOURCES[res].item; s.goods[it] = Math.min(60, (s.goods[it] || 0) + ad.length * .02); }
    // and what their land gives them more of than they need: a forest colony has timber, a hill colony stone (Phase 12)
    for (const [g, c] of Object.entries(CAMPS)) if (c.biomes.includes(reg.biome) && (!c.know || s.know.includes(c.know))) s.goods[g] = Math.min(GOODS_CAP, (s.goods[g] || 0) + ad.length * c.rate * .12);
    relations(s);
  }
}
function colonistDies(s, r, cause) {
  s.people.splice(s.people.indexOf(r), 1);
  for (const q of s.people) { if (q.partner === r.id) q.partner = 0; }
  G.dead.push({ id: r.id, name: r.name, born: r.born, died: G.T, cause, parents: r.parents, clan: r.clan, gen: r.gen, where: s.name });
  if (G.dead.length > 400) G.dead.shift();
}

// ---- between settlements (step 38): trade, quarrels, peace ----
function loadTrade(pt, s) {
  const out = {}, n = pt.wait.length * 5;
  const food = takeFood(n); if (food) out.food = food;
  const st = stores()[0];
  if (st) for (const k of ['jar', 'salt', 'herbs']) { const t = Math.min(st.inv[k] || 0, 3); if (t) { st.inv[k] -= t; out[k] = t; } }
  if (st && villageKnows('coinage')) { const c = Math.min(st.inv.coin || 0, 20); if (c) { st.inv.coin -= c; out.coin = c; } }
  pt.cargo = out;
}
// What a colony has that Eden is short of.
const colonyHasWanted = s => Object.entries(s.goods || {}).some(([g, n]) => n >= 20 && scarcity(CAMP_PRICE[g] || g) >= 1.3);
const GOODS_CAP = 400;
function tradeWith(pt, s) {
  const W_ = Wd(), got = {}, cheat = !villageKnows('measures') && rnd() < .15;
  // What Eden brings feeds the colony; what the colony has to spare goes back, what Eden is shortest of first,
  // as much as the boat holds. They are our own people: they give more than they get, the better they like Eden.
  s.food += (pt.cargo && pt.cargo.food) || 0;
  const brought = Object.entries(pt.cargo || {}).reduce((v, [k, n]) => v + n * (k === 'food' ? 1 : k === 'coin' ? 1 : 3), 0);
  let value = brought + 20 + Math.max(0, s.rel) * .6, room = (BOATS[pt.boat] || {}).cargo || 60;
  const worthHome = it => (Object.values(RESOURCES).find(r => r.item === it)?.value || 0) || priceOf(CAMP_PRICE[it] || it);
  for (const [it, n] of Object.entries(s.goods).sort((a, b) => scarcity(CAMP_PRICE[b[0]] || b[0]) - scarcity(CAMP_PRICE[a[0]] || a[0]) || b[1] - a[1])) {
    const v = Math.max(.3, worthHome(it)), take = Math.min(Math.floor(n), Math.floor(value / v), room);
    if (take > 0) { got[it] = take; s.goods[it] -= take; value -= take * v; room -= take; }
    if (room <= 0) break;
  }
  const took = Object.entries(got).reduce((v, [k, n]) => v + n * Math.max(.3, worthHome(k)), 0);
  if (cheat) for (const k in got) got[k] = Math.max(0, got[k] - 1);
  for (const [k, n] of Object.entries(got)) pt.goods[k] = (pt.goods[k] || 0) + n;
  // Knowledge travels with traders, both ways.
  const theirs = s.know.filter(k => !villageKnows(k)), ours = [...new Set(pt.crew.flatMap(p => p.know))].filter(k => !s.know.includes(k));
  for (const k of ours.slice(0, 3)) s.know.push(k);
  for (const k of theirs.slice(0, 2)) { const p = pick(pt.crew); if (p && learn(p, k)) { remember(p, `In ${s.name} I learned ${KNOWLEDGE[k].name.toLowerCase()}.`); } }
  // Someone may come back to Eden with them.
  const single = s.people.filter(r => !r.partner && ageAt(r) >= ADULT && ageAt(r) < 35);
  if (single.length > 2 && s.people.length > 10 && rnd() < .25) { const r = pick(single); s.people.splice(s.people.indexOf(r), 1); r.from = s.name; pt.migrants.push(r); }
  s.lastTrade = G.T; W_.trades++;
  s.rel = clamp(s.rel + (cheat ? -12 : took > brought * 3 + 40 ? 3 : 8), -100, 100);
  if (pt.gift) s.rel = clamp(s.rel + 25, -100, 100);
  s.events.push(cheat ? 'felt cheated by the traders from Eden' : `traded with ${names(pt.crew)}`);
  if (!G.firsts.colonyTrade) { G.firsts.colonyTrade = 1; chron(`${names(pt.crew)} trade with ${s.name}: the first trade between settlements.`, 'f1'); }
  if (cheat) chron(`The people of ${s.name} say the traders from Eden gave short measure.`, '');
}
function relations(s) {
  const main = mainReligion(), sameFaith = !s.religion || !main || s.religion === main.id || (religionById(s.religion) || {}).parent === main.id;
  const target = 25 + (sameFaith ? 15 : -25) + (G.T - (s.lastTrade || 0) < 2 * YEAR ? 10 : -10) - (s.free ? 10 : 0);
  s.rel += (target - s.rel) * .004;
  // A quarrel turned bitter: raiders take food from Eden's stores (tame: goods, and at worst a wound).
  if (s.rel < -40 && s.boats && s.people.length >= 8 && !shielded() && rnd() < .004 * (walled() ? .3 : 1)) {   // ORA's defence field turns raiders back (Phase 15)   // walls make raiders think twice (Phase 13)
    const food = takeFood(Math.min(60, 4 * s.people.length));
    if (food) {
      s.food += food; chron(`Raiders from ${s.name} land by night and carry off ${food} food from the stores.`, 'd1');
      const v = pick(G.people.filter(p => age(p) >= ADULT)); if (v && rnd() < .3) { v.injury = { until: G.T + 5 * DAY, sev: 1 }; v.health -= 8; remember(v, `Raiders from ${s.name} struck me down.`); }
      for (const p of G.people) if (age(p) >= ADULT) remember(p, `Raiders from ${s.name} robbed us.`);
      s.rel -= 5; s.events.push('raided Eden');
    }
  }
  // Eden's leaders make peace with gifts when it has gone this far.
  if (s.rel < -30 && G.society && G.society.stage >= 1 && rnd() < .01 && !Wd().parties.some(pt => pt.to === s.id)) {
    const b = idleBoat(2), crew = b && explorers(3);
    if (b && crew && crew.length >= 2 && macroPath(EDEN, s.k, b.boat, Wd().routes)) {
      const pt = newParty('trade', b, crew, s.k, { to: s.id, toName: s.name, gift: true }); loadTrade(pt, s);
      chron(`The leaders send gifts to ${s.name} to make peace.`, '');
    }
  }
  if (!s.free && s.people.length >= 40 && s.rel < 15 && rnd() < .002) { s.free = true; chron(`${s.name} will no longer take counsel from Eden: it rules itself now.`, ''); }
}
// Colonies quarrel and trade with each other too, as numbers.
function betweenColonies() {
  const L = liveSettlements(); if (L.length < 2) return;
  const a = pick(L), b = pick(L.filter(x => x !== a)); const k = [a.id, b.id].sort().join('-');
  const R_ = Wd().colRel || (Wd().colRel = {});
  const same = a.religion === b.religion;
  R_[k] = clamp((R_[k] ?? 30) + (same ? .5 : -1) + rr(-1, 1), -100, 100);
  if (R_[k] < -50 && rnd() < .05) { const t = Math.min(a.food * .3, 50); a.food -= t; b.food += t; chron(`${b.name} and ${a.name} quarrel: men from ${b.name} take grain from ${a.name}.`, ''); R_[k] -= 5; }
  else if (R_[k] > 50 && rnd() < .05) { for (const it of Object.keys(a.goods)) { const t = Math.min(a.goods[it] * .2, 5); a.goods[it] -= t; b.goods[it] = (b.goods[it] || 0) + t; } }
}

// ---- prayers from far altars (step 31) ----
function remotePrayer(s) {
  const r = pick(s.people.filter(x => ageAt(x) >= ADULT)); if (!r) return;
  if (G.inbox.some(m => m.remote === s.id && !m.answered)) return;
  const reg = regionK(s.k), b = biomeOf(reg);
  const text = pick([
    `ORA, we are far from Eden in ${s.name}. Do you still see us here?`,
    s.food < s.people.length * 5 ? `ORA, the ${b.label} gives us little. Will you help ${s.name} through the winter?` : `ORA, ${s.name} grows. Thank you for this land.`,
    `ORA, should ${s.name} keep the ways of Eden, or find our own?`,
    s.rel < 0 ? `ORA, Eden has wronged us. Must we forgive them?` : `ORA, bless the boats between Eden and ${s.name}.`,
  ]);
  G.inbox.push({ id: G.nextId++, pid: r.id, name: r.name, text, t: G.T, answered: false, kind: 'other', remote: s.id, at: `the altar of ${s.name}` });
  if (G.inbox.length > 60) G.inbox.shift();
  hooks.prayer(r);
}
// Speak to a colonist at their altar: a full person for the length of the talk (ai/shrine.js).
export function remoteSpeaker(sid, pid) {
  const s = liveSettlements().find(x => x.id === sid), r = s && s.people.find(x => x.id === pid);
  if (!r) return null;
  const p = fromRecord(r, false); p.remote = s.id; p.x = -50; p.y = -50;
  remember(p, `I live in ${s.name}, beyond the sea from Eden. I kneel at our altar and call on ORA.`, 8);
  return p;
}
export function remoteDone(p) {
  const s = liveSettlements().find(x => x.id === p.remote), r = s && s.people.find(x => x.id === p.id);
  if (r) { r.faith = +p.faith.toFixed(2); r.religion = p.religion || r.religion; r.heard = p.heard || 0; }
}

// ---- coins (step 38): minted from copper once the village knows coinage ----
function mint() {
  if (!villageKnows('coinage')) return;
  const st = stores().find(s => (s.inv.copper_ore || 0) > 0); if (!st) return;
  st.inv.copper_ore--; st.inv.coin = (st.inv.coin || 0) + 6; Wd().coins += 6;
  if (!G.firsts.coin) { G.firsts.coin = 1; chron('The first coins are struck from copper: stamped pieces everyone will take in trade.', 'f1'); }
  // On market day the leaders pay coins for work done for the village.
  if (doyOf(G.T) % 9 === 4) for (const p of G.people) if (p.job && age(p) >= ADULT && (st.inv.coin || 0) > 0 && (p.inv.coin || 0) < 6) { st.inv.coin--; p.inv.coin = (p.inv.coin || 0) + 1; }
}

// ---- once a day ----
export function dailyWorld() {
  if (!G.world) initWorld();
  planVoyages(); sectExodus(); dailySettlements(); betweenColonies(); mint();
  if (Math.floor(G.T / DAY) % 9 === 0) forget();
  // Ways that are used become trails, and with the roads knowledge, roads (step 39).
  if (villageKnows('roads')) for (const r of Object.values(Wd().routes)) if (r.level === 1 && r.n >= 30) r.level = 2;
}

// ---- for the minds (ai/plan.js) and the panels ----
// What this person knows of the world beyond the sea, in a sentence or two.
export function worldText(p) {
  if (!G.world) return undefined;
  const W_ = Wd(), out = [], boat = bestBoat();
  const mine = Object.entries(W_.known).filter(([k, e]) => e.by.includes(p.id) && k !== EDEN).length;
  if (p.voyage) out.push('You are about to sail out with a crew: wait at the boat.');
  if (mine) out.push(`You have sailed beyond the sea yourself and seen ${mine} lands and waters.`);
  const named = Object.entries(W_.names).filter(([k]) => W_.known[k]).map(([, n]) => n).slice(0, 4);
  if (named.length) out.push(`Lands the village knows: ${named.join(', ')}.`);
  const fnd = Object.entries(W_.found).filter(([k]) => W_.known[k]).flatMap(([k, l]) => l.map(r => `${RESOURCES[r].label} in ${W_.names[k] || 'a far land'}`)).slice(0, 3);
  if (fnd.length) out.push(`Found beyond the sea: ${fnd.join(', ')}.`);
  const st = liveSettlements().map(s => `${s.name} (${s.people.length} people${s.rel < -30 ? ', hostile' : s.free ? ', rules itself' : ''})`);
  if (st.length) out.push(`Settlements of our people beyond the sea: ${st.join(', ')}.`);
  const cs = liveCamps().filter(c => G.T - c.last < 3 * YEAR).map(c => `a ${CAMPS[c.good].label} in ${c.name}`).slice(0, 3);
  if (cs.length) out.push(`The village sends crews to work over the water: ${cs.join(', ')}.`);
  if (W_.parties.length) out.push(`${W_.parties.length === 1 ? 'A boat is' : W_.parties.length + ' boats are'} out at sea now.`);
  if (!out.length) return boat ? `Eden is an island. With ${BOATS[boat].label === 'raft' ? 'rafts' : BOATS[boat].label + 's'} the village could cross to other land.` : undefined;
  return out.join(' ');
}
export function worldStats() {
  if (!G.world) return { known: 0, land: 0, settlements: 0, colonists: 0, parties: 0, voyages: 0, trades: 0, coins: 0, camps: 0, imported: 0 };
  const W_ = Wd(), L = liveSettlements();
  return { known: knownCount(), land: Object.keys(W_.known).filter(k => regionK(k).land).length, settlements: L.length, colonists: L.reduce((s, x) => s + x.people.length, 0),
    parties: W_.parties.length, voyages: W_.voyages, trades: W_.trades, coins: W_.coins, found: Object.values(W_.found).flat().length, camps: liveCamps().length, imported: G.market ? Math.round(G.market.total) : 0 };
}

// For the tests.
export const _t = { forget, tradeWith, mint, newParty, see, foundSettlement, relations, campWork, returnHome, planVoyages };
