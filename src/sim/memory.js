// Long-term memory (ROADMAP Phase 6, step 41). Day to day, people remember things with an importance (state.js
// remember). Once a year, on the first day of spring, everyone old enough looks back on the year: what mattered
// most becomes a line in their life story (p.past), and the small things of the year are let go. For the people who
// matter most (ai/tiers.js), an AI reflection may later put the year in their own words and draw a lesson from it
// (ai/reflect.js); without it, the rules write the line.
// p.past = [{ y, text, imp, by: 'rules' | 'ai', lesson? }], at most PAST_MAX, the least important dropped first.
import { YEAR, doyOf, hourOf, yearOf } from '../core/time.js';
import { G, age, hooks } from '../state.js';

export const PAST_MAX = 12;
const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
const clean = s => String(s).replace(/\s+/g, ' ').trim().replace(/[.!?]*$/, '');

export function addPast(p, e) {
  if (!p.past) p.past = [];
  const old = p.past.find(x => x.y === e.y);
  if (old) Object.assign(old, e); else p.past.push(e);
  while (p.past.length > PAST_MAX) {
    let wi = 0; for (let i = 1; i < p.past.length - 1; i++) if (p.past[i].imp < p.past[wi].imp) wi = i;
    p.past.splice(wi, 1);
  }
}

// What the rules make of a year: its two weightiest memories.
export function ruleReflection(p, y, mems) {
  const top = mems.slice().sort((a, b) => b.imp - a.imp || b.t - a.t).slice(0, 2);
  if (!top.length || top[0].imp < 5) return { y, text: `Year ${y} passed quietly.`, imp: 2, by: 'rules' };
  const text = top.length > 1 && top[1].imp >= 5 ? `In year ${y}: ${clean(top[0].text)}; and ${lc(clean(top[1].text))}.` : `In year ${y}: ${clean(top[0].text)}.`;
  return { y, text, imp: top[0].imp, by: 'rules' };
}

// Look back on the year that has just ended. Returns how many reflected.
export function reflectYear() {
  const y = yearOf(G.T) - 1, from = G.T - YEAR;
  let n = 0;
  for (const p of G.people) {
    if (age(p) < 8 || !p.mem) continue;
    const mems = p.mem.filter(m => typeof m === 'object' && m.t >= from);
    const e = ruleReflection(p, y, mems);
    if (e.imp > 2 || !p.past || !p.past.length) addPast(p, e);
    // The small things of the year are let go once it is looked back on.
    p.mem = p.mem.filter(m => typeof m !== 'object' || m.t >= from && m.imp >= 4 || m.imp >= 6 || m.t >= G.T - 3 * 1440);
    if (e.imp >= 5 && hooks.reflect) hooks.reflect(p, y, mems);
    n++;
  }
  return n;
}

let lastYear = -1;
export function hourlyMemory() {
  const y = yearOf(G.T);
  if (doyOf(G.T) === 0 && hourOf(G.T) === 2 && y !== lastYear && y > 1) { lastYear = y; reflectYear(); }
}
// Restoring a world: do not reflect twice on the same year.
export function restoreMemory() { lastYear = doyOf(G.T) === 0 ? yearOf(G.T) : -1; }

// For minds and panels: the memories that matter most right now, oldest first.
export function keyMemories(p, n = 8) {
  const now = G.T;
  return p.mem.filter(m => typeof m === 'object')
    .map((m, i) => [m, m.imp - (now - m.t) / YEAR * 1.5 + (i >= p.mem.length - 3 ? 4 : 0)])
    .sort((a, b) => b[1] - a[1]).slice(0, n).map(([m]) => m).sort((a, b) => a.t - b.t);
}
