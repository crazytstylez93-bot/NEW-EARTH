// Yearly reflection by the AI (ROADMAP Phase 6, step 41). When a key person looks back on a year that mattered
// (sim/memory.js), they are queued here; one at a time, when the AI budget has room, the AI puts the year in their
// own words and draws a lesson from it. The answer is checked (length, plain text) before it replaces the rules'
// line in their life story. Without the AI, or if the budget never allows it, the rules' line stays.
import { G, hooks, personById, age } from '../state.js';
import { ai, callAI, parseJ } from './client.js';
import { canSpend } from './budget.js';
import { addPast } from '../sim/memory.js';

const queue = [];
let busy = false;
export const reflectQueue = () => queue.slice();

hooks.reflect = (p, y, mems) => {
  if (p.tier !== 'key' || !ai.sample || !G.set.ai) return;
  if (queue.some(q => q.id === p.id && q.y === y)) return;
  queue.push({ id: p.id, y, mems: mems.slice().sort((a, b) => b.imp - a.imp).slice(0, 8).sort((a, b) => a.t - b.t).map(m => m.text) });
  if (queue.length > 12) queue.shift();
};

export function reflectPrompt(p, y, mems) {
  return `In a living-world village simulation, ${p.name} (${Math.floor(age(p))}, ${p.sex === 'f' ? 'woman' : 'man'}) looks back on year ${y} of their life in the village. What happened that year, in their own memories:\n${mems.map(m => '- ' + m).join('\n')}\n${(p.past || []).filter(x => x.y < y).slice(-3).map(x => `Earlier: ${x.text}`).join('\n')}\n\nAs ${p.name}, say in one or two short first-person sentences what this year meant to them, and one short lesson or belief they now hold because of it. Plain words, no names of gods unless they learned them.\nOUTPUT JSON only: {"reflection":"...","lesson":"...","importance":1-10}`;
}
// Check the AI's answer; null if it is no use.
export function readReflection(r) {
  if (!r || typeof r.reflection !== 'string') return null;
  const text = r.reflection.replace(/\s+/g, ' ').trim().slice(0, 240);
  if (text.length < 8) return null;
  const lesson = typeof r.lesson === 'string' ? r.lesson.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  const imp = Math.max(1, Math.min(10, Math.round(+r.importance || 6)));
  return { text, lesson: lesson || undefined, imp };
}

export async function reflectTick() {
  if (busy || !queue.length || !ai.sample || !G.set.ai || !canSpend('reflect')) return false;
  const q = queue.shift(), p = personById(q.id); if (!p) return false;
  busy = true;
  const g = G;
  try {
    const out = readReflection(parseJ(await callAI(reflectPrompt(p, q.y, q.mems), 'quick', 'reflect')));
    if (out && G === g && p.alive) addPast(p, Object.assign({ y: q.y, by: 'ai' }, out));
  } catch (e) { /* the rules' line stays */ }
  busy = false;
  return true;
}
