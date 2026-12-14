// Phase 10 (the Lord's hand): grace from the faithful, miracles with a price and a wait, and the Book of Deeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld } from '../../src/sim/world.js';
import { addObj, findClear, byType } from '../../src/world/objects.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { MIRACLES, MIRACLE_ORDER, cast, whyNot, dailyGrace, graceCap, awe, readiness } from '../../src/sim/miracles.js';
import { DEEDS, checkDeeds, deedCount } from '../../src/sim/deeds.js';
import { treeCap } from '../../src/sim/ecology.js';
import { on } from '../../src/sim/life.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';

function world(seed = 4) { seedRandom(seed); createWorld(); G.T = 30 * YEAR + 12 * DAY + 600; G.shrineBuilt = true; return G; }
function adult(extra = {}) { return mkPerson(Object.assign({ name: 'A' + G.people.length, sex: 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: START_KNOWLEDGE.slice() }, extra)); }
function shed(inv) { const [x, y] = findClear(G.shrinePos.x + 5, G.shrinePos.y + 5, 1); return addObj('storage', x, y, { inv }); }
const rich = () => { G.lord.grace = 300; };

test('no grace before the shrine; afterwards the faithful give it, more for deeper faith, up to a cap', () => {
  world(); G.shrineBuilt = false;
  assert.equal(dailyGrace(), 0);
  G.shrineBuilt = true;
  for (const p of G.people) p.faith = .2;
  const low = dailyGrace();
  for (const p of G.people) p.faith = 1;
  const high = dailyGrace();
  assert.ok(low > 0 && high > low, `faith gives more grace (${low.toFixed(2)} → ${high.toFixed(2)})`);
  for (let i = 0; i < 500; i++) dailyGrace();
  assert.equal(G.lord.grace, graceCap());
});

test('a power needs the shrine, enough grace, and its wait to be over; using it costs grace', () => {
  world(); G.shrineBuilt = false;
  assert.match(whyNot('sign'), /shrine/);
  G.shrineBuilt = true; checkDeeds(); G.lord.grace = 5;
  assert.match(whyNot('sign'), /Needs 15 grace/);
  G.lord.grace = 100;
  const r = cast('sign');
  assert.ok(r.ok, r.text);
  assert.equal(G.lord.grace, 100 - MIRACLES.sign.cost + 5, 'the cost, and back the 5 of the first-miracle deed');
  assert.match(whyNot('sign'), /Ready again in 6 days/);
  assert.ok(readiness('sign') < .01);
  G.T += 6 * DAY;
  assert.equal(whyNot('sign'), '');
  assert.equal(G.chron.at(-1).kind, 'pk', 'the chronicle remembers it');
  for (const id of MIRACLE_ORDER) assert.ok(MIRACLES[id].icon && MIRACLES[id].desc && MIRACLES[id].cost > 0);
});

test('rain ends a drought, and the Book of Deeds notes it', () => {
  world(); rich();
  (G.events || (G.events = [])).push({ kind: 'drought', start: G.T - DAY, until: G.T + 9 * DAY });
  const got = []; on('deed', d => got.push(d.id));
  assert.ok(cast('rain').ok);
  assert.ok(!G.events.some(e => e.kind === 'drought' && e.until > G.T), 'the drought is over');
  assert.ok(G.deeds.rainmaker && G.deeds.miracle, 'Make It Rain and Abracadabra');
  assert.ok(got.includes('rainmaker'));
});

test('healing cures the sick, but not someone who is well', () => {
  world(); rich();
  const p = adult(); p.ill = { kind: 'fever', until: G.T + 5 * DAY }; p.sickUntil = p.ill.until; p.health = 30;
  const q = adult(); q.health = 100;
  assert.match(whyNot('heal', q), /already well/);
  assert.match(whyNot('heal', null), /Choose/);
  const f0 = p.faith;
  assert.ok(cast('heal', p).ok);
  assert.equal(p.ill, null); assert.equal(p.health, 100); assert.ok(p.faith > f0, 'the healed believe more');
});

test('lightning near the shadow drives it away for a season; on a tree it gives wood', () => {
  world(); rich();
  Object.assign(G.devil, { on: true, state: 'roam', vis: .8, x: 30, y: 30 });
  assert.ok(cast('bolt', { x: 31, y: 30 }).ok);
  assert.equal(G.devil.state, 'away'); assert.ok(G.devil.nextT >= G.T + 9 * DAY - 1);
  assert.ok(G.deeds.begone);
  const s = shed({ wood: 0 }), t = byType.tree.find(o => o.wood > 0);
  G.T += 2 * DAY;
  assert.ok(cast('bolt', { x: t.x, y: t.y }).ok);
  assert.equal(t.wood, 0); assert.equal(s.inv.wood, 6);
});

test('the forest grows back at once, within what the island can hold', () => {
  world(); rich();
  for (const t of byType.tree) { t.wood = 0; t.regrow = G.T + YEAR; t.cuts = 9; }
  const n0 = byType.tree.length;
  assert.ok(cast('forest').ok);
  assert.ok(byType.tree.every(t => t.wood > 0 && !t.cuts));
  assert.ok(byType.tree.length >= n0 && byType.tree.length <= Math.max(n0, treeCap()));
  G.T += 20 * DAY; rich();
});

test('bread from heaven fills the store; calm ends a harsh winter and lights the fires', () => {
  world(); rich();
  const s = shed({});
  assert.ok(cast('manna').ok);
  assert.equal(s.inv.dried, Math.max(10, 2 * G.people.length));
  const [x, y] = findClear(G.shrinePos.x - 4, G.shrinePos.y + 4, 1); const f = addObj('fire', x, y, { fuel: 0 });
  (G.events || (G.events = [])).push({ kind: 'harsh_winter', start: G.T, until: G.T + 9 * DAY });
  assert.ok(cast('calm').ok);
  assert.ok(f.fuel >= 12); assert.ok(!G.events.some(e => e.kind === 'harsh_winter' && e.until > G.T));
});

test('wonders lose their power when they come too often', () => {
  world(); rich();
  const a0 = awe(); cast('sign'); const a1 = awe();
  G.T += 6 * DAY; rich(); cast('sign'); const a2 = awe();
  assert.ok(a0 === 1 && a1 < a0 && a2 < a1, `${a0} > ${a1} > ${a2}`);
});

test('deeds are earned once, give grace, and an old world marks its past deeds quietly', () => {
  world();
  G.lord.grace = 0;
  const first = checkDeeds();
  assert.ok(first.some(d => d.id === 'shrine'));
  assert.ok(G.lord.grace >= 10, 'a deed gives grace');
  assert.equal(checkDeeds().length, 0, 'nothing twice');
  assert.equal(new Set(DEEDS.map(d => d.id)).size, DEEDS.length, 'ids are unique');
  // A save from before Phase 10 (v11): no lord, no deeds.
  const g = JSON.parse(serialize(G)); g.world.v = 11; g.version = 11; delete g.world.lord; delete g.world.deeds; delete g.world.deedsSeen;
  const w = deserialize(g);
  assert.equal(w.v, SAVE_VERSION); assert.ok(w.lord && w.deeds);
  const got = []; on('deed', d => got.push(d));
  restoreWorld(w);
  assert.ok(deedCount() > 0, 'past deeds are marked'); assert.equal(got.length, 0, 'without banners');
});
