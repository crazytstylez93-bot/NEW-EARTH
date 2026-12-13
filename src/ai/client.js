// Access to Claude through the artifact's `sample` capability. Without it, rules run everything.
import { hooks } from '../state.js';

export const ai = { sample: null, state: 'off', busy: false, backoff: 0, last: 0, dBack: false };

export function setAI(st, txt) { ai.state = st; hooks.aiStatus(st, txt); }

export async function initAI() {
  ai.state = 'off';
  try { if (typeof claude !== 'undefined' && claude.use) ai.sample = await claude.use('sample'); } catch (e) { ai.sample = null; }
  if (!ai.sample) { setAI('off', 'Minds: simple rules (AI unavailable)'); return; }
  try { await ai.sample('Reply with the single word OK.', { modelTier: 'quick', cache: false }); setAI('on', 'Minds: Claude'); }
  catch (e) {
    if (e && e.code === 'not_granted') { ai.sample = null; setAI('off', 'Minds: rules (permission not granted)'); }
    else setAI('on', 'Minds: Claude');
  }
}

export async function callAI(prompt, tier) {
  const r = await ai.sample(prompt, { modelTier: tier || 'quick', cache: false });
  return (r && r.text) || '';
}

// Lenient JSON: plain, fenced, or the first array/object found in the text.
export function parseJ(txt) {
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) { /* try the other shapes */ }
  const f = txt.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (f) { try { return JSON.parse(f[1]); } catch (e) { /* keep looking */ } }
  const a = txt.indexOf('['), b = txt.lastIndexOf(']'), c = txt.indexOf('{'), d = txt.lastIndexOf('}');
  if (a >= 0 && b > a && (c < 0 || a < c)) { try { return JSON.parse(txt.slice(a, b + 1)); } catch (e) { /* fall through */ } }
  if (c >= 0 && d > c) { try { return JSON.parse(txt.slice(c, d + 1)); } catch (e) { /* give up */ } }
  return null;
}
