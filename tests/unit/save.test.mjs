// Saves: files from before the landing are refused; the current version round-trips; bad files fail with a clear message.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { seedRandom } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld, stepSim } from '../../src/sim/world.js';
import { serialize, deserialize, SAVE_VERSION, PRE_LANDING } from '../../src/persist/migrate.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';

const v2 = fs.readFileSync(new URL('../fixtures/v2-save.json', import.meta.url), 'utf8');

test('a save from before the landing (Phase 14) is refused, with a code the start screen knows', () => {
  const old = JSON.parse(v2);
  assert.equal(old.v, 2);
  assert.throws(() => deserialize(v2), e => e.code === PRE_LANDING && /before the landing/.test(e.message));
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
  assert.throws(() => deserialize(JSON.stringify({ v: 1, people: [], objs: [] })), e => e.code === PRE_LANDING);
  assert.throws(() => deserialize(JSON.stringify({ v: 99, people: [], objs: [] })), /newer/);
});
