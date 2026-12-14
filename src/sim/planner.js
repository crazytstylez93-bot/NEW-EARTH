// The settlement planner (ROADMAP Phase 1, step 6). A few times a day it looks at the whole village and
//  1. decides which buildings are needed (huts for households, fields when the harvest falls behind, fires,
//     storage), with foresight: fields are marked when harvests fall short, not only when people are many;
//     no fields are started in winter; firewood is put by before the cold.
//  2. works out how many people the village needs in each job, and gives each adult a job. People keep their
//     job while it is still needed, and new jobs go to whoever is most skilled at them.
// The rule brain (behaviour.js) follows the job most of the time; AI minds are told their job and why.
// The result is kept in G.village so the Village tab and the prompts can show it.
import { rr, rnd, pick } from '../core/util.js';
import { seasonIdx, doyOf } from '../core/time.js';
import { ITEMS, FOOD, FV, PRESERVE } from '../data/registry.js';
import { rawInStorage } from './spoil.js';
import { needsCare } from './health.js';
import { G, age, personById, remember } from '../state.js';
import { knowsAll } from '../data/knowledge.js';
import { byType, openSites, fireWanted, firesWanted } from '../world/objects.js';
import { inv, foodCount } from './people.js';
import { householdsNeedingHuts } from './housing.js';
import { canBuild, createSite, pickSite, siteWorkPlan } from './sites.js';
import { foodYears, foodBalance } from './food.js';
import { PROJECTS } from '../data/society.js';
import { planGrowth, bestHomeFor } from './growth.js';
import { treeCap } from './ecology.js';
import { fuelCap } from './power.js';
import { safeRoots } from './codex.js';

const ADULT = 16, OLD = 65;
const WOOD_PER_FIRE_WINTER = 30;   // a fire burns about 3 wood a day; winter lasts 9 days

// Jobs: what they need to know, which skill makes someone good at them, and what they do.
export const JOBS = {
  farmer: { label: 'farmer', requires: ['farming'], skill: 'farm', why: 'to grow crops in the fields' },
  forager: { label: 'forager', requires: ['foraging'], why: 'to gather fruit and berries' },
  fisher: { label: 'fisher', requires: ['fishing'], skill: 'fish', why: 'to catch fish' },
  hunter: { label: 'hunter', requires: ['hunting', 'spear'], skill: 'hunt', why: 'to hunt animals' },
  woodcutter: { label: 'woodcutter', requires: [], why: 'to put wood by for fires and building' },
  builder: { label: 'builder', requires: ['shelter'], skill: 'build', why: 'to finish the buildings the village needs' },
  firekeeper: { label: 'fire keeper', requires: ['fire'], skill: 'cook', why: 'to keep the fires burning' },
  // Professions added in step 8.
  keeper: { label: 'food keeper', requires: [], anyOf: ['drying', 'smoking', 'salting'], skill: 'preserve', why: 'to dry, smoke and salt food so it keeps through winter' },
  healer: { label: 'healer', requires: ['herbalism'], skill: 'heal', trait: 'kind', why: 'to care for the sick and the hurt with herbs' },
  priest: { label: 'priest', requires: [], skill: 'lore', faith: .5, why: 'to call ORA at the terminal and speak of ORA to the others' },
  crafter: { label: 'crafter', requires: ['pottery'], skill: 'craft', trait: 'curious', why: 'to make clay jars that keep the food in the sheds' },
  // Phase 15: someone has to keep ORA's reactor fed.
  tender: { label: 'reactor tender', requires: [], trust: true, why: 'to cut biomass and feed the reactor that powers ORA and the lights' },
};
// Which trait makes someone suited to a job (on top of skill).
const TRAIT = { hunter: 'brave', builder: 'brave', healer: 'kind', crafter: 'curious', keeper: 'curious', priest: null };
export const canDo = (p, job) => {
  const j = JOBS[job];
  return knowsAll(p, j.requires) && (!j.anyOf || j.anyOf.some(k => p.know.includes(k))) && (!j.faith || p.faith >= j.faith) && !(j.trust && p.faction === 'free' && !(G.power && G.power.brown));   // the Free tend only in a brownout (Phase 18)
};

const someoneCanBuild = kind => G.people.some(p => age(p) >= ADULT && canBuild(p, kind));
const stored = k => (byType.storage || []).reduce((s, o) => s + (o.inv[k] || 0), 0);
const held = k => G.people.reduce((s, p) => s + (p.inv[k] || 0), 0);

// Run every 3 game hours, after housing.
export function planVillage() {
  if (!G.people.length) return;
  const v = G.village || (G.village = {});
  planBuildings(v);
  planJobs(v);
}

// How much wood is plenty: twice what is wanted now, and a stock for every person (huts, tools, a hard winter).
export const woodPlentyAt = (want, pop) => 2 * want + 50 + 3 * pop;
export const woodPlenty = () => !!(G.village && G.village.wood && G.village.wood.plenty);
// With forestry the woodcutters plant saplings where the island has room for more trees.
const wantSaplings = p => p.know.includes('forestry') && (byType.tree || []).length < treeCap() - 1;

// Standing wood is low when fewer than one tree in six has wood on it: the village cuts faster than it grows.
export function forestThin() { const t = byType.tree || []; return t.length > 0 && t.filter(o => o.wood > 0).length < t.length / 6; }

function planBuildings(v) {
  const pop = G.people.length, season = seasonIdx(G.T), sh = G.shrinePos;
  if (someoneCanBuild('hut')) {
    const groups = householdsNeedingHuts();
    const hs = openSites('hut').filter(s => !s.replaces), maxOpen = Math.max(3, Math.ceil(pop / 25));   // rebuilding a home (Phase 13) is not a new hut
    const covered = new Set(); for (const s of openSites('hut')) for (const id of s.forIds) covered.add(id);
    for (const g of groups) {
      if (hs.length >= maxOpen) break;
      if (g.some(id => covered.has(id))) continue;
      const s = bestHomeFor(createSite('hut', g, sh.x + rr(-6, 6), sh.y + rr(2, 9))); if (s) hs.push(s);
    }
  }
  // Fires: one for every ten people up to 150, then one for every 25 more (a big village shares its fires; Phase 8:
  // 74 fires for 737 people burned more than the island's forest grows). No new fire pit while there is not enough
  // wood for the ones there are.
  const fires = (byType.fire || []).length + openSites('fire').length;
  const woodOk = (!v.wood || v.wood.have >= v.wood.want) && !forestThin();
  if (someoneCanBuild('fire') && fires < firesWanted(pop) && !openSites('fire').length && (woodOk || !(byType.fire || []).length)) {
    const hut = pick((byType.hut || []).concat([{ x: sh.x, y: sh.y + 3 }]));
    createSite('fire', [], hut.x + rr(-3, 3), hut.y + rr(1, 4));
  }
  const stor = (byType.storage || []).length + openSites('storage').length;
  if (someoneCanBuild('storage') && pop >= 4 && stor < Math.ceil(pop / 15) && !openSites('storage').length) createSite('storage', [], sh.x + rr(-5, 5), sh.y + rr(3, 7));
  planGrowth(v);   // better homes, wells, walls (Phase 13)
  // A marketplace once the village knows markets and is big enough to need one (Phase 12).
  if (someoneCanBuild('market') && pop >= 30 && !(byType.market || []).length && !openSites('market').length) createSite('market', [], sh.x + rr(5, 9), sh.y + rr(-3, 3));
  // Fields: at least one for every four people, more while the harvest does not cover what is eaten
  // (up to one for every two people). Nobody breaks new ground in winter.
  const fld = (byType.field || []).length + openSites('field').length;
  const b = foodBalance(), y = foodYears();
  const short = (b !== null && b < 1.15 && y < 20) || y < 2;
  const want = Math.ceil(pop / (short ? 2 : 4));
  v.fieldsWanted = want;
  if (someoneCanBuild('field') && season !== 3 && pop >= 3 && fld < want && !openSites('field').length) {
    const hut = pick(byType.hut || [{ x: sh.x, y: sh.y + 3 }]);
    createSite('field', [], hut.x + rr(-5, 5), hut.y + rr(2, 6));
  }
}

// What the village needs now, as numbers of workers per job.
export function jobQuotas(workers) {
  const W = workers.length, q = Object.fromEntries(Object.keys(JOBS).map(k => [k, 0]));
  if (!W) return { q, needs: [], wood: { have: 0, want: 0 } };
  const season = seasonIdx(G.T), coldSoon = season >= 2;
  const able = job => workers.filter(p => canDo(p, job)).length;
  const needs = [];
  const y = foodYears(), b = foodBalance();
  const fs = winterForesight();
  const hungry = y < 1 || (b !== null && b < .95 && y < 5) || fs.short;
  if (fs.short) needs.push(`food for winter (in ${fs.daysToWinter} days: ${fs.need} days of food per person needed, ${fs.have} that will keep)`);
  else if (hungry) needs.push('more food');

  // Building: up to two people per open site, at most a quarter of the workers (less when food is short).
  const sites = (byType.site || []).length;
  q.builder = Math.min(able('builder'), sites * 2, Math.ceil(W * (hungry ? .12 : .25)));
  if (sites) needs.push(`${sites} building${sites > 1 ? 's' : ''} to finish`);

  // Fires: one keeper for every three fires when it is cold or about to be, else one for every eight.
  const fires = (byType.fire || []).length;
  q.firekeeper = fires ? Math.min(able('firekeeper'), Math.max(1, Math.ceil(fires / (coldSoon ? 3 : 8))), Math.ceil(W * .15)) : 0;

  // Wood: before and during winter every fire needs a stock; building sites need wood too.
  let siteWood = 0; for (const s of byType.site || []) siteWood += Math.max(0, (s.need.wood || 0) - (s.have.wood || 0));
  // Enough is enough: once the sheds hold far more than the village will burn and build with, nobody cuts for
  // the store, so the forest is not cut faster than it grows (Phase 8).
  const wood = stored('wood') + held('wood'), woodWanted = fires * (coldSoon ? WOOD_PER_FIRE_WINTER : 10) + siteWood;
  const plenty = wood >= woodPlentyAt(woodWanted, G.people.length);
  if (wood < woodWanted) { q.woodcutter = Math.max(1, Math.ceil(W * (coldSoon ? .2 : .1))); needs.push(coldSoon ? 'wood for winter' : 'wood'); }
  else q.woodcutter = W >= 10 && !plenty ? 1 : 0;
  if (forestThin()) needs.push('the forest is thin: trees are cut faster than they grow back');

  // Professions: healers for the sick, a priest for the shrine, crafters for jars, food keepers for raw food.
  const pop = G.people.length;
  const careNeeded = G.people.filter(needsCare).length;
  q.healer = Math.min(able('healer'), careNeeded ? Math.max(1, Math.ceil(careNeeded / 4)) : Math.ceil(pop / 60), Math.ceil(W * .1));
  q.priest = G.shrineBuilt ? Math.min(able('priest'), Math.max(1, Math.floor(pop / 40))) : 0;
  const jars = (byType.storage || []).reduce((t, o) => t + (o.jars || 0), 0), jarsWanted = (byType.storage || []).length * 6;
  q.crafter = jars < jarsWanted ? Math.min(able('crafter'), Math.max(1, Math.floor(pop / 60))) : 0;
  // The reactor: one tender while it is less than two-thirds full, one more for a big colony, two in a brownout.
  const pw = G.power, low = pw && G.shrineBuilt && pw.fuel < fuelCap() * .66;
  q.tender = pw && G.shrineBuilt ? Math.min(able('tender'), pw.brown && W >= 8 ? 2 : low ? Math.max(1, Math.floor(pop / 60)) : 0) : 0;
  if (pw && pw.brown) needs.push('biomass for the reactor (brownout)');
  const raw = rawInStorage();
  q.keeper = Math.min(able('keeper'), raw > pop * 2 || fs.short ? Math.max(1, Math.ceil(W * (fs.short ? .15 : .08))) : 0);
  if (raw > pop * 2 && able('keeper')) needs.push('raw food kept before it spoils');

  // Everyone else gets food: fields first (two farmers for every three fields), then hunting, fishing, foraging.
  // Food always gets at least half the workers.
  const notFood = ['woodcutter', 'builder', 'firekeeper', 'crafter', 'priest', 'healer', 'keeper', 'tender'];
  // The leaders' project (sim/society.js) shifts hands between jobs.
  const proj = G.society && G.society.project && PROJECTS[G.society.project.k];
  if (proj) {
    for (const k of notFood) if (proj.jobs && proj.jobs[k]) q[k] = Math.min(able(k), Math.round(Math.max(q[k], proj.jobs[k] > 1 ? 1 : 0) * proj.jobs[k]));
    if (G.society.project.k === 'food') for (const k of ['woodcutter', 'builder', 'crafter', 'priest', 'keeper']) q[k] = Math.floor(q[k] * .7);
  }
  let over = notFood.reduce((t, k) => t + q[k], 0) - (W - Math.ceil(W * .5));
  for (const k of ['crafter', 'woodcutter', 'builder', 'priest', 'keeper', 'healer', 'tender', 'firekeeper']) {
    if (over <= 0) break;
    const d = Math.min(over, q[k] - (k === 'firekeeper' && fires ? 1 : 0));
    if (d > 0) { q[k] -= d; over -= d; }
  }
  let rest = W - notFood.reduce((t, k) => t + q[k], 0);
  const fields = (byType.field || []).length;
  q.farmer = Math.min(able('farmer'), rest, Math.ceil(fields * 2 / 3)); rest -= q.farmer;
  q.hunter = Math.min(able('hunter'), rest, Math.floor(G.animals.length / 4)); rest -= q.hunter;
  q.fisher = Math.min(able('fisher'), Math.ceil(rest * .45)); rest -= q.fisher;
  q.forager = rest;
  return { q, needs, wood: { have: wood, want: woodWanted, plenty }, foresight: fs };
}

// Looking ahead to winter: how many days of food per person the village will still have when winter comes,
// counting what will spoil before then, against the 9 days of winter plus a margin.
export function winterForesight() {
  const doy = doyOf(G.T), s = seasonIdx(G.T);
  const daysToWinter = s === 3 ? 0 : 27 - doy;
  const pop = G.people.length || 1;
  let points = 0;
  const cold = s === 3 ? .5 : 1, days = s === 3 ? 4 : daysToWinter + 4;
  const keepFor = (k, n) => n * FV[k] * Math.pow(1 - ITEMS[k].spoil * cold, days);
  for (const o of byType.storage || []) for (const k of FOOD) if (o.inv[k]) points += keepFor(k, o.inv[k]);
  for (const p of G.people) for (const k of FOOD) if (p.inv[k]) points += keepFor(k, p.inv[k]);
  const have = Math.round(points / (pop * 20)), need = 14;   // about 20 food points a person a day; winter is 9 days
  return { daysToWinter, need, have, short: daysToWinter <= 12 && have < need };
}

function planJobs(v) {
  // Someone punished with work for the village does that work until the punishment is over.
  for (const p of G.people) if (p.duty > G.T && p.dutyJob) p.job = p.dutyJob;
  const workers = G.people.filter(p => age(p) >= ADULT && age(p) < OLD && !(p.duty > G.T));
  for (const p of G.people) if ((age(p) < ADULT || age(p) >= OLD) && !(p.duty > G.T)) p.job = '';
  const { q, needs, wood, foresight } = jobQuotas(workers);
  // Keep people in jobs that are still wanted (most skilled stay), free the rest.
  const left = { ...q }, free = [];
  const score = (p, job) => !JOBS[job] ? 0 : (JOBS[job].skill ? p.skill[JOBS[job].skill] || 0 : 0)
    + (TRAIT[job] ? .3 * (p.traits[TRAIT[job]] || 0) : 0) + (job === 'priest' ? .5 * p.faith : 0);
  const byJob = {};
  for (const p of workers) (byJob[p.job] || (byJob[p.job] = [])).push(p);
  for (const job in byJob) {
    const list = byJob[job].sort((a, b) => score(b, job) - score(a, job));
    for (const p of list) {
      if (JOBS[job] && left[job] > 0 && canDo(p, job)) left[job]--;
      else free.push(p);
    }
  }
  // Fill what is still wanted with the most skilled free people.
  for (const job of Object.keys(JOBS).sort((a, b) => left[b] - left[a])) {
    while (left[job] > 0) {
      const cand = free.filter(p => canDo(p, job)).sort((a, b) => score(b, job) - score(a, job))[0];
      if (!cand) break;
      free.splice(free.indexOf(cand), 1); left[job]--;
      if (cand.job !== job) { if (cand.job) remember(cand, `The village needs me as a ${JOBS[job].label} now.`); cand.job = job; }
    }
  }
  const spare = wood.plenty ? ['forager'] : ['forager', 'woodcutter'];
  for (const p of free) { const j = spare.find(j => canDo(p, j)) || ''; if (p.job !== j) p.job = j; }
  v.quotas = q; v.needs = needs; v.wood = wood; v.foresight = foresight; v.t = G.T;
}

// Who needs a healer, worked out once per moment of game time (every healer asks).
let careT = -1, careWorld = null, careN = -1, cares = [];
function careList() {
  if (careT !== G.T || careWorld !== G || careN !== G.people.length) { careT = G.T; careWorld = G; careN = G.people.length; cares = G.people.filter(needsCare); }
  return cares;
}

// What someone does for their job: a short plan, or null to let other rules decide.
export function jobPlan(p) {
  const job = p.job; if (!job || !JOBS[job]) return null;
  const store = (byType.storage || []).length && knowsAll(p, ['storage']);
  const deposit = store ? [{ a: 'deposit' }] : [];
  switch (job) {
    case 'farmer': {
      const f = byType.field || []; if (!f.length) return null;
      if (f.some(z => z.state === 'ripe')) return [{ a: 'farm', task: 'harvest' }, ...(foodCount(p) > 8 ? deposit : [])];
      if (f.some(z => z.state === 'empty')) {
        if (inv(p, 'seeds') > 0) return [{ a: 'farm', task: 'plant' }];
        if (store && stored('seeds') > 0) return [{ a: 'withdraw', what: 'seeds' }, { a: 'farm', task: 'plant' }];
        return [{ a: 'gather', what: 'seeds', n: 3 }, { a: 'farm', task: 'plant' }];
      }
      return foodCount(p) > 6 ? deposit.length ? deposit : null : null;
    }
    case 'tender': return inv(p, 'biomass') >= 6 ? [{ a: 'fuel_reactor' }] : [{ a: 'gather', what: 'biomass', n: 8 }, { a: 'fuel_reactor' }];
    case 'forager': return [pick([{ a: 'gather', what: 'fruit', n: 6 }, { a: 'gather', what: 'berries', n: 8 }, ...(safeRoots() ? [{ a: 'gather', what: 'roots', n: 6 }] : [])]), ...deposit];
    case 'fisher': return [{ a: 'fish' }, { a: 'fish' }, ...deposit];
    case 'hunter':
      if (!inv(p, 'spear')) return inv(p, 'wood') >= 2 && inv(p, 'stone') >= 1 ? [{ a: 'craft', what: 'spear' }] : [{ a: 'gather', what: 'wood', n: 2 }, { a: 'gather', what: 'stone', n: 1 }, { a: 'craft', what: 'spear' }];
      return G.animals.length ? [{ a: 'hunt' }, ...deposit] : null;
    case 'woodcutter': {
      // Planting while the sheds have what is needed: always when there is plenty or the forest is thin, now and
      // then otherwise. While wood is short, cutting comes first.
      const v = G.village && G.village.wood, short = v && v.have < v.want;
      if (wantSaplings(p) && !short && (forestThin() || woodPlenty() || rnd() < .2)) return [{ a: 'plant_tree' }, { a: 'plant_tree' }];
      return woodPlenty() ? null : [{ a: 'gather', what: 'wood', n: 10 }, ...deposit];
    }
    case 'builder': {
      const s = pickSite(p); if (s) return siteWorkPlan(p, s);
      return woodPlenty() ? null : [{ a: 'gather', what: 'wood', n: 8 }, ...deposit];
    }
    case 'keeper': {
      const how = ['smoke', 'salt', 'dry'].find(h => knowsAll(p, PRESERVE[h].requires)
        && (h !== 'dry' || (seasonIdx(G.T) !== 3)) && (h !== 'smoke' || (byType.fire || []).some(f => f.fuel > 0))
        && (h !== 'salt' || inv(p, 'salt') > 0 || stored('salt') > 0 || rnd() < .3));
      if (!how) return null;
      const out = [];
      if (how === 'salt' && inv(p, 'salt') < 2) out.push(stored('salt') >= 2 && store ? { a: 'withdraw', what: 'salt' } : { a: 'gather', what: 'salt', n: 3 });
      out.push(store && rawInStorage() ? { a: 'withdraw', what: 'raw' } : how === 'dry' ? { a: 'gather', what: 'fruit', n: 6 } : { a: 'fish' });
      out.push({ a: 'preserve', how }, ...deposit);
      return out;
    }
    case 'healer': {
      let patient = null, pd = 1e9;
      for (const q of careList()) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (q !== p && d < pd) { pd = d; patient = q; } }
      const herbs = inv(p, 'herbs') > 0 ? [] : store && stored('herbs') > 0 ? [{ a: 'withdraw', what: 'herbs' }] : [{ a: 'gather', what: 'herbs', n: 3 }];
      if (patient) return [...herbs, { a: 'heal', to: patient.id }];
      return inv(p, 'herbs') < 4 ? [{ a: 'gather', what: 'herbs', n: 3 }, ...deposit] : null;
    }
    case 'priest': return rnd() < .5 ? [{ a: 'pray' }] : [{ a: 'preach' }];
    case 'crafter':
      if (inv(p, 'clay') >= 2 && inv(p, 'wood') >= 1) return [{ a: 'craft', what: 'jar' }, ...deposit];
      return [{ a: 'gather', what: 'clay', n: 4 }, ...(inv(p, 'wood') < 2 ? [{ a: 'gather', what: 'wood', n: 2 }] : []), { a: 'craft', what: 'jar' }, { a: 'craft', what: 'jar' }, ...deposit];
    case 'firekeeper': {
      const relight = fireWanted(), low = (byType.fire || []).some(f => (f.fuel || 0) < 20 && (relight || f.fuel > 0));
      if (!low) return null;
      if (inv(p, 'wood') >= 2) return [{ a: 'tend_fire' }];
      if (store && stored('wood') >= 3) return [{ a: 'withdraw', what: 'wood' }, { a: 'tend_fire' }];
      return [{ a: 'gather', what: 'wood', n: 6 }, { a: 'tend_fire' }];
    }
  }
  return null;
}

// One line for the AI prompt.
export function jobText(p) {
  const j = JOBS[p.job]; if (!j) return undefined;
  const needs = (G.village && G.village.needs) || [];
  return `${j.label}: the village asked you ${j.why}` + (needs.length ? `. Right now the village needs ${needs.join(', ')}` : '');
}
