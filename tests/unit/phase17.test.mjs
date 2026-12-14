// Phase 17, the long road: knowledge up to a new starship, ORA's archive, and the colony's memory of Earth fading
// with each generation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { YEAR } from '../../src/core/time.js';
import { G } from '../../src/state.js';
import { createWorld } from '../../src/sim/world.js';
import { mkPerson } from '../../src/sim/people.js';
import { START_KNOWLEDGE, KNOWLEDGE, ERAS } from '../../src/data/knowledge.js';
import { refreshTech, villageKnows } from '../../src/sim/tech.js';
import { byType, addObj } from '../../src/world/objects.js';
import { giveLore, loreOf, yearlyEarth, dailyEarth, earthWord, earthText, loreText, earthStage } from '../../src/sim/earth.js';
import { canDiscover, ripeIn } from '../../src/sim/research.js';
import { emit } from '../../src/sim/life.js';
import { cast, costOf, MIRACLES, MIRACLE_ORDER } from '../../src/sim/miracles.js';
import { lightR, energyPer, LIGHT_R, PER_FUEL } from '../../src/sim/power.js';
import { planGrowth } from '../../src/sim/growth.js';
import { createSite, completeSite } from '../../src/sim/sites.js';
import { describe } from '../../src/ai/plan.js';
import { serialize, deserialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { checkDeeds } from '../../src/sim/deeds.js';
import { SFX } from '../../src/audio/sound.js';

let nm = 0;
function world(seed = 17) { seedRandom(seed); createWorld(seed); return G; }
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'R' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 4.5, know: START_KNOWLEDGE.slice(), health: 100 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };
const allBefore = era => Object.keys(KNOWLEDGE).filter(k => KNOWLEDGE[k].era < era);

test('the knowledge tree goes on to the stars: four new eras, ending with the starship', () => {
  assert.deepEqual(ERAS.slice(5), ['Machine Age', 'Electric Age', 'Space Age', 'Starfaring']);
  for (const k of ['forging', 'steam', 'electricity', 'engines', 'radio', 'computing', 'rocketry', 'starcharts', 'starship']) assert.ok(KNOWLEDGE[k], k);
  assert.equal(KNOWLEDGE.starship.era, 8);
  // Every prerequisite exists and comes from the same era or an earlier one.
  for (const [k, d] of Object.entries(KNOWLEDGE)) for (const q of d.prereq) { assert.ok(KNOWLEDGE[q], `${k} needs ${q}`); assert.ok(KNOWLEDGE[q].era <= d.era, `${k} before ${q}`); }
  // The chain reaches the starship from the start.
  const need = new Set(), walk = k => { if (need.has(k)) return; need.add(k); KNOWLEDGE[k].prereq.forEach(walk); };
  walk('starship');
  assert.ok(need.has('electricity') && need.has('rocketry') && need.has('computing'));
});

test('the crew remember Earth and what it knew of their trade; their children less, their grandchildren less again', () => {
  world();
  const crew = G.people.filter(p => p.crew);
  assert.equal(crew.length, 5);
  for (const p of crew) assert.equal(p.earth, 1);
  const jonah = crew.find(p => p.trade === 'engineer');
  assert.equal(loreOf(jonah, 'electricity'), 1);
  assert.equal(loreOf(jonah, 'steam'), 1);
  // A child born to the crew knows Earth from them.
  const [m, f] = [crew.find(p => p.sex === 'm'), crew.find(p => p.sex === 'f')];
  const kid = adult({ born: G.T - 9 * YEAR, parents: [f.id, m.id] }); kid.earth = undefined;
  
  emit('birth', kid, f);
  assert.equal(kid.earth, .6);
  assert.match(earthText(kid), /parents came from/);
  // Once a year parents tell their children what they remember, weaker each time.
  m.kids.push(kid.id);
  yearlyEarth();
  assert.equal(loreOf(kid, LORE_ONE(m)), .6);
  assert.match(loreText(kid), /well enough/);
});
const LORE_ONE = p => Object.keys(p.lore)[0];

test('lore lets someone work a thing out sooner, as a hint from ORA would', () => {
  world();
  const known = allBefore(6);
  const a = adult({ know: known.slice() }), b = adult({ know: known.slice() });
  onlyThese(a, b);
  G.society = { stage: 2 }; for (let i = 0; i < 120; i++) adult({ know: START_KNOWLEDGE.slice() });
  G.pmap = new Map(G.people.map(p => [p.id, p])); refreshTech();
  G.tech = G.tech || {};
  for (const q of KNOWLEDGE.electricity.prereq) G.tech[q] = { t: G.T - 120 * YEAR };   // learnt 120 years ago: half of what era 6 needs
  assert.ok(ripeIn('electricity', false).years > 0);
  assert.equal(canDiscover(a, 'electricity'), false);
  b.lore = { electricity: 1 };
  assert.equal(canDiscover(b, 'electricity'), true);
});

test('the literate write down what they remember of Earth, and readers keep some of it', () => {
  world();
  const crew = G.people.find(p => p.trade === 'engineer');
  crew.know.push('pictograms', 'writing');
  const reader = adult({ know: START_KNOWLEDGE.concat(['pictograms', 'writing']) });
  refreshTech();
  assert.ok(villageKnows('writing'));
  yearlyEarth();
  assert.ok(G.earthBooks.electricity && G.earthBooks.steam);
  assert.equal(loreOf(reader, 'electricity'), .3);
  assert.ok(G.chron.some(c => /wrote down what the crew remembered/.test(c.text)));
});

test('Earth fades from memory: stages, and lore that nobody holds any more is lost', () => {
  world();
  assert.equal(earthWord(), 'remembered');
  dailyEarth();
  const kid = adult({ earth: .36, lore: { steam: .2 } });
  onlyThese(kid);
  assert.equal(earthWord(), 'stories');
  dailyEarth();
  assert.ok(G.chron.some(c => /grandparents' stories/.test(c.text)));
  kid.earth = .01; kid.lore = {};
  assert.equal(earthWord(), 'forgotten');
  dailyEarth();
  assert.ok(G.loreLost.steam !== undefined, 'steam lost');
  assert.ok(G.loreLost.electricity !== undefined, 'electricity lost');
  assert.ok(G.chron.some(c => /Nobody remembers Earth any more/.test(c.text)));
  assert.equal(earthStage(), 4);
});

test('ORA opens the archive: the three most curious learn of the next step', () => {
  world();
  assert.ok(MIRACLE_ORDER.includes('archive') && MIRACLES.archive && SFX.miracle.archive);
  G.lord.grace = 200;
  const before = G.people.map(p => Object.keys(p.hints || {}).length + p.know.length);
  const r = cast('archive');
  assert.ok(r.ok, r.text);
  assert.match(r.text, /archive/);
  const after = G.people.map(p => Object.keys(p.hints || {}).length + p.know.length);
  assert.ok(after.filter((n, i) => n > before[i]).length >= 1 && after.filter((n, i) => n > before[i]).length <= 3);
  assert.equal(G.lord.archived, 1);
  checkDeeds();
  assert.ok(G.deeds.archive);
});

test('electricity doubles the reach of the lights and the energy from fuel; computing makes ORA cheaper', () => {
  world();
  assert.equal(lightR(), LIGHT_R); assert.equal(energyPer(), PER_FUEL);
  const base = costOf('archive');
  const e = adult({ know: allBefore(8) }); refreshTech();
  assert.ok(villageKnows('electricity') && villageKnows('computing'));
  assert.equal(lightR(), LIGHT_R * 2); assert.equal(energyPer(), PER_FUEL * 2);
  assert.ok(costOf('archive') < base);
});

test('a colony that knows how to build a starship lays out a shipyard; when it stands the chronicle says so', () => {
  world();
  const e = adult({ know: Object.keys(KNOWLEDGE) }); refreshTech();
  const shed = addObj('storage', G.shrinePos.x - 6, G.shrinePos.y + 8, { inv: { metal: 200, parts: 30, stone: 100, wood: 100 } });
  assert.ok(shed);
  planGrowth({});
  const site = (byType.site || []).find(s => s.kind === 'shipyard');
  assert.ok(site, 'shipyard site');
  completeSite(site, e);
  assert.ok((byType.shipyard || []).length);
  assert.ok(G.firsts.starship);
  assert.ok(G.chron.some(c => /new starship stands/.test(c.text)));
  checkDeeds();
  assert.ok(G.deeds.starship);
});

test('the AI minds hear what each person knows of Earth', () => {
  world();
  const jonah = G.people.find(p => p.trade === 'engineer');
  const d = describe(jonah);
  assert.match(d.earth, /born on Earth/);
  assert.match(d.rememberedFromEarth, /electricity \(clearly\)/);
});

test('an old save (version 17) learns of Earth: the crew remember it, their descendants less', () => {
  world();
  const kid = adult({ gen: 2 }); 
  const old = JSON.parse(serialize(G));
  old.version = 17; old.world.v = 17;
  for (const p of old.world.people) { delete p.earth; delete p.lore; }
  const g = deserialize(JSON.stringify(old));
  assert.equal(g.v, SAVE_VERSION);
  const crew = g.people.filter(p => p.crew), k2 = g.people.find(p => p.name === kid.name);
  assert.ok(crew.every(p => p.earth === 1 && p.lore));
  assert.equal(k2.earth, .36);
});

test('nobody courts someone fifteen years older or younger (a small colony died out that way)', async () => {
  const { courtPlan } = await import('../../src/sim/behaviour.js');
  world();
  const boy = adult({ sex: 'm', born: G.T - 18 * YEAR }), old = adult({ sex: 'f', born: G.T - 47 * YEAR }), girl = adult({ sex: 'f', born: G.T - 20 * YEAR });
  onlyThese(boy, old);
  assert.equal(courtPlan(boy), null);
  onlyThese(boy, old, girl);
  assert.equal(courtPlan(boy)[0].to, girl.id);
});
