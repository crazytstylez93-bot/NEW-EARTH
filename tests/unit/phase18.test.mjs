// Phase 18, trust in the machine: the Keepers of ORA and the Free, the Hum of Eden (the alien influence the
// Whisperer speaks for), and ORA becoming a myth as those who knew it die.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { YEAR, DAY } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { refreshTech } from '../../src/sim/tech.js';
import { addObj } from '../../src/world/objects.js';
import { FACTIONS, members, attuned, hum, oraTrust, oraStage, oraName, oraText, dailyFactions, factionText, leaderOf } from '../../src/sim/factions.js';
import { tempt } from '../../src/sim/devil.js';
import { eatPink } from '../../src/sim/actions.js';
import { addAnimal } from '../../src/sim/ecology.js';
import { hourlyWildlife } from '../../src/sim/wildlife.js';
import { cast } from '../../src/sim/miracles.js';
import { describe } from '../../src/ai/plan.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { checkDeeds } from '../../src/sim/deeds.js';
import { canDo } from '../../src/sim/planner.js';
import { SFX } from '../../src/audio/sound.js';
import { renderFaith } from '../../src/ui/faith-panel.js';

let nm = 0;
function world(seed = 18) { seedRandom(seed); createWorld(seed); return G; }
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'S' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice(), health: 100 }, extra));
const onlyThese = ps => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const night = () => { while (Math.floor(G.T / 60) % 24 !== 23) G.T += 60; };

test('colonists sort into the Keepers of ORA and the Free; each is founded once it has three members', () => {
  world();
  const keep = [0, 1, 2].map(() => adult({ faith: .9 }));
  const free = [0, 1, 2].map(() => adult({ faith: .1, whispered: 3, hum: .35 }));
  const rest = [0, 1, 2, 3, 4, 5].map(() => adult({ faith: .5 }));
  onlyThese(keep.concat(free, rest));
  dailyFactions();
  assert.equal(members('keepers').length, 3);
  assert.equal(members('free').length, 3);
  assert.ok(G.factions.keepers && G.factions.free);
  assert.ok(keep.includes(leaderOf('keepers')) && free.includes(leaderOf('free')));
  assert.ok(G.chron.some(c => /Keepers of ORA/.test(c.text)) && G.chron.some(c => /call themselves the Free/.test(c.text)));
  // A Keeper whose trust falls below a half leaves; a doubter who has not heard the shadow joins nobody.
  keep[0].faith = .4; rest[0].faith = .1;
  dailyFactions();
  assert.ok(!keep[0].faction);
  assert.ok(!rest[0].faction);
  assert.match(factionText(free[0]), /the Free/);
});

test('the Free will not tend the reactor', () => {
  world();
  const p = adult({ faith: .1, faction: 'free' }), q = adult({ faith: .9, faction: 'keepers' });
  onlyThese([p, q]);
  assert.equal(canDo(p, 'tender'), false);
  assert.equal(canDo(q, 'tender'), true);
  assert.equal(canDo(p, 'builder'), true);
  G.power.brown = true;   // in a brownout they help: they need light too
  assert.equal(canDo(p, 'tender'), true);
});

test('the Hum takes root in those who give in to a whisper or eat the glowfruit; the attuned are spared by stalkers', () => {
  world();
  const p = adult({ faith: 0 });
  onlyThese([p]);
  let n = 0;
  while (!attuned(p) && n++ < 20) { tempt(p, 'doubt'); }
  assert.ok(attuned(p), 'attuned after giving in');
  assert.ok(G.chron.some(c => /hears the Hum of Eden/.test(c.text)));
  const q = adult({ faith: .9 }); onlyThese([p, q]);
  eatPink(q);
  assert.ok(q.hum >= .15);
  // A stalker beside an attuned colonist alone in the dark does not attack.
  onlyThese([p]);
  p.x = G.shrinePos.x + 60; p.y = G.shrinePos.y + 60; p.inside = false;
  G.animals = G.animals.filter(a => a.kind !== 'stalker');
  const s = addAnimal('stalker', p.x + 1, p.y);
  night();
  for (let i = 0; i < 30; i++) { s.x = p.x + 1; s.y = p.y; hourlyWildlife(); G.T += 60; night(); }
  assert.equal(G.stats.mauled || 0, 0);
});

test('the attuned trust ORA less day by day; ORA\'s help wins back some of the Free', () => {
  world();
  const p = adult({ faith: .5, hum: .8 });
  onlyThese([p, adult({ faith: .9 })]);
  dailyFactions();
  assert.ok(p.faith < .5);
  const f = adult({ faith: .2, faction: 'free' }); onlyThese([f, ...G.people]);
  G.lord.grace = 200;
  const before = f.faith;
  for (let i = 0; i < 6; i++) { G.lord.last = {}; cast('archive'); }
  assert.ok(f.faith > before, 'trust won back');
});

test('ORA becomes a myth as those who knew it die', () => {
  world();
  assert.equal(oraStage(), 0);
  assert.match(oraName(), /ship's AI/);
  const kid = adult({ earth: .6 }); onlyThese([kid]);
  assert.equal(oraStage(), 1);
  dailyFactions();
  kid.earth = .3; dailyFactions();
  assert.equal(G.oraStage, 2);
  kid.earth = .02; dailyFactions();
  assert.equal(G.oraStage, 3);
  assert.match(oraName(), /Mother ORA/);
  assert.match(oraText(kid), /Mother ORA/);
  assert.ok(G.chron.some(c => /ORA has become a myth/.test(c.text)));
  checkDeeds();
  assert.ok(G.deeds.myth);
});

test('the AI minds, the Faith tab, the deeds and the sounds know of it all', () => {
  world();
  const keep = [0, 1, 2].map(() => adult({ faith: .9 })), free = [0, 1, 2].map(() => adult({ faith: .1, hum: .7 }));
  onlyThese(keep.concat(free, [0, 1, 2, 3, 4, 5].map(() => adult({ faith: .5 }))));
  dailyFactions();
  const d = describe(free[0]);
  assert.match(d.faction, /Free/); assert.match(d.faction, /Hum/);
  assert.match(describe(keep[0]).knowsOfORA, /Mother ORA/);
  const h = renderFaith();
  assert.match(h, /Trust in ORA/); assert.match(h, /Keepers of ORA/); assert.match(h, /hear the Hum/);
  checkDeeds();
  assert.ok(G.deeds.keepers && G.deeds.free && G.deeds.hum);
  for (const k of ['faction', 'hum', 'myth']) assert.equal(typeof SFX[k], 'function', k);
  assert.ok(oraTrust() > 0 && oraTrust() < 1);
});

test('an old save (version 18) gains the factions', () => {
  world();
  const old = JSON.parse(serialize(G));
  old.version = 18; old.world.v = 18; delete old.world.factions;
  const g = deserialize(JSON.stringify(old));
  assert.equal(g.v, SAVE_VERSION);
  assert.deepEqual(g.factions, {});
});
