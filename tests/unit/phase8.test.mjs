// Phase 8 (open threads): wood that lasts, couples that form, water that is found, and a faster village.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom, W } from '../../src/core/util.js';
import { DAY, YEAR, doyOf } from '../../src/core/time.js';
import { G, age } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { addObj, findClear, byType, fireWanted } from '../../src/world/objects.js';
import { shore, occ, walk } from '../../src/world/terrain.js';
import { mkPerson, birth, nearbyPeople, bumpRel } from '../../src/sim/people.js';
import { START_KNOWLEDGE, learn } from '../../src/data/knowledge.js';
import { runAct } from '../../src/sim/actions.js';
import { jobQuotas, jobPlan, woodPlentyAt } from '../../src/sim/planner.js';
import { courtPlan, updatePerson } from '../../src/sim/behaviour.js';
import { dailyEcology, treeCap } from '../../src/sim/ecology.js';
import { personFx, refreshTech } from '../../src/sim/tech.js';

const at = (day, hour = 10) => 30 * YEAR + day * DAY + hour * 60;   // day 0–8 spring … 27–35 winter
function world(seed = 3) { seedRandom(seed); createWorld(); G.T = at(12); return G; }
function adult(extra = {}) {
  return mkPerson(Object.assign({ name: 'A' + G.people.length, sex: 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: START_KNOWLEDGE.slice() }, extra));
}
function shed(inv) { const [x, y] = findClear(G.shrinePos.x + 5, G.shrinePos.y + 5, 1); return addObj('storage', x, y, { inv }); }
function act(p, a, mins = 600) { p.cur = a; for (let t = 0; t < mins && p.cur; t += 5) if (runAct(p, 5)) p.cur = null; return p; }

// --- Wood (8.2) ---
test('nobody cuts wood for the store once the sheds hold plenty', () => {
  world();
  const workers = []; for (let i = 0; i < 20; i++) workers.push(adult({ sex: i % 2 ? 'm' : 'f' }));
  const pop = G.people.length;
  const s = shed({ wood: 0 });
  const r0 = jobQuotas(workers);
  assert.ok(r0.q.woodcutter >= 1, 'an empty shed wants woodcutters');
  s.inv.wood = woodPlentyAt(r0.wood.want, pop) + 10;
  const r = jobQuotas(workers);
  assert.equal(r.q.woodcutter, 0); assert.ok(r.wood.plenty);
  G.village = { wood: r.wood };
  const wc = workers[0]; wc.job = 'woodcutter';
  assert.equal(jobPlan(wc), null, 'a woodcutter without forestry rests from cutting');
  learn(wc, 'forestry');
  if ((byType.tree || []).length < treeCap() - 1) assert.equal(jobPlan(wc)[0].a, 'plant_tree', 'with forestry they plant saplings instead');
});

test('coppicing: with forestry a woodcutter leaves the tree standing to grow again', () => {
  world();
  for (const t of byType.tree) t.wood = 1;   // nothing to spare anywhere…
  const [x, y] = findClear(G.shrinePos.x + 3, G.shrinePos.y - 3, 0);
  const tree = addObj('tree', x, y, { wood: 4, cuts: 0 });   // …but this one
  const p = adult({ x: x + 1.5, y: y + .5, know: START_KNOWLEDGE.concat(['farming', 'forestry']) });
  refreshTech();
  act(p, { a: 'gather', what: 'wood', n: 8 });
  assert.equal(tree.wood, 1, 'one wood is left on the tree');
  assert.ok(!tree.cuts, 'it was not felled');
  assert.equal(p.inv.wood, 3);
});

test('planting a tree adds a sapling by the forest, away from the shrine, and stops at the cap', () => {
  world();
  const p = adult({ know: START_KNOWLEDGE.concat(['farming', 'forestry']) });
  refreshTech();
  const t0 = byType.tree[0]; p.x = t0.x + .5; p.y = t0.y + 2.5;
  const n = byType.tree.length;
  act(p, { a: 'plant_tree' }, 900);
  if (n < treeCap()) {
    assert.equal(byType.tree.length, n + 1);
    const s = byType.tree[byType.tree.length - 1];
    assert.equal(s.wood, 0); assert.ok(s.regrow > G.T);
    assert.ok(Math.hypot(s.x - G.shrinePos.x, s.y - G.shrinePos.y) >= 8);
  }
  G.treeCap = 1;
  act(p, { a: 'plant_tree' });
  assert.match(p.lastFail.msg, /no room/);
});

test('trees cut again and again recover: half the old cuts heal each year', () => {
  world();
  const t = byType.tree[0]; t.cuts = 200;
  G.T = 30 * YEAR + 5 * DAY + 60; assert.equal(doyOf(G.T), 5);
  dailyEcology();
  assert.equal(t.cuts, 100);
});

test('fires: all kept going when cold is near, only a few in the warm weeks', () => {
  world();
  for (let i = 0; i < 49; i++) adult();
  for (let i = 0; i < 5; i++) addObj('fire', ...findClear(G.shrinePos.x + 2 * i, G.shrinePos.y + 8, 1), { fuel: 20 });
  G.T = at(13, 13);   // high summer, midday
  assert.equal(fireWanted(), false, 'five fires lit for fifty people is enough in summer');
  G.T = at(30, 13);   // winter
  assert.equal(fireWanted(), true);
});

// --- Couples (8.1) ---
test('a single adult courts the one they are fondest of, not whoever is nearest', () => {
  world();
  const her = adult({ sex: 'f' });
  const near = adult({ sex: 'm', x: her.x + 1, y: her.y });
  const dear = adult({ sex: 'm', x: her.x + 12, y: her.y });
  bumpRel(her, dear.id, 60); bumpRel(dear, her.id, 50);
  const plan = courtPlan(her);
  assert.equal(plan[0].a, 'court'); assert.equal(plan[0].to, dear.id);
  assert.notEqual(plan[0].to, near.id);
});

test('in a small village the next child leans toward the sex that is short', () => {
  world();
  const mum = adult({ sex: 'f' }), dad = adult({ sex: 'm' });
  for (let i = 0; i < 10; i++) adult({ sex: 'm', born: G.T - 10 * YEAR });
  adult({ sex: 'f', born: G.T - 10 * YEAR });
  let girls = 0;
  for (let i = 0; i < 200; i++) {
    mum.preg = { due: G.T, father: dad.id }; birth(mum);
    const kid = G.people[G.people.length - 1]; if (kid.sex === 'f') girls++;
    G.people.pop(); G.pmap.delete(kid.id);
  }
  assert.ok(girls > 125, `girls ${girls} of 200`);
});

// --- Water (8.3) ---
test('someone whose nearest river bank is walled off still finds water', () => {
  world();
  const p = adult();
  const best = shore.filter(([x, y]) => !occ[y * W + x]).sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y))[0];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && walk(best[0] + i, best[1] + j)) addObj('rock', best[0] + i, best[1] + j, { stone: 3 });
  p.needs.thirst = 10;
  act(p, { a: 'drink' }, 2000);
  assert.ok(p.needs.thirst >= 98, `thirst ${p.needs.thirst}`);
  assert.ok(Math.floor(p.x) !== best[0] || Math.floor(p.y) !== best[1]);
});

test('a small child with no family left is taken in by the village', () => {
  world();
  const nurse = adult({ sex: 'f' });
  const kid = adult({ born: G.T - 2 * YEAR, parents: [99998, 99999], carer: 99998 });
  kid.needs.thirst = 40;
  updatePerson(kid, 10);
  assert.equal(kid.carer, nurse.id);
});

// --- Speed (8.4): the shortcuts give the same answers ---
test('who is near: the grid finds the same people as looking at everyone', () => {
  world();
  for (let i = 0; i < 120; i++) adult({ x: 15 + (i * 37) % 50 + .3, y: 15 + (i * 53) % 50 + .6 });
  for (const p of G.people.slice(0, 40)) for (const r of [3, 8, 12]) {
    const slow = G.people.filter(q => q !== p && Math.hypot(q.x - p.x, q.y - p.y) <= r).map(q => q.id).sort();
    assert.deepEqual(nearbyPeople(p, r).map(q => q.id).sort(), slow);
  }
});

test('what someone knows is counted again as soon as they learn', () => {
  world();
  const p = adult();
  const before = personFx(p, 'teach');
  learn(p, 'writing');
  assert.ok(personFx(p, 'teach') >= before);
  p.know = p.know.filter(k => k !== 'writing');
  assert.equal(personFx(p, 'teach'), before);
});

test('a building site nobody can reach is given up, and its materials go to the shed', () => {
  world();
  const sh = shed({});
  const [x, y] = findClear(G.shrinePos.x - 8, G.shrinePos.y + 8, 2);
  const site = addObj('site', x, y, { kind: 'storage', need: { wood: 8, stone: 2 }, have: { wood: 5 }, prog: 0, forIds: [], work: 0, made: G.T });
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) addObj('rock', x + i, y + j, { stone: 3 });
  const p = adult({ know: START_KNOWLEDGE.concat(['storage', 'shelter']) });
  for (let k = 0; k < 60 && byType.site.includes(site); k++) { p.cur = { a: 'build', kind: 'storage', sid: site.id }; runAct(p, 5); G.T += 61; }
  assert.ok(!byType.site.includes(site), 'the site was given up');
  assert.equal(sh.inv.wood, 5);
});

test('a coppicing woodcutter with no more trees to spare ends the job instead of standing there', () => {
  world();
  for (const t of byType.tree) t.wood = 1;
  const [x, y] = findClear(G.shrinePos.x + 3, G.shrinePos.y - 3, 0);
  addObj('tree', x, y, { wood: 2, cuts: 0 });
  const p = adult({ x: x + 1.5, y: y + .5, know: START_KNOWLEDGE.concat(['farming', 'forestry']) });
  refreshTech();
  act(p, { a: 'gather', what: 'wood', n: 8 }, 600);
  assert.equal(p.cur, null, 'the gathering is over');
  assert.equal(p.inv.wood, 1);
});

test('dangerous thirst breaks off work: the person goes to drink', () => {
  world();
  const p = adult();
  p.cur = { a: 'gather', what: 'wood', n: 8 }; p.needs.thirst = 4;
  updatePerson(p, 10);
  assert.equal(p.cur && p.cur.a, 'drink');
});

test('fewer births when a mother has many small children, or children outnumber the working adults', async () => {
  const { familyFactor } = await import('../../src/sim/food.js');
  world();
  const mum = adult({ sex: 'f', born: G.T - 25 * YEAR });
  assert.equal(familyFactor(mum), 1);
  for (let i = 0; i < 3; i++) { const k = adult({ born: G.T - (i + 1) * YEAR }); mum.kids.push(k.id); }
  assert.ok(familyFactor(mum) < .5, 'three small children');
  const free = adult({ sex: 'f', born: G.T - 25 * YEAR });
  for (let i = 0; i < 30; i++) adult({ born: G.T - 30 * YEAR });
  const before = familyFactor(free);
  for (let i = 0; i < 40; i++) adult({ born: G.T - 5 * YEAR });
  assert.ok(familyFactor(free) < before / 2, 'a village of children');
});
