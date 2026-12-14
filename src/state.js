// The world state G and the few things every module shares.
// The simulation never touches the DOM. It talks to the UI only through `hooks`.
import { YEAR, fmtT } from './core/time.js';

export let G = null;
export function setG(g) { G = g; }

export const DEFAULTSET = { fert: 1.5, think: 3, tags: true, night: true, autoSlow: true, autosave: true, ai: true, kin: true, aiBudget: 12, keyMinds: 6, mute: [] };

// View state the simulation also reads (selection is cleared when someone dies, speed for prayers).
export const ui = { sel: null, follow: null, tab: 'vil', speed: 1, paused: false, skip: null, newPrayer: 0 };

// The UI replaces these at start-up. In Node tests they stay silent.
export const hooks = {
  toast(_text) {},
  prayer(_person) {},
  convoChanged() {},
  aiStatus(_state, _text) {},
  judgeIdea: null,   // set by ai/judge.js when AI minds are on: (person, idea) => void
  judgeAction: null, // set by ai/judge.js: the world judge for free-form actions (person, what) => void
  annal: null,       // set by sim/history.js: (text, kind) => keep it in the history book
  reflect: null,     // set by ai/reflect.js: a key person looked back on a year (person, year, memories) => void
};

export function age(p) { return (G.T - p.born) / YEAR; }
export const ageY = p => Math.floor(age(p));
export const personById = id => G.pmap.get(id);

export function chron(text, kind) {
  G.chron.push({ t: G.T, text, kind: kind || '' });
  if ((kind === 'f1' || kind === 'pk' || kind === 'd1') && hooks.annal) hooks.annal(text, kind);   // the history book (sim/history.js)
  if (G.chron.length > 500) G.chron.splice(0, G.chron.length - 500);
}

// Memories (ROADMAP Phase 6, step 41): { t, d (date as shown), text, imp (1–10) }. A memory's importance comes
// from what it is about, unless the caller gives one. When there are too many, the weakest go first: the least
// important and the oldest. Once a year each person looks back (sim/memory.js) and keeps what the year meant.
const IMP = [
  [10, /\b(died|death|killed|drowned|lost at sea)\b/i], [9, /\b(voice|the lord)\b.*\b(spoke|said|answered)|\bspoke to me\b/i],
  [8, /\b(born|my child|gave birth|carrying a child|driven out|exile)\b/i], [7, /\b(partner|married|love|alone now|judged|founded|came home over the water|beyond the sea|raiders|first)\b/i],
  [6, /\b(hurt|wound|ill with|sick|struck|stole|cheated|whisper|shadow|prophet|priest|chief|council)\b/i],
  [5, /\b(learned|discovered|worked out|taught|read about|festival|feast|story|pilgrimage)\b/i],
  [4, /\b(built|helped build|traded|moved|hut)\b/i],
];
export function importance(text) { for (const [n, re] of IMP) if (re.test(text)) return n; return 3; }
export const MEM_MAX = 24;
export const memText = m => (typeof m === 'string' ? m : `${m.d}: ${m.text}`);
export function remember(p, text, imp) {
  text = String(text);
  const last = p.mem[p.mem.length - 1];
  if (last && (last.text || last) === text) return;
  p.mem.push({ t: G.T, d: G.ds || fmtT(G.T).slice(0, -6), text, imp: imp || importance(text) });
  if (p.mem.length > MEM_MAX) forgetOne(p);
}
// Drop the weakest memory: importance fades by about one point a year; the newest few always stay.
function forgetOne(p) {
  let wi = -1, ws = 1e9;
  for (let i = 0; i < p.mem.length - 4; i++) {
    const m = p.mem[i], s = (m.imp || 3) - (G.T - (m.t || 0)) / YEAR;
    if (s < ws) { ws = s; wi = i; }
  }
  p.mem.splice(Math.max(0, wi), 1);
}
