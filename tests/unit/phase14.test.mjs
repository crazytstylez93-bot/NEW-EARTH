// Phase 14, Landfall: a land four times as large, five crew from the wreck of the Asterion, ORA at the terminal,
// salvage from the wreck and hull-plate shelters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom, W, H, K } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj, delObj, byType, findClear } from '../../src/world/objects.js';
import { createSite, completeSite, wreckLeft, metalToSpare, PLATE, METAL_RESERVE } from '../../src/sim/sites.js';
import { ter, T_SEA, T_WATER } from '../../src/world/terrain.js';
import { CREW, WRECK, STORY, oraKnown } from '../../src/data/colony.js';
import { worldRules } from '../../src/ai/plan.js';
import { runAct } from '../../src/sim/actions.js';

let nm = 0;
function world(seed = 14) { seedRandom(seed); createWorld(seed); for (const s of (byType.site || []).slice()) delObj(s); return G; }
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'L' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice(), health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };

test('the land is four times as large, and every piece of it can be walked to from the landing', () => {
  assert.equal(K, 2); assert.equal(W, 160); assert.equal(H, 160);
  world();
  const land = i => ter[i] !== T_SEA && ter[i] !== T_WATER;
  const seen = new Uint8Array(W * H), s = G.shrinePos.y * W + G.shrinePos.x, q = [s]; seen[s] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = ny * W + nx;
      if (nx >= 0 && nx < W && ny >= 0 && ny < H && !seen[j] && land(j)) { seen[j] = 1; q.push(j); }
    }
  }
  let all = 0; for (let i = 0; i < W * H; i++) if (land(i)) all++;
  assert.ok(all > 4 * 2500, `a large land (${all} tiles)`);
  assert.equal(q.length, all, 'no land is cut off by the river or the creek');
});

test('landfall: five crew walk out of the wreck, ORA is running, and the wreck lies round the core', () => {
  world();
  assert.deepEqual(G.people.map(p => p.name), CREW.map(c => c.name));
  assert.ok(G.people.every(p => p.crew && p.trade), 'each has a trade');
  const by = n => G.people.find(p => p.name === n);
  assert.equal(by('Jonah').partner, by('Ilse').id); assert.equal(by('Tomas').partner, by('Aiko').id);
  assert.ok(G.shrineBuilt && byType.shrine[0].built, 'the terminal works from the start');
  assert.ok((byType.wreck || []).length >= WRECK.length - 1, 'the pieces of the ship are strewn round');
  assert.ok((byType.wreck || []).every(o => o.metal > 0 && o.m0 === o.metal));
  assert.match(G.chron[0].text, /Asterion came down hard/);
  assert.ok(G.people.every(p => p.mem.some(m => /Asterion|ORA/.test(m.text || m))), 'they remember the ship');
});

test('what each generation knows of ORA: the crew know the machine, the great-grandchildren a myth', () => {
  world();
  const crew = G.people[0], kid = adult({ gen: 1 }), far = adult({ gen: 3 }), myth = adult({ gen: 5 });
  assert.match(oraKnown(crew), new RegExp(STORY.company));
  assert.match(oraKnown(kid), /parents came down in the Asterion/);
  assert.match(oraKnown(far), /some say a machine/);
  assert.match(oraKnown(myth), /nobody alive remembers/);
  assert.match(worldRules(crew), /alien planet/);
});

test('salvage: hull metal comes off the wreck, the first time is told, and a piece runs out', () => {
  world(); const p = adult(); onlyThese(p);
  const w = byType.wreck.find(o => o.part === 'debris') || byType.wreck[0];
  p.x = w.x + .5; p.y = w.y + 1.5;
  const before = wreckLeft().metal;
  p.cur = { a: 'gather', what: 'metal', n: 3 };
  for (let i = 0; i < 400; i++) { G.T += 2; if (runAct(p, 2)) break; }
  assert.equal(p.inv.metal, 3, 'three plates');
  assert.equal(wreckLeft().metal, before - 3);
  assert.ok(G.chron.some(c => /first hull plates/.test(c.text)));
  w.metal = 1; p.inv = {};
  p.cur = { a: 'gather', what: 'metal', n: 1 }; p.x = w.x + .5; p.y = w.y + 1.5;
  for (let i = 0; i < 400; i++) { G.T += 2; if (runAct(p, 2)) break; }
  if (w.metal === 0) assert.ok(G.chron.some(c => /Nothing more can be taken/.test(c.text)));
});

test('hull-plate shelters while the wreck has metal to spare; the rest is kept for machines', () => {
  world(); const a = adult(), b = adult(); onlyThese(a, b);
  const [x, y] = findClear(G.shrinePos.x - 8, G.shrinePos.y + 8, 1);
  const s = createSite('hut', [a.id, b.id], x, y);
  assert.equal(s.mat, 'metal'); assert.deepEqual(s.need, PLATE);
  s.have = { ...s.need }; completeSite(s, a);
  const h = byType.hut.at(-1); assert.equal(h.mat, 'metal');
  // With the wreck nearly stripped, a new home is of wood and stone again.
  for (const o of byType.wreck) o.metal = 0;
  byType.wreck[0].metal = METAL_RESERVE;
  assert.ok(metalToSpare() < PLATE.metal);
  const [x2, y2] = findClear(G.shrinePos.x + 10, G.shrinePos.y + 8, 1);
  const s2 = createSite('hut', [b.id], x2, y2);
  assert.equal(s2.mat, undefined); assert.ok(s2.need.wood >= 3 && !s2.need.metal);
});

test('five crew keep a colony going for five years', () => {
  seedRandom(3); createWorld(3);
  const end = G.T + 5 * YEAR;
  while (G.T < end && G.people.length) stepSim(10);
  assert.ok(G.people.length >= 5, `${G.people.length} people`);
  assert.ok((byType.hut || []).some(h => h.mat === 'metal'), 'they built hull-plate shelters');
  // Drop pods found out on the land (Phase 19) add metal: count only the Asterion's own pieces.
  const ship = (byType.wreck || []).filter(o => o.part !== 'droppod').reduce((n, o) => n + o.metal, 0);
  assert.ok(ship < WRECK.reduce((n, w) => n + w.metal, 0), 'and salvaged the wreck');
});
