// AI minds and the shrine conversation, with a stub in place of Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { ai } from '../../src/ai/client.js';
import { mindsTick } from '../../src/ai/minds.js';
import { startConvo, sendToPerson } from '../../src/ai/shrine.js';

const prompts = [];
ai.sample = async prompt => {
  prompts.push(prompt);
  if (prompt.includes('inner minds')) {
    const people = JSON.parse(prompt.split('VILLAGERS:\n')[1]);
    return { text: '```json\n' + JSON.stringify(people.map(v => ({ id: v.id, thought: 'I wonder.', say: 'Hello', plan: [{ a: 'gather', what: 'fruit', n: 3 }, { a: 'fly' }, { a: 'craft_spear' }] }))) + '\n```' };
  }
  if (prompt.includes('kneeling at the stone shrine')) return { text: '{"reply":"You want us to share.","will_tell":"The voice wants us to share food.","feeling":"awe","trust":6}' };
  return { text: '{}' };
};

seedRandom(2);
createWorld();
for (const p of G.people) { p.plan = []; p.lastThink = -1e9; }
ai.last = -1e9; // the 2.2 s throttle counts from process start in Node

test('a batch of minds gets one prompt with their rules, and validated plans', async () => {
  await mindsTick();
  assert.equal(prompts.length, 1);
  assert.ok(prompts[0].includes('ACTIONS (the "plan"'));
  for (const p of G.people) {
    assert.equal(p.src, 'ai'); assert.equal(p.thought, 'I wonder.');
    assert.deepEqual(p.plan, [{ a: 'say', text: 'Hello', tone: 'neutral' }, { a: 'gather', what: 'fruit', n: 3 }, { a: 'craft', what: 'spear' }]);
  }
});

test('the Lord speaks: the villager walks over, answers, and carries a belief', async () => {
  const adam = G.people[0];
  G.shrineBuilt = true; G.objs.find(o => o.type === 'shrine').built = true;
  startConvo(adam.id);
  for (let i = 0; i < 400 && !G.convo.arrived; i++) stepSim(5);
  assert.ok(G.convo.arrived, 'arrived at the shrine');
  await sendToPerson('Share what you have.');
  assert.equal(G.convo.hist.at(-1).text, 'You want us to share.');
  assert.equal(adam.mission, 'The voice wants us to share food.');
  assert.ok(G.contacted && G.objs.some(o => o.type === 'pinktree'));
});
