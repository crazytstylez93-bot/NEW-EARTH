// Saves: v2 files from the old game migrate; v3 round-trips; bad files fail with a clear message.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { seedRandom } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld, stepSim } from '../../src/sim/world.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';

const v2 = fs.readFileSync(new URL('../fixtures/v2-save.json', import.meta.url), 'utf8');

test('a v2 save from the old game migrates and keeps running', () => {
  const old = JSON.parse(v2);
  assert.equal(old.v, 2);
  const g = deserialize(v2);
  assert.equal(g.v, SAVE_VERSION);
  assert.equal(g.people.length, old.people.length);
  for (const p of g.people) {
    assert.deepEqual(p.know, START_KNOWLEDGE);
    for (const a of [p.cur, ...p.plan]) if (a) assert.notEqual(a.a, 'craft_spear');
  }
  // v3 → v4: every hut that has people living in it gets owners who live there.
  for (const h of g.objs.filter(o => o.type === 'hut')) {
    assert.ok(Array.isArray(h.owners));
    const living = g.people.filter(p => p.home === h.id).map(p => p.id);
    if (living.length) assert.ok(h.owners.length && h.owners.every(id => living.includes(id)));
  }
  restoreWorld(g);
  seedRandom(5);
  const T0 = G.T, end = G.T + YEAR;
  while (G.T < end) stepSim(10);
  assert.ok(G.T > T0 && G.people.length > 0);
});

test('craft_spear in a v2 plan becomes craft spear', () => {
  const old = JSON.parse(v2);
  old.people[0].plan = [{ a: 'craft_spear' }];
  old.people[0].cur = { a: 'craft_spear', s: 1, t: 12 };
  const g = deserialize(JSON.stringify(old));
  assert.deepEqual(g.people[0].plan, [{ a: 'craft', what: 'spear' }]);
  assert.deepEqual(g.people[0].cur, { a: 'craft', what: 'spear', s: 1, t: 12 });
});

test('a current save round-trips without runtime-only fields', () => {
  seedRandom(9); createWorld();
  G.people[0].aiBusy = true;
  const json = serialize(G);
  const env = JSON.parse(json);
  assert.equal(env.app, 'eden'); assert.equal(env.version, SAVE_VERSION);
  assert.ok(!('pmap' in env.world)); assert.ok(!('aiBusy' in env.world.people[0]));
  const g = deserialize(json);
  assert.equal(g.people.length, G.people.length);
  assert.equal(g.T, G.T);
});

test('unreadable saves fail clearly', () => {
  assert.throws(() => deserialize('{"hello":1}'), /not an Eden save/);
  assert.throws(() => deserialize(JSON.stringify({ v: 1, people: [], objs: [] })), /too old/);
  assert.throws(() => deserialize(JSON.stringify({ v: 99, people: [], objs: [] })), /newer/);
});
