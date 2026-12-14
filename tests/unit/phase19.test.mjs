// Phase 19, beyond the landing zone: the Asterion's lost drop pods, the ruins of Eden's first people, the rover and
// the beacon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { YEAR, DAY } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE, KNOWLEDGE } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { byType, addObj } from '../../src/world/objects.js';
import { pods, ruins, found, discover, hourlyFrontier, dailyFrontier, studied, FR, genFrontier } from '../../src/sim/frontier.js';
import { planGrowth } from '../../src/sim/growth.js';
import { completeSite } from '../../src/sim/sites.js';
import { moveAlong } from '../../src/world/path.js';
import { cast } from '../../src/sim/miracles.js';
import { ACTIONS } from '../../src/sim/actions.js';
import { describe } from '../../src/ai/plan.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { restoreWorld } from '../../src/sim/world.js';
import { checkDeeds } from '../../src/sim/deeds.js';
import { SFX } from '../../src/audio/sound.js';

let nm = 0;
function world(seed = 19) { seedRandom(seed); createWorld(seed); return G; }
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'T' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice(), health: 100 }, extra));
const add = p => { refreshTech(); return p; };   // mkPerson already puts them in the colony

test('three drop pods and two ruins lie far out on the land, hidden until found', () => {
  world();
  assert.equal(pods().length, 3);
  assert.equal(ruins().length, 2);
  assert.deepEqual(pods().map(o => o.cargo).sort(), ['recorder', 'sleeper', 'supplies']);
  for (const o of pods().concat(ruins())) {
    assert.equal(o.found, false);
    assert.ok(Math.hypot(o.x - G.shrinePos.x, o.y - G.shrinePos.y) >= 38, 'far from the wreck');
  }
});

test('someone walking near a pod finds it; the sleeper inside is alive; the recorder shows the ruins', () => {
  world();
  const pop = G.people.length;
  const sl = pods().find(o => o.cargo === 'sleeper'), rec = pods().find(o => o.cargo === 'recorder');
  const p = add(adult()); p.x = sl.x + 3.5; p.y = sl.y + .5;
  while (Math.floor(G.T / 60) % 3) G.T += 60;
  hourlyFrontier();
  assert.ok(found(sl));
  assert.equal(G.people.length, pop + 2);
  const woke = G.people[G.people.length - 1];
  assert.ok(woke.crew && woke.earth === 1 && woke.lore);
  assert.ok(G.chron.some(c => /sleeper still lived/.test(c.text)));
  discover(rec, p);
  assert.ok(ruins().every(found));
  assert.ok(G.chron.some(c => /flight recorder/.test(c.text)));
  checkDeeds();
  assert.ok(G.deeds.droppod && G.deeds.podsleeper && G.deeds.ruin);
});

test('a found pod is salvaged like the wreck; a hidden one is not', () => {
  world();
  const o = pods()[0];
  const p = add(adult({ x: o.x + 1.5, y: o.y + .5 }));
  assert.equal(o.found, false);
  const ok = byType.wreck.filter(w => w.metal > 0 && w.found !== false);
  assert.ok(!ok.includes(o));
  discover(o, p);
  assert.ok(byType.wreck.filter(w => w.metal > 0 && w.found !== false).includes(o));
});

test('ORA\'s survey drone finds every pod and ruin', () => {
  world();
  G.lord.grace = 200;
  const r = cast('drone');
  assert.ok(r.ok, r.text);
  assert.ok(pods().every(found) && ruins().every(found));
});

test('studying the ruins brings an idea of the next step and a little of the Hum', () => {
  world();
  const r = ruins()[0]; discover(r, null, 'Someone');
  const p = add(adult({ traits: { kind: .5, brave: .5, curious: .9, social: .5, temper: .3 } }));
  studied(p, r);
  assert.equal(r.studied, 1);
  assert.ok(p.hum >= .1);
  assert.ok(Object.keys(p.hints || {}).length + p.know.length > START_KNOWLEDGE.length);
  assert.ok(ACTIONS.study);
  assert.match(describe(p).farLand, /ruins/);
  checkDeeds(); assert.ok(G.deeds.studied);
});

test('engines bring a rover shed; far from the wreck people move faster', () => {
  world();
  const e = add(adult({ know: Object.keys(KNOWLEDGE).filter(k => KNOWLEDGE[k].era <= 6) }));
  addObj('storage', G.shrinePos.x - 6, G.shrinePos.y + 10, { inv: { metal: 200, parts: 40, stone: 100, wood: 100 } });
  planGrowth({});
  const site = byType.site.find(s => s.kind === 'rover');
  assert.ok(site, 'rover site'); assert.ok(byType.site.find(s => s.kind === 'beacon'), 'beacon site');
  const far = adult({ x: G.shrinePos.x + 40.5, y: G.shrinePos.y + .5 }); far.path = [[Math.floor(far.x) + 5, Math.floor(far.y)]];
  const x0 = far.x; moveAlong(far, 10); const slow = far.x - x0;
  completeSite(site, e);
  assert.ok(G.chron.some(c => /first rover/.test(c.text)));
  far.x = x0; far.path = [[Math.floor(x0) + 5, Math.floor(far.y)]]; moveAlong(far, 10);
  assert.ok(far.x - x0 > slow * 1.4);
});

test('the beacon finds the lost pods at once; years later the sky answers with a supply pod', () => {
  world();
  const e = add(adult({ know: Object.keys(KNOWLEDGE) }));
  addObj('storage', G.shrinePos.x - 6, G.shrinePos.y + 10, { inv: { metal: 200, parts: 40, stone: 100, wood: 100 } });
  planGrowth({});
  completeSite(byType.site.find(s => s.kind === 'beacon'), e);
  assert.ok(pods().every(found) && ruins().every(found));
  const n = pods().length;
  G.T = FR().answerAt + 1;
  dailyFrontier();
  assert.ok(FR().answered);
  assert.equal(pods().length, n + 1);
  assert.ok(G.chron.some(c => /answers the beacon/.test(c.text)));
  checkDeeds(); assert.ok(G.deeds.beacon && G.deeds.answer);
  for (const k of ['found', 'signal']) assert.equal(typeof SFX[k], 'function');
});

test('an old save (version 19) gains the pods and ruins when restored', () => {
  world();
  const old = JSON.parse(serialize(G));
  old.version = 19; old.world.v = 19; delete old.world.frontier;
  old.world.objs = old.world.objs.filter(o => o.type !== 'ruin' && !(o.type === 'wreck' && o.part === 'droppod'));
  const g = deserialize(JSON.stringify(old));
  assert.equal(g.v, SAVE_VERSION);
  restoreWorld(g);
  assert.equal(pods().length, 3);
  assert.equal(ruins().length, 2);
});
