// Phase 16, the alien world: new species, plants nobody has eaten, night stalkers, glowmite swarms, snarevines,
// and ORA's encyclopedia.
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
import { SPECIES, PLANTS } from '../../src/data/species.js';
import { codex, note, untested, isSafe, codexText, codexCount } from '../../src/sim/codex.js';
import { tasted, hourlyWildlife, scanLife } from '../../src/sim/wildlife.js';
import { addAnimal } from '../../src/sim/ecology.js';
import { cast } from '../../src/sim/miracles.js';
import { ACTIONS } from '../../src/sim/actions.js';
import { worldRules, describe } from '../../src/ai/plan.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { checkDeeds } from '../../src/sim/deeds.js';

let nm = 0;
function world(seed = 16) { seedRandom(seed); createWorld(seed); return G; }
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'Q' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice(), health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const night = () => { while (Math.floor(G.T / 60) % 24 !== 23) G.T += 60; };
const day = () => { while (Math.floor(G.T / 60) % 24 !== 12) G.T += 60; };

test('the landing zone has the new plants and animals; ORA\'s survey knows the lantern pods and coral berries', () => {
  world();
  for (const s of PLANTS) assert.ok((byType.plant || []).some(o => o.sp === s), s);
  assert.ok(G.animals.some(a => a.kind === 'shellback')); assert.ok(G.animals.some(a => a.kind === 'stalker'));
  const sh = G.shrinePos; assert.ok(G.animals.filter(a => a.kind === 'stalker').every(a => Math.hypot(a.x - sh.x, a.y - sh.y) > 40), 'stalkers start far from the wreck');
  assert.deepEqual(Object.keys(codex()).sort(), ['coral', 'lantern']);
  assert.ok(isSafe('lantern') && isSafe('coral'));
  assert.deepEqual(untested(), []);
});

test('seeing a species writes it into the encyclopedia, with who saw it first', () => {
  world(); const p = adult(); onlyThese(p);
  const o = (byType.plant || []).find(q => q.sp === 'ashpod'); p.x = o.x + 1.5; p.y = o.y + .5;
  G.T += 60 - (G.T % 180); for (let i = 0; i < 3; i++) { G.T += 60; hourlyWildlife(); }
  assert.ok(codex().ashpod, 'ashpod seen'); assert.equal(codex().ashpod.by, p.name);
  assert.deepEqual(untested().includes('ashpod'), true);
  assert.ok(G.chron.some(c => /New in ORA's encyclopedia: Ashpod/.test(c.text)));
  assert.ok(p.mem.some(m => /ashpod/.test(m.text)));
});

test('tasting: sweetroot feeds and can then be dug, ashpod poisons, bloodcap heals', () => {
  world(); const p = adult(); onlyThese(p);
  for (const k of ['sweetroot', 'ashpod', 'bloodcap']) note(k, SPECIES[k].desc, 'X');
  assert.ok(!ACTIONS.gather.params.what.values(p).includes('roots'), 'nobody digs an untested root');
  assert.ok(worldRules(p).includes('"a":"taste"'), 'tasting is offered');
  p.needs.food = 40; assert.equal(tasted(p, 'sweetroot'), 'food'); assert.ok(p.needs.food >= 60); assert.ok(isSafe('sweetroot'));
  assert.ok(ACTIONS.gather.params.what.values(p).includes('roots'), 'now it is gathered');
  const h = p.health; assert.equal(tasted(p, 'ashpod'), 'poison');
  assert.ok(p.health <= h - 20 && (p.ill || p.sickUntil > G.T)); assert.equal(codex().ashpod.safe, false);
  p.injury = { until: G.T + 10 * DAY, sev: 2 }; assert.equal(tasted(p, 'bloodcap'), 'medicine');
  assert.ok(codex().bloodcap.med && p.injury.until < G.T + 10 * DAY);
  assert.ok(ACTIONS.gather.params.what.values(p).includes('bloodcap'));
  assert.deepEqual(untested(), []);
  checkDeeds(); assert.ok(G.deeds.taster != null && G.deeds.poisoned != null);
  assert.match(codexText(), /safe to eat: .*sweetroot/); assert.match(codexText(), /poison: ashpod/);
  assert.match(JSON.stringify(describe(p)), /colonyKnows/);
});

test('a colonist walks to an untested plant and tastes it (taste)', () => {
  world(); const p = adult(); onlyThese(p);
  const o = (byType.plant || []).filter(q => q.sp === 'sweetroot').sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  note('sweetroot', 'seen', 'X'); p.plan = [{ a: 'taste', what: 'sweetroot' }];
  const end = G.T + DAY; while (G.T < end && !isSafe('sweetroot')) stepSim(10);
  assert.ok(isSafe('sweetroot'), `tasted (${Math.round(Math.hypot(o.x - p.x, o.y - p.y))} tiles from the nearest)`);
  assert.ok(!untested().includes('sweetroot'), 'sweetroot is no longer untested');
});

test('ORA\'s scan tells safe plants from poison without anyone tasting them', () => {
  world(); G.lord.grace = 100;
  const o = (byType.plant || []).find(q => q.sp === 'ashpod');
  const found = scanLife(o.x, o.y, 3);
  assert.ok(found.includes('ashpod')); assert.equal(codex().ashpod.safe, false);
  const r = (byType.plant || []).find(q => q.sp === 'sweetroot');
  const res = cast('scan', { x: r.x, y: r.y }); assert.ok(res.ok); assert.match(res.text, /sweetroot \(safe\)/);
  assert.ok(isSafe('sweetroot'));
});

test('a night stalker attacks someone alone in the dark, but not by a fire; a spear can kill it', () => {
  world(); const p = adult(); onlyThese(p); night();
  for (const a of G.animals.slice()) if (a.kind === 'stalker') G.animals.splice(G.animals.indexOf(a), 1);
  p.x = 20.5; p.y = 20.5; while (!G.people.length) ;
  const s = addAnimal('stalker', 21, 20);
  let hurt = false; for (let i = 0; i < 40 && !hurt; i++) { G.T += 60; night(); hourlyWildlife(); hurt = !!p.injury || !p.alive; s.flee = 0; }
  assert.ok(hurt, 'attacked'); assert.ok(codex().stalker && codex().stalker.notes.length >= 2);
  // By a lit fire nobody is taken.
  const q = adult(); onlyThese(q); q.x = 30.5; q.y = 30.5; addObj('fire', 31, 31, { fuel: 50 });
  const s2 = addAnimal('stalker', 31, 29);
  for (let i = 0; i < 40; i++) { G.T += 60; night(); hourlyWildlife(); s2.flee = 0; }
  assert.ok(!q.injury, 'safe by the fire');
  // A spear: sooner or later the stalker dies.
  const r = adult(); onlyThese(r); r.x = 50.5; r.y = 50.5; r.inv.spear = 1; r.skill.hunt = 1;
  const before = G.stats.stalkers || 0;
  for (let i = 0; i < 30 && (G.stats.stalkers || 0) === before; i++) { r.injury = null; r.health = 100; const st = addAnimal('stalker', 51, 50); for (let j = 0; j < 6; j++) { G.T += 60; night(); hourlyWildlife(); st.flee = 0; } }
  assert.ok((G.stats.stalkers || 0) > before, 'killed one');
});

test('the defence field drives stalkers off, and the arc strike kills one', () => {
  world(); G.lord.grace = 200; const sh = G.shrinePos;
  const s = addAnimal('stalker', sh.x + 6, sh.y + 6); const d0 = Math.hypot(s.x - sh.x, s.y - sh.y);
  assert.ok(cast('defence').ok); day(); G.T += 60; hourlyWildlife();
  assert.ok(Math.hypot(s.x - sh.x, s.y - sh.y) > d0, 'pushed away');
  const n = G.animals.filter(a => a.kind === 'stalker').length;
  const r = cast('bolt', { x: s.x, y: s.y }); assert.ok(r.ok); assert.match(r.text, /stalker/);
  assert.equal(G.animals.filter(a => a.kind === 'stalker').length, n - 1);
});

test('glowmites eat stored fruit; smoke drives them off', () => {
  world(); const sh = G.shrinePos;
  const st = addObj('storage', sh.x + 3, sh.y + 3, { inv: { fruit: 40, berries: 20, wood: 10 } });
  G.T = 9 * DAY + 12 * 60;   // summer, midday
  G.swarms = [{ id: 1, x: st.x + .5, y: st.y + .5, until: G.T + DAY, fly: true, dir: 0 }];
  G.T += 60; hourlyWildlife();
  assert.ok(st.inv.fruit < 40 && st.inv.berries < 20 && st.inv.wood === 10);
  assert.ok(codex().glowmite);
  addObj('fire', st.x + 2, st.y, { fuel: 30 });
  G.T += 60; hourlyWildlife();
  assert.equal(G.swarms.length, 0); assert.ok(codex().glowmite.notes.some(n => /Smoke/.test(n.text)));
});

test('a snarevine cuts whoever walks through it; once the colony knows, people watch their step', () => {
  world(); const v = (byType.plant || []).find(o => o.sp === 'snarevine');
  const p = adult(); onlyThese(p);
  let cut = 0;
  for (let i = 0; i < 20; i++) { p.injury = null; p.x = v.x + .5; p.y = v.y + .5; p.path = [[v.x + 1, v.y]]; G.T += 60; hourlyWildlife(); if (p.injury) cut++; }
  assert.ok(cut >= 2, `cut ${cut} times`); assert.equal(codex().snarevine.safe, false);
  let later = 0;
  for (let i = 0; i < 40; i++) { p.injury = null; p.x = v.x + .5; p.y = v.y + .5; p.path = [[v.x + 1, v.y]]; G.T += 60; hourlyWildlife(); if (p.injury) later++; }
  assert.ok(later / 40 < cut / 20, `fewer cuts once known (${later}/40 against ${cut}/20)`);
});

test('a save from Phase 15 (version 16) gains the encyclopedia; old worlds get the plants', () => {
  world(); note('shellback', 'seen', 'X');
  const back = deserialize(serialize(G)); assert.ok(back.codex.shellback);
  const old = JSON.parse(serialize(G)); old.version = 16; old.world.v = 16; delete old.world.codex; delete old.world.swarms;
  const g = deserialize(JSON.stringify(old));
  assert.equal(g.v, SAVE_VERSION); assert.ok(g.codex.lantern && g.swarms);
});

test('ten years from the landing: the colony fills the encyclopedia and learns what is safe', () => {
  world(5);
  const end = G.T + 10 * YEAR; while (G.T < end && G.people.length) stepSim(10);
  assert.ok(G.people.length >= 5, `alive: ${G.people.length}`);
  assert.ok(codexCount() >= 10, `encyclopedia: ${codexCount()}`);
  assert.ok(PLANTS.filter(k => SPECIES[k].test).some(k => codex()[k] && codex()[k].safe !== undefined), 'at least one plant tested');
});
