// Phase 3: the pace of history, houses and lineage, inheritance, leaders, customs, crimes and judgement,
// trade, culture (places, stories, festivals) and the council's AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seedRandom } from '../../src/core/util.js';
import { DAY, YEAR } from '../../src/core/time.js';
import { G, hooks } from '../../src/state.js';
import { createWorld, stepSim } from '../../src/sim/world.js';
import { mkPerson, die, birth } from '../../src/sim/people.js';
import { START_KNOWLEDGE } from '../../src/data/knowledge.js';
import { runAct } from '../../src/sim/actions.js';
import { afterWork } from '../../src/sim/work.js';
import { refreshTech } from '../../src/sim/tech.js';
import { rec, canDiscover, ripeIn, techStatus, MATURE } from '../../src/sim/research.js';
import { dailyClans, clanList, heirOf, clanRel, feuds, CLAN_SPLIT } from '../../src/sim/clans.js';
import { initSociety, updateLeaders, stealFrom, strike, rulesDecision, applyDecision, openCases, normW, repOf, priorOffences, CHIEF_AT, COUNCIL_AT, standing } from '../../src/sim/society.js';
import { barter, worth, VALUE, barterWish } from '../../src/sim/trade.js';
import { initCulture, dailyCulture, tellStory, storyText, festivalToday, foundFestival, word, placeName } from '../../src/sim/culture.js';
import { readCouncil, councilPrompt } from '../../src/ai/council.js';
import { jobQuotas } from '../../src/sim/planner.js';
import { deserialize, serialize, SAVE_VERSION } from '../../src/persist/migrate.js';
import { objById } from '../../src/world/objects.js';

function world(seed = 11) { seedRandom(seed); createWorld(); G.T = 30 * YEAR + 3 * DAY + 10 * 60; return G; }
let nm = 0;
const adult = (extra = {}) => mkPerson(Object.assign({ name: 'Q' + (++nm), sex: nm % 2 ? 'm' : 'f', born: G.T - 30 * YEAR, x: G.shrinePos.x + .5, y: G.shrinePos.y + 3.5, know: START_KNOWLEDGE.slice(), gen: 1 }, extra));
const onlyThese = (...ps) => { G.people = ps; G.pmap = new Map(ps.map(p => [p.id, p])); refreshTech(); };

test('the pace of history: ideas need time to settle, later eras need a chief or a council', () => {
  world();
  const p = adult({ know: START_KNOWLEDGE.concat(['rope', 'counting', 'art']) }); onlyThese(p);
  Object.assign(rec('rope'), { t: G.T - 2 * YEAR });
  assert.ok(!canDiscover(p, 'nets'), 'cordage known for 2 years is not enough for nets');
  assert.ok(Math.abs(ripeIn('nets').years - (MATURE[1] - 2)) < .01);
  assert.equal(techStatus('nets').s, 'ripening');
  assert.match(techStatus('nets').why, /years of cordage/);
  p.hints = { nets: .5 };
  assert.ok(canDiscover(p, 'nets') === (MATURE[1] / 2 <= 2), 'a hint from the Voice halves the wait');
  G.T += MATURE[1] * YEAR; delete p.hints;
  assert.ok(canDiscover(p, 'nets'));
  // Picture signs (Bronze Age) need a chief and 30 people, however long the village has counted.
  Object.assign(rec('counting'), { t: 0 }); Object.assign(rec('art'), { t: 0 });
  G.T += 200 * YEAR;
  assert.ok(!canDiscover(p, 'pictograms'));
  assert.match(techStatus('pictograms').why, /chief/);
  G.society.stage = 1; for (let i = 0; i < 30; i++) G.people.push(adult({ know: [] }));
  assert.ok(canDiscover(p, 'pictograms'));
});

test('houses: the children of the first couple found houses; children belong to the father\'s house', () => {
  world();
  const [a, e] = G.people;
  const kid = mkPerson({ name: 'Kain', sex: 'm', born: G.T - 17 * YEAR, parents: [e.id, a.id], x: a.x, y: a.y });
  const girl = mkPerson({ name: 'Lea', sex: 'f', born: G.T - 18 * YEAR, parents: [e.id, a.id], x: a.x, y: a.y });
  dailyClans();
  assert.equal(kid.gen, 1); assert.ok(kid.clan && girl.clan && kid.clan !== girl.clan);
  assert.equal(a.clan || 0, 0, 'Adam has no house of his own');
  const wife = adult({ gen: 1, clan: girl.clan });
  wife.preg = { due: G.T, father: kid.id }; kid.partner = wife.id; wife.partner = kid.id;
  birth(wife);
  const baby = G.people.at(-1);
  assert.equal(baby.clan, kid.clan); assert.equal(baby.gen, 2);
  assert.ok(clanList().some(c => c.id === kid.clan && c.head === kid));
});

test('a large house splits: the elder with most descendants founds a branch', () => {
  world();
  const head = adult({ born: G.T - 70 * YEAR }); const branch = adult({ born: G.T - 50 * YEAR });
  onlyThese(head, branch); dailyClans();
  const c = head.clan; branch.clan = c;
  let parent = branch;
  for (let i = 0; i < CLAN_SPLIT + 2; i++) {
    const k = mkPerson({ name: 'D' + i, sex: 'm', born: G.T - 10 * YEAR, parents: [parent.id], clan: c, gen: 2, x: head.x, y: head.y });
    parent.kids.push(k.id); if (i % 8 === 7) parent = k;
  }
  dailyClans();
  assert.notEqual(branch.clan, c, 'the branch has its own house');
  assert.ok(G.clans[branch.clan].parent === c);
  assert.ok(G.people.filter(p => p.clan === branch.clan).length > 8);
});

test('inheritance: belongings go to the partner, then the eldest child; an empty hut to the heir', () => {
  world();
  const [a, e] = G.people;
  a.inv = { spear: 1, wood: 4 };
  assert.equal(heirOf(a), e);
  die(a, 'old age');
  assert.equal(e.inv.spear, 1); assert.equal(e.inv.wood, 4);
  const son = mkPerson({ name: 'Set', sex: 'm', born: G.T - 25 * YEAR, parents: [e.id], x: e.x, y: e.y }); e.kids.push(son.id);
  const hut = { id: 999, type: 'hut', owners: [e.id] }; e.home = 999;
  objById.set(999, hut);
  e.inv = { jar: 2 };
  assert.equal(heirOf(e), son);
  die(e, 'old age');
  assert.equal(son.inv.jar, 2);
  assert.equal(son.home, 999); assert.deepEqual(hut.owners, [son.id]);
  objById.delete(999);
});

test('leaders: elders, then a chief when the band grows, a council once three houses are big enough', () => {
  world();
  const ps = []; for (let i = 0; i < CHIEF_AT; i++) ps.push(adult({ born: G.T - (20 + i * 3) * YEAR }));
  onlyThese(...ps); initSociety();
  updateLeaders();
  assert.equal(G.society.stage, 1); assert.ok(G.society.chief);
  const chief = G.pmap.get(G.society.chief);
  assert.ok(G.society.elders.length >= 2);
  die(chief, 'illness'); updateLeaders();
  assert.ok(G.society.chief && G.society.chief !== chief.id, 'a new chief');
  // Three houses with three adults each and 30 adults: a council.
  while (G.people.length < COUNCIL_AT) G.people.push(adult());
  G.pmap = new Map(G.people.map(p => [p.id, p]));
  G.people.forEach((p, i) => p.clan = 1 + (i % 3));
  for (const id of [1, 2, 3]) G.clans[id] = { id, name: 'House ' + id, founded: 0, color: '#fff' };
  updateLeaders();
  assert.equal(G.society.stage, 2); assert.ok(G.society.council.length >= 3);
});

test('theft: seen thieves are judged; the first case makes a custom; punishments grow; the worst are driven out', () => {
  world();
  const thief = adult({ traits: { kind: .1, brave: .5, curious: .5, social: .5, temper: .5 } }), victim = adult(), w = adult();
  const crowd = []; for (let i = 0; i < CHIEF_AT; i++) crowd.push(adult());
  onlyThese(thief, victim, w, ...crowd); initSociety(); updateLeaders();
  thief.x = victim.x = w.x; thief.y = victim.y = w.y;
  const r0 = repOf(thief);
  let caught = 0;
  for (let i = 0; i < 4; i++) {
    victim.inv.fish = 6;
    let out = null; for (let k = 0; k < 30 && !(out && out.seen); k++) { victim.inv.fish = 6; out = stealFrom(thief, victim, 'fish', 2); }
    assert.ok(out.seen); caught++;
    const d = rulesDecision();
    assert.ok(d.rulings.length >= 1);
    applyDecision(d);
    if (!G.people.includes(thief)) break;
  }
  assert.ok(G.society.norms.steal, 'a custom against stealing');
  assert.ok(normW('steal') > .35, 'upheld, it grows stronger');
  assert.ok(repOf(thief) < r0);
  const vs = G.society.cases.filter(c => c.a === thief.id).map(c => c.verdict);
  assert.ok(vs.length >= 3);
  assert.ok(['restitution', 'labour', 'shame', 'exile'].includes(vs.at(-1)), 'the punishment grows: ' + vs);
  // Keep going until driven out.
  for (let i = 0; i < 4 && G.people.includes(thief); i++) { victim.inv.fish = 6; let o; do { victim.inv.fish = 6; o = stealFrom(thief, victim, 'fish', 1); } while (!o.seen); applyDecision(rulesDecision()); }
  assert.ok(!G.people.includes(thief), 'driven out');
  assert.ok(G.gone.some(g => g.id === thief.id));
  assert.ok(G.chron.some(c => /driven out/.test(c.text)));
});

test('a blow in anger is a case of violence; between houses it makes bad blood', () => {
  world();
  const a = adult({ clan: 1 }), b = adult({ clan: 2 }), w = adult();
  G.clans[1] = { id: 1, name: 'House A', founded: 0 }; G.clans[2] = { id: 2, name: 'House B', founded: 0 };
  onlyThese(a, b, w); initSociety();
  const h = b.health;
  strike(a, b);
  assert.ok(b.health < h);
  assert.equal(openCases()[0].kind, 'violence');
  assert.ok(clanRel(1, 2) < 0);
  strike(a, b); strike(a, b);
  assert.ok(feuds().length === 1, 'a feud');
  const bad = clanRel(1, 2);
  applyDecision({ mediate: true });
  assert.ok(clanRel(1, 2) >= bad + 30, 'the leaders make peace');
});

test('barter: fair deals happen, unfair ones are refused; needs make offers', () => {
  world();
  const hunter = adult({ job: 'hunter', know: START_KNOWLEDGE.concat(['counting', 'markets', 'measures']) }), maker = adult({ know: START_KNOWLEDGE.concat(['counting', 'measures']) });
  onlyThese(hunter, maker);
  for (const k in G.market.mult) G.market.mult[k] = 1;            // prices at normal (Phase 12 makes scarce things dearer)
  hunter.inv = { smoked: 8 }; maker.inv = { spear: 3 };
  const w = barterWish(hunter);
  assert.ok(w && w.want === 'spear' && w.to === maker.id && w.give === 'smoked');
  assert.equal(worth(hunter, 'spear', 1), VALUE.spear, 'with weights and measures, values are exact');
  assert.equal(barter(hunter, maker, 'smoked', 1, 'spear', 1), 'refused');
  assert.equal(barter(hunter, maker, w.give, w.n, w.want, w.m), 'done');
  assert.equal(hunter.inv.spear, 1); assert.ok(maker.inv.smoked >= 2);
  assert.ok(G.trades >= 1 && G.chron.some(c => /first trade/.test(c.text)));
});

test('the leaders\' project shifts hands between jobs', () => {
  world();
  const ps = []; for (let i = 0; i < 20; i++) ps.push(adult({ know: START_KNOWLEDGE.concat(['drying', 'smoking']) }));
  onlyThese(...ps); initSociety();
  const before = jobQuotas(ps).q;
  G.society.project = { k: 'winter', t: G.T };
  const after = jobQuotas(ps).q;
  assert.ok(after.keeper + after.woodcutter >= before.keeper + before.woodcutter);
  assert.ok(after.keeper >= 1);
});

test('stories drift as they are retold, unless written; places get names in the village\'s own words', () => {
  world();
  const teller = adult({ know: START_KNOWLEDGE.concat(['language']) }), l1 = adult(), l2 = adult();
  onlyThese(teller, l1, l2); initCulture(); dailyCulture();
  const s = G.culture.stories[0];
  assert.equal(s.kind, 'founding');
  const first = storyText(s);
  for (let i = 0; i < 300; i++) tellStory(teller, [l1, l2]);
  assert.ok(s.told >= 300 && s.changed > 0);
  assert.notEqual(storyText(s), first);
  assert.equal(storyText(s, true), first, 'the first telling is remembered in the record');
  assert.ok(l1.stories.includes(s.id));
  s.written = G.T; const c = s.changed; for (let i = 0; i < 200; i++) tellStory(teller, [l1]);
  assert.equal(s.changed, c, 'written stories do not change');
  const w = word(); assert.ok(w.length >= 3 && /^[A-Z]/.test(w));
  for (const p of [teller, l1, l2]) { p.x = 56; p.y = 46; }
  for (let i = 0; i < 400 && !G.culture.places.find(p => p.k === 'lake').name; i++) dailyCulture();
  const lake = G.culture.places.find(p => p.k === 'lake');
  assert.ok(lake.name && /Lake/.test(placeName(lake)));
});

test('festivals: founded by the leaders, held on their day, and people celebrate', () => {
  world();
  const ps = []; for (let i = 0; i < 16; i++) ps.push(adult());
  onlyThese(...ps); initSociety(); initCulture();
  G.society.stage = 1;
  const d = rulesDecision();
  assert.ok(d.festival, 'the leaders want a festival');
  applyDecision(d);
  const f = G.culture.festivals[0];
  assert.ok(f && f.name);
  G.T = Math.floor(G.T / YEAR) * YEAR + (f.season * 9 + f.day) * DAY + 17 * 60;
  assert.ok(festivalToday());
  const p = ps[0]; p.cur = { a: 'celebrate' };
  for (let i = 0; i < 40; i++) { G.T += 5; runAct(p, 5); }
  assert.ok(p.needs.social > 60);
});

test('the council\'s AI: its answer is checked, and the rules fill in', () => {
  world();
  const ps = []; for (let i = 0; i < CHIEF_AT; i++) ps.push(adult());
  onlyThese(...ps); initSociety(); updateLeaders();
  const t = adult(); G.people.push(t); G.pmap.set(t.id, t);
  ps[1].inv.fish = 5; t.x = ps[1].x; t.y = ps[1].y;
  let o; do { ps[1].inv.fish = 5; o = stealFrom(t, ps[1], 'fish', 2); } while (!o.seen);
  const d = rulesDecision();
  const prompt = councilPrompt(d);
  assert.match(prompt, /OPEN CASES/); assert.match(prompt, /theft/);
  const dec = readCouncil({ project: 'nonsense', rulings: [{ case: 999, verdict: 'exile' }, { case: openCases()[0].id, verdict: 'warn', why: 'first time' }], norm: 'steal', festival: { kind: 'bogus' }, speech: 'Be good.' }, d);
  assert.equal(dec.project, d.project, 'an unknown project falls back to the rules');
  assert.equal(dec.rulings.length, 1, 'unknown cases dropped');
  assert.equal(dec.norm, 'steal');
  applyDecision(dec, d);
  assert.equal(G.society.cases.at(-1).verdict, 'warn');
  assert.equal(G.society.speech, 'Be good.');
  // Exile is refused for a first offence, whoever asks.
  do { ps[1].inv.fish = 5; o = stealFrom(t, ps[1], 'fish', 2); } while (!o.seen);
  applyDecision({ rulings: [{ case: openCases()[0].id, verdict: 'exile' }] });
  assert.ok(G.people.includes(t)); assert.equal(G.society.cases.at(-1).verdict, 'shame');
});

test('saves: the current version keeps society; a version 6 save gets houses and leaders once it runs', () => {
  world();
  for (let i = 0; i < 400; i++) stepSim(10);
  const g = deserialize(serialize(G));
  assert.equal(g.v, SAVE_VERSION); assert.ok(g.society && g.culture && g.clans);
  const old = JSON.parse(serialize(G)); old.version = 6; old.world.v = 6;
  delete old.world.society; delete old.world.culture; delete old.world.clans;
  for (const p of old.world.people) { delete p.rep; delete p.stories; delete p.clan; }
  const m = deserialize(JSON.stringify(old));
  assert.equal(m.v, SAVE_VERSION); assert.ok(m.people.every(p => p.rep === 50 && Array.isArray(p.stories)));
});
