// Phase 1 (survival in depth): spoilage and preservation, skills, health, learning, ecology and disasters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR, seasonIdx } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { addObj, findClear } from '../../src/world/objects.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { ITEMS, PRESERVE } from '../../src/data/registry.js';
import { ACTIONS, runAct } from '../../src/sim/actions.js';
import { spoilDaily } from '../../src/sim/spoil.js';
import { practice, skill, workSpeed, topSkills } from '../../src/sim/skills.js';
import { catchIll, treat, updateHealth, injure, lifeBonus } from '../../src/sim/health.js';
import { learnByWatching, teachAtHome } from '../../src/sim/learning.js';
import { discover } from '../../src/sim/research.js';
import { dailyEcology, CARRY, addAnimal } from '../../src/sim/ecology.js';
import { activeEvents, droughtNow, tempMod, dailyDisasters } from '../../src/sim/disasters.js';

const at = (day, hour = 10) => 30 * YEAR + day * DAY + hour * 60;   // day 0–8 spring … 27–35 winter
function world(seed = 3) { seedRandom(seed); createWorld(); G.T = at(2); return G; }
function adult(extra = {}) {
  return mkPerson(Object.assign({ name: 'A' + G.people.length, sex: 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: START_KNOWLEDGE.slice() }, extra));
}
function shed(inv) { const [x, y] = findClear(G.shrinePos.x + 5, G.shrinePos.y + 5, 1); return addObj('storage', x, y, { inv }); }

// --- Food preservation and storage (step 7) ---
test('raw fish rots in days, salted fish keeps; winter and jars slow it down', () => {
  world();
  const s = shed({ fish: 1000, salted: 1000 });
  for (let d = 0; d < 10; d++) spoilDaily();
  assert.ok(s.inv.fish < 250, `fish left ${s.inv.fish}`);
  assert.ok(s.inv.salted > 960, `salted left ${s.inv.salted}`);
  assert.ok(G.stats.spoiled > 700);

  const lost = (day, jars) => { world(); const t = shed({ meat: 300 }); t.jars = jars; G.T = at(day); for (let d = 0; d < 3; d++) spoilDaily(); return 300 - t.inv.meat; };
  assert.ok(lost(30, 0) < lost(5, 0) * .75, 'winter cold keeps food');
  assert.ok(lost(5, 10) < lost(5, 0) * .6, 'jars keep food');
});

test('a food keeper dries fruit in the sun but not at night or in winter', () => {
  world();
  const p = adult({ know: START_KNOWLEDGE.concat(['drying']) });
  p.inv = { fruit: 8 }; p.plan = [];
  p.cur = { a: 'preserve', how: 'dry' };
  for (let t = 0; t < 200 && p.cur; t += 5) { if (runAct(p, 5)) p.cur = null; }
  assert.equal(p.inv.dried, 8); assert.ok(!p.inv.fruit);
  G.T = at(30); p.inv = { fruit: 4 }; p.cur = { a: 'preserve', how: 'dry' };
  runAct(p, 5);
  assert.equal(p.inv.fruit, 4);
  assert.match(p.lastFail.msg, /sun/);
});

test('salting needs salt, and only people who know it may try', () => {
  world();
  const p = adult();
  assert.ok(!ACTIONS.preserve.params.how.values(p).includes('salt'));
  p.know.push('fishing', 'drying', 'salting');
  assert.ok(ACTIONS.preserve.params.how.values(p).includes('salt'));
  p.inv = { fish: 3 }; p.cur = { a: 'preserve', how: 'salt' };
  runAct(p, 5);
  assert.match(p.lastFail.msg, /salt/);
  assert.ok(PRESERVE.salt.uses.salt >= 1);
  assert.ok(ITEMS.salted.spoil < ITEMS.fish.spoil / 20);
});

// --- Professions and skills (step 8) ---
test('practice makes better, with diminishing returns, and skill speeds up work', () => {
  world();
  const p = adult();
  assert.equal(skill(p, 'farm'), 0);
  practice(p, 'farm'); const first = skill(p, 'farm');
  for (let i = 0; i < 300; i++) practice(p, 'farm');
  const late = skill(p, 'farm'); practice(p, 'farm');
  assert.ok(skill(p, 'farm') - late < first, 'learning slows as you get better');
  assert.ok(late > .5 && late <= 1);
  assert.ok(workSpeed(p, 'farm') > 1.3);
  assert.equal(topSkills(p, 1)[0].key, 'farm');
});

// --- Health (step 9) ---
test('illness spreads to people close by, not across the island', () => {
  world();
  for (const q of G.people) { q.ill = null; q.immune = {}; q.inside = null; }
  const sick = adult(), near = adult(), far = adult();
  far.x += 40; far.y += 0; near.x = sick.x + 1;
  catchIll(sick, 'cough');
  let nearIll = 0, farIll = 0;
  for (let h = 0; h < 48; h++) { updateHealth(); if (near.ill) nearIll++; if (far.ill) farIll++; }
  assert.ok(nearIll > 0, 'the neighbour caught it');
  assert.equal(farIll, 0);
});

test('herbs shorten illness and wounds; recovered people are immune for a while', () => {
  world();
  const p = adult();
  catchIll(p, 'fever');
  const left = p.ill.until - G.T;
  treat(p, .5);
  assert.ok(Math.abs((p.ill.until - G.T) - left / 2) < 1);
  injure(p, 2, 'test');
  const w = p.injury.until - G.T; treat(p, .5);
  assert.ok(p.injury.until - G.T < w);
  G.T = p.ill.until + 1; updateHealth();
  assert.equal(p.ill, null);
  assert.equal(catchIll(p, 'fever'), false, 'immune');
});

test('knowledge lengthens life', () => {
  assert.equal(lifeBonus(START_KNOWLEDGE.filter(k => k !== 'cooking')), 0);
  assert.ok(lifeBonus(['cooking', 'herbalism', 'pottery', 'drying']) >= 10);
});

// --- Children and education (step 12) ---
test('children learn by watching grown-ups at work, and at home', () => {
  world();
  const mum = adult({ know: START_KNOWLEDGE.concat(['fishing']) });
  const kid = adult({ born: G.T - 9 * YEAR, mother: mum.id, know: [] });
  kid.x = mum.x + 1; kid.y = mum.y;
  mum.cur = { a: 'fish' }; mum.asleep = false; kid.asleep = false;
  for (let h = 0; h < 200 && !kid.know.includes('fishing'); h++) learnByWatching();
  assert.ok(kid.know.includes('fishing'), 'learned fishing by watching');

  const hut = addObj('hut', ...findClear(G.shrinePos.x - 6, G.shrinePos.y + 6, 1), { owners: [mum.id] });
  mum.home = hut.id; kid.home = hut.id; mum.cur = null;
  const before = kid.know.length;
  for (let d = 0; d < 300 && kid.know.length === before; d++) teachAtHome();
  assert.ok(kid.know.length > before, 'taught at home');
});

test('a discovery is learned, recorded and told in the chronicle', () => {
  world();
  const p = adult();
  assert.ok(discover(p, 'herbalism'));
  assert.ok(p.know.includes('herbalism'));
  assert.equal(G.discoveries.at(-1).k, 'herbalism');
  assert.equal(discover(p, 'herbalism'), false, 'not twice');
});

// --- Ecology (step 10) ---
test('animals breed toward what the land can feed, and strays come back after over-hunting', () => {
  world();
  G.animals = []; G.T = at(3);
  for (let i = 0; i < 4; i++) addAnimal('rabbit', G.shrinePos.x + 10, G.shrinePos.y + 10 + i);
  for (let d = 0; d < 400; d++) { G.T = at(d % 18); dailyEcology(); }
  const rabbits = G.animals.filter(a => a.kind === 'rabbit').length;
  assert.ok(rabbits > 8 && rabbits <= CARRY.rabbit + 1, `rabbits ${rabbits}`);
  G.animals = G.animals.filter(a => a.kind !== 'deer');
  for (let d = 0; d < 400 && !G.animals.some(a => a.kind === 'deer'); d++) dailyEcology();
  assert.ok(G.animals.some(a => a.kind === 'deer'), 'deer wandered back');
});

test('fields tire from harvests and recover when left fallow', () => {
  world();
  const [x, y] = findClear(G.shrinePos.x - 8, G.shrinePos.y + 2, 1);
  const f = addObj('field', x, y, { state: 'empty', grow: 0, fert: .3 });
  for (let d = 0; d < 10; d++) dailyEcology();
  assert.ok(Math.abs(f.fert - .6) < 1e-9);
});

// --- Disasters (step 11) ---
test('over the years, disasters come, pass, and are seasonal', () => {
  world(5);
  const seen = new Set();
  let harshInSummer = false, droughtSeen = false;
  const start = G.T;
  for (let d = 0; d < 30 * 36; d++) {
    G.T = start + d * DAY; dailyDisasters();
    for (const e of activeEvents()) { seen.add(e.kind); if (e.kind === 'harsh_winter' && seasonIdx(G.T) === 1) harshInSummer = true; }
    if (droughtNow()) droughtSeen = true;
    if (tempMod() < 0) assert.ok(activeEvents().some(e => e.kind === 'harsh_winter'));
  }
  for (const k of ['storm', 'flood', 'drought', 'harsh_winter']) assert.ok(seen.has(k), `saw ${[...seen].join(', ')}`);
  assert.ok(!harshInSummer);
  assert.ok(droughtSeen);
  assert.ok(G.events.every(e => e.until <= G.T || e.until - G.T <= 14 * DAY), 'every event ends');
});
