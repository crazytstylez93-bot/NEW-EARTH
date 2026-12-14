// The settlement planner (ROADMAP Phase 1, step 6): jobs follow what the village needs, with foresight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR, YD } from '../../src/core/time.js';
import { G, age } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { addObj, byType, findClear, openSites, delObj } from '../../src/world/objects.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { planVillage, jobQuotas, jobPlan, JOBS } from '../../src/sim/planner.js';

// A village of n adults who know everything, with one storage shed.
function village(n, { food = 5000, wood = 0, day = 2 } = {}) {
  seedRandom(8); createWorld();
  G.T = 30 * YEAR + day * DAY + 10 * 60;   // day 0–8 spring, 9–17 summer, 18–26 autumn, 27–35 winter
  for (let i = G.people.length; i < n; i++) mkPerson({ name: 'P' + i, sex: i % 2 ? 'm' : 'f', born: G.T - (20 + i % 30) * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice() });
  for (const p of G.people) p.born = Math.max(Math.min(p.born, G.T - 20 * YEAR), G.T - 45 * YEAR);   // the crew landed in their thirties: none is old yet
  const [x, y] = findClear(G.shrinePos.x + 4, G.shrinePos.y + 5, 1);
  addObj('storage', x, y, { inv: { crop: food, wood } });
  for (const s of (byType.site || []).slice()) delObj(s);
  return G.people.filter(p => age(p) >= 16);
}

test('every adult gets a job, and food always gets at least half the workers', () => {
  const w = village(20);
  planVillage();
  assert.ok(w.every(p => JOBS[p.job]), 'everyone has a job');
  const food = w.filter(p => ['farmer', 'forager', 'fisher', 'hunter'].includes(p.job)).length;
  assert.ok(food >= w.length / 2, `food workers ${food} of ${w.length}`);
});

test('open building sites get builders, fewer when food is short', () => {
  const w = village(20);
  for (let i = 0; i < 4; i++) { const [x, y] = findClear(G.shrinePos.x - 6 - 3 * i, G.shrinePos.y + 8, 1); addObj('site', x, y, { kind: 'hut', need: { wood: 8 }, have: {}, prog: 0, forIds: [], work: 0 }); }
  assert.equal(jobQuotas(w).q.builder, 5);   // a quarter of 20
  byType.storage[0].inv.crop = 0; for (const p of G.people) p.inv = {};
  assert.equal(jobQuotas(w).q.builder, 3);   // hungry: 12%
  assert.ok(jobQuotas(w).needs.includes('more food'));
});

test('firewood is put by before winter', () => {
  let w = village(20, { day: 4 });          // spring
  addObj('fire', ...findClear(G.shrinePos.x + 2, G.shrinePos.y + 2, 0), { fuel: 20 });
  addObj('fire', ...findClear(G.shrinePos.x - 2, G.shrinePos.y + 2, 0), { fuel: 20 });
  byType.storage[0].inv.wood = 30;
  const spring = jobQuotas(w);
  assert.equal(spring.wood.want, 20); assert.equal(spring.q.woodcutter, 1);
  G.T += 16 * DAY;                           // autumn: two fires want 60 wood
  const autumn = jobQuotas(w);
  assert.equal(autumn.wood.want, 60); assert.equal(autumn.q.woodcutter, 4);
  assert.ok(autumn.needs.includes('wood for winter'));
});

test('jobs stay put while they are still needed', () => {
  const w = village(16);
  planVillage();
  const before = w.map(p => p.job);
  planVillage(); planVillage();
  assert.deepEqual(w.map(p => p.job), before);
});

test('no new fields in winter; more fields when the harvest falls short', () => {
  village(12, { day: 30 });                  // winter
  for (const s of openSites('field')) delObj(s);
  planVillage();
  assert.equal(openSites('field').length, 0);
  G.T += 10 * DAY;                           // spring
  byType.storage[0].inv.crop = 0;
  planVillage();
  assert.equal(G.village.fieldsWanted, 6);   // short of food: one field for every two people
  assert.equal(openSites('field').length, 1);
});

test('a farmer harvests a ripe field', () => {
  const w = village(4);
  const [x, y] = findClear(G.shrinePos.x - 5, G.shrinePos.y + 6, 1);
  addObj('field', x, y, { state: 'ripe' });
  w[0].job = 'farmer';
  assert.equal(jobPlan(w[0])[0].a, 'farm');
  assert.equal(jobPlan(w[0])[0].task, 'harvest');
});

test('rules alone for 80 years with the planner: the village grows and nobody starves', () => {
  seedRandom(2); createWorld();
  const end = G.T + 80 * YEAR;
  while (G.T < end && G.people.length) stepSim(10);
  assert.ok(G.people.length > 12, `population ${G.people.length}`);
  assert.equal(G.dead.filter(d => d.cause === 'starvation').length, 0);
  assert.ok(G.people.filter(p => age(p) >= 16 && age(p) < 65).every(p => JOBS[p.job]), 'every working adult has a job');
});
