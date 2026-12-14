// Phase 12 (trade between areas): prices that follow what is scarce, work camps in the near lands, colonies that
// live off their land and ship it home, and the marketplace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, restoreWorld, stepSim } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj, byType, findClear } from '../../src/world/objects.js';
import { seaShore } from '../../src/world/terrain.js';
import { regionK, reachable } from '../../src/world/macro.js';
import { BOATS, CAMPS, CAMP_DAYS } from '../../src/data/world.js';
import { BUILDINGS } from '../../src/data/registry.js';
import { campWish, liveCamps, liveSettlements, dailySettlements, worldStats, worldText, _t } from '../../src/sim/explore.js';
import { scarcity, priceOf, updatePrices, noteImport, priceBoard, PRICED, VALUE, stockOf, initMarket } from '../../src/sim/market.js';
import { worth } from '../../src/sim/trade.js';
import { DEEDS, checkDeeds } from '../../src/sim/deeds.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';

function world(seed = 5) {
  seedRandom(seed); createWorld(seed); G.T = 40 * YEAR + 3 * DAY + 10 * 60;
  const sh = byType.shrine[0]; sh.built = true; sh.prog = 1; G.shrineBuilt = true;
  return G;
}
let nm = 0;
const SEA = START_KNOWLEDGE.concat(['rope', 'raft', 'knapping', 'canoe']);
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'T' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 25 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: SEA.slice(), gen: 1, health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const shoreBoat = kind => { const [x, y] = seaShore.find(([x, y]) => !G.objs.some(o => o.x === x && o.y === y)); return addObj('boat', x, y, { boat: kind }); };
const shed = inv => { const [x, y] = findClear(G.shrinePos.x + 5, G.shrinePos.y + 5, 1); return addObj('storage', x, y, { inv }); };
const forest = boat => [...reachable('0,0', boat, 13).keys()].find(k => regionK(k).land && regionK(k).biome === 'forest');

test('prices: dear when short, cheap when the sheds are full; they move a third of the way each day', () => {
  world(); const ps = Array.from({ length: 10 }, () => adult()); onlyThese(...ps);
  const s = shed({ wood: 0 });
  for (let i = 0; i < 20; i++) updatePrices();
  const short = scarcity('wood');
  assert.ok(short > 1.25, `no wood: dear (${short})`);
  s.inv.wood = 2000; updatePrices();
  const one = scarcity('wood');
  assert.ok(one < short && one > .5, `one day later it has moved part of the way (${one})`);
  for (let i = 0; i < 20; i++) updatePrices();
  assert.ok(scarcity('wood') < .5, `a full shed: cheap (${scarcity('wood')})`);
  assert.equal(scarcity('spear'), 1, 'tools keep their worth');
  assert.equal(scarcity('smoked'), scarcity('food'), 'every food goes by the price of food');
  assert.equal(priceOf('wood', 10), VALUE.wood * 10 * scarcity('wood'));
  assert.deepEqual(priceBoard().map(r => r.g), PRICED);
  assert.equal(stockOf('wood'), 2000);
});

test('barter follows scarcity, partly: a scarce thing is worth more than its usual value', () => {
  world(); const a = adult({ know: SEA.concat(['counting', 'markets', 'measures']) }); onlyThese(a);
  G.market.mult.wood = 1; const normal = worth(a, 'wood', 10);
  G.market.mult.wood = 2.25; const dear = worth(a, 'wood', 10);
  assert.equal(normal, 10); assert.equal(dear, 15, 'the square root of how scarce it is');
});

test('a work camp: when wood is short the crew sail to a forest, cut timber and bring a boatload home', () => {
  world(); const ps = Array.from({ length: 6 }, () => adult()); onlyThese(...ps);
  const st = shed({}), b = shoreBoat('canoe');
  const k = forest('canoe'); assert.ok(k, 'there is a forest within reach');
  G.world.known[k] = { t: G.T, by: [] };
  for (const g of Object.keys(G.market.mult)) G.market.mult[g] = .6;      // nothing is short …
  assert.equal(campWish('canoe', true), null, '… so no crew goes');
  G.market.mult.wood = 2;                                                    // … until wood is
  const w = campWish('canoe', true);
  assert.deepEqual([w.k, w.good], [k, 'wood']);
  const pt = _t.newParty('camp', b, ps.slice(0, 4), k, { good: 'wood' });
  const end = G.T + 60 * DAY;
  while (G.T < end && G.world.parties.length) stepSim(10);
  assert.equal(pt.state, 'done');
  const crew = 4 - pt.dead.length, want = Math.min(BOATS.canoe.cargo, Math.round(crew * CAMPS.wood.rate * CAMP_DAYS));
  assert.ok(crew > 0, 'someone came home');
  assert.equal(st.inv.wood, want, `a boatload of timber in the shed (${st.inv.wood})`);
  const c = liveCamps()[0];
  assert.ok(c && c.k === k && c.good === 'wood' && c.trips === 1 && c.brought === want);
  assert.equal(G.market.imports.camp.wood, want);
  assert.ok(G.chron.some(x => /set up a timber camp/.test(x.text)));
  assert.equal(worldStats().camps, 1);
  assert.match(worldText(ps[0]), /timber camp/);
  checkDeeds(true); assert.ok(G.deeds.camp != null, 'the deed is done');
});

test('a camp grows into an outpost: every third trip it brings more', () => {
  world(); const ps = Array.from({ length: 4 }, () => adult()); onlyThese(...ps);
  const k = forest('canoe'); G.world.known[k] = { t: G.T, by: [] };
  const got = [];
  for (let i = 0; i < 9; i++) { const pt = { kind: 'camp', target: k, good: 'wood', boat: 'galley', crew: ps.slice(0, 2), goods: {} }; _t.campWork(pt); got.push(pt.goods.wood); }
  const c = liveCamps()[0];
  assert.equal(c.trips, 9); assert.equal(c.level, 3);
  assert.ok(got[8] > got[0], `more wood once it is an outpost (${got[0]} → ${got[8]})`);
  assert.ok(G.chron.some(x => /has become an outpost/.test(x.text)));
});

test('a forest colony has timber to spare and sends it home when Eden is short of wood', () => {
  world(); const ps = Array.from({ length: 10 }, () => adult()); onlyThese(...ps);
  const k = forest('canoe'); G.world.known[k] = { t: G.T, by: [] };
  _t.foundSettlement({ crew: ps.slice(0, 6), target: k, boat: 'canoe', state: 'away' });
  const s = liveSettlements()[0];
  for (let d = 0; d < 36; d++) { G.T += DAY; dailySettlements(); }
  assert.ok(s.goods.wood > 20, `they cut more than they need (${Math.round(s.goods.wood)})`);
  G.market.mult.wood = 2.5; s.rel = 60;
  const tr = { crew: ps.slice(6, 8), boat: 'canoe', cargo: { food: 10 }, goods: {}, migrants: [] };
  _t.tradeWith(tr, s);
  assert.ok(tr.goods.wood > 0 && tr.goods.wood <= BOATS.canoe.cargo, `timber for Eden (${tr.goods.wood})`);
});

test('a marketplace: built with the knowledge of markets; prices are called out there', () => {
  world(); const a = adult({ know: SEA.concat(['counting']) }); onlyThese(a);
  assert.deepEqual(BUILDINGS.market.requires, ['markets']);
  for (const k in G.market.mult) G.market.mult[k] = 1;
  const spread = () => { let lo = 1e9, hi = 0; for (let i = 0; i < 200; i++) { const v = worth(a, 'wood', 10); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  const before = spread();
  const [x, y] = findClear(G.shrinePos.x + 7, G.shrinePos.y, 2); addObj('market', x, y, {});
  assert.ok(spread() < before * .7, 'guesses are closer with a marketplace');
  checkDeeds(true); assert.ok(G.deeds.market != null);
  assert.ok(DEEDS.filter(d => d.group === 'Trade').length === 5);
});

test('saves: camps and prices survive; a save from Phase 11 gains them', () => {
  world(); const ps = Array.from({ length: 4 }, () => adult()); onlyThese(...ps);
  const k = forest('canoe'); _t.campWork({ kind: 'camp', target: k, good: 'wood', boat: 'raft', crew: ps.slice(0, 2), goods: {} });
  noteImport('camp', { wood: 30 });
  const g = deserialize(serialize(G)); restoreWorld(g);
  assert.equal(liveCamps().length, 1); assert.equal(G.market.imports.camp.wood, 30);
  assert.equal(SAVE_VERSION, 13);
  const old = JSON.parse(serialize(G)); old.version = 12; old.world.v = 12; delete old.world.market; delete old.world.world.camps;
  const g2 = deserialize(JSON.stringify(old)); restoreWorld(g2);
  assert.deepEqual(G.world.camps, {}); assert.ok(G.market && G.market.mult.wood > 0);
  initMarket();
});
