// Phase 2: the research tree, knowledge held by people, discovery, the Voice, writing, and what knowledge does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { findClear } from '../../src/world/objects.js';
import { mkPerson, die } from '../../src/sim/people.js';
import { KNOWLEDGE, ERAS, START_KNOWLEDGE, withinReach } from '../../src/data/knowledge.js';
import { runAct } from '../../src/sim/actions.js';
import { afterWork } from '../../src/sim/work.js';
import { discover, dailyResearch, hearHint, matchWords, tryIdea, judgedIdea, techStatus, OBSERVE, rec } from '../../src/sim/research.js';
import { villageFx, personFx, cut, refreshTech, fxText } from '../../src/sim/tech.js';
import { createSite } from '../../src/sim/sites.js';
import { deserialize, serialize, SAVE_VERSION } from '../../src/persist/migrate.js';

function world(seed = 7) { seedRandom(seed); createWorld(); G.T = 20 * YEAR + 3 * DAY + 10 * 60; return G; }
const adult = (know = START_KNOWLEDGE, extra = {}) => mkPerson(Object.assign({ name: 'P' + G.nextId, sex: G.nextId % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: know.slice() }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };

test('the tree: prerequisites exist and come no later, no cycles, nothing past the Classical era', () => {
  const FX = new Set(['speed', 'yield', 'teach', 'warm', 'spoil', 'illness', 'soil', 'forest', 'herds', 'preach', 'life', 'hutWood', 'irrigation', 'written']);
  assert.equal(ERAS.length, 5);
  assert.ok(Object.keys(KNOWLEDGE).length >= 50);
  for (const [k, d] of Object.entries(KNOWLEDGE)) {
    assert.ok(d.era >= 0 && d.era <= 4, k);
    for (const q of d.prereq) { assert.ok(KNOWLEDGE[q], `${k} needs unknown ${q}`); assert.ok(KNOWLEDGE[q].era <= d.era, `${k} before ${q}`); }
    if (d.observe) assert.ok(OBSERVE[d.observe[0]], `${k} observes ${d.observe[0]}`);
    for (const kind of Object.keys(d.fx || {})) assert.ok(FX.has(kind), `${k}: effect ${kind}`);
    assert.ok((d.words || []).length, `${k} has words`);
    assert.ok(START_KNOWLEDGE.includes(k) || d.by || d.observe || d.needs || d.prereq.length, `${k} can be found`);
  }
  const seen = new Set(), stack = new Set();
  const visit = k => { if (stack.has(k)) assert.fail('cycle at ' + k); if (seen.has(k)) return; stack.add(k); KNOWLEDGE[k].prereq.forEach(visit); stack.delete(k); seen.add(k); };
  Object.keys(KNOWLEDGE).forEach(visit);
  assert.ok(fxText('plough').some(t => /harvest/.test(t)));
});

test('metals need ore the island does not have', () => {
  world();
  const p = adult(Object.keys(KNOWLEDGE).filter(k => !KNOWLEDGE[k].needs));
  assert.ok(!withinReach(p, 'copper') && !withinReach(p, 'iron'));
  onlyThese(p);
  assert.equal(techStatus('copper').s, 'needs');
});

test('knowledge dies with its last knower, unless it was written down', () => {
  world();
  const a = adult(START_KNOWLEDGE.concat(['knapping'])), b = adult();
  onlyThese(a, b);
  discover(a, 'rope', 'doing');
  assert.equal(rec('rope').by, a.name);
  die(a, 'old age'); refreshTech();
  dailyResearch();
  assert.ok(rec('rope').lost, 'rope is lost');
  assert.ok(G.chron.some(c => /Cordage has been lost/.test(c.text)));
  assert.equal(techStatus('rope').s, 'lost');
  // Found again later: counted as a rediscovery.
  discover(b, 'rope', 'doing');
  assert.equal(rec('rope').lost, 0); assert.equal(rec('rope').re, 1);

  // With writing, it is kept on tablets and readers learn it again.
  const scribe = adult(START_KNOWLEDGE.concat(['language', 'art', 'counting', 'pictograms', 'writing'])), c = adult(START_KNOWLEDGE.concat(['language', 'art', 'counting', 'pictograms', 'writing', 'knapping']));
  onlyThese(scribe, c, b);
  discover(c, 'canoe', 'doing');
  dailyResearch();
  assert.ok(rec('canoe').written);
  die(c, 'old age'); refreshTech(); dailyResearch();
  assert.ok(rec('canoe').lost && rec('canoe').written);
  scribe.know.push('knapping', 'raft');
  for (let d = 0; d < 400 && !scribe.know.includes('canoe'); d++) { G.T += DAY; dailyResearch(); }
  assert.ok(scribe.know.includes('canoe'), 'read it on the tablets');
});

test('discovery by doing needs the prerequisites, and comes with practice', () => {
  world();
  const novice = adult(['foraging']), fisher = adult(START_KNOWLEDGE.concat(['rope']));
  onlyThese(novice, fisher);
  for (let i = 0; i < 20000; i++) for (const fn of afterWork) fn(novice, { a: 'fish' });
  assert.ok(!novice.know.includes('nets'), 'no nets without fishing and cordage');
  for (let i = 0; i < 20000 && !fisher.know.includes('nets'); i++) for (const fn of afterWork) fn(fisher, { a: 'fish' });
  assert.ok(fisher.know.includes('nets'));
  assert.equal(G.discoveries.at(-1).how, 'doing');
});

test('the Voice: a hint within reach helps, words beyond reach become a myth', () => {
  world();
  assert.equal(matchWords('Twist the plant fibre into a strong rope'), 'rope');
  assert.equal(matchWords('Hello, my children'), null);
  const p = adult(); onlyThese(p);
  let out = hearHint(p, 'rope', 1, 'twist fibres');
  assert.ok(['hint', 'discovered'].includes(out));
  if (out === 'hint') { assert.ok(p.hints.rope > .9); for (let i = 0; i < 20 && !p.know.includes('rope'); i++) tryIdea(p, 'rope'); }
  assert.ok(p.know.includes('rope'), 'the hint led to cordage');
  // Too far ahead: a myth, and the steps toward it that are within reach get a little of the hint.
  out = hearHint(p, 'writing', .8, 'marks that keep words');
  assert.equal(out, 'myth');
  assert.ok(rec('writing').rumour);
  assert.equal(G.myths.at(-1).k, 'writing');
  assert.ok(p.hints.language > 0, 'storytelling, the first step toward writing, is hinted');
  assert.equal(techStatus('writing').s, 'rumour');
});

test('experiments and the judge only ever grant knowledge within reach', () => {
  world();
  const p = adult(); onlyThese(p);
  assert.equal(judgedIdea(p, 'writing', 'I scratched marks in clay.'), false);
  assert.ok(!p.know.includes('writing'));
  const before = p.know.slice();
  let found = null;
  for (let i = 0; i < 2000 && !found; i++) found = tryIdea(p);
  assert.ok(found && p.know.includes(found), 'an experiment worked out');
  assert.ok(KNOWLEDGE[found].prereq.every(q => before.includes(q)), 'it built on what they knew');
});

test('teaching: a learner who knows the basics picks it up, one who does not cannot', () => {
  world();
  const t = adult(START_KNOWLEDGE.concat(['rope', 'nets'])), ready = adult(START_KNOWLEDGE.concat(['rope'])), unready = adult(['foraging']);
  for (const q of [ready, unready]) { q.x = t.x + 1; q.y = t.y; }
  let tries = 0;
  while (!ready.know.includes('nets') && tries++ < 30) { t.cur = { a: 'teach', to: ready.id, what: 'nets' }; for (let i = 0; i < 20 && t.cur; i++) if (runAct(t, 5)) t.cur = null; }
  assert.ok(ready.know.includes('nets'));
  t.cur = { a: 'teach', to: unready.id, what: 'nets' };
  for (let i = 0; i < 20 && t.cur; i++) if (runAct(t, 5)) t.cur = null;
  assert.ok(!unready.know.includes('nets'), 'nets need fishing and cordage first');
});

test('what knowledge does: better harvests, warmth, granaries, mud brick, forests', () => {
  world();
  const a = adult(), b = adult(START_KNOWLEDGE.concat(['knapping', 'domestication', 'plough']));
  onlyThese(a, b);
  assert.equal(personFx(a, 'yield', 'farm'), 0);
  assert.ok(Math.abs(personFx(b, 'yield', 'farm') - .4) < 1e-9);
  assert.equal(cut('warm'), 1);
  a.know.push('clothing', 'pottery', 'granary', 'mudbrick', 'forestry'); refreshTech();
  assert.ok(cut('warm') < .6, 'hide clothing keeps the cold out');
  assert.ok(cut('spoil') < .7, 'granaries keep food');
  assert.ok(villageFx('forest') >= 1);
  const [x, y] = findClear(G.shrinePos.x - 8, G.shrinePos.y + 8, 1);
  const s = createSite('hut', [], x, y);
  assert.equal(s.need.wood, 5, 'mud brick huts need less wood');
});

test('old saves get the history of what is known', () => {
  world();
  const json = JSON.parse(serialize(G));
  json.version = 5; json.world.v = 5; delete json.world.tech; delete json.world.myths;
  json.world.discoveries = [{ k: 'drying', t: 100, by: 1, name: 'Eva' }];
  json.world.people[0].know.push('drying');
  const g = deserialize(json);
  assert.equal(g.v, SAVE_VERSION);
  assert.ok(g.tech.foraging.start);
  assert.equal(g.tech.drying.by, 'Eva');
  assert.deepEqual(g.myths, []);
});

test('rules alone for 60 years: the tree fills in, starting with the early eras', () => {
  seedRandom(3); createWorld();
  const end = G.T + 60 * YEAR;
  while (G.T < end && G.people.length) stepSim(10);
  const found = G.discoveries.map(d => d.k);
  assert.ok(found.length >= 8, `found ${found.length}`);
  assert.ok(found.filter(k => KNOWLEDGE[k].era <= 2).length > found.filter(k => KNOWLEDGE[k].era >= 3).length);
  assert.ok(!found.some(k => KNOWLEDGE[k].needs));
});
