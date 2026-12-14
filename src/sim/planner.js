// The settlement planner (ROADMAP Phase 1, step 6). A few times a day it looks at the whole village and
//  1. decides which buildings are needed (huts for households, fields when the harvest falls behind, fires,
//     storage), with foresight: fields are marked when harvests fall short, not only when people are many;
//     no fields are started in winter; firewood is put by before the cold.
//  2. works out how many people the village needs in each job, and gives each adult a job. People keep their
//     job while it is still needed, and new jobs go to whoever is most skilled at them.
// The rule brain (behaviour.js) follows the job most of the time; AI minds are told their job and why.
// The result is kept in G.village so the Village tab and the prompts can show it.
import { rr, pick } from '../core/util.js';
import { seasonIdx } from '../core/time.js';
import { G, age, personById, remember } from '../state.js';
import { knowsAll } from '../data/knowledge.js';
import { byType, openSites } from '../world/objects.js';
import { inv, foodCount } from './people.js';
import { householdsNeedingHuts } from './housing.js';
import { canBuild, createSite, pickSite, siteWorkPlan } from './sites.js';
import { foodYears, foodBalance } from './food.js';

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
  firekeeper: { label: 'fire keeper', requires: ['fire'], why: 'to keep the fires burning' },
};
const canDo = (p, job) => knowsAll(p, JOBS[job].requires);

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

function planBuildings(v) {
  const pop = G.people.length, season = seasonIdx(G.T), sh = G.shrinePos;
  if (someoneCanBuild('hut')) {
    const groups = householdsNeedingHuts();
    const hs = openSites('hut'), maxOpen = Math.max(3, Math.ceil(pop / 25));
    const covered = new Set(); for (const s of hs) for (const id of s.forIds) covered.add(id);
    for (const g of groups) {
      if (hs.length >= maxOpen) break;
      if (g.some(id => covered.has(id))) continue;
      const s = createSite('hut', g, sh.x + rr(-6, 6), sh.y + rr(2, 9)); if (s) hs.push(s);
    }
  }
  // Fires: one for every ten people, but no new fire pit while there is not enough wood for the ones there are.
  const fires = (byType.fire || []).length + openSites('fire').length;
  const woodOk = !v.wood || v.wood.have >= v.wood.want;
  if (someoneCanBuild('fire') && fires < Math.ceil(pop / 10) && !openSites('fire').length && (woodOk || !(byType.fire || []).length)) {
    const hut = pick((byType.hut || []).concat([{ x: sh.x, y: sh.y + 3 }]));
    createSite('fire', [], hut.x + rr(-3, 3), hut.y + rr(1, 4));
  }
  const stor = (byType.storage || []).length + openSites('storage').length;
  if (someoneCanBuild('storage') && pop >= 4 && stor < Math.ceil(pop / 15) && !openSites('storage').length) createSite('storage', [], sh.x + rr(-5, 5), sh.y + rr(3, 7));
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
  const hungry = y < 1 || (b !== null && b < .95 && y < 5);
  if (hungry) needs.push('more food');

  // Building: up to two people per open site, at most a quarter of the workers (less when food is short).
  const sites = (byType.site || []).length;
  q.builder = Math.min(able('builder'), sites * 2, Math.ceil(W * (hungry ? .12 : .25)));
  if (sites) needs.push(`${sites} building${sites > 1 ? 's' : ''} to finish`);

  // Fires: one keeper for every three fires when it is cold or about to be, else one for every eight.
  const fires = (byType.fire || []).length;
  q.firekeeper = fires ? Math.min(able('firekeeper'), Math.max(1, Math.ceil(fires / (coldSoon ? 3 : 8))), Math.ceil(W * .15)) : 0;

  // Wood: before and during winter every fire needs a stock; building sites need wood too.
  let siteWood = 0; for (const s of byType.site || []) siteWood += Math.max(0, (s.need.wood || 0) - (s.have.wood || 0));
  const wood = stored('wood') + held('wood'), woodWanted = fires * (coldSoon ? WOOD_PER_FIRE_WINTER : 10) + siteWood;
  if (wood < woodWanted) { q.woodcutter = Math.max(1, Math.ceil(W * (coldSoon ? .2 : .1))); needs.push(coldSoon ? 'wood for winter' : 'wood'); }
  else q.woodcutter = W >= 10 ? 1 : 0;

  // Everyone else gets food: fields first (two farmers for every three fields), then hunting, fishing, foraging.
  // Food always gets at least half the workers.
  let over = q.builder + q.firekeeper + q.woodcutter - (W - Math.ceil(W * .5));
  for (const k of ['woodcutter', 'builder', 'firekeeper']) {
    if (over <= 0) break;
    const d = Math.min(over, q[k] - (k === 'firekeeper' && fires ? 1 : 0));
    if (d > 0) { q[k] -= d; over -= d; }
  }
  let rest = W - q.builder - q.firekeeper - q.woodcutter;
  const fields = (byType.field || []).length;
  q.farmer = Math.min(able('farmer'), rest, Math.ceil(fields * 2 / 3)); rest -= q.farmer;
  q.hunter = Math.min(able('hunter'), rest, Math.floor(G.animals.length / 4)); rest -= q.hunter;
  q.fisher = Math.min(able('fisher'), Math.ceil(rest * .45)); rest -= q.fisher;
  q.forager = rest;
  return { q, needs, wood: { have: wood, want: woodWanted } };
}

function planJobs(v) {
  const workers = G.people.filter(p => age(p) >= ADULT && age(p) < OLD);
  for (const p of G.people) if (age(p) < ADULT || age(p) >= OLD) p.job = '';
  const { q, needs, wood } = jobQuotas(workers);
  // Keep people in jobs that are still wanted (most skilled stay), free the rest.
  const left = { ...q }, free = [];
  const score = (p, job) => (JOBS[job] && JOBS[job].skill ? p.skill[JOBS[job].skill] || 0 : 0);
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
  for (const p of free) { const j = ['forager', 'woodcutter'].find(j => canDo(p, j)) || ''; if (p.job !== j) p.job = j; }
  v.quotas = q; v.needs = needs; v.wood = wood; v.t = G.T;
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
    case 'forager': return [pick([{ a: 'gather', what: 'fruit', n: 6 }, { a: 'gather', what: 'berries', n: 8 }]), ...deposit];
    case 'fisher': return [{ a: 'fish' }, { a: 'fish' }, ...deposit];
    case 'hunter':
      if (!inv(p, 'spear')) return inv(p, 'wood') >= 2 && inv(p, 'stone') >= 1 ? [{ a: 'craft', what: 'spear' }] : [{ a: 'gather', what: 'wood', n: 2 }, { a: 'gather', what: 'stone', n: 1 }, { a: 'craft', what: 'spear' }];
      return G.animals.length ? [{ a: 'hunt' }, ...deposit] : null;
    case 'woodcutter': return [{ a: 'gather', what: 'wood', n: 10 }, ...deposit];
    case 'builder': { const s = pickSite(p); return s ? siteWorkPlan(p, s) : [{ a: 'gather', what: 'wood', n: 8 }, ...deposit]; }
    case 'firekeeper': {
      const low = (byType.fire || []).some(f => (f.fuel || 0) < 20);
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
