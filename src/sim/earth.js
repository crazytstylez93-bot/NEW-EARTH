// What the colony remembers of Earth (ROADMAP Phase 17).
// - The crew (and the sleepers ORA wakes) lived on Earth: p.earth = 1. Their children know it from them (.6), their
//   grandchildren from stories (.36), and after that Earth is a legend, then forgotten.
// - Each of them also remembers what Earth knew of their trade (p.lore = { knowledge: strength }): an engineer
//   remembers steam, electricity and engines. Lore does not let anyone build what the colony has no basis for,
//   but someone who remembers it works it out sooner (research.js treats lore like a hint from ORA). Parents pass it
//   on to their children, a little weaker each time; once the colony can write, what is remembered is written down
//   and those who read keep some of it.
//   G.earthBooks = { knowledge: true }   lore written down;  G.loreLost = { knowledge: T }   gone from memory
import { G, age, remember, chron, personById } from '../state.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { on } from './life.js';
import { villageKnows } from './tech.js';

export const LORE = {
  engineer: ['forging', 'steam', 'electricity', 'engines', 'computing'], medic: ['medicine', 'chemistry', 'vaccines'],
  botanist: ['chemistry', 'fermentation', 'irrigation'], pilot: ['rocketry', 'starcharts', 'computing'],
  geologist: ['forging', 'alloys', 'kiln', 'copper'], teacher: ['writing', 'alphabet', 'printing', 'schools'],
  carpenter: ['mechanics', 'wheel'], biologist: ['vaccines', 'medicine'], farmer: ['plough', 'irrigation', 'rotation'],
  navigator: ['starcharts', 'maps', 'sail'], mechanic: ['engines', 'steam', 'mechanics', 'electricity'],
};
const PASS = .6, FLOOR = .15;
export function giveLore(p) { p.earth = 1; p.lore = {}; for (const k of LORE[p.trade] || []) if (KNOWLEDGE[k]) p.lore[k] = 1; }
export const loreOf = (p, k) => (p && p.lore && p.lore[k]) || 0;

// A newborn hears of Earth from its parents.
on('birth', kid => {
  const m = personById(kid.parents[0]), f = personById(kid.parents[1]);
  const e = Math.max((m && m.earth) || 0, (f && f.earth) || 0) * PASS;
  if (e >= .05) kid.earth = Math.round(e * 100) / 100;
});

// How well the colony remembers Earth: the best memory of anyone alive.
export const earthMemory = () => G.people.reduce((m, p) => Math.max(m, p.earth || 0), 0);
const STAGES = [[.95, 'remembered', 'Some who walk on Eden were born on Earth.'], [.5, 'told', 'Earth is what the parents told of: blue skies, cities, the company that sent the ship.'], [.25, 'stories', 'Earth is the grandparents\' stories: a blue world far away.'], [.05, 'legend', 'Earth is a legend: the place the first five came from, if it was ever real.'], [-1, 'forgotten', 'Nobody remembers Earth any more.']];
export function earthStage() { const m = earthMemory(); return STAGES.findIndex(s => m >= s[0]); }
export const earthWord = () => STAGES[earthStage()][1];
export function earthText(p) {
  const e = (p && p.earth) || 0;
  return e >= .95 ? 'you were born on Earth and crossed the stars in the Asterion; you remember it well'
    : e >= .5 ? 'Earth is where your parents came from; you know it from them: blue skies, great cities, the company that sent the ship'
      : e >= .25 ? 'Earth is the blue world in your grandparents\' stories'
        : e >= .05 ? 'Earth is a legend: where the first five came from, if it was ever real'
          : 'you have never heard of Earth';
}
// What a person remembers of Earth's knowledge, for the AI minds.
export function loreText(p) {
  const l = p.lore || {}, ks = Object.keys(l).filter(k => KNOWLEDGE[k] && !p.know.includes(k));
  return ks.length ? ks.map(k => `${KNOWLEDGE[k].name.toLowerCase()} (${l[k] >= .9 ? 'clearly' : l[k] >= .5 ? 'well enough' : 'dimly'})`).join(', ') : undefined;
}

// Once a year (doy 20): parents pass on what they remember; the literate write it down and read it back.
export function yearlyEarth() {
  const writes = villageKnows('writing') || villageKnows('alphabet'), prints = villageKnows('printing');
  const books = G.earthBooks || (G.earthBooks = {});
  for (const p of G.people) {
    if (!p.lore) continue;
    for (const id of p.kids) {
      const c = personById(id); if (!c || age(c) < 8) continue;
      for (const [k, s] of Object.entries(p.lore)) {
        const n = Math.round(s * PASS * 100) / 100; if (n < FLOOR || loreOf(c, k) >= n) continue;
        (c.lore || (c.lore = {}))[k] = n;
        remember(c, `${p.name} told me what Earth knew of ${KNOWLEDGE[k].name.toLowerCase()}. I will not forget it.`, 3);
      }
    }
    if (writes && p.know.some(k => k === 'writing' || k === 'alphabet')) for (const [k, s] of Object.entries(p.lore)) if (s >= .3 && !books[k]) {
      books[k] = true; chron(`${p.name} wrote down what the crew remembered of Earth's ${KNOWLEDGE[k].name.toLowerCase()}.`, 'f1');
    }
  }
  // Those who read keep some of what is written: more once there are printed books.
  if (writes) for (const p of G.people) {
    if (age(p) < 12 || !p.know.some(k => k === 'writing' || k === 'alphabet')) continue;
    const s = prints ? .45 : .3;
    for (const k of Object.keys(books)) if (loreOf(p, k) < s) (p.lore || (p.lore = {}))[k] = s;
  }
}

// Once a day: the colony's memory of Earth fades as those who knew it die.
export function dailyEarth() {
  const st = earthStage();
  if (G.earthStage === undefined) G.earthStage = st;
  if (st > G.earthStage) { G.earthStage = st; chron(STAGES[st][2], 'd1'); }
  const lost = G.loreLost || (G.loreLost = {}), seen = G.loreSeen || (G.loreSeen = {});
  const held = {};
  for (const p of G.people) for (const [k, s] of Object.entries(p.lore || {})) if (s >= FLOOR) { held[k] = 1; seen[k] = 1; }
  for (const k of Object.keys(seen)) if (!held[k] && !lost[k] && !(G.earthBooks && G.earthBooks[k]) && !villageKnows(k) && G.people.length) {
    lost[k] = G.T; chron(`Nobody remembers any more what Earth knew of ${KNOWLEDGE[k].name.toLowerCase()}.`, 'd1');
  }
}

// The starship (Phase 17): when the shipyard stands, the colony has built what brought the first five here.
// The ship is not launched (that is a later story); the colony knows it could leave, and chooses to stay or go.
on('built', o => {
  if (o.type !== 'shipyard' || G.firsts.starship) return;
  G.firsts.starship = G.T;
  const st = earthWord();
  chron(`A new starship stands in the shipyard beside the wreck of the Asterion. ${st === 'forgotten' || st === 'legend'
    ? 'Nobody is sure where it should fly: Earth is only a legend now.' : 'Some say it should fly back to Earth.'}`, 'pk');
  for (const p of G.people) remember(p, 'We built a starship of our own, beside the wreck our ancestors came in.', 6);
});
