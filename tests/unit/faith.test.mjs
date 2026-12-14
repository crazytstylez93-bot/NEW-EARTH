// Phase 4: faith as a system. The Lord's words become teachings, a religion forms, teachings drift until written,
// sects split, commandments bind the faithful, prayers ask particular things, signs, practice, holy places,
// the shadow's temptations, and saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { runAct } from '../../src/sim/actions.js';
import { refreshTech } from '../../src/sim/tech.js';
import { emit } from '../../src/sim/life.js';
import { addObj, byType } from '../../src/world/objects.js';
import { initSociety, openCase } from '../../src/sim/society.js';
import { TENETS } from '../../src/data/faith.js';
import { BUILDINGS } from '../../src/data/registry.js';
import {
  initFaith, hearLord, matchTenets, verdictFromWords, projectFromWords, liveReligions, religionOf, followers, foundReligion,
  addTenet, driftTenet, sermon, schisms, falseProphets, commandments, heldBy, answerTyped, typedPrayer, tempted, mainReligion,
} from '../../src/sim/faith.js';
import { faithPlan, holyBuildings } from '../../src/sim/actions-faith.js';
import { tempt } from '../../src/sim/devil.js';
import { faithFromWords } from '../../src/ai/faith-judge.js';
import { deserialize, serialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { SKIN } from '../../src/sim/people.js';

function world(seed = 21) {
  seedRandom(seed); createWorld(); G.T = 30 * YEAR + 3 * DAY + 10 * 60; G.contacted = true; G.contactT = G.T;
  const sh = byType.shrine[0]; sh.built = true; sh.prog = 1; G.shrineBuilt = true;
  return G;
}
let nm = 0;
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'F' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: START_KNOWLEDGE.slice(), gen: 1, faith: .7 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const crowd = (n, extra) => Array.from({ length: n }, () => adult(extra));

test('the Lord\'s words become teachings, and a faith forms once enough people have heard them', () => {
  world();
  const ps = crowd(6); onlyThese(...ps);
  assert.deepEqual(matchTenets('Do not eat the pink fruit.').map(t => t.k), ['pink']);
  assert.ok(matchTenets('Share your food with the hungry and be kind').some(t => t.k === 'share'));
  assert.deepEqual(matchTenets('The weather is nice.'), []);
  hearLord(ps[0], matchTenets('Share your food with the hungry.'), 'Share your food with the hungry.', '', 'other');
  assert.equal(liveReligions().length, 0, 'one hearer is not yet a faith');
  assert.equal(G.faith.pending.length, 1);
  hearLord(ps[1], matchTenets('Do not eat the pink fruit.'), 'Do not eat the pink fruit.', '', 'other');
  hearLord(ps[2], [], 'Hello.', '', 'other');
  const r = mainReligion();
  assert.ok(r, 'three hearers found a faith');
  assert.deepEqual(r.tenets.map(t => t.k).sort(), ['pink', 'share']);
  assert.ok(followers(r.id).length >= 5, 'the faithful join');
  // Hearing the Lord again and again makes a prophet.
  for (let i = 0; i < 3; i++) hearLord(ps[3], [], 'Listen.', '', 'other');
  assert.ok(ps[3].prophet);
  assert.equal(G.faith.words.length, 6);
});

test('teachings drift as they are retold, until they are written down; sects split over a reading', () => {
  world();
  const ps = crowd(24); onlyThese(...ps);
  const r = foundReligion(ps[0], []);
  addTenet(r, 'kind', TENETS.kind.readings[0][0], ps[0], .5);
  const t = r.tenets[0];
  assert.ok(driftTenet(r, t));
  assert.notEqual(t.text, t.base); assert.equal(t.drift, 1);
  r.text = G.T;   // a holy text
  const before = t.text;
  for (let i = 0; i < 200; i++) sermon(ps[0], ps.slice(1, 3));
  assert.equal(t.text, before, 'a written teaching does not change in the telling');
  for (const p of ps) p.religion = r.id;
  ps[5].traits.temper = .9; ps[5].faith = .95;
  schisms(); assert.equal(liveReligions().length, 1, 'a young faith does not split');
  r.founded -= 10 * YEAR;
  for (let i = 0; i < 20000 && liveReligions().length < 2; i++) schisms();
  const s = liveReligions().find(x => x.parent === r.id);
  assert.ok(s, 'a sect splits off');
  assert.ok(s.tenets.some(x => x.text !== (r.tenets.find(y => y.k === x.k) || {}).text), 'over a different reading');
  assert.ok(followers(r.id).length >= followers(s.id).length, 'the old faith keeps at least half');
  for (let i = 0; i < 5000; i++) schisms();
  assert.equal(liveReligions().length, 2, 'and does not split again for a generation');
});

test('false prophets need a faith to twist, a village to split, and the shadow\'s whispers', () => {
  world();
  const ps = crowd(4); onlyThese(...ps);
  foundReligion(ps[0], []);
  ps[1].whispered = 5; ps[1].traits.kind = .1;
  for (let i = 0; i < 3000; i++) falseProphets();
  assert.ok(!liveReligions().some(r => r.false), 'not in a band of four');
  const more = crowd(20); onlyThese(...ps, ...more);
  for (const p of G.people) p.religion = liveReligions()[0].id;
  for (let i = 0; i < 3000 && !liveReligions().some(r => r.false); i++) falseProphets();
  const f = liveReligions().find(r => r.false);
  assert.ok(f, 'a false prophet rises'); assert.equal(f.founder, ps[1].id);
  assert.ok(f.tenets.some(t => t.false));
});

test('commandments: a teaching held by the faithful becomes a law of the village that binds believers more', () => {
  world(); initSociety();
  const ps = crowd(10); onlyThese(...ps);
  const r = foundReligion(ps[0], []); addTenet(r, 'steal', TENETS.steal.readings[0][0], ps[0], .5);
  for (const p of ps.slice(0, 8)) p.religion = r.id;
  commandments();
  const n = G.society.norms.steal;
  assert.ok(n && n.src === 'voice', 'a commandment from the Voice');
  ps[9].religion = 0; ps[9].faith = .1;
  assert.ok(heldBy(ps[1], 'steal') > heldBy(ps[9], 'steal'), 'believers keep it more than others');
});

test('prayers ask particular things, and the Lord\'s answer settles a dispute, a choice, a grief', () => {
  world(); initSociety();
  const ps = crowd(6); onlyThese(...ps);
  G.society.elders = ps.slice(0, 3).map(p => p.id);
  for (const p of ps) p.faith = .8;
  const c = openCase('theft', ps[4], ps[5], { item: 'fruit', n: 2, proven: true });
  let q = null; for (let i = 0; i < 200 && !(q && q.kind === 'dispute'); i++) q = typedPrayer(ps[5]);
  assert.equal(q.kind, 'dispute'); assert.match(q.text, /took fruit/);
  assert.equal(verdictFromWords('Forgive them.'), 'none');
  assert.equal(verdictFromWords('Let them give back what they took.'), 'restitution');
  assert.equal(answerTyped(ps[5], q, 'Forgive them, and let them go free.', '', null), 'judged');
  assert.equal(c.open, false); assert.equal(c.verdict, 'none');
  // A decision for the village.
  assert.equal(projectFromWords('Store food for the winter.', ['winter', 'faith']), 'winter');
  const out = answerTyped(ps[0], { kind: 'decision', ref: ['food', 'winter'] }, 'Prepare for winter.', '', { project: 'winter' });
  assert.ok(out === 'decided' || out === 'kept'); assert.equal(G.society.project.k, 'winter');
  // Grief.
  const m0 = ps[1].mood = 30;
  assert.equal(answerTyped(ps[1], { kind: 'grief', ref: 999 }, 'They rest with me.', '', null), 'comforted');
  assert.ok(ps[1].mood > m0);
});

test('the faith judge works without the AI, by the words', async () => {
  world();
  const ps = crowd(4); onlyThese(...ps);
  G.set.ai = false;
  const { tenets } = await faithFromWords(ps[0], 'Do not eat the pink fruit, ever.', '', null);
  assert.deepEqual(tenets.map(t => t.k), ['pink']);
  assert.equal(G.faith.words.at(-1).pid, ps[0].id);
});

test('signs: a disaster is a punishment to the devout and a doubt to the faithless', () => {
  world();
  const ps = crowd(6); onlyThese(...ps);
  const r = foundReligion(ps[0], []);
  for (const p of ps) { p.religion = r.id; p.faith = .8; }
  emit('disaster', 'flood', { x: 40, y: 40 });
  assert.equal(G.faith.signs.at(-1).how, 'punishment');
  for (const p of ps) { p.religion = 0; p.faith = .1; }
  emit('disaster', 'drought', { x: 40, y: 40 });
  assert.equal(G.faith.signs.at(-1).how, 'doubt');
});

test('practice: worship, offerings at the shrine, the rest day; the pink fruit is sacrilege where it is forbidden', () => {
  world(); initSociety();
  const p = adult({ faith: 1 }), w = adult(); onlyThese(p, w);
  const r = foundReligion(p, []); addTenet(r, 'offer', TENETS.offer.readings[0][0], p, .5); addTenet(r, 'pray', TENETS.pray.readings[0][0], p, .5);
  w.religion = r.id; commandments();
  assert.ok(heldBy(p, 'offer') > .3);
  p.inv = { fruit: 5, berries: 5 };
  p.cur = { a: 'offer' }; let done = false;
  for (let i = 0; i < 300 && !done; i++) { G.T += 2; done = runAct(p, 2); }
  assert.ok(done); assert.ok(G.faith.offerings >= 2);
  // Morning worship.
  G.T = Math.floor(G.T / DAY) * DAY + 6 * 60; p.lastWorship = -1;
  let plan = null; for (let i = 0; i < 50 && !(plan && plan[0].a === 'worship'); i++) plan = faithPlan(p);
  assert.equal(plan[0].a, 'worship');
  // The pink fruit, eaten before a witness, where the village forbids it.
  G.society.norms.pink = { w: .8, t: G.T, src: 'voice' };
  w.x = p.x + 1; w.y = p.y;
  const before = G.society.cases.length;
  p.cur = { a: 'gather', what: 'pink_fruit', n: 1 };
  const tree = addObj('pinktree', Math.floor(p.x) + 1, Math.floor(p.y), { fruit: 3, bornT: 0 });
  for (let i = 0; i < 300; i++) { G.T += 2; if (runAct(p, 2)) break; }
  if (p.inv.pink_fruit || tree.fruit < 3) assert.ok(G.society.cases.length > before && G.society.cases.at(-1).kind === 'sacrilege');
});

test('holy places: altars, standing stones and a temple are raised when the village can', () => {
  world();
  assert.ok(BUILDINGS.altar && BUILDINGS.stones && BUILDINGS.temple);
  const ps = crowd(30); onlyThese(...ps);
  foundReligion(ps[0], []);
  for (const p of ps) p.know.push('megaliths');
  refreshTech();
  holyBuildings();
  assert.ok((byType.site || []).some(s => s.kind === 'stones'), 'a site for standing stones');
});

test('the shadow tempts: those who give in steal, idle, rage or doubt for a few days', () => {
  world();
  const p = adult({ faith: 0 }); onlyThese(p);
  let took = false; for (let i = 0; i < 50 && !took; i++) took = tempt(p, 'greed');
  assert.ok(took && tempted(p, 'greed'));
  assert.ok(p.whispered >= 1);
  p.tempted = null; const f0 = p.faith = .5;
  for (let i = 0; i < 50 && !tempted(p, 'doubt'); i++) tempt(p, 'doubt');
  assert.ok(p.faith < f0, 'doubt weakens faith');
  G.T += 5 * DAY; assert.ok(!tempted(p, 'doubt'), 'it passes');
});

test('skin tones are light; a version 7 save moves to the new tones and gains faith', () => {
  assert.ok(SKIN.every(c => parseInt(c.slice(1, 3), 16) > 0xe0), 'all tones light');
  world();
  for (let i = 0; i < 200; i++) stepSim(10);
  const g = deserialize(serialize(G));
  assert.equal(g.v, SAVE_VERSION); assert.ok(g.faith);
  const old = JSON.parse(serialize(G)); old.version = 7; old.world.v = 7; delete old.world.faith;
  old.world.people[0].skin = '#7a4a2a'; delete old.world.people[0].religion;
  const m = deserialize(JSON.stringify(old));
  assert.equal(m.v, SAVE_VERSION); assert.equal(m.people[0].skin, '#ecbf9a'); assert.equal(m.people[0].religion, 0);
});
