// Phase 6: AI at scale. Tiered minds, memories with importance and yearly reflection, the world judge for
// free-form actions (always checked), and the AI budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G, ui, remember, importance, MEM_MAX, hooks } from '../../src/state.js';
import { createWorld, restoreWorld } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj, byType } from '../../src/world/objects.js';
import { initSociety } from '../../src/sim/society.js';
import { assignTiers, tierCounts, importanceOf } from '../../src/ai/tiers.js';
import { reflectYear, keyMemories, ruleReflection } from '../../src/sim/memory.js';
import { applyFreeform } from '../../src/sim/freeform.js';
import { ai, callAI } from '../../src/ai/client.js';
import { budget, canSpend, spend, recent, resetBudget } from '../../src/ai/budget.js';
import { reflectTick, readReflection } from '../../src/ai/reflect.js';
import { judgeAction } from '../../src/ai/judge.js';
import { deserialize, serialize, SAVE_VERSION } from '../../src/persist/migrate.js';

function world(seed = 9) { seedRandom(seed); createWorld(seed); G.T = 30 * YEAR + 3 * DAY + 10 * 60; ui.sel = null; ui.follow = null; return G; }
let nm = 0;
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'M' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: START_KNOWLEDGE.slice(), gen: 1 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const fakeAI = reply => { ai.sample = async prompt => ({ text: typeof reply === 'function' ? reply(prompt) : reply }); G.set.ai = true; resetBudget(); budget.tokens = 50; };

test('tiered minds: leaders, the one you watch and the one you speak to are key; children are routine', () => {
  world();
  const ps = Array.from({ length: 30 }, () => adult()); const kid = adult({ born: G.T - 4 * YEAR });
  onlyThese(...ps, kid);
  initSociety(); G.society.stage = 1; G.society.chief = ps[20].id;
  ps[25].heard = 4;
  G.set.keyMinds = 5; ui.sel = ps[29].id;
  assignTiers();
  assert.equal(ps[20].tier, 'key'); assert.equal(ps[20].tierWhy, 'the chief');
  assert.equal(ps[29].tier, 'key', 'the one you watch');
  assert.equal(ps[25].tier, 'key', 'someone who has heard you');
  assert.equal(kid.tier, 'routine');
  const c = tierCounts();
  assert.ok(c.key >= 5 && c.key <= 6 && c.aware === 12 && c.routine >= 13, JSON.stringify(c));
  G.convo = { pid: ps[3].id }; assignTiers(); assert.equal(ps[3].tier, 'key'); G.convo = null;
  assert.ok(importanceOf(kid)[0] < 0);
  ui.sel = null;
});

test('memories carry importance; the weakest go first; the year is looked back on and the small things let go', () => {
  world();
  const p = adult(); onlyThese(p);
  assert.ok(importance('Ana died (old age).') > importance('I gathered berries.'));
  assert.ok(importance('The voice at the shrine spoke to me.') >= 9);
  remember(p, 'Ana died (old age).');
  for (let i = 0; i < MEM_MAX + 10; i++) { G.T += 60; remember(p, `I gathered berries ${i}.`); }
  assert.equal(p.mem.length, MEM_MAX);
  assert.ok(p.mem.some(m => /Ana died/.test(m.text)), 'the death is kept while trivia goes');
  // A year passes: look back.
  G.T = (Math.floor(G.T / YEAR) + 1) * YEAR + 120;
  p.mem.forEach(m => m.t = G.T - 10 * DAY);
  remember(p, 'I helped build a hut.'); p.mem.at(-1).t = G.T - 5 * DAY;
  reflectYear();
  assert.equal(p.past.length, 1);
  assert.match(p.past[0].text, /Ana died/);
  assert.ok(!p.mem.some(m => /berries/.test(m.text)), 'small things are let go');
  assert.ok(p.mem.some(m => /Ana died/.test(m.text)));
  assert.equal(ruleReflection(p, 3, [{ text: 'I gathered.', imp: 3, t: 0 }]).imp, 2, 'a quiet year');
  const km = keyMemories(p, 3); assert.ok(km.length >= 1 && km.every((m, i) => !i || km[i - 1].t <= m.t));
});

test('yearly reflection by the AI for key people, checked before it is kept', async () => {
  world();
  const p = adult(), q = adult(); onlyThese(p, q);
  p.tier = 'key'; q.tier = 'routine';
  fakeAI(JSON.stringify({ reflection: 'This was the year I lost my mother, and found I could carry on.', lesson: 'Grief passes if you keep working.', importance: 9 }));
  G.T = (Math.floor(G.T / YEAR) + 1) * YEAR + 120;
  for (const x of [p, q]) { remember(x, 'My mother died (old age).'); x.mem.at(-1).t = G.T - 10 * DAY; }
  reflectYear();
  assert.equal(p.past[0].by, 'rules');
  assert.ok(await reflectTick(), 'the key person reflects with the AI');
  assert.equal(p.past[0].by, 'ai'); assert.match(p.past[0].lesson, /Grief/);
  assert.equal(q.past[0].by, 'rules', 'routine people keep the rules\' line');
  assert.equal(await reflectTick(), false, 'nothing more queued');
  assert.equal(readReflection({ reflection: 'ok' }), null);
  assert.equal(readReflection('nonsense'), null);
  ai.sample = null;
});

test('free-form actions: the judge proposes, the world checks every effect', () => {
  world();
  const p = adult(), q = adult({ x: G.shrinePos.x + 2.5 }), far = adult({ x: 5.5, y: 5.5 }); onlyThese(p, q, far);
  p.inv = { wood: 1 };
  const before = { mood: p.mood, food: p.needs.food };
  const out = applyFreeform(p, 'sing to the stars', { outcome: 'I sang and felt lighter.', importance: 4, effects: [
    { type: 'mood', n: 50 }, { type: 'rel', id: q.id, n: 40 }, { type: 'rel', id: far.id, n: 10 }, { type: 'need', need: 'food', n: 30 },
    { type: 'need', need: 'social', n: 10 }, { type: 'mood', n: 5 },
  ] });
  const out2 = applyFreeform(p, 'make things', { effects: [{ type: 'item', item: 'jar', n: 2 }, { type: 'item', item: 'wood', n: -5 }, { type: 'fly', n: 1 }] });
  assert.equal(p.mood, Math.min(100, before.mood + 10), 'mood is capped at +10');
  assert.equal(p.rel[q.id], 15, 'feelings capped'); assert.equal(q.rel[p.id], 8, 'they feel half of it');
  assert.ok(!p.rel[far.id], 'nobody far away is touched');
  assert.equal(p.needs.food, before.food, 'singing does not feed anyone');
  assert.ok(!p.inv.jar, 'no jar from nowhere (no pottery, no clay)');
  assert.ok(!p.inv.wood, 'only the one wood they had is lost');
  assert.deepEqual(out.map(e => e.type), ['mood', 'rel'], 'at most four effects are read; the rest are dropped');
  assert.deepEqual(out2.map(e => e.type), ['item']);
  assert.ok(p.mem.some(m => /I sang/.test(m.text)));
  // Gathering what is close by is allowed.
  const t = (byType.tree || []).find(o => o.wood > 0); p.x = t.x + 1.5; p.y = t.y + .5;
  applyFreeform(p, 'break branches', { effects: [{ type: 'item', item: 'wood', n: 9 }] });
  assert.equal(p.inv.wood, 2, 'at most 2, from a tree nearby');
  applyFreeform(p, 'learn writing', { effects: [{ type: 'knowledge', k: 'writing' }] });
  assert.ok(!p.know.includes('writing'), 'knowledge only within reach');
});

test('the world judge with the AI: an answer is applied only through the checks', async () => {
  world();
  const p = adult(), q = adult({ x: G.shrinePos.x + 1.5 }); onlyThese(p, q);
  fakeAI(pr => (/OUTPUT JSON only: \{"outcome"/.test(pr) ? JSON.stringify({ outcome: `I told ${q.name} a joke and we laughed.`, effects: [{ type: 'rel', id: q.id, n: 8 }, { type: 'mood', n: 4 }], importance: 3 }) : '{}'));
  const out = await judgeAction(p, 'tell a joke');
  assert.deepEqual(out.map(e => e.type), ['rel', 'mood']);
  assert.equal(p.rel[q.id], 8);
  assert.match(p.mem.at(-1).text, /joke/);
  assert.ok((budget.used.judge || 0) >= 1, 'paid from the budget');
  ai.sample = null;
});

test('the AI budget: priorities, a reserve for what matters, and refusals that fall back to the rules', async () => {
  world();
  fakeAI('{}');
  G.set.aiBudget = 12;
  budget.tokens = 2.5;
  assert.ok(canSpend('council')); assert.ok(canSpend('mind'));
  assert.ok(!canSpend('reflect'), 'reflections need a reserve left over');
  assert.ok(spend('mind')); assert.ok(!canSpend('mind'), 'minds keep one call in reserve');
  assert.ok(canSpend('council'), 'the leaders still may');
  budget.tokens = 0;
  assert.ok(canSpend('lord') && spend('lord'), 'your words always go through');
  await assert.rejects(callAI('hi', 'quick', 'mind2'), e => e.code === 'budget');
  assert.ok(budget.refused.mind2 >= 1);
  assert.equal(recent(10).lord, 1);
  // The judge falls back to the rules when over budget.
  const p = adult(); onlyThese(p);
  budget.tokens = 0;
  const out = await judgeAction(p, 'whistle');
  assert.equal(out, null); assert.match(p.mem.at(-1).text, /I tried: whistle/);
  ai.sample = null;
});

test('saves: a version 9 save gains memories with importance and a life story', () => {
  world();
  const p = adult(); onlyThese(p);
  remember(p, 'Ana died (old age).'); p.past = [{ y: 3, text: 'In year 3: a hard winter.', imp: 6, by: 'rules' }];
  const g = deserialize(serialize(G)); restoreWorld(g);
  assert.equal(G.people[0].past[0].text, 'In year 3: a hard winter.');
  const old = JSON.parse(serialize(G)); old.version = 9; old.world.v = 9;
  for (const q of old.world.people) { q.mem = ['Y3 Spring 2: Ana died (old age).', 'Y3 Spring 3: I gathered berries.']; delete q.past; }
  const m = deserialize(JSON.stringify(old));
  assert.equal(m.v, SAVE_VERSION);
  const q = m.people[0];
  assert.equal(q.mem[0].text, 'Ana died (old age).'); assert.equal(q.mem[0].d, 'Y3 Spring 2'); assert.ok(q.mem[0].imp > q.mem[1].imp);
  assert.deepEqual(q.past, []);
});
