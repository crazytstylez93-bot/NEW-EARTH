// AI plans are validated against the registry and the person's knowledge; prompts list only what they know.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { cleanPlan, worldRules, describe } from '../../src/ai/plan.js';

seedRandom(1);
createWorld();
const [adam, eva] = G.people;

test('valid steps pass, with defaults filled in', () => {
  const plan = cleanPlan(adam, [
    { a: 'gather', what: 'wood', n: 3 }, { a: 'farm' }, { a: 'withdraw', what: 'gold' },
    { a: 'talk', to: eva.id, say: 'Hi', tone: 'weird' }, { a: 'give', to: eva.id, item: 'fruit' },
  ]);
  assert.deepEqual(plan, [
    { a: 'gather', what: 'wood', n: 3 }, { a: 'farm', task: 'plant' }, { a: 'withdraw', what: 'food' },
    { a: 'talk', to: eva.id, say: 'Hi', tone: 'neutral' }, { a: 'give', to: eva.id, item: 'fruit', n: 1, say: '', tone: 'neutral' },
  ]);
});

test('invalid steps are dropped, at most 5 kept', () => {
  assert.deepEqual(cleanPlan(adam, [
    { a: 'fly' }, { a: 'gather', what: 'gold' }, { a: 'talk', to: adam.id }, { a: 'talk', to: 99999 },
    { a: 'raise' }, { a: 'attend' }, null, 'eat', { a: 'build', kind: 'castle' },
  ]), []);
  assert.equal(cleanPlan(adam, Array(9).fill({ a: 'eat' })).length, 5);
  assert.deepEqual(cleanPlan(adam, 'not a plan'), []);
});

test('old verb craft_spear is accepted as craft spear', () => {
  assert.deepEqual(cleanPlan(adam, [{ a: 'craft_spear' }]), [{ a: 'craft', what: 'spear' }]);
});

test('a person can only plan what they know, and is only told about that', () => {
  const full = worldRules(adam);
  for (const s of ['"a":"fish"', '"a":"hunt"', '"a":"farm"', 'shelter = 10 wood + 2 stone', 'spear = 2 wood + 1 stone']) assert.ok(full.includes(s), s);

  const saved = adam.know;
  adam.know = ['foraging'];
  try {
    assert.deepEqual(cleanPlan(adam, [{ a: 'fish' }, { a: 'build', kind: 'hut' }, { a: 'craft', what: 'spear' }, { a: 'gather', what: 'fruit' }]),
      [{ a: 'gather', what: 'fruit' }]);
    const r = worldRules(adam);
    for (const s of ['"a":"fish"', '"a":"hunt"', '"a":"build"', '"a":"craft"', 'tend_fire', 'CRAFT:']) assert.ok(!r.includes(s), `should not mention ${s}`);
    assert.ok(r.includes('"a":"gather","what":"fruit|berries|wood|stone|metal|pink_fruit|seeds|biomass"'));
    assert.deepEqual(describe(adam).knowsHowTo, ['foraging']);
  } finally { adam.know = saved; }
});
