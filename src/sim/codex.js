// The colony's encyclopedia (ROADMAP Phase 16): every species somebody has met, and what the colony has learned
// about it: what it is, whether it is safe to eat, what it does to people. ORA keeps it, so it is not lost when
// the people who learned it die; the AI minds are told what is in it.
//   G.codex = { [species]: { t, by, notes: [{ t, text }], safe: true | false | undefined, med } }
import { G, chron } from '../state.js';
import { SPECIES, PLANTS } from '../data/species.js';
import { emit } from './life.js';
import { byType } from '../world/objects.js';

const survey = text => ({ t: 0, by: 'ORA', notes: [{ t: 0, text }], safe: true });
// What ORA's survey in the first days after the landing found.
export const startCodex = () => ({
  lantern: survey('ORA\'s landing survey: the amber pods are safe to eat.'),
  coral: survey('ORA\'s landing survey: the cyan berries are safe to eat.'),
});
export function initCodex() { G.codex = startCodex(); G.swarms = []; }
export const codex = () => G.codex || (G.codex = startCodex());

// Write something into the encyclopedia. Returns true when the species is new to it.
export function note(k, text, by) {
  const s = SPECIES[k]; if (!s) return false;
  const c = codex(); let e = c[k]; const fresh = !e;
  if (fresh) {
    e = c[k] = { t: G.T, by: by || '', notes: [] };
    chron(`New in ORA's encyclopedia: ${s.name}${by && by !== 'ORA' ? `, first seen by ${by}` : ''}.`, 'f1');
  }
  if (text && !e.notes.some(n => n.text === text)) { e.notes.push({ t: G.T, text }); if (e.notes.length > 8) e.notes.splice(1, 1); }
  if (fresh) emit('codex', k, by);
  return fresh;
}
export const known = k => !!codex()[k];
export const isSafe = k => { const e = codex()[k]; return !!e && e.safe === true; };
export const isDanger = k => { const e = codex()[k]; return !!e && e.notes.length > 1 && !!SPECIES[k].danger; };
// Plants somebody has seen but nobody has dared to eat.
export const untested = () => PLANTS.filter(k => SPECIES[k].test && G.codex && G.codex[k] && G.codex[k].safe === undefined);
export const codexCount = () => Object.keys(codex()).filter(k => SPECIES[k]).length;
// One line for the AI minds: what the colony knows of the living things round it.
export function codexText() {
  const c = codex(), safe = [], bad = [], danger = [], unknown = [];
  for (const [k, e] of Object.entries(c)) {
    const s = SPECIES[k]; if (!s) continue;
    if (s.kind === 'plant' && e.safe === true) safe.push(s.name.toLowerCase() + (e.med ? ' (a medicine)' : ''));
    else if (s.kind === 'plant' && e.safe === false && s.test) bad.push(s.name.toLowerCase());
    else if (s.danger && e.notes.length > 1) danger.push(s.name.toLowerCase());
    else if (s.test && e.safe === undefined) unknown.push(s.name.toLowerCase());
  }
  return [safe.length && `safe to eat: ${safe.join(', ')}`, bad.length && `poison: ${bad.join(', ')}`, danger.length && `dangerous: ${danger.join(', ')}`, unknown.length && `never tasted: ${unknown.join(', ')}`].filter(Boolean).join('; ') || undefined;
}
// Sweetroot the colony knows is safe, and some left to dig.
export const safeRoots = () => isSafe('sweetroot') && (byType.plant || []).some(o => o.sp === 'sweetroot' && o.n > 0);
export const codexSig = () => { const c = G.codex || {}; return Object.keys(c).map(k => k + (c[k].safe === true ? '+' : c[k].safe === false ? '-' : '?')).join(','); };
