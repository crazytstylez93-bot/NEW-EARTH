// Creating, restoring and stepping the world. No drawing here.
import { W, rnd, rr } from '../core/util.js';
import { DAY, YEAR, fmtT, seasonIdx, temperature } from '../core/time.js';
import { G, setG, DEFAULTSET, personById, chron, remember } from '../state.js';
import { START_KNOWLEDGE } from '../data/knowledge.js';
import { CREW, CREW_COUPLES, CREW_SUIT } from '../data/colony.js';
import { SAVE_VERSION } from '../persist/migrate.js';
import { ter, walk, genTerrain, T_SAND } from '../world/terrain.js';
import { byType, genObjects, resetIndex, rebuildIndex, findClear, removeBlockedFields } from '../world/objects.js';
import { mkPerson, isFertile, birth } from './people.js';
import { planVillage } from './planner.js';
import { dailyFaith } from './actions-more.js';
import { learnByWatching, teachAtHome } from './learning.js';
import { updateHealth, dailyHealth } from './health.js';
import { spoilDaily } from './spoil.js';
import { dailyEcology, steerAnimal } from './ecology.js';
import { dailyDisasters, tempMod, droughtNow } from './disasters.js';
import { updateHousing, roomForBaby } from './housing.js';
import { fertilityFactor, familyFactor, recordFood } from './food.js';
import { updatePerson } from './behaviour.js';
import { updateDevil } from './devil.js';
import { villageFx } from './tech.js';
import { dailyResearch, initTech } from './research.js';
import { initClans, dailyClans } from './clans.js';
import { initSociety, dailySociety } from './society.js';
import { initCulture, dailyCulture } from './culture.js';
import './actions-society.js';
import { initFaith, dailyFaithSystem } from './faith.js';
import { holyBuildings } from './actions-faith.js';
import { initWorld, restoreWorldState, updateParties, dailyWorld } from './explore.js';
import { initRoads, restoreRoads, dailyRoads } from './roads.js';
import { hourlyMemory, restoreMemory } from './memory.js';
import { initHistory, restoreHistory, hourlyHistory } from './history.js';
import { assignTiers } from '../ai/tiers.js';
import { initLord, dailyGrace } from './miracles.js';
import { initPower } from './power.js';
import { initCodex } from './codex.js';
import { giveLore, dailyEarth, yearlyEarth } from './earth.js';
import { initFactions, dailyFactions } from './factions.js';
import { genFrontier, hourlyFrontier, dailyFrontier } from './frontier.js';
import { doyOf } from '../core/time.js';
import { genWildlife, genPlants, hourlyWildlife, dailyWildlife } from './wildlife.js';
import { initMarket, updatePrices } from './market.js';
import { dailyGrowth } from './growth.js';
import { checkDeeds } from './deeds.js';

const BIRTH_GAP = 2 * YEAR;

export function createWorld(seed) {
  setG({
    v: SAVE_VERSION, seed: seed || 1337, T: 2 * DAY + 8 * 60, nextId: 1, people: [], dead: [], objs: [], animals: [], chron: [], inbox: [], names: {},
    contacted: false, contactT: 0, shrineBuilt: true, firsts: {}, convo: null,
    devil: { on: false, x: 0, y: 0, vis: 0, state: 'away', target: 0, until: 0, nextT: 0, hist: [], pend: false },
    stats: { births: 0, deaths: 0 }, set: Object.assign({}, DEFAULTSET), pmap: new Map(), lastHour: 2 * 24 + 8, sites: [],
  });
  resetIndex();
  genTerrain(); genObjects(); genWildlife(); genFrontier(); initCodex(); initFactions();
  // Landfall (Phase 14): five of the Asterion's crew walk out of the wreck. ORA, the ship's AI, is still running.
  const spawn = (c, i) => {
    const pos = findClear(G.shrinePos.x - 4 + i * 2, G.shrinePos.y + 5, 0);
    const p = mkPerson({ name: c.name, sex: c.sex, born: G.T - c.age * YEAR, x: pos[0] + .5, y: pos[1] + .5, know: START_KNOWLEDGE.concat(c.know), trade: c.trade, crew: true, faith: c.trust, tunic: CREW_SUIT });
    Object.assign(p.skill, c.skill); G.names[c.name.toLowerCase()] = 1; giveLore(p); return p;
  };
  const crew = CREW.map(spawn), by = n => crew.find(p => p.name === n);
  for (const [a, b] of CREW_COUPLES) { const p = by(a), q = by(b); p.partner = q.id; q.partner = p.id; p.rel[q.id] = q.rel[p.id] = 70; }
  for (const p of crew) {
    for (const q of crew) if (q !== p && !p.rel[q.id]) p.rel[q.id] = 25;
    remember(p, `I was the ${p.trade} of the Asterion, a colony ship of Solvane Interstellar. We were meant to sleep until the ship found a world for us.`, 9);
    remember(p, 'Something went wrong in the descent. The ship broke apart, and five of us walked out of the wreck onto a strange green-and-crimson land.', 9);
    remember(p, 'ORA, the ship\'s AI, still speaks from the wreck. It says it has very little power, and that it will help us as it can.', 8);
  }
  for (const [a, b] of CREW_COUPLES) { remember(by(a), `${b} survived with me. I have never been so glad of anything.`, 9); remember(by(b), `${a} survived with me. I have never been so glad of anything.`, 9); }
  initTech(); initClans(); initSociety(); initCulture(); initFaith(); initWorld(); initRoads();
  initHistory(); initLord(); initPower(); G.lord.grace = 30; G.deeds = {}; G.deedsSeen = 1; initMarket(); G.snaps = [];
  chron(`The Asterion came down hard. ${CREW.map(c => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} walked out of the wreck alive. ORA, the ship's AI, is still running.`, 'f1');
  rebuildIndex(); planVillage();
  return G;
}

// Take a world loaded from a save (already migrated) and make it live.
export function restoreWorld(g) {
  setG(g);
  G.pmap = new Map(); for (const p of G.people) G.pmap.set(p.id, p);
  G.set = Object.assign({}, DEFAULTSET, G.set || {});
  genTerrain(); rebuildIndex(); removeBlockedFields();
  for (const p of G.people) { p.aiBusy = false; if (p.cur && p.cur.a === 'attend') p.cur = null; p.held = false; }
  G.convo = null;
  if (!G.devil.hist) G.devil.hist = [];
  if (!G.clans) initClans();
  if (!G.society) initSociety();
  if (!G.culture) initCulture();
  if (!G.faith) initFaith();
  restoreWorldState(); restoreRoads(); restoreMemory(); restoreHistory();
  for (const p of G.people) if (!p.past) p.past = [];
  if (!G.lord) initLord();
  if (!G.market) initMarket();
  if (!G.snaps) G.snaps = [];
  if (!G.codex) initCodex();
  initFactions();
  if (!G.frontier) genFrontier();
  if (!G.swarms) G.swarms = [];
  if (!(byType.plant || []).length) genPlants();   // a save from before Phase 16
  if (!G.deeds) G.deeds = {};
  if (!G.deedsSeen) { checkDeeds(true); G.deedsSeen = 1; }
  G.devil.pend = false; G.devil.asked = false;
  return G;
}

export function stepSim(dt) {
  G.T += dt; const T = G.T; G.tmp = temperature(T) + tempMod();
  const h1 = Math.floor(T / 60);
  while (G.lastHour < h1) { G.lastHour++; hourly(G.lastHour); }
  for (const p of G.people.slice()) if (p.alive) updatePerson(p, dt);
  updateAnimals(dt); updateDevil(dt);
}

function hourly(h) {
  const hod = h % 24, T = h * 60;
  if (hod === 0 || !G.ds) G.ds = fmtT(T).slice(0, -6);
  const dry = droughtNow();
  const SM = [.8, 1.2, 1.5, .12][seasonIdx(T)] * (dry ? .4 : 1), tmp = temperature(T) + tempMod(); G.tmp = tmp;
  if (hod === 1) { spoilDaily(); dailyEcology(); dailyDisasters(); dailyHealth(); dailyFaith(); dailyResearch(); dailyClans(); dailyCulture(); dailyGrace(); updatePrices(); dailyGrowth(); dailyWildlife(); dailyEarth(); dailyFactions(); dailyFrontier(); if (doyOf(T) === 20) yearlyEarth(); checkDeeds(); }
  if (hod === 6) { dailyFaithSystem(); if (Math.floor(h / 24) % 6 === 0) holyBuildings(); }
  if (hod === 8) dailySociety();
  if (hod === 9) { dailyWorld(); dailyRoads(); }
  updateParties(); hourlyMemory(); hourlyHistory(); hourlyWildlife(); hourlyFrontier();
  if (hod === 7) assignTiers();
  if (hod === 20) teachAtHome();
  updateHealth(); learnByWatching();
  for (const o of byType.fruit || []) if (o.fruit < 6 && rnd() < .028 * SM) o.fruit++;
  for (const o of byType.bush || []) if (o.berries < 4 && rnd() < .04 * SM) o.berries++;
  for (const o of byType.tree || []) { if (o.wood <= 0 && o.regrow && T >= o.regrow) { o.wood = 2; o.regrow = 0; } else if (o.wood > 0 && o.wood < 4 && rnd() < .014 * (SM > 1 ? 1 : .5)) o.wood++; }
  for (const o of byType.rock || []) if (o.stone < 6 && rnd() < .0021) o.stone++;
  const burn = [.6, .4, .6, 1][seasonIdx(T)];   // fires are kept low in warm weather, high in winter
  for (const o of byType.fire || []) if (o.fuel > 0) o.fuel = Math.max(0, o.fuel - burn);
  if (hod % 3 === 0) { updateHousing(); planVillage(); }
  for (const o of byType.pinktree || []) if (o.fruit < 5 && (T - o.bornT) > 180 && rnd() < .04) o.fruit++;
  const irrigated = villageFx('irrigation') > 0;
  for (const o of byType.field || []) if (o.state === 'planted') { if (tmp > 5 && (!dry || irrigated || rnd() < .4)) o.grow = (o.grow || 0) + 1; if (o.grow >= 216) o.state = 'ripe'; }
  recordFood();
  if (hod === 4) {
    // Mothers nurse for about two years before the next child, and a hungry village has fewer children.
    for (const f of G.people) {
      if (!isFertile(f) || f.preg || !f.partner) continue;
      const m = personById(f.partner);
      if (!m || !m.alive || Math.hypot(m.x - f.x, m.y - f.y) > 14) continue;
      if (T - f.lastBirth < BIRTH_GAP || f.needs.food < 35 || f.health < 45 || !roomForBaby(f)) continue;
      if (rnd() < .04 * G.set.fert * fertilityFactor(f) * familyFactor(f)) { f.preg = { due: T + .75 * YEAR, father: m.id }; remember(f, 'I think I am carrying a child.'); f.urgent = true; }
    }
    // Feelings fade (.995 a day), worked out every sixth day to save time in a big village.
    if (Math.floor(h / 24) % 6 === 0) for (const p of G.people) for (const k in p.rel) { p.rel[k] *= .9704; if (!G.pmap.has(+k) && Math.abs(p.rel[k]) < 2) delete p.rel[k]; }
  }
  const b0 = G.stats.births;
  for (const f of G.people.slice()) if (f.alive && f.preg && T >= f.preg.due) birth(f);
  if (G.stats.births > b0) updateHousing();   // a baby may fill the hut: someone makes room at once
}

function updateAnimals(dt) {
  for (const an of G.animals) {
    if (an.flee > G.T) { const L = Math.hypot(an.fx, an.fy) || 1; nudge(an, an.fx / L * .2 * dt, an.fy / L * .2 * dt); }
    else if (rnd() < .2) { const v = an.kind === 'shellback' ? .02 : .04; if (an.kind !== 'stalker') steerAnimal(an); an.dir += rr(-.8, .8); nudge(an, Math.cos(an.dir) * v * dt, Math.sin(an.dir) * v * dt); }
  }
}
function nudge(an, dx, dy) {
  const nx = an.x + dx, ny = an.y + dy;
  if (walk(Math.floor(nx), Math.floor(ny)) && ter[Math.floor(ny) * W + Math.floor(nx)] !== T_SAND) { an.x = nx; an.y = ny; } else an.dir += 2;
}
