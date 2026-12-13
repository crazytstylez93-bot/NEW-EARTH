// The world runs on rules alone, and the same seed gives the same history.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';

function run(seed, years) {
  seedRandom(seed); createWorld();
  const end = G.T + years * YEAR;
  while (G.T < end && G.people.length) stepSim(10);
  return { pop: G.people.length, births: G.stats.births, deaths: G.stats.deaths, objs: G.objs.length, chron: G.chron.length, shrine: G.shrineBuilt, firsts: { ...G.firsts } };
}

test('rules alone: shrine, first hut and children within 10 years', () => {
  const r = run(3, 10);
  assert.ok(r.shrine, 'shrine built');
  assert.ok(r.firsts.hut, 'a hut was built');
  assert.ok(r.births >= 1, 'a child was born');
  assert.ok(r.pop >= 2, 'people are still alive');
});

test('same seed, same history', () => {
  assert.deepEqual(run(11, 3), run(11, 3));
});
