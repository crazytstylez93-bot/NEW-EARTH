// Building sites: nothing is built on a field, and old saves with buried fields are cleaned up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom, W } from '../../src/core/util.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld } from '../../src/sim/world.js';
import { addObj, byType, findSite, findClear } from '../../src/world/objects.js';
import { walk } from '../../src/world/terrain.js';

test('a new building never lands on a field', () => {
  seedRandom(3); createWorld();
  const cx = G.shrinePos.x, cy = G.shrinePos.y + 8;
  // Cover the area around (cx, cy) with fields, leaving the shrine clear.
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) if (walk(x, y)) addObj('field', x, y, { state: 'empty' });
  const fields = new Set(byType.field.map(f => f.y * W + f.x));
  for (const kind of ['hut', 'fire', 'storage', 'field']) for (let i = 0; i < 20; i++) {
    const sp = findSite(kind, cx, cy);
    assert.ok(sp, kind + ' found no place');
    assert.ok(!fields.has(sp[1] * W + sp[0]), `${kind} placed on a field at ${sp}`);
  }
});

test('loading a save removes fields under buildings and doubled fields', () => {
  seedRandom(3); createWorld();
  const [x, y] = findClear(G.shrinePos.x, G.shrinePos.y + 8, 1);
  addObj('field', x, y, { state: 'ripe' });
  addObj('field', x, y, { state: 'ripe' });               // two on one tile
  addObj('field', x + 1, y, { state: 'ripe' });
  addObj('hut', x + 1, y, { owners: [] });                 // a hut on top of a field
  restoreWorld(JSON.parse(JSON.stringify(G)));
  const left = byType.field.filter(f => Math.abs(f.x - x) <= 1 && f.y === y);
  assert.equal(left.length, 1);
  assert.deepEqual([left[0].x, left[0].y], [x, y]);
});
