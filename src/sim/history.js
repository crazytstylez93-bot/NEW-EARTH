// The history of the village (ROADMAP Phase 7, steps 44–46), kept so you can follow along.
// - G.hist: one record a year (people, births and deaths that year, knowledge, era, food, faith, followers of each
//   religion, the world beyond the sea), for the graphs in the History and Faith tabs.
// - G.annals: the events worth a history book (firsts, faith, eras, the great and terrible), kept for the whole
//   game, while the chronicle only keeps the latest 500 lines.
// - catOf: which kind of news a line is, so notifications and the chronicle can be filtered.
import { YEAR, doyOf, hourOf, yearOf } from '../core/time.js';
import { G, age, hooks } from '../state.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { villageKnows } from './tech.js';
import { eraIndex } from './research.js';
import { ERAS } from '../data/knowledge.js';
import { foodYears } from './food.js';
import { liveReligions, followers } from './faith.js';
import { worldStats } from './explore.js';

export const CATS = {
  life: { label: 'Births, love and deaths', icon: '👶', re: /\b(born|birth|died|death|dies|partner|married|in love|child|twins|widow|old age|drowned)\b/i },
  faith: { label: 'Faith and ORA', icon: '🕯', re: /\b(voice|lord|faith|prophet|sect|priest|altar|temple|stones|pray|prayer|teaching|commandment|holy|pilgrim|offering|worship|shadow|pink|ora|terminal|glowfruit|whisperer|intervention)\b/i },
  society: { label: 'Leaders, houses and law', icon: '⚖', re: /\b(chief|council|elders|judged|custom|law|house of|feud|stole|theft|struck|exile|driven out|festival|feast|leaders)\b/i },
  knowledge: { label: 'Discoveries and knowledge', icon: '💡', re: /\b(discover|worked out|learned|knowledge|invent|first .* (made|built)|tablets|writing|lost: the last)\b/i },
  world: { label: 'Beyond the sea and roads', icon: '⛵', re: /\b(sea|voyage|boat|raft|canoe|colony|settlement|trade|traders|coin|road|trail|land|island|map)\b/i },
  disaster: { label: 'Disasters and hardship', icon: '⚠', re: /\b(drought|flood|storm|fire|plague|sickness|illness|famine|hunger|starv|raid|cold snap|blight|wolves)\b/i },
};
// The kind of a line of news (first match wins, in the order above; disasters before the rest when marked).
export function catOf(text, kind) {
  const t = String(text);
  if (kind === 'd1' && CATS.disaster.re.test(t)) return 'disaster';
  if (kind === 'pk') return 'faith';
  for (const [k, c] of Object.entries(CATS)) if (c.re.test(t)) return k;
  return 'other';
}

// ---- the yearly record ----
export function sampleYear() {
  const P = G.people, n = P.length || 1, adults = P.filter(p => age(p) >= 16);
  const prev = G.hist.at(-1) || { births: 0, deaths: 0, bT: 0, dT: 0 };
  const w = worldStats();
  const rel = {}; for (const r of liveReligions()) rel[r.id] = followers(r.id).length;
  const e = eraIndex();
  const rec = {
    y: yearOf(G.T), t: G.T, pop: P.length, adults: adults.length,
    births: G.stats.births - (prev.bT || 0), deaths: G.stats.deaths - (prev.dT || 0), bT: G.stats.births, dT: G.stats.deaths,
    known: Object.keys(KNOWLEDGE).filter(k => villageKnows(k)).length, era: e.e,
    food: +foodYears().toFixed(2), health: Math.round(P.reduce((s, p) => s + p.health, 0) / n),
    faith: +(P.reduce((s, p) => s + p.faith, 0) / n).toFixed(2), believers: P.filter(p => p.religion).length, rel,
    regions: w.known, colonies: w.settlements, colonists: w.colonists, voyages: w.voyages,
  };
  if (prev.y === rec.y) G.hist[G.hist.length - 1] = rec; else G.hist.push(rec);
  if (G.hist.length > 2000) G.hist.shift();
  // A new era is a page of history.
  if (G.hist.length > 1 && rec.era > (G.hist.at(-2).era || 0)) annal(`The village enters the ${ERAS[rec.era].name}.`, 'era');
  return rec;
}
export function annal(text, kind) {
  if (!G.annals) G.annals = [];
  const last = G.annals.at(-1);
  if (last && last.text === text) return;
  G.annals.push({ t: G.T, text, kind: kind || '', cat: catOf(text, kind) });
  if (G.annals.length > 1500) G.annals.shift();
}
export function initHistory() { G.hist = []; G.annals = []; sampleYear(); }
export function restoreHistory() { if (!Array.isArray(G.hist)) G.hist = []; if (!Array.isArray(G.annals)) G.annals = (G.chron || []).filter(c => c.kind === 'f1' || c.kind === 'pk').map(c => ({ t: c.t, text: c.text, kind: c.kind, cat: catOf(c.text, c.kind) })); if (!G.hist.length) sampleYear(); }
export function hourlyHistory() { if (doyOf(G.T) === 0 && hourOf(G.T) === 3) sampleYear(); }

// Deaths are many; the book keeps disasters and the deaths of those who led or prophesied.
hooks.annal = (text, kind) => { if (kind !== 'd1' || catOf(text, kind) === 'disaster' || /chief|priest|prophet|founder|lost at sea|never came back|No one lives/.test(text)) annal(text, kind); };
