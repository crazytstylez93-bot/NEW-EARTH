// Headless simulation harness: runs the world on rules alone (no AI) and reports how it develops.
//
//   npm run sim                         100 years, seed 1
//   npm run sim -- --years 50 --seeds 1,2,3 --every 5
//   npm run sim -- --save tests/fixtures/v2-save.json   continue from a save file
//
// Exits with code 1 if any run dies out before the end, so it can be used as a survival check.
import fs from 'fs';
import { seedRandom } from '../src/core/util.js';
import { YEAR, yearOf } from '../src/core/time.js';
import { G, age } from '../src/state.js';
import { eraReached } from '../src/sim/research.js';
import { createWorld, restoreWorld, stepSim } from '../src/sim/world.js';
import { deserialize } from '../src/persist/migrate.js';
import { FOOD } from '../src/data/registry.js';
import { KNOWLEDGE } from '../src/data/knowledge.js';
import { homeOf } from '../src/sim/people.js';
import { foodYears } from '../src/sim/food.js';
const jobsText = () => { const c = {}; for (const p of G.people) if (p.job) c[p.job] = (c[p.job] || 0) + 1; return Object.entries(c).map(([k, v]) => k[0] + k[1] + v).join(' '); };

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const YEARS = +arg('years', 100), EVERY = +arg('every', 10), STEP = +arg('step', 10);
const SEEDS = String(arg('seeds', arg('seed', '1'))).split(',').map(Number);
const SAVE = arg('save', null);

const count = t => G.objs.filter(o => o.type === t).length;
function snapshot() {
  const ppl = G.people, n = ppl.length || 1;
  const stored = G.objs.filter(o => o.type === 'storage').reduce((s, o) => s + FOOD.reduce((a, k) => a + (o.inv[k] || 0), 0), 0);
  const knowers = Object.fromEntries(Object.keys(KNOWLEDGE).map(k => [k, ppl.filter(p => p.know.includes(k)).length]));
  return {
    year: yearOf(G.T), pop: ppl.length, adults: ppl.filter(p => age(p) >= 16).length, births: G.stats.births, deaths: G.stats.deaths,
    huts: count('hut'), fields: count('field'), storage: count('storage'), fires: count('fire'), litFires: G.objs.filter(o => o.type === 'fire' && o.fuel > 0).length,
    storedFood: stored, foodYears: +foodYears().toFixed(2), wood: (G.village && G.village.wood) ? G.village.wood.have + '/' + G.village.wood.want : '-', jobs: jobsText(), health: Math.round(ppl.reduce((s, p) => s + p.health, 0) / n), faith: +(ppl.reduce((s, p) => s + p.faith, 0) / n).toFixed(2),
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
    culture: G.culture ? `${G.culture.places.filter(p => p.name).length}p ${G.culture.stories.filter(s => !s.lost).length}s ${G.culture.festivals.length}f ${G.culture.art.length}a` : '-',
  };
}

const causes = () => G.dead.reduce((m, d) => (m[d.cause] = (m[d.cause] || 0) + 1, m), {});
const cols = ['year', 'pop', 'adults', 'births', 'deaths', 'huts', 'maxInHut', 'homeless', 'fields', 'storedFood', 'foodYears', 'wood', 'health', 'faith', 'known', 'era', 'lost', 'rule', 'houses', 'cases', 'norms', 'trades', 'culture'];
const pad = (v, w) => String(v).padStart(w);

let failed = false;
fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
for (const seed of SEEDS) {
  seedRandom(seed);
  if (SAVE) restoreWorld(deserialize(fs.readFileSync(SAVE, 'utf8'))); else createWorld();
  console.log(`\n=== seed ${seed}${SAVE ? ' from ' + SAVE : ''}: ${YEARS} years, rules only ===`);
  console.log(cols.map(c => pad(c, Math.max(5, c.length))).join(' '));
  const rows = [], t0 = Date.now(), start = G.T, end = G.T + YEARS * YEAR;
  let next = start + EVERY * YEAR;
  const print = r => console.log(cols.map(c => pad(r[c], Math.max(5, c.length))).join(' '));
  print(snapshot());
  while (G.T < end && G.people.length) {
    stepSim(Math.min(STEP, end - G.T));
    if (G.T >= next || G.T >= end) { const r = snapshot(); rows.push(r); print(r); next += EVERY * YEAR; }
  }
  const ms = Date.now() - t0, yearsRun = (G.T - start) / YEAR;
  const result = { seed, years: +yearsRun.toFixed(1), survived: G.people.length > 0, ms, final: snapshot(), deathCauses: causes(), firsts: G.firsts, rows };
  console.log(`${result.survived ? 'survived' : 'DIED OUT after ' + yearsRun.toFixed(1) + ' years'} · ${(ms / 1000).toFixed(1)} s · deaths by cause ${JSON.stringify(result.deathCauses)}`);
  fs.writeFileSync(new URL(`./out/sim-seed${seed}.json`, import.meta.url), JSON.stringify(result, null, 1));
  if (!result.survived) failed = true;
}
process.exit(failed ? 1 : 0);
