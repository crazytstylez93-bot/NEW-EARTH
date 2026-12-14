// Phase 15, Power: ORA runs on a bioreactor in the wreck. Biomass in, energy out; brownouts when it runs dry;
// reactor tenders; electric light; ORA's machine powers (scan, analyse, warn, fabricate, drone, defence, wake).
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { byType, addObj } from '../../src/world/objects.js';
import { SLEEPERS } from '../../src/data/colony.js';
import { P, feed, dailyPower, burnRate, fuelCap, fuelPer, brownout, litHomes, toolBonus, warned, shielded, PER_FUEL, TRICKLE, LIGHT_R } from '../../src/sim/power.js';
import { MIRACLES, MIRACLE_ORDER, cast, whyNot, graceCap } from '../../src/sim/miracles.js';
import { jobQuotas, jobPlan } from '../../src/sim/planner.js';
import { workSpeed } from '../../src/sim/skills.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { worldRules } from '../../src/ai/plan.js';
import { startConvo } from '../../src/ai/shrine.js';
import { updateDevil } from '../../src/sim/devil.js';

let nm = 0;
function world(seed = 15) { seedRandom(seed); createWorld(seed); G.shrineBuilt = true; return G; }
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'P' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice(), health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const store = () => (byType.storage && byType.storage[0]) || addObj('storage', G.shrinePos.x + 3, G.shrinePos.y + 3, { inv: {} });

test('the reactor burns fuel into energy every day; the terminal and lights cost a little; the cells have a cap', () => {
  world();
  const pw = P(); assert.equal(pw.fuel, 40); assert.equal(pw.sleepers, SLEEPERS.length);
  assert.equal(burnRate(), 3 + Math.floor(G.people.length / 15));
  G.lord.grace = 0; const f0 = pw.fuel;
  const gained = dailyPower(graceCap());
  assert.equal(pw.fuel, f0 - burnRate());
  assert.ok(gained > 0 && gained <= burnRate() * PER_FUEL + TRICKLE, `net energy ${gained}`);
  for (let i = 0; i < 300; i++) { pw.fuel = 100; dailyPower(graceCap()); }
  assert.equal(G.lord.grace, graceCap(), 'the cells fill up to the cap and no further');
});

test('feeding the reactor fills it up to its cap; the first feed is written in the chronicle', () => {
  world(); const p = G.people[0], pw = P();
  assert.equal(feed(p, 30), 30); assert.equal(pw.fuel, 70);
  assert.ok(G.chron.some(c => /first load of biomass/.test(c.text)));
  const n = feed(p, 500); assert.equal(n, fuelCap() - 70); assert.equal(pw.fuel, fuelCap());
  assert.equal(feed(p, 5), 0, 'a full reactor takes no more');
});

test('biofuel doubles what biomass gives and how much the reactor holds', () => {
  world(); assert.equal(fuelCap(), 120); assert.equal(fuelPer(), 1);
  for (const p of G.people) p.know.push('biofuel'); refreshTech();
  assert.equal(fuelCap(), 240); assert.equal(fuelPer(), 2);
  P().fuel = 0; feed(G.people[0], 10); assert.equal(P().fuel, 20);
});

test('when fuel and energy run out there is a brownout: the terminal goes dark, no powers; feeding brings it back', () => {
  world(); const pw = P(); pw.fuel = 0; G.lord.grace = 0;
  dailyPower(graceCap());
  assert.ok(brownout()); assert.equal(pw.brownouts, 1);
  assert.ok(G.chron.some(c => /Brownout/.test(c.text)));
  assert.match(whyNot('scan', { x: 10, y: 10 }), /Brownout/);
  assert.deepEqual(litHomes(), [], 'the lights are out');
  G.convo = null; startConvo(G.people[0].id); assert.equal(G.convo, null, 'nobody can be called to a dark terminal');
  feed(G.people[0], 12);
  assert.ok(!brownout(), 'fed, the reactor hums again');
  assert.ok(G.chron.some(c => /hums again/.test(c.text)));
});

test('the planner puts a reactor tender to work when the fuel is low, and two in a brownout', () => {
  world(); const ps = Array.from({ length: 10 }, () => adult()); onlyThese(...ps);
  P().fuel = fuelCap(); assert.equal(jobQuotas(ps).q.tender, 0, 'a full reactor needs nobody');
  P().fuel = 10; assert.ok(jobQuotas(ps).q.tender >= 1, 'a low one needs a tender');
  P().brown = true; const r = jobQuotas(ps);
  assert.equal(r.q.tender, 2); assert.ok(r.needs.some(n => /reactor/.test(n)));
  const t = ps[0]; t.job = 'tender';
  assert.deepEqual(jobPlan(t).map(a => a.a), ['gather', 'fuel_reactor']);
  t.inv.biomass = 8; assert.deepEqual(jobPlan(t).map(a => a.a), ['fuel_reactor']);
});

test('a colonist cuts biomass and carries it to the reactor', () => {
  world(); const p = adult(); onlyThese(p); P().fuel = 0;
  p.plan = [{ a: 'gather', what: 'biomass', n: 8 }, { a: 'fuel_reactor' }];
  const end = G.T + 2 * DAY;
  while (G.T < end && P().fed === 0) stepSim(10);
  assert.ok(P().fed > 0, 'the reactor was fed');
  assert.ok(p.mem.some(m => /biomass into the reactor/.test(m.text)));
  assert.ok(worldRules(p).includes('fuel_reactor'));
});

test('homes near the wreck get electric light while the power is on and the lights are switched on', () => {
  world();
  const near = (byType.hut || []).filter(h => Math.hypot(h.x - G.shrinePos.x, h.y - G.shrinePos.y) <= LIGHT_R);
  assert.equal(litHomes().length, near.length);
  P().lights = false; assert.equal(litHomes().length, 0);
});

test('scan and analyse: ORA reads the land and a sick colonist', () => {
  world(); G.lord.grace = 100;
  const r = cast('scan', { x: G.shrinePos.x, y: G.shrinePos.y });
  assert.ok(r.ok, r.text); assert.match(r.text, /Scan:/); assert.equal(P().scans.length, 1);
  const p = G.people[0]; p.ill = { kind: 'fever', until: G.T + 10 * DAY };
  assert.ok(cast('analyse', p).ok);
  assert.ok(p.ill.until <= G.T + 5 * DAY + 1, 'the illness passes twice as fast');
  G.T += 5 * DAY; dailyPower(graceCap()); assert.equal(P().scans.length, 0, 'scans fade from the map');
});

test('a storm warning and a defence field last their days; the field keeps the Whisperer away', () => {
  world(); G.lord.grace = 200;
  assert.ok(cast('warn').ok); assert.ok(warned()); G.lord.last.warn = -1e9; assert.match(whyNot('warn'), /already/);
  assert.ok(cast('defence').ok); assert.ok(shielded());
  G.contacted = true; G.contactT = 0; Object.assign(G.devil, { on: true, state: 'away', nextT: G.T });
  updateDevil(10); assert.equal(G.devil.state, 'away'); assert.ok(G.devil.nextT >= P().shieldUntil);
  G.T += 19 * DAY; assert.ok(!warned() && !shielded());
});

test('fabricating tools takes hull metal and parts and makes all work faster, up to a quarter', () => {
  world(); G.lord.grace = 500; const p = G.people[0];
  for (const s of byType.storage || []) { s.inv.metal = 0; s.inv.parts = 0; } for (const q of G.people) { q.inv.metal = 0; q.inv.parts = 0; }
  assert.match(whyNot('fabricate'), /Needs 4 hull metal/);
  store().inv.metal = 40; store().inv.parts = 20;
  const before = workSpeed(p, 'build');
  assert.ok(cast('fabricate').ok);
  assert.equal(store().inv.metal, 36); assert.equal(store().inv.parts, 18);
  assert.ok(Math.abs(workSpeed(p, 'build') / before - 1.05) < 1e-9);
  for (let i = 0; i < 9; i++) P().tools.push(G.T);
  assert.equal(toolBonus(), .25);
  G.T += 3 * YEAR + DAY; dailyPower(graceCap()); assert.equal(toolBonus(), 0, 'tools wear out after three years');
});

test('the survey drone charts the lands round Eden', () => {
  world(); G.lord.grace = 100;
  const k0 = Object.keys(G.world.charted).length;
  const r = cast('drone'); assert.ok(r.ok, r.text);
  assert.ok(Object.keys(G.world.charted).length >= k0 + 40);
  assert.ok(G.world.known['3,3'] || G.world.known['-3,-3'] || Object.keys(G.world.known).length >= 40);
});

test('waking a sleeper costs energy and ship parts and brings a new colonist out of the pod', () => {
  world(); G.lord.grace = 200;
  for (const s of byType.storage || []) s.inv.parts = 0; for (const q of G.people) q.inv.parts = 0;
  assert.match(whyNot('wake'), /3 ship parts/);
  store().inv.parts = 3;
  const n = G.people.length, r = cast('wake');
  assert.ok(r.ok, r.text);
  assert.equal(G.people.length, n + 1); assert.equal(P().sleepers, SLEEPERS.length - 1); assert.equal(P().woken, 1);
  const p = G.people[n]; assert.equal(p.name, SLEEPERS[0].name); assert.ok(p.crew); assert.ok(p.know.includes(SLEEPERS[0].know[0]));
  assert.equal(store().inv.parts, 0);
  assert.ok(p.mem.some(m => /cryo pod/.test(m.text)));
  G.lord.last.wake = -1e9; P().sleepers = 0; store().inv.parts = 9; assert.match(whyNot('wake'), /Every sleeper/);
});

test('every new power is in the bar, with a name, an icon, a cost and machine words', () => {
  for (const id of ['scan', 'analyse', 'warn', 'fabricate', 'drone', 'defence', 'wake']) {
    assert.ok(MIRACLE_ORDER.includes(id), id); const m = MIRACLES[id];
    assert.ok(m.name && m.icon && m.cost > 0 && m.wait > 0 && m.desc, id);
  }
  assert.equal(MIRACLE_ORDER.length >= 15, true);
});

test('a save from Phase 14 (version 15) gains the reactor and the sleepers', () => {
  world(); P().fuel = 77;
  const back = deserialize(serialize(G)); assert.equal(back.power.fuel, 77);
  const old = JSON.parse(serialize(G)); old.version = 15; old.world.v = 15; delete old.world.power;
  const g = deserialize(JSON.stringify(old));
  assert.ok(SAVE_VERSION >= 16); assert.equal(g.v, SAVE_VERSION);
  assert.equal(g.power.fuel, 40); assert.equal(g.power.sleepers, 6);
});

test('ten years from the landing: the reactor is fed, the colony keeps its power', () => {
  world(3);
  const end = G.T + 10 * YEAR;
  while (G.T < end && G.people.length) stepSim(10);
  const pw = P();
  assert.ok(pw.fed > 100, `fed ${pw.fed}`);
  assert.ok(!pw.brown, 'no brownout at the end');
  assert.ok(G.lord.grace > 0);
});
