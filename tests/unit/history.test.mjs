// Phase 7: following along. The yearly record for the graphs, the history book, kinds of news for filtering,
// and saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G, chron } from '../../src/state.js';
import { createWorld, restoreWorld, stepSim } from '../../src/sim/world.js';
import { catOf, sampleYear, CATS } from '../../src/sim/history.js';
import { deserialize, serialize, SAVE_VERSION } from '../../src/persist/migrate.js';

test('a record each year: people, births and deaths that year, knowledge, food, faith', () => {
  seedRandom(4); createWorld(4);
  assert.equal(G.hist.length, 1, 'the first page at the start');
  const end = G.T + 3 * YEAR + 2 * DAY;
  while (G.T < end) stepSim(10);
  assert.ok(G.hist.length >= 4, `one record a year (${G.hist.length})`);
  const h = G.hist.at(-1);
  for (const k of ['y', 'pop', 'births', 'deaths', 'known', 'era', 'food', 'faith', 'rel', 'regions']) assert.ok(k in h, k);
  assert.equal(G.hist.reduce((s, x) => s + x.births, 0), h.bT, 'births per year add up');
  assert.ok(G.hist.every((x, i) => !i || x.y === G.hist[i - 1].y + 1), 'consecutive years');
  sampleYear(); assert.equal(G.hist.at(-1).y, h.y, 'sampling twice in a year replaces the page');
});

test('the history book keeps firsts, faith and disasters for the whole game; ordinary deaths are left out', () => {
  seedRandom(4); createWorld(4);
  const n0 = G.annals.length;
  chron('Ana finished the first hut.', 'f1');
  chron('Bo died at 70 (old age).', 'd1');
  chron('A drought begins: the river runs low.', 'd1');
  chron('The Way of the Voice is founded.', 'pk');
  assert.equal(G.annals.length, n0 + 3);
  assert.ok(!G.annals.some(a => /Bo died/.test(a.text)));
  for (let i = 0; i < 600; i++) chron(`Something small ${i}.`, '');
  assert.ok(G.annals.some(a => /first hut/.test(a.text)), 'kept after the chronicle has moved on');
  assert.ok(!G.chron.some(c => /first hut/.test(c.text)));
});

test('kinds of news, for filtering pop-ups and the chronicle', () => {
  assert.equal(catOf('Ana gave birth to a girl, Mia.'), 'life');
  assert.equal(catOf('Bo died at 70 (old age).', 'd1'), 'life');
  assert.equal(catOf('The Voice spoke to Ana.'), 'faith');
  assert.equal(catOf('The council judged Kel for theft: a warning.'), 'society');
  assert.equal(catOf('Ana worked out how to make fire.'), 'knowledge');
  assert.equal(catOf('Ana and 3 more set out on a raft to see what lies beyond the sea.'), 'world');
  assert.equal(catOf('A drought begins: the river runs low.', 'd1'), 'disaster');
  assert.equal(catOf('Nothing much.'), 'other');
  assert.equal(Object.keys(CATS).length, 6);
});

test('saves: history survives a save; a version 10 save gains it and keeps all news on', () => {
  seedRandom(4); createWorld(4);
  chron('Ana finished the first hut.', 'f1');
  restoreWorld(deserialize(serialize(G)));
  assert.ok(G.hist.length >= 1 && G.annals.some(a => /first hut/.test(a.text)));
  const old = JSON.parse(serialize(G)); old.version = 10; old.world.v = 10; delete old.world.hist; delete old.world.annals; delete old.world.set.mute;
  const m = deserialize(JSON.stringify(old));
  assert.equal(m.v, SAVE_VERSION); assert.deepEqual(m.set.mute, []);
  restoreWorld(m);
  assert.ok(G.hist.length === 1 && G.annals.some(a => /first hut/.test(a.text)), 'the book is started from the chronicle');
});
