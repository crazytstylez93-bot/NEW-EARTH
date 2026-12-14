// Phase 11 (sound): what the island sounds like follows the season, the hour and the weather; every miracle has a
// sound; and the sound module is harmless where there is no audio (Node, tests, a browser that refuses it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { MIRACLE_ORDER, cast } from '../../src/sim/miracles.js';
import { emit } from '../../src/sim/life.js';
import { mixFor, SFX, play, tickSound, snd, SOUND_DEFAULTS, soundState } from '../../src/audio/sound.js';

test('birds sing by day, most in spring and least in winter, and not at night or in a storm', () => {
  const b = s => mixFor({ season: s }).birds;
  assert.ok(b(0) > b(1) && b(1) > b(2) && b(2) > b(3) && b(3) > 0);
  assert.equal(mixFor({ season: 0, night: .9 }).birds, 0);
  assert.equal(mixFor({ season: 0, storm: true }).birds, 0);
});

test('crickets only on summer and autumn nights', () => {
  assert.equal(mixFor({ season: 1, night: .9 }).crickets, true);
  assert.equal(mixFor({ season: 2, night: .9 }).crickets, true);
  assert.equal(mixFor({ season: 3, night: .9 }).crickets, false);
  assert.equal(mixFor({ season: 1, night: 0 }).crickets, false);
});

test('weather: wind rises in winter, a hard winter and a storm; rain with storms and the rain miracle; fire crackles', () => {
  const calm = mixFor({ season: 1 }), winter = mixFor({ season: 3 }), hard = mixFor({ season: 3, hardWinter: true }), storm = mixFor({ season: 1, storm: true });
  assert.ok(winter.wind > calm.wind && hard.wind > winter.wind && storm.wind > hard.wind);
  assert.equal(calm.rain, 0); assert.ok(storm.rain > 0); assert.ok(mixFor({ raining: true }).rain > 0);
  assert.equal(calm.fire, 0); assert.ok(mixFor({ wildfire: true }).fire > 0);
  assert.ok(winter.river < calm.river, 'the river is quieter under ice');
  assert.ok(mixFor({ near: .3 }).river < mixFor({ near: 1 }).river, 'and quieter from far away');
});

test('each season has its own tune: four keys, minor in autumn and winter, slowest in winter', () => {
  const m = [0, 1, 2, 3].map(s => mixFor({ season: s }).music);
  assert.equal(new Set(m.map(x => x.root)).size, 4);
  assert.ok(m[0].scale.includes(4) && m[1].scale.includes(4), 'spring and summer major');
  assert.ok(m[2].scale.includes(3) && m[3].scale.includes(3), 'autumn and winter minor');
  assert.equal(Math.max(...m.map(x => x.beat)), m[3].beat);
});

test('every miracle has its own sound, and every life event too', () => {
  for (const id of MIRACLE_ORDER) assert.equal(typeof SFX.miracle[id], 'function', id);
  for (const k of ['birth', 'death', 'partners', 'discovery', 'built', 'deed', 'disaster', 'poke', 'prayer', 'click', 'tab', 'nope']) assert.equal(typeof SFX[k], 'function', k);
});

test('without audio nothing plays and nothing breaks, and miracles still work', () => {
  assert.deepEqual(Object.keys(SOUND_DEFAULTS).sort(), ['amb', 'music', 'on', 'sfx', 'vol']);
  assert.equal(snd.on, true);
  assert.equal(soundState().ready, false);
  assert.equal(play('birth'), false);
  seedRandom(5); createWorld(); G.T = 30 * YEAR; G.shrineBuilt = true; G.lord.grace = 300;
  assert.doesNotThrow(() => { tickSound(1000, 1); emit('birth', G.people[0]); emit('disaster', 'storm'); });
  assert.equal(cast('sign').ok, true);
});
