// The AI budget (ROADMAP Phase 6, step 43). Every call to Claude goes through here: a bucket of calls that refills
// at G.set.aiBudget calls a minute (real time). Each kind of call has a priority. Your words at the shrine always
// go through; the council and the judges come next; whispers, minds and yearly reflections only spend what is
// left above a reserve, so a busy village never starves the conversation with you. When a call is refused, the
// caller falls back to the rules, exactly as when the AI is off.
import { G } from '../state.js';

// prio 0 always goes; otherwise the bucket must hold at least `keep` calls after this one.
export const KINDS = {
  lord: { label: 'your words at the terminal', prio: 0, keep: 0 },
  council: { label: 'the leaders deciding', prio: 1, keep: 0 },
  judge: { label: 'judging attempts and hints', prio: 2, keep: 0 },
  faith: { label: 'what your words teach', prio: 2, keep: 0 },
  whisper: { label: 'the shadow', prio: 3, keep: 1 },
  mind: { label: 'minds of key people', prio: 3, keep: 1 },
  mind2: { label: 'minds of others', prio: 4, keep: 2 },
  reflect: { label: 'yearly reflections', prio: 5, keep: 3 },
};
export const BUDGETS = [4, 8, 12, 20, 40];   // calls a minute offered in Options

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export const budget = { tokens: 3, at: now(), used: {}, refused: {}, log: [], pausedUntil: 0 };

const perMin = () => (G && G.set && G.set.aiBudget) || 12;
const cap = () => Math.max(3, Math.ceil(perMin() / 3));   // a burst of up to a third of a minute's calls
function refill() {
  const t = now(), dt = (t - budget.at) / 60000;
  budget.at = t; budget.tokens = Math.min(cap(), budget.tokens + dt * perMin());
}

// Would a call of this kind be allowed now? (no spending)
export function canSpend(kind) {
  const k = KINDS[kind] || KINDS.mind;
  if (k.prio === 0) return true;
  if (now() < budget.pausedUntil) return false;
  refill();
  return budget.tokens >= 1 + k.keep;
}
// Spend one call, or refuse. Returns true if the call may go.
export function spend(kind) {
  const k = KINDS[kind] || KINDS.mind;
  if (!canSpend(kind)) { budget.refused[kind] = (budget.refused[kind] || 0) + 1; return false; }
  if (k.prio > 0) budget.tokens -= 1;
  budget.used[kind] = (budget.used[kind] || 0) + 1;
  budget.log.push({ t: now(), kind });
  if (budget.log.length > 400) budget.log.splice(0, budget.log.length - 400);
  return true;
}
// The service said slow down: low-priority calls wait (the Lord's words still go).
export function pauseFor(ms) { budget.pausedUntil = Math.max(budget.pausedUntil, now() + ms); }

// For the Options panel: calls in the last n minutes, by kind.
export function recent(min = 10) {
  const since = now() - min * 60000, out = {};
  for (const e of budget.log) if (e.t >= since) out[e.kind] = (out[e.kind] || 0) + 1;
  return out;
}
export function resetBudget() { budget.tokens = 3; budget.at = now(); budget.used = {}; budget.refused = {}; budget.log = []; budget.pausedUntil = 0; }
