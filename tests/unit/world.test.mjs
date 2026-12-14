// Phase 5: a vast world. The regions around Eden made from the seed, travel between them with boats,
// what the village knows (and forgets), voyages, colonies kept as numbers, trade, coins, and roads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld, stepSim } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE, withinReach } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj, byType } from '../../src/world/objects.js';
import { seaShore } from '../../src/world/terrain.js';
import { setWorldSeed, region, regionK, landAt, dist, macroPath, reachable, resourceSites, key } from '../../src/world/macro.js';
import { RESOURCES } from '../../src/data/world.js';
import { bestBoat, dailySettlements, liveSettlements, nameLand, isKnown, worldStats, worldText, remoteSpeaker, _t } from '../../src/sim/explore.js';
import { roadLvl, roadInfo, wear, dailyRoads, TRAIL, ROAD } from '../../src/sim/roads.js';
import { astar } from '../../src/world/path.js';
import { deserialize, serialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { W } from '../../src/core/util.js';

function world(seed = 5) {
  seedRandom(seed); createWorld(seed); G.T = 40 * YEAR + 3 * DAY + 10 * 60;
  const sh = byType.shrine[0]; sh.built = true; sh.prog = 1; G.shrineBuilt = true;
  return G;
}
let nm = 0;
const SEA = START_KNOWLEDGE.concat(['rope', 'raft', 'knapping', 'canoe']);
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'W' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 25 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: SEA.slice(), gen: 1, health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const shoreBoat = kind => { const [x, y] = seaShore.find(([x, y]) => !G.objs.some(o => o.x === x && o.y === y)); return addObj('boat', x, y, { boat: kind }); };

test('the world around Eden is made from the seed: an island, a ring of sea, ores far away', () => {
  setWorldSeed(77);
  const a = [], b = [];
  for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) a.push(region(x, y).biome);
  setWorldSeed(78); setWorldSeed(77);
  for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) b.push(region(x, y).biome);
  assert.deepEqual(a, b, 'the same seed makes the same world');
  assert.ok(landAt(0, 0), 'Eden is land');
  for (const [x, y] of [[1, 0], [-1, 1], [0, -1]]) assert.ok(!landAt(x, y), 'Eden is ringed by sea');
  let near = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (dist(x, y) === 2 && landAt(x, y)) near++;
  assert.ok(near >= 2, 'there is land a raft can reach');
  const sites = resourceSites().flatMap(s => s.res.map(res => { const [x, y] = s.k.split(',').map(Number); return { res, x, y }; }));
  for (const [k, d] of Object.entries(RESOURCES)) {
    const own = sites.filter(s => s.res === k);
    assert.ok(own.length >= 2, `${k} exists`);
    for (const s of own) assert.ok(dist(s.x, s.y) >= d.far, `${k} is at least ${d.far} regions away`);
  }
});

test('travel between regions: no boat, no crossing; better boats reach further; used routes are quicker', () => {
  setWorldSeed(5);
  const land2 = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (dist(x, y) === 2 && landAt(x, y)) land2.push(key(x, y));
  assert.equal(macroPath('0,0', land2[0], null), null, 'without a boat the sea cannot be crossed');
  const raft = macroPath('0,0', land2[0], 'raft');
  assert.ok(raft && raft.path[0] === '0,0' && raft.path.at(-1) === land2[0] && raft.days > 0);
  const r1 = reachable('0,0', 'raft', 30), r4 = reachable('0,0', 'galley', 30);
  assert.ok(r4.size > r1.size * 2, `a galley reaches far more (${r4.size} vs ${r1.size})`);
  const far = [...r4.keys()].find(k => regionK(k).land && !r1.has(k));
  const p0 = macroPath('0,0', far, 'galley');
  const routes = {}; for (let i = 0; i + 1 < p0.path.length; i++) routes[[p0.path[i], p0.path[i + 1]].sort().join('>')] = { n: 40, level: 2 };
  const p1 = macroPath('0,0', far, 'galley', routes);
  assert.ok(p1.days < p0.days * .7, 'a sea road halves the time');
});

test('a voyage: the crew walk to the boat, sail out, see new lands, come home and tell of them', () => {
  world();
  const ps = Array.from({ length: 6 }, () => adult()); onlyThese(...ps);
  assert.equal(bestBoat(), 'canoe');
  const b = shoreBoat('canoe');
  const known0 = Object.keys(G.world.known).length;
  const land = [...reachable('0,0', 'canoe', 8).keys()].find(k => regionK(k).land && !isKnown(k));
  const pt = _t.newParty('explore', b, ps.slice(0, 3), land);
  const end = G.T + 40 * DAY;
  let left = false;
  while (G.T < end && G.world.parties.length) { stepSim(10); if (pt.state === 'away') left = true; if (left) assert.equal(G.people.length, 3 + (pt.state === 'done' ? 3 : 0)); }
  assert.ok(left, 'they sailed');
  assert.equal(pt.state, 'done');
  assert.equal(G.people.length, 6 - pt.dead.length, 'the survivors are home');
  assert.ok(Object.keys(G.world.known).length > known0, 'the village knows more of the world');
  assert.ok(byType.boat.length === 1, 'the boat is back at the shore');
  assert.ok(G.world.voyages === 1 && G.chron.some(c => /came home after/.test(c.text)));
  assert.match(worldText(ps[0]) || '', /sailed beyond the sea|Lands the village knows|Eden is an island/);
});

test('knowledge of far lands dies with those who saw them, unless it is drawn on a map', () => {
  world();
  const a = adult(), b = adult(); onlyThese(a, b);
  _t.see('3,3', [a.id], 0); _t.see('-3,3', [a.id], 0);
  G.world.charted['-3,3'] = G.T;
  assert.ok(isKnown('3,3') && isKnown('-3,3'));
  _t.forget(); assert.ok(isKnown('3,3'), 'remembered while the explorer lives');
  onlyThese(b);
  _t.forget();
  assert.ok(!isKnown('3,3'), 'forgotten when the last one who saw it dies');
  assert.ok(isKnown('-3,3'), 'charted lands are kept');
  assert.ok(isKnown('0,0'), 'Eden is always known');
});

test('ore from beyond the sea puts metal within reach, and copper is struck into coins', () => {
  world();
  const smith = adult({ know: SEA.concat(['fire', 'clay', 'pottery', 'kiln']).filter((k, i, a) => a.indexOf(k) === i) }); onlyThese(smith);
  assert.ok(!withinReach(smith, 'copper'), 'copper smelting needs ore');
  byType.storage = byType.storage || [];
  const st = addObj('storage', 10, 10, { inv: { copper_ore: 3 } });
  assert.ok(withinReach(smith, 'copper'), 'with ore in the store it can be worked out');
  smith.know.push('coinage'); refreshTech();
  _t.mint();
  assert.equal(st.inv.copper_ore, 2); assert.equal(st.inv.coin, 6);
  assert.ok(G.chron.some(c => /first coins/.test(c.text)));
});

test('a colony lives as numbers: it grows, learns, raises an altar and prays; trade carries goods and knowledge', () => {
  world();
  const ps = Array.from({ length: 10 }, () => adult()); onlyThese(...ps);
  for (let i = 0; i < 10; i += 2) { ps[i].partner = ps[i + 1].id; ps[i + 1].partner = ps[i].id; }
  const target = [...reachable('0,0', 'canoe', 10).keys()].find(k => regionK(k).land && regionK(k).biome !== 'desert');
  for (const p of ps.slice(0, 6)) { G.people.splice(G.people.indexOf(p), 1); G.pmap.delete(p.id); }
  _t.foundSettlement({ crew: ps.slice(0, 6), target, boat: 'canoe', state: 'away' });
  const s = liveSettlements()[0];
  assert.ok(s && s.people.length === 6 && G.world.names[target] === s.name);
  s.religion = 1; G.faith.religions.push({ id: 1, name: 'Way', tenets: [], founded: G.T });
  for (let d = 0; d < 6 * 36; d++) { G.T += DAY; dailySettlements(); }
  assert.ok(s.people.length > 6, `the colony grew (${s.people.length})`);
  assert.ok(s.altar, 'an altar is raised');
  assert.ok(G.inbox.some(m => m.remote === s.id), 'they pray from far away');
  const m = G.inbox.find(m => m.remote === s.id);
  const sp = remoteSpeaker(s.id, m.pid); assert.ok(sp && sp.remote === s.id && !G.people.includes(sp));
  // Trade
  s.goods.amber = 10; s.know.push('weaving');
  const tr = { crew: ps.slice(6, 8), cargo: { food: 10 }, goods: {}, migrants: [] };
  const rel0 = s.rel, n0 = s.know.length;
  _t.tradeWith(tr, s);
  assert.ok(tr.goods.amber > 0 || s.rel < rel0, 'they bring amber home (or were cheated)');
  assert.ok(tr.crew.some(p => p.know.includes('weaving')), 'they learn what the colony knows');
  assert.ok(s.know.length >= n0, 'and teach it theirs');
  assert.equal(worldStats().settlements, 1);
});

test('a colony that has turned bitter raids the stores of Eden', () => {
  world();
  const ps = Array.from({ length: 8 }, () => adult()); onlyThese(...ps);
  addObj('storage', 12, 12, { inv: { crop: 200 } });
  const target = [...reachable('0,0', 'canoe', 10).keys()].find(k => regionK(k).land);
  const crew = Array.from({ length: 10 }, () => adult()); for (const p of crew) { G.people.splice(G.people.indexOf(p), 1); G.pmap.delete(p.id); }
  _t.foundSettlement({ crew, target, boat: 'canoe', state: 'away' });
  const s = liveSettlements()[0]; s.rel = -80; s.religion = 0; s.lastTrade = G.T;
  let raids = 0;
  for (let i = 0; i < 2000 && !raids; i++) { _t.relations(s); s.rel = Math.min(s.rel, -60); raids = s.events.filter(e => e === 'raided Eden').length; }
  assert.ok(raids, 'they raided');
  assert.ok(G.chron.some(c => /Raiders from/.test(c.text)));
});

test('roads: feet wear trails, trails are quicker, and with the roads knowledge they are paved', () => {
  world();
  const a = adult(); onlyThese(a);
  const y = Math.floor(G.shrinePos.y + 3), xs = [];
  for (let x = 20; x < 60; x++) if (G.objs.every(o => o.x !== x || o.y !== y)) xs.push(x);
  for (let d = 0; d < 5; d++) { for (const x of xs) for (let i = 0; i < 12; i++) wear(y * W + x); dailyRoads(); }
  assert.equal(roadLvl[y * W + xs[3]], TRAIL, 'a trail');
  assert.ok(roadInfo.trails > 10);
  a.know.push('roads'); refreshTech();
  for (let d = 0; d < 5; d++) { for (const x of xs) for (let i = 0; i < 30; i++) wear(y * W + x); dailyRoads(); }
  assert.equal(roadLvl[y * W + xs[3]], ROAD, 'a paved road');
  assert.ok(G.chron.some(c => /first road/.test(c.text)));
  // Left alone, a trail grows over.
  a.know = SEA.slice(); refreshTech();
  for (let d = 0; d < 120; d++) dailyRoads();
  assert.equal(roadLvl[y * W + xs[3]], 0, 'grown over');
});

test('saves: a voyage at sea and a colony survive a save; an old save gains the wide world', () => {
  world();
  const ps = Array.from({ length: 6 }, () => adult()); onlyThese(...ps);
  const b = shoreBoat('canoe');
  const land = [...reachable('0,0', 'canoe', 8).keys()].find(k => regionK(k).land && !isKnown(k));
  const pt = _t.newParty('explore', b, ps.slice(0, 3), land);
  for (let i = 0; i < 400 && pt.state !== 'away'; i++) stepSim(10);
  assert.equal(pt.state, 'away');
  nameLand(land);
  const g = deserialize(serialize(G));
  restoreWorld(g);
  assert.equal(G.world.parties.length, 1); assert.equal(G.world.parties[0].crew.length, 3);
  assert.ok(G.world.names[land]);
  assert.equal(G.people.length, 3);
  for (let i = 0; i < 6000 && G.world.parties.length; i++) stepSim(10);
  assert.equal(G.world.parties.length, 0, 'they come home after loading');
  // A version 8 save (before the wide world).
  const old = JSON.parse(serialize(G)); old.version = 8; old.world.v = 8; delete old.world.world; delete old.world.roads;
  for (const p of old.world.people) delete p.voyage;
  const m = deserialize(JSON.stringify(old));
  assert.equal(m.v, SAVE_VERSION);
  restoreWorld(m);
  assert.ok(G.world && G.roads && isKnown('0,0'));
});
