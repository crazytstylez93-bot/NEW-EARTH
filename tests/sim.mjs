// Headless simulation harness: runs the world on rules alone (no AI) and reports how it develops.
//
//   npm run sim                         100 years, seed 1
//   npm run sim -- --years 50 --seeds 1,2,3 --every 5
//   npm run sim -- --save tests/fixtures/v2-save.json   continue from a save file
//   npm run sim -- --lord 4             the Lord answers a prayer every 4 days (canned words, keyword reading)
//   npm run sim -- --saveat 100,120     also write saves at those years, to continue or profile from later
//   npm run sim -- --powers 2           the Lord looks every 2 days for a reason to work a miracle (Phase 10)
//   npm run sim -- --teach a,b@40       at year 40 every adult learns these
//   CHRON='starship|beacon' npm run sim  also print the chronicle lines matching that pattern (the last 500 kept)
//
// Exits with code 1 if any run dies out before the end, so it can be used as a survival check.
import fs from 'fs';
import { warned } from '../src/sim/power.js';
import { seedRandom } from '../src/core/util.js';
import { YEAR, yearOf } from '../src/core/time.js';
import { G, age } from '../src/state.js';
import { eraReached } from '../src/sim/research.js';
import { createWorld, restoreWorld, stepSim } from '../src/sim/world.js';
import { deserialize, serialize } from '../src/persist/migrate.js';
import { FOOD } from '../src/data/registry.js';
import { KNOWLEDGE } from '../src/data/knowledge.js';
import { homeOf } from '../src/sim/people.js';
import { foodYears } from '../src/sim/food.js';
import { DAY } from '../src/core/time.js';
import { addObj, findClear, footOf } from '../src/world/objects.js';
import { hearLord, answerTyped, matchTenets, liveReligions, followers } from '../src/sim/faith.js';
import { liveCamps, worldStats, bestBoat } from '../src/sim/explore.js';
import { roadInfo } from '../src/sim/roads.js';
import { tierCounts } from '../src/ai/tiers.js';
import { cast, whyNot, graceCap } from '../src/sim/miracles.js';
import { deedCount } from '../src/sim/deeds.js';
import { activeEvents } from '../src/sim/disasters.js';
import { forestThin } from '../src/sim/planner.js';
import { refreshTech } from '../src/sim/tech.js';
import { earthWord } from '../src/sim/earth.js';
import { members, oraTrust, oraName, attuned } from '../src/sim/factions.js';
const jobsText = () => { const c = {}; for (const p of G.people) if (p.job) c[p.job] = (c[p.job] || 0) + 1; return Object.entries(c).map(([k, v]) => k[0] + k[1] + v).join(' '); };

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const YEARS = +arg('years', 100), EVERY = +arg('every', 10), STEP = +arg('step', 10);
const SEEDS = String(arg('seeds', arg('seed', '1'))).split(',').map(Number);
const SAVE = arg('save', null), LORD = +arg('lord', 0), POWERS = +arg('powers', 0);
const SAVEAT = String(arg('saveat', '')).split(',').filter(Boolean).map(Number);   // write a save at these years (tests/out/save-seedS-yY.json)
// --teach mudbrick,kiln@40: at year 40 every adult learns these (to try later-era features without waiting centuries).
const [TEACH_KS, TEACH_Y] = (s => s ? [s.split('@')[0].split(','), +(s.split('@')[1] || 0)] : [[], 0])(arg('teach', ''));

// A stand-in for the player: answers the oldest open prayer with words that carry a teaching or a verdict.
const LORD_WORDS = ['Be kind to one another and share your food with the hungry.', 'Do not eat the pink fruit.', 'Do not steal; give back what you took.',
  'Pray to me each morning.', 'Rest on the last day of the week.', 'Honour your dead and bury them.', 'Take your partner from another family, not your brother or sister.',
  'Forgive them this once, and warn them.', 'Teach your children all you know.', 'Care for the land and the trees.', 'Bring me the first of your harvest.'];
function lordSpeaks() {
  const m = G.inbox.find(x => !x.answered && G.people.some(p => p.id === x.pid)); if (!m) return;
  const p = G.people.find(q => q.id === m.pid); m.answered = true;
  if (!G.contacted) { G.contacted = true; G.contactT = G.T; const pos = findClear(G.shrinePos.x + 8, G.shrinePos.y - 6, 1); addObj('pinktree', pos[0], pos[1], { fruit: 0, bornT: G.T }); }
  const said = LORD_WORDS[(G.faith.words.length * 7 + p.id) % LORD_WORDS.length];
  hearLord(p, matchTenets(said), said, said, m.kind || 'other');
  if (m.kind && m.kind !== 'other') answerTyped(p, { kind: m.kind, ref: m.ref, text: m.text }, said, said, null);
}

// A stand-in for the player's miracles: the most pressing need first, a rainbow when grace is piling up.
function lordActs() {
  const ev = k => activeEvents().some(e => e.kind === k), try_ = (id, t) => !whyNot(id, t) && cast(id, t).ok;
  if (ev('drought') && try_('rain')) return;
  const sick = G.people.filter(p => (p.ill || p.injury) && p.health < 50).sort((a, b) => a.health - b.health)[0];
  if (sick && try_('heal', sick)) return;
  if ((ev('harsh_winter') || ev('storm') || ev('wildfire')) && try_('calm')) return;
  if (foodYears() < .3 && try_('manna')) return;
  if (forestThin() && try_('forest')) return;
  if (G.devil && G.devil.vis > .3 && try_('bolt', { x: G.devil.x, y: G.devil.y })) return;
  // Phase 15: ORA's own tools.
  if (G.lord.grace > 70 && try_('wake')) return;
  if (G.power.tools.length < 3 && G.lord.grace > 40 && try_('fabricate')) return;
  if (G.lord.grace > 60 && try_('archive')) return;   // Phase 17: read from the ship's archive
  if (!warned() && G.lord.grace > 50 && try_('warn')) return;
  if (G.T - (G.lord.last.drone ?? -1e9) > 10 * YEAR && try_('drone')) return;
  if (G.lord.grace > graceCap() * .8 && G.T - (G.lord.last.sign ?? -1e9) > YEAR) try_('sign');
}

const count = t => G.objs.filter(o => o.type === t).length;
function snapshot() {
  const ppl = G.people, n = ppl.length || 1;
  const stored = G.objs.filter(o => o.type === 'storage').reduce((s, o) => s + FOOD.reduce((a, k) => a + (o.inv[k] || 0), 0), 0);
  const knowers = Object.fromEntries(Object.keys(KNOWLEDGE).map(k => [k, ppl.filter(p => p.know.includes(k)).length]));
  return {
    year: yearOf(G.T), pop: ppl.length, adults: ppl.filter(p => age(p) >= 16).length, births: G.stats.births, deaths: G.stats.deaths,
    huts: count('hut'), fields: count('field'), storage: count('storage'), fires: count('fire'), litFires: G.objs.filter(o => o.type === 'fire' && o.fuel > 0).length,
    storedFood: stored, foodYears: +foodYears().toFixed(2), wood: (G.village && G.village.wood) ? G.village.wood.have + '/' + G.village.wood.want : '-',
    trees: (() => { const t = G.objs.filter(o => o.type === 'tree'); return t.filter(o => o.wood > 0).length + '/' + t.length; })(), jobs: jobsText(), health: Math.round(ppl.reduce((s, p) => s + p.health, 0) / n), faith: +(ppl.reduce((s, p) => s + p.faith, 0) / n).toFixed(2),
    homeless: ppl.filter(p => age(p) >= 16 && !homeOf(p)).length, knowers,
    maxInHut: Math.max(0, ...G.objs.filter(o => o.type === 'hut').map(h => ppl.filter(p => p.home === h.id).length)),
    hutSites: G.objs.filter(o => o.type === 'site' && o.kind === 'hut').length,
    known: Object.values(knowers).filter(n => n > 0).length, era: eraReached().slice(0, 9),
    lost: Object.values(G.tech || {}).filter(r => r.lost).length,
    rule: ['elders', 'chief', 'council'][(G.society && G.society.stage) || 0],
    houses: new Set(ppl.map(p => p.clan).filter(Boolean)).size,
    cases: (G.society ? G.society.cases.length : 0) + '/' + ((G.society && G.society.hidden) || 0),
    norms: G.society ? Object.keys(G.society.norms).length : 0,
    trades: G.trades || 0,
    world: (() => { const w = worldStats(); return `${bestBoat() || '-'} ${w.known}k ${w.voyages}v ${w.found}f ${w.settlements}s/${w.colonists}c`; })(),
    roads: `${roadInfo.trails}/${roadInfo.roads}`,
    homes: (() => { const h = G.objs.filter(o => o.type === 'hut'), l = [0, 1, 2, 3, 4].map(k => h.filter(o => (o.lvl || 0) === k).length), lv = t => G.objs.filter(o => o.type === t).map(o => o.lvl || 0).join(''); return `${l.join('/')} ${count('well')}w${lv('well')}${count('gate') ? ' W' : ''}${count('market') ? ' M' + lv('market') : ''} s${lv('storage')}`; })(),
    trade: (() => { const w = worldStats(), M = G.market; return `${w.camps}c ${w.imported}i w${M ? M.mult.wood.toFixed(1) : '-'} f${M ? M.mult.food.toFixed(1) : '-'}`; })(),
    minds: (() => { const t = tierCounts(), n = G.people.length || 1; return `${t.key}/${t.aware}/${t.routine} m${(G.people.reduce((s, p) => s + p.mem.length, 0) / n).toFixed(0)} y${(G.people.reduce((s, p) => s + (p.past || []).length, 0) / n).toFixed(1)}`; })(),
    faiths: G.faith ? `${liveReligions().length}r ${liveReligions().filter(r => r.parent).length}s ${G.people.filter(p => p.religion).length}f ${G.faith.signN || 0}g` : '-',
    lord: G.lord ? `${Math.floor(G.lord.grace)}g ${G.lord.count}m ${deedCount()}d` : '-',
    culture: G.culture ? `${G.culture.places.filter(p => p.name).length}p ${G.culture.stories.filter(s => !s.lost).length}s ${G.culture.festivals.length}f ${G.culture.art.length}a` : '-',
  };
}

// Deaths in Eden by cause; deaths in far colonies (d.where) are counted apart, with "colony:" before the cause.
const causes = () => G.dead.reduce((m, d) => { const k = d.where ? 'colony:' + d.cause : d.cause; m[k] = (m[k] || 0) + 1; return m; }, {});
const cols = ['year', 'pop', 'adults', 'births', 'deaths', 'huts', 'maxInHut', 'homeless', 'fields', 'storedFood', 'foodYears', 'wood', 'trees', 'health', 'faith', 'known', 'era', 'lost', 'rule', 'houses', 'cases', 'norms', 'trades', 'culture', 'faiths', 'world', 'roads', 'homes', 'trade', 'minds', 'lord'];
const pad = (v, w) => String(v).padStart(w);

let failed = false;
fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
for (const seed of SEEDS) {
  seedRandom(seed);
  if (SAVE) restoreWorld(deserialize(fs.readFileSync(SAVE, 'utf8'))); else createWorld();
  console.log(`\n=== seed ${seed}${SAVE ? ' from ' + SAVE : ''}: ${YEARS} years, rules only${TEACH_KS.length ? `, taught ${TEACH_KS.join(' ')} at year ${TEACH_Y}` : ''}${LORD ? `, the Lord speaks every ${LORD} days` : ''}${POWERS ? `, miracles every ${POWERS} days` : ''} ===`);
  console.log(cols.map(c => pad(c, Math.max(5, c.length))).join(' '));
  const rows = [], t0 = Date.now(), start = G.T, end = G.T + YEARS * YEAR;
  let next = start + EVERY * YEAR, nextLord = start + LORD * DAY, nextPow = start + POWERS * DAY;
  const print = r => console.log(cols.map(c => pad(r[c], Math.max(5, c.length))).join(' '));
  print(snapshot());
  const saveAt = SAVEAT.slice().sort((a, b) => a - b);
  let teach = TEACH_KS.slice();
  while (G.T < end && G.people.length) {
    stepSim(Math.min(STEP, end - G.T));
    if (saveAt.length && G.T >= start + saveAt[0] * YEAR) fs.writeFileSync(new URL(`./out/save-seed${seed}-y${saveAt.shift()}.json`, import.meta.url), serialize(G));
    if (LORD && G.T >= nextLord) { lordSpeaks(); nextLord += LORD * DAY; }
    if (POWERS && G.T >= nextPow) { lordActs(); nextPow += POWERS * DAY; }
    if (teach.length && G.T >= start + TEACH_Y * YEAR) { for (const p of G.people) for (const k of teach) if (!p.know.includes(k)) p.know.push(k); refreshTech(); teach = []; }
    if (G.T >= next || G.T >= end) { const r = snapshot(); rows.push(r); print(r); next += EVERY * YEAR; }
  }
  const ms = Date.now() - t0, yearsRun = (G.T - start) / YEAR;
  const result = { seed, years: +yearsRun.toFixed(1), survived: G.people.length > 0, ms, final: snapshot(), deathCauses: causes(), firsts: G.firsts, rows };
  if (process.env.CHRON) for (const c of G.chron) if (new RegExp(process.env.CHRON, "i").test(c.text)) console.log("  CHR", (c.t / YEAR).toFixed(2), c.text.slice(0, 220));
  console.log(`${result.survived ? 'survived' : 'DIED OUT after ' + yearsRun.toFixed(1) + ' years'} · ${(ms / 1000).toFixed(1)} s · deaths by cause ${JSON.stringify(result.deathCauses)}${G.codex ? ` · encyclopedia ${Object.keys(G.codex).length} (tested ${G.stats.tasted || 0}), stalker attacks ${G.stats.mauled || 0}, stalkers killed ${G.stats.stalkers || 0}, food lost to glowmites ${G.stats.swarmed || 0}` : ''}${G.loreSeen ? ` · Earth ${earthWord()}, lore held ${new Set(G.people.flatMap(p => Object.keys(p.lore || {}).filter(k => p.lore[k] >= .15))).size}, written ${Object.keys(G.earthBooks || {}).length}, lost ${Object.keys(G.loreLost || {}).length}, era ${eraReached()}${G.firsts.starship ? ', STARSHIP' : ''}` : ''}${G.factions ? ` · trust ${Math.round(oraTrust() * 100)}%, keepers ${members('keepers').length}, free ${members('free').length}, attuned ${G.people.filter(attuned).length}, quarrels ${G.factions.quarrels || 0}, ORA is ${oraName()}` : ''}${G.frontier ? ` · pods found ${(G.objs.filter(o => o.type === 'wreck' && o.part === 'droppod' && o.found !== false && !o.supply)).length}/3, ruins found ${G.objs.filter(o => o.type === 'ruin' && o.found !== false).length}/2, studied ${G.frontier.studies || 0}${G.frontier.rover ? ', ROVER' : ''}${G.frontier.beacon ? ', BEACON' : ''}${G.frontier.answered ? ', ANSWERED' : ''}` : ''}${` · overlapping buildings ${overlaps()}`}${G.power ? ` · reactor fed ${Math.round(G.power.fed)}, brownouts ${G.power.brownouts}, woken ${G.power.woken}` : ''}${POWERS ? ' · miracles ' + JSON.stringify(G.lord.used) : ''}${G.market && G.market.total ? ' · imports ' + JSON.stringify(Object.fromEntries(Object.entries(G.market.imports).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([g, n]) => [g, Math.round(n)]))]))) + ' · camps ' + liveCamps().map(c => `${c.good}×${c.trips}`).join(' ') : ''}`);
  fs.writeFileSync(new URL(`./out/sim-seed${seed}.json`, import.meta.url), JSON.stringify(result, null, 1));
  if (!result.survived) failed = true;
}
process.exit(failed ? 1 : 0);

// Buildings that stand on or against each other (Phase 20): a picture over another's tiles, or no open tile between
// two grounds (fields may lie side by side). The crash site's pieces lie as they fell and are left out.
function overlaps() {
  const B = G.objs.filter(o => footOf(o) && o.type !== 'wreck' && o.type !== 'ruin');
  const tiles = (o, up) => { const f = footOf(o), t = []; for (let i = -f[0]; i <= f[0]; i++) for (let j = 0; j <= (up ? f[1] : 0); j++) t.push((o.y - j) * 1000 + o.x + i); return t; };
  let n = 0;
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], fa = a.type === 'field' || a.kind === 'field', fb = b.type === 'field' || b.kind === 'field';
    if (Math.abs(a.x - b.x) > 6 || Math.abs(a.y - b.y) > 6) continue;
    const pb = new Set(tiles(b, 1)); if (tiles(a, 1).some(t => pb.has(t))) { n++; continue; }
    if (fa && fb) continue;
    if (tiles(a).some(t => tiles(b).some(u => Math.abs(t % 1000 - u % 1000) <= 1 && Math.abs(Math.floor(t / 1000) - Math.floor(u / 1000)) <= 1))) n++;
  }
  return n;
}
