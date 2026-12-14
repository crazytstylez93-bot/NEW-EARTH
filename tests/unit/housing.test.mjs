// Housing rules (ROADMAP 1.1): at most 8 per hut, households, who moves in and who has to leave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { addObj, delObj, byType, findClear } from '../../src/world/objects.js';
import { mkPerson } from '../../src/sim/people.js';
import { runAct } from '../../src/sim/actions.js';
import { completeSite } from '../../src/sim/sites.js';
import { updateHousing, householdsNeedingHuts, residents, roomForBaby, settleNewHut, HUT_CAP } from '../../src/sim/housing.js';

// A small empty village: no people, no huts.
function village() {
  seedRandom(4); createWorld();
  for (const p of G.people.slice()) { G.people.splice(G.people.indexOf(p), 1); G.pmap.delete(p.id); }
  for (const o of G.objs.filter(o => o.type === 'site' || o.type === 'hut')) delObj(o);
}
const person = (name, sex, years, extra) => mkPerson({ name, sex, born: G.T - years * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, ...extra });
const hut = (...owners) => {
  const [x, y] = findClear(G.shrinePos.x + byType.hut?.length * 3 || G.shrinePos.x, G.shrinePos.y + 6, 0);
  const h = addObj('hut', x, y, { owners: owners.map(p => p.id) });
  owners.forEach(p => { p.home = h.id; });
  return h;
};
const couple = (a, b) => { a.partner = b.id; b.partner = a.id; };
const child = (mother, father, name, years) => {
  const k = person(name, 'f', years, { parents: [mother.id, father.id] });
  mother.kids.push(k.id); father.kids.push(k.id); return k;
};
const names = h => residents(h).map(p => p.name).sort();

test('the capacity is 8', () => assert.equal(HUT_CAP, 8));

test('children live with their mother', () => {
  village();
  const m = person('Mara', 'f', 30), f = person('Fen', 'm', 31); couple(m, f);
  const h = hut(m, f);
  const kids = [child(m, f, 'Ka', 3), child(m, f, 'Kb', 9)];
  updateHousing();
  assert.deepEqual(names(h), ['Fen', 'Ka', 'Kb', 'Mara']);
  assert.ok(kids.every(k => k.home === h.id));
});

test('a full hut sends out the oldest adult child first, never owners or children', () => {
  village();
  const m = person('Mara', 'f', 50), f = person('Fen', 'm', 52); couple(m, f);
  const h = hut(m, f);
  const ages = [25, 22, 19, 14, 10, 6, 3];
  const kids = ages.map((a, i) => child(m, f, 'K' + i, a));
  kids.forEach(k => { k.home = h.id; });
  assert.equal(residents(h).length, 9);
  updateHousing();
  assert.equal(residents(h).length, 8);
  assert.equal(kids[0].home, 0, 'the oldest adult child (25) moved out');
  assert.ok(kids.slice(1).every(k => k.home === h.id));
  assert.ok(householdsNeedingHuts().some(g => g.includes(kids[0].id)), 'a hut is wanted for the one who left');
});

test('non-family leave before family; a couple waiting for its hut before adult children', () => {
  village();
  const m = person('Mara', 'f', 50), f = person('Fen', 'm', 52); couple(m, f);
  const h = hut(m, f);
  const friend = person('Odo', 'm', 40);
  const son = child(m, f, 'Son', 24);
  const daughter = child(m, f, 'Dau', 20), her = person('Hal', 'm', 21); couple(daughter, her);
  const small = [10, 8, 6, 4, 2].map((a, i) => child(m, f, 'S' + i, a));
  for (const p of [friend, son, daughter, her, ...small]) p.home = h.id;
  assert.equal(residents(h).length, 11);
  updateHousing();
  assert.equal(residents(h).length, 8);
  assert.equal(friend.home, 0);
  assert.equal(daughter.home + her.home, 0, 'the young couple moved out');
  assert.equal(son.home, h.id, 'the unmarried son could stay');
});

test('a new couple moves in together, and a hut is wanted for them', () => {
  village();
  const m = person('Mara', 'f', 50), f = person('Fen', 'm', 52); couple(m, f);
  const h1 = hut(m, f);
  const a = person('Ama', 'f', 45), b = person('Bo', 'm', 46); couple(a, b);
  const h2 = hut(a, b);
  const girl = child(m, f, 'Gil', 19), boy = child(a, b, 'Tor', 20);
  girl.home = h1.id; boy.home = h2.id;
  couple(girl, boy);
  updateHousing();
  assert.equal(girl.home, boy.home, 'they live together');
  const g = householdsNeedingHuts().find(g => g.includes(girl.id));
  assert.ok(g && g.includes(boy.id), 'one hut is wanted for both');
  // When their hut is built they own it and move in.
  const [x, y] = findClear(G.shrinePos.x - 8, G.shrinePos.y + 8, 0);
  const own = addObj('hut', x, y, { owners: [] });
  settleNewHut(own, [girl.id, boy.id]);
  assert.deepEqual(names(own), ['Gil', 'Tor']);
  assert.deepEqual(own.owners.sort(), [girl.id, boy.id].sort());
});

test('homeless adults find room: an old widow with her children first, others with family or friends', () => {
  village();
  const gran = person('Gran', 'f', 70);
  const m = person('Mara', 'f', 45, { parents: [gran.id] }), f = person('Fen', 'm', 46); couple(m, f); gran.kids.push(m.id);
  const h = hut(m, f);
  const stranger = person('Ulf', 'm', 30);
  updateHousing();
  assert.equal(gran.home, h.id, 'the old mother moves in with her daughter');
  assert.equal(stranger.home, 0, 'a stranger is not taken in');
  // A good friend is.
  stranger.rel[m.id] = 50; m.rel[stranger.id] = 50;
  updateHousing();
  assert.equal(stranger.home, h.id);
});

test('helping finish a hut leaves no stale order to start another one', () => {
  village();
  const a = person('Ama', 'f', 30, { know: ['shelter'] }), b = person('Bo', 'm', 31); couple(a, b);
  const home = hut(a, b);
  const [x, y] = findClear(G.shrinePos.x - 6, G.shrinePos.y + 6, 1);
  const s = addObj('site', x, y, { kind: 'hut', need: { wood: 8 }, have: {}, prog: 0, forIds: [], work: 0 });
  a.missing = { wood: 8 }; a.siteId = s.id; a.siteKind = 'hut';
  s.have.wood = 8; completeSite(s);
  assert.ok(!a.siteKind && !a.missing, 'the finished site is forgotten');
  // Even an explicit order to build a hut makes no new site for someone who has a home.
  a.cur = { a: 'build', kind: 'hut' }; runAct(a, 10);
  assert.equal((byType.site || []).length, 0);
  assert.match(a.lastFail.msg, /already had a home/);
  assert.equal(a.home, home.id);
});

test('an empty hut is taken over', () => {
  village();
  const [x, y] = findClear(G.shrinePos.x + 6, G.shrinePos.y + 6, 0);
  const h = addObj('hut', x, y, { owners: [] });
  const a = person('Ama', 'f', 30), b = person('Bo', 'm', 31); couple(a, b);
  updateHousing();
  assert.deepEqual(names(h), ['Ama', 'Bo']);
  assert.deepEqual(h.owners.sort(), [a.id, b.id].sort());
});

test('a couple leaving their parents takes an empty hut instead of building one', () => {
  village();
  const m = person('Mara', 'f', 50), f = person('Fen', 'm', 52); couple(m, f);
  const h1 = hut(m, f);
  const girl = child(m, f, 'Gil', 19), boy = person('Tor', 'm', 20);
  girl.home = boy.home = h1.id; couple(girl, boy);
  const [x, y] = findClear(G.shrinePos.x - 8, G.shrinePos.y + 8, 0);
  const empty = addObj('hut', x, y, { owners: [] });
  updateHousing();
  assert.deepEqual(names(empty), ['Gil', 'Tor']);
  assert.equal(householdsNeedingHuts().length, 0);
});

test('a hut that stands empty for a year falls into ruin', () => {
  village();
  const [x, y] = findClear(G.shrinePos.x + 6, G.shrinePos.y + 6, 0);
  const h = addObj('hut', x, y, { owners: [] });
  updateHousing();
  G.T += YEAR / 2; updateHousing();
  assert.ok(byType.hut.includes(h), 'still standing after half a year');
  G.T += YEAR; updateHousing();
  assert.ok(!byType.hut.includes(h), 'gone after more than a year');
});

test('a family too big for one hut sends a foster child, then the oldest, to relatives', () => {
  village();
  const gran = person('Gran', 'f', 66), m = person('Mara', 'f', 40, { parents: [gran.id] }), f = person('Fen', 'm', 42);
  gran.kids.push(m.id); couple(m, f);
  const h = hut(m, f), hg = hut(gran);
  const orphan = person('Ori', 'm', 6);  // parents unknown, taken in
  orphan.home = h.id; orphan.carer = m.id;
  const kids = [12, 10, 9, 7, 5, 3, 1].map((y, i) => child(m, f, 'K' + i, y));
  kids.forEach(k => { k.home = h.id; });
  assert.equal(residents(h).length, 10);
  updateHousing();
  assert.ok(residents(h).length <= HUT_CAP);
  assert.notEqual(orphan.home, h.id, 'the foster child leaves first');
  assert.equal(kids[0].home, hg.id, 'the oldest goes to live with the grandmother');
  updateHousing();
  assert.equal(kids[0].home, hg.id, 'and stays there');
});

test('no pregnancy when the hut is full of owners and children', () => {
  village();
  const m = person('Mara', 'f', 35), f = person('Fen', 'm', 36); couple(m, f);
  const h = hut(m, f);
  const kids = [12, 10, 8, 6, 4].map((a, i) => child(m, f, 'K' + i, a));
  kids.forEach(k => { k.home = h.id; });
  assert.equal(roomForBaby(m), true, '7 people: room for one more');
  const k6 = child(m, f, 'K6', 1); k6.home = h.id;
  assert.equal(roomForBaby(m), false, '8 people, nobody can leave');
  const adult = child(m, f, 'Big', 18); adult.home = h.id; k6.home = 0;
  assert.equal(roomForBaby(m), true, 'an adult child could make room');
});

test('rules alone for 40 years: never more than 8 in a hut', () => {
  seedRandom(21); createWorld();
  let worst = 0;
  const end = G.T + 40 * YEAR;
  while (G.T < end && G.people.length) {
    stepSim(10);
    if (G.lastHour % 24 === 0) for (const h of byType.hut || []) worst = Math.max(worst, residents(h).length);
  }
  assert.ok(worst <= HUT_CAP, `a hut held ${worst}`);
  assert.ok((byType.hut || []).length >= 2, 'more than one hut was built');
});
