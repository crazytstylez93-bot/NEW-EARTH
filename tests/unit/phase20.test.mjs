// Phase 20 (the colony's buildings): every building keeps its own ground and a path round it, trees and graves
// keep off it, and homes, stores, wells and the market are rebuilt better as the colony learns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { mkPerson, die } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { HOME_LEVELS, LEVELS, levelOf } from '../../src/data/registry.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj, delObj, byType, findClear, findSite, fits, builtOn, nearBuilt, FOOT, footOf } from '../../src/world/objects.js';
import { completeSite, createSite } from '../../src/sim/sites.js';
import { waterTiles } from '../../src/sim/actions.js';
import { planGrowth, bestHomeLevel, bestLevel } from '../../src/sim/growth.js';
import { saplingSpot } from '../../src/sim/actions-more.js';
import { spoilDaily } from '../../src/sim/spoil.js';
import { checkDeeds } from '../../src/sim/deeds.js';

function world(seed = 6) { seedRandom(seed); createWorld(seed); G.T = 60 * YEAR + 3 * DAY + 600; G.shrineBuilt = true; for (const s of (byType.site || []).slice()) delObj(s); return G; }
let nm = 0;
const adult = (know = []) => mkPerson({ name: 'B' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.concat(['pottery', 'storage', 'farming', 'markets', 'mudbrick', ...know]), health: 100 });
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const sitesOf = k => (byType.site || []).filter(s => s.kind === k);

// The tiles a building stands on, and the tiles its picture covers.
const ground = o => { const f = footOf(o) || [0, 0], t = []; for (let i = -f[0]; i <= f[0]; i++) t.push([o.x + i, o.y]); return t; };
const picture = o => { const f = footOf(o) || [0, 0], t = []; for (let i = -f[0]; i <= f[0]; i++) for (let j = 0; j <= f[1]; j++) t.push([o.x + i, o.y - j]); return t; };
// Every rule a pair of buildings must keep: no picture over another, a tile of open ground between their grounds
// (fields may lie side by side).
function clash(a, b) {
  const fa = a.type === 'field' || a.kind === 'field', fb = b.type === 'field' || b.kind === 'field';
  const pb = new Set(picture(b).map(t => t + '')); if (picture(a).some(t => pb.has(t + ''))) return 'pictures overlap';
  if (fa && fb) return null;
  for (const [x, y] of ground(a)) for (const [u, v] of ground(b)) if (Math.abs(x - u) <= 1 && Math.abs(y - v) <= 1) return 'no path between';
  return null;
}

test('footprints: a building keeps its ground, a path round it, and its picture off another', () => {
  world();
  const [x, y] = findClear(G.shrinePos.x + 14, G.shrinePos.y + 14, 4);
  addObj('hut', x, y, { owners: [] });
  assert.equal(fits('hut', x + 1, y), false, 'not right beside it');
  assert.equal(fits('hut', x, y + 1), false, 'not in front, with its roof over the hut');
  assert.equal(fits('hut', x + 2, y), true, 'two tiles over: a path between');
  assert.equal(fits('temple', x + 2, y), false, 'a temple is three tiles wide');
  assert.equal(fits('temple', x + 3, y), true);
  assert.equal(fits('field', x + 1, y), false, 'a field keeps a path from a house too');
  assert.equal(fits('hut', x, y - 2), true, 'behind it, its picture rising over the open row');
  assert.ok(builtOn(x, y) && builtOn(x, y - 1) && !builtOn(x, y - 2), 'the hut and its roof');
  assert.ok(nearBuilt(x + 1, y + 1) && !nearBuilt(x + 3, y), 'trees and graves keep a tile away');
  assert.deepEqual(FOOT.shipyard, [1, 2]); assert.deepEqual(footOf({ type: 'site', kind: 'market' }), FOOT.market);
});

test('footprints: forty buildings marked round the village never stand on or against each other', () => {
  world(3);
  const a = adult(['megaliths', 'temples', 'walls']); onlyThese(a);
  const kinds = ['hut', 'hut', 'storage', 'field', 'field', 'fire', 'market', 'well', 'temple', 'stones', 'altar', 'hut', 'field', 'hut'];
  for (let i = 0; i < 40; i++) createSite(kinds[i % kinds.length], [], G.shrinePos.x + (i % 7) - 3, G.shrinePos.y + 4 + (i % 5));
  const all = (byType.site || []).concat(byType.shrine || [], (byType.wreck || []).filter(w => w.found !== false));
  assert.ok((byType.site || []).length >= 35, `${(byType.site || []).length} sites`);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (all[i].type === 'wreck' && all[j].type !== 'site') continue;   // the crash site lies as it fell
    if (all[j].type === 'wreck' && all[i].type !== 'site') continue;
    const c = clash(all[i], all[j]); assert.equal(c, null, `${all[i].kind || all[i].type} at ${all[i].x},${all[i].y} and ${all[j].kind || all[j].type} at ${all[j].x},${all[j].y}: ${c}`);
  }
  // The machines by the wreck too: wherever they are asked for, they find their own ground.
  for (const k of ['shipyard', 'rover', 'beacon', 'gate']) { const p = findSite(k, G.shrinePos.x + 8, G.shrinePos.y + 5); assert.ok(p && fits(k, p[0], p[1]), k); }
});

test('trees keep off: no sapling and no new forest in a yard', () => {
  world();
  const a = adult(['forestry']); onlyThese(a);
  const t = (byType.tree || []).find(o => o.wood > 0); a.x = t.x + .5; a.y = t.y + .5;
  addObj('hut', t.x + 2, t.y, { owners: [] }); addObj('hut', t.x - 2, t.y, { owners: [] });
  for (let i = 0; i < 40; i++) { const s = saplingSpot(a); if (s) assert.ok(!nearBuilt(s[0], s[1]), 'a sapling by a house'); }
});

test('homes: five levels, each with its own name, cost and comfort; none costs metal', () => {
  world();
  assert.equal(HOME_LEVELS.length, 5);
  assert.deepEqual(HOME_LEVELS.map(l => l.label), ['shelter', 'mud dome', 'brick habitat', 'sealed habitat', 'powered habitat']);
  for (let i = 1; i < HOME_LEVELS.length; i++) {
    assert.ok(HOME_LEVELS[i].sleep > HOME_LEVELS[i - 1].sleep && HOME_LEVELS[i].ill < HOME_LEVELS[i - 1].ill, 'each better than the last');
    assert.ok(!HOME_LEVELS[i].cost.metal, 'the wreck\'s metal is for the machines');
  }
  const a = adult(['kiln']); onlyThese(a); assert.equal(bestHomeLevel(), 2);
  a.know.push('chemistry'); refreshTech(); assert.equal(bestHomeLevel(), 3);
  a.know.push('electricity'); refreshTech(); assert.equal(bestHomeLevel(), 4);
});

test('stores: a supply depot is rebuilt as a silo store, then a cold store; what it held is carried over', () => {
  world();
  const a = adult(['granary']); onlyThese(a);
  const [x, y] = findClear(G.shrinePos.x + 6, G.shrinePos.y + 8, 2);
  const old = addObj('storage', x, y, { inv: { fish: 30, wood: 12 }, jars: 2 });
  assert.equal(bestLevel('storage'), 1);
  planGrowth({});
  const s = sitesOf('storage')[0];
  assert.ok(s && s.replaces === old.id && s.extra.lvl === 1, 'a site for a silo store that replaces the depot');
  assert.deepEqual(s.need, LEVELS.storage[1].cost);
  planGrowth({}); assert.equal(sitesOf('storage').length, 1, 'one at a time');
  completeSite(s, a);
  const st = byType.storage.find(o => o.lvl === 1);
  assert.ok(st && !byType.storage.includes(old), 'the silo stands and the depot is gone');
  assert.equal(st.inv.fish, 30); assert.equal(st.inv.wood, 12); assert.equal(st.jars, 2);
  assert.ok(G.chron.some(c => /rebuilt its supply depot as a silo store/.test(c.text)));
  checkDeeds(true); assert.ok(G.deeds.upgrade != null);
  // A cold store keeps food far longer.
  a.know.push('electricity'); refreshTech(); assert.equal(bestLevel('storage'), 2);
  const lose = lvl => { seedRandom(9); st.lvl = lvl; st.jars = 0; st.inv = { fish: 1000 }; spoilDaily(); return 1000 - st.inv.fish; };
  const l0 = lose(0), l2 = lose(2); assert.ok(l2 < l0 * .75, `cold store ${l2} vs depot ${l0}`);
  // A new store is built as well as the village can.
  const n = createSite('storage', [], G.shrinePos.x - 6, G.shrinePos.y + 8); assert.equal(n.extra.lvl, 2);
});

test('water: a pump has drinking places all round it and serves more people', () => {
  world();
  const [x, y] = findClear(G.shrinePos.x - 6, G.shrinePos.y + 8, 2);
  const w = addObj('well', x, y, {});
  const n0 = waterTiles().filter(([i, j]) => Math.abs(i - x) <= 1 && Math.abs(j - y) <= 1).length;
  w.lvl = 1; byType.well.push(byType.well.pop());   // a new list: the drinking places are made again
  const n1 = waterTiles().filter(([i, j]) => Math.abs(i - x) <= 1 && Math.abs(j - y) <= 1).length;
  assert.equal(n0, 4); assert.equal(n1, 8);
  assert.ok(LEVELS.well[2].serves > LEVELS.well[1].serves && LEVELS.well[1].serves > LEVELS.well[0].serves);
  assert.ok(LEVELS.market[2].exact < LEVELS.market[1].exact && LEVELS.market[1].exact < LEVELS.market[0].exact, 'better markets call out truer prices');
  assert.equal(levelOf(w).label, 'pump'); assert.equal(levelOf({ type: 'market', lvl: 2 }).label, 'exchange'); assert.equal(levelOf({ type: 'fire' }), null);
});

test('graves: never on a house or under its roof', () => {
  world();
  const a = adult(), b = adult(); onlyThese(a, b);
  const [x, y] = findClear(G.shrinePos.x + 10, G.shrinePos.y + 10, 3);
  addObj('hut', x, y, { owners: [] });
  a.x = x + .5; a.y = y - .5;   // standing under the roof
  const before = (byType.grave || []).length;
  G.people = [b]; G.pmap = new Map([[b.id, b]]);
  die(a, 'old age');
  const g = (byType.grave || []).slice(before);
  assert.equal(g.length, 1, 'a grave is made');
  assert.ok(!builtOn(g[0].x, g[0].y), `the grave at ${g[0].x},${g[0].y} is off the house`);
});
