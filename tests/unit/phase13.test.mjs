// Phase 13 (the village grows visibly): homes rebuilt better as the village learns, wells, walls, the square, and
// a picture of the village every ten years.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { HOME_LEVELS } from '../../src/data/registry.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj, delObj, byType, findClear, keepsWaysOpen, boxedIn } from '../../src/world/objects.js';
import { completeSite, pickSite, canSupply, createSite } from '../../src/sim/sites.js';
import { waterTiles, ACTIONS } from '../../src/sim/actions.js';
import { shore } from '../../src/world/terrain.js';
import { planGrowth, bestHomeFor, bestHomeLevel, homeLvl, homeLevel, rehouse, walled, wallRadius, squareRadius, snapshot, decodeSnap, dailyGrowth } from '../../src/sim/growth.js';
import { checkDeeds } from '../../src/sim/deeds.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';

function world(seed = 6) { seedRandom(seed); createWorld(seed); G.T = 60 * YEAR + 3 * DAY + 600; G.shrineBuilt = true; for (const s of (byType.site || []).slice()) delObj(s); return G; }
let nm = 0;
const adult = (know = [], extra = {}) => mkPerson(Object.assign({ name: 'G' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.concat(['pottery', ...know]), health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const hutFor = (ps, lvl = 0) => { const [x, y] = findClear(G.shrinePos.x - 6, G.shrinePos.y + 6, 1); const h = addObj('hut', x, y, { owners: ps.map(p => p.id) }); if (lvl) h.lvl = lvl; for (const p of ps) p.home = h.id; return h; };
const sitesOf = k => (byType.site || []).filter(s => s.kind === k);

test('homes: with mud brick the oldest hut is rebuilt as a cottage beside it, and the family moves in', () => {
  world();
  const a = adult(), b = adult(), kid = adult([], { born: G.T - 4 * YEAR });
  onlyThese(a, b, kid);
  const old = hutFor([a, b]); kid.home = old.id;
  assert.equal(bestHomeLevel(), 0);
  planGrowth({}); assert.equal(sitesOf('hut').length, 0, 'nothing to rebuild without mud brick');
  a.know.push('mudbrick'); refreshTech();
  assert.equal(bestHomeLevel(), 1);
  planGrowth({});
  const s = sitesOf('hut')[0];
  assert.ok(s && s.replaces === old.id && s.extra.lvl === 1, 'a site for a cottage that replaces the hut');
  assert.deepEqual(s.need, HOME_LEVELS[1].cost);
  planGrowth({}); assert.equal(sitesOf('hut').length, 1, 'one at a time in a small village');
  completeSite(s, a);
  const home = byType.hut.find(h => h.lvl === 1);
  assert.ok(home && !byType.hut.includes(old), 'the cottage stands and the old hut is gone');
  assert.ok([a, b, kid].every(p => p.home === home.id), 'the whole family moved');
  assert.deepEqual(home.owners, [a.id, b.id]);
  assert.equal(homeLvl(a), 1); assert.ok(homeLevel(a).sleep > 1 && homeLevel(a).ill < 1, 'a better home: better rest, less illness');
  assert.ok(G.chron.some(c => /first cottage/.test(c.text)));
  checkDeeds(true); assert.ok(G.deeds.cottage != null);
});

test('no rebuild nobody can finish: without pottery there is no clay, and nobody walks to a site they cannot supply', () => {
  world();
  const a = adult(['mudbrick']); a.know = a.know.filter(k => k !== 'pottery'); onlyThese(a);
  hutFor([a]);
  planGrowth({}); assert.equal(sitesOf('hut').length, 0, 'no cottage without anyone who can dig clay');
  // A site that already waits for clay (say the potter died): those without pottery leave it alone.
  a.know.push('pottery'); refreshTech(); planGrowth({});
  const s = sitesOf('hut')[0]; assert.ok(s);
  const b = adult(['mudbrick']); b.know = b.know.filter(k => k !== 'pottery');
  assert.equal(canSupply(b, s), false); assert.equal(pickSite(b), null);
  assert.equal(canSupply(a, s), true);
});

test('homes: with the kiln cottages become tiled houses; still at most 8 people', () => {
  world(); const a = adult(['mudbrick', 'kiln']); onlyThese(a);
  const h = hutFor([a], 1);
  assert.equal(bestHomeLevel(), 2);
  planGrowth({});
  const s = sitesOf('hut')[0]; assert.equal(s.extra.lvl, 2);
  completeSite(s, a); assert.equal(homeLvl(a), 2); assert.ok(!byType.hut.includes(h));
  assert.ok(byType.hut.every(o => o.type === 'hut'), 'still huts underneath: the housing rules (1–8 people) apply');
  // A new couple's first home is built as a tiled house straight away.
  const b = adult(['mudbrick', 'kiln']); onlyThese(a, b); b.home = 0;
  const ns = bestHomeFor(createSite('hut', [b.id], G.shrinePos.x + 6, G.shrinePos.y + 6));
  assert.equal(ns.extra.lvl, 2); assert.deepEqual(ns.need, HOME_LEVELS[2].cost);
  completeSite(ns, b); assert.equal(homeLvl(b), 2);
  assert.ok(G.chron.some(c => /A new home stands: a house of fired brick/.test(c.text)));
});

test('a well among the houses: people drink there instead of walking to the river', () => {
  world();
  const ps = Array.from({ length: 20 }, () => adult(['mudbrick'])); onlyThese(...ps);
  for (let i = 0; i < 4; i++) hutFor(ps.slice(i * 5, i * 5 + 5));
  assert.equal(waterTiles(), shore, 'without a well: the river bank');
  planGrowth({});
  const s = sitesOf('well')[0]; assert.ok(s, 'a well is planned');
  completeSite(s, ps[0]);
  const w = byType.well[0];
  const tiles = waterTiles(); assert.ok(tiles.length > shore.length && tiles.some(([x, y]) => Math.abs(x - w.x) + Math.abs(y - w.y) === 1));
  assert.equal(waterTiles(), tiles, 'kept while the wells stay the same');
  // A thirsty villager standing by the well drinks there.
  const p = ps[0]; p.x = w.x + .5; p.y = w.y + 1.5; p.needs.thirst = 20; p.cur = { a: 'drink' }; p.path = [];
  for (let i = 0; i < 200 && p.cur; i++) { if (ACTIONS.drink.run(p, p.cur, 1)) p.cur = null; }
  assert.ok(p.needs.thirst >= 98 && Math.hypot(p.x - w.x - .5, p.y - w.y - .5) < 2, 'drank at the well');
  checkDeeds(true); assert.ok(G.deeds.well != null);
});

test('walls and a gatehouse with the knowledge of town walls; a square around the shrine when there are leaders', () => {
  world();
  const ps = Array.from({ length: 80 }, () => adult(['mudbrick', 'walls'])); onlyThese(...ps);
  for (let i = 0; i < 10; i++) hutFor(ps.slice(i * 8, i * 8 + 8));
  assert.equal(walled(), false);
  planGrowth({});
  const g = sitesOf('gate')[0]; assert.ok(g, 'a gatehouse is planned');
  completeSite(g, ps[0]); assert.equal(walled(), true);
  assert.ok(wallRadius() >= 8 && wallRadius() <= 30);
  G.society.stage = 0; assert.equal(squareRadius(), 0, 'no square before there are leaders');
  G.society.stage = 1; assert.ok(squareRadius() >= 3);
  checkDeeds(true); assert.ok(G.deeds.walls != null && G.deeds.square != null);
});

test('then and now: a picture every ten years that survives a save; an old save gains the album', () => {
  world(); const a = adult(); onlyThese(a); hutFor([a], 1);
  G.snaps = []; G.T = 60 * YEAR + 2 * DAY;            // year 61
  dailyGrowth(); assert.equal(G.snaps.length, 1);
  dailyGrowth(); assert.equal(G.snaps.length, 1, 'once for the year');
  G.T += 5 * YEAR; dailyGrowth(); assert.equal(G.snaps.length, 1);
  G.T += 5 * YEAR; dailyGrowth(); assert.equal(G.snaps.length, 2, 'ten years later');
  const L = decodeSnap(snapshot());
  assert.ok(L.some(o => o.type === 'hut' && o.lvl === 1) && L.some(o => o.type === 'shrine'));
  restoreWorld(deserialize(serialize(G))); assert.equal(G.snaps.length, 2);
  assert.ok(SAVE_VERSION >= 14);
  const old = JSON.parse(serialize(G)); old.version = 13; old.world.v = 13; delete old.world.snaps;
  restoreWorld(deserialize(JSON.stringify(old))); assert.deepEqual(G.snaps, []);
});

test('nothing is built that shuts a pocket of ground, however big, and people shut in push their way out', () => {
  world();
  // A ring of rocks round a 6×4 patch (24 tiles), with one gap.
  const [cx, cy] = findClear(G.shrinePos.x - 14, G.shrinePos.y - 10, 5), x0 = cx - 3, y0 = cy - 2, ring = [];
  for (let x = x0 - 1; x <= x0 + 6; x++) for (let y = y0 - 1; y <= y0 + 4; y++) if (x === x0 - 1 || x === x0 + 6 || y === y0 - 1 || y === y0 + 4) ring.push([x, y]);
  const gap = [x0 + 6, y0 + 1];
  for (const [x, y] of ring) if (x !== gap[0] || y !== gap[1]) addObj('rock', x, y);
  assert.equal(keepsWaysOpen(gap[0], gap[1]), false, 'closing the gap would shut 24 tiles in');
  assert.equal(keepsWaysOpen(x0 + 2, y0 + 2), true, 'a rock in the middle of the patch shuts nothing in');
  addObj('rock', gap[0], gap[1]);
  assert.equal(boxedIn(x0 + 2, y0 + 2), true, 'someone inside counts as shut in, so paths push through');
});
