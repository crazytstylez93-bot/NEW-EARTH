// The world state G and the few things every module shares.
// The simulation never touches the DOM. It talks to the UI only through `hooks`.
import { YEAR, fmtT } from './core/time.js';

export let G = null;
export function setG(g) { G = g; }

export const DEFAULTSET = { fert: 1.5, think: 3, tags: true, night: true, autoSlow: true, autosave: true, ai: true, kin: true };

// View state the simulation also reads (selection is cleared when someone dies, speed for prayers).
export const ui = { sel: null, follow: null, tab: 'vil', speed: 1, paused: false, skip: null, newPrayer: 0 };

// The UI replaces these at start-up. In Node tests they stay silent.
export const hooks = {
  toast(_text) {},
  prayer(_person) {},
  convoChanged() {},
  aiStatus(_state, _text) {},
  judgeIdea: null,   // set by ai/judge.js when AI minds are on: (person, idea) => void
};

export function age(p) { return (G.T - p.born) / YEAR; }
export const ageY = p => Math.floor(age(p));
export const personById = id => G.pmap.get(id);

export function chron(text, kind) {
  G.chron.push({ t: G.T, text, kind: kind || '' });
  if (G.chron.length > 500) G.chron.splice(0, G.chron.length - 500);
}

export function remember(p, text) {
  const s = `${G.ds || fmtT(G.T).slice(0, -6)}: ${text}`;
  const last = p.mem[p.mem.length - 1];
  if (last && last.slice(last.indexOf(': ')) === s.slice(s.indexOf(': '))) return;
  p.mem.push(s);
  if (p.mem.length > 18) p.mem.shift();
}
