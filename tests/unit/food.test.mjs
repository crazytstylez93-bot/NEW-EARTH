// Food: nobody starves next to a full shed, and a hungry village has fewer children.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { addObj, byType, findClear } from '../../src/world/objects.js';
import { foodYears, fertilityFactor } from '../../src/sim/food.js';
import { mkPerson } from '../../src/sim/people.js';

function villageWithSheds() {
  seedRandom(6); createWorld();
  const [ax, ay] = findClear(G.shrinePos.x + 3, G.shrinePos.y + 4, 1);
  const [bx, by] = findClear(G.shrinePos.x - 10, G.shrinePos.y + 8, 1);
  const near = addObj('storage', ax, ay, { inv: { wood: 40, stone: 20 } });   // close, but no food
  const far = addObj('storage', bx, by, { inv: { crop: 200 } });
  return { near, far };
}

test('fetching food goes to the shed that has food', () => {
  const { far } = villageWithSheds();
  const p = G.people[0];
  p.x = byType.storage[0].x + .5; p.y = byType.storage[0].y + 1.5;   // right next to the wood shed
  p.inv = {}; p.plan = []; p.cur = { a: 'withdraw', what: 'food' };
  const end = G.T + DAY / 2;
  while (G.T < end && !p.inv.crop) stepSim(10);
  assert.ok(p.inv.crop > 0, 'came back with crops');
  assert.ok(far.inv.crop < 200);
});

test('a starving, exhausted villager eats from storage instead of sleeping until death', () => {
  villageWithSheds();
  const p = G.people[0];
  p.inv = {}; p.plan = []; p.cur = null; p.asleep = false;
  p.needs.food = 0; p.needs.energy = 4; p.health = 30;
  const end = G.T + DAY;
  while (G.T < end && p.alive && p.needs.food < 50) stepSim(10);
  assert.ok(p.alive, 'still alive');
  assert.ok(p.needs.food >= 50, `ate (food ${p.needs.food.toFixed(0)})`);
});

test('fewer children when the food put by runs low', () => {
  const { far } = villageWithSheds();
  const f = G.people.find(p => p.sex === 'f');
  far.inv.crop = 100000;
  assert.ok(foodYears() > 3); assert.equal(fertilityFactor(f), 1);
  far.inv.crop = 0; for (const p of G.people) p.inv = {};
  f.needs.food = 90;
  assert.equal(foodYears(), 0);
  assert.equal(fertilityFactor(f), 1, 'a small band goes by how well fed the mother is');
  for (let i = 0; i < 12; i++) mkPerson({ name: 'V' + i, sex: 'm', born: G.T - 30 * YEAR, x: f.x, y: f.y });
  assert.ok(Math.abs(fertilityFactor(f) - .02) < 1e-9, 'a village goes by its stores');
});

test('rules alone for 60 years: nobody starves while the sheds hold food', () => {
  seedRandom(1); createWorld();
  const end = G.T + 60 * YEAR;
  while (G.T < end && G.people.length) stepSim(10);
  const starved = G.dead.filter(d => d.cause === 'starvation').length;
  assert.ok(G.people.length > 10, 'the village lives');
  assert.equal(starved, 0);
});
