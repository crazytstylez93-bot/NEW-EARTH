// Free-form actions (ROADMAP Phase 6, step 42). A mind may try anything ("other": "carve a flute", "sing to the
// baby", "hide food under my bed"). The world judge (ai/judge.js judgeAction) says what happens, but only as a
// short list of effects from a fixed menu, and every effect is checked here against the world before it is applied:
//   mood ±10 · feeling towards someone nearby ±15 (they feel half of it) · a need (energy or company) ±20,
//   effort may cost food or water but never gives it · an item: lose only what they carry; gain at most 2 of
//   something they could gather from a source close by, or make by a recipe they know from what they carry ·
//   practice in a skill they could use · a small hurt · knowledge only through the research tree (within reach).
// Anything else is dropped. Without the AI the rules give a little mood and a memory.
import { clamp } from '../core/util.js';
import { G, remember, personById } from '../state.js';
import { ITEMS, RECIPES } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { GATHER } from './actions.js';
import { GATHER_KNOW } from '../data/registry.js';
import { byType } from '../world/objects.js';
import { inv, addInv, bumpRel } from './people.js';
import { injure } from './health.js';
import { judgedIdea, ideasFor } from './research.js';
import { SKILLS, practice } from './skills.js';

export const EFFECTS = ['mood', 'rel', 'need', 'item', 'skill', 'hurt', 'knowledge'];
const NEAR = 8;
const near = (p, o, d = NEAR) => Math.hypot(o.x + .5 - p.x, o.y + .5 - p.y) <= d;

// Could p get item k right here (from a source nearby, or by a recipe from what they carry)?
function canGet(p, k) {
  for (const [w, g] of Object.entries(GATHER)) {
    if ((g.item || w) !== k || !knowsAll(p, GATHER_KNOW[w] || [])) continue;
    if (g.spot) { if (g.spot === 'grass') return true; continue; }   // shore and river finds need the real trip
    if ((byType[g.type] || []).some(o => (!g.ok || g.ok(o)) && near(p, o, 6))) return true;
  }
  const r = Object.values(RECIPES).find(r => r.out[k] && knowsAll(p, r.requires || []));
  if (r && Object.entries(r.in).every(([i, n]) => inv(p, i) >= n)) return r;
  return false;
}

// Check and apply the judge's effects. Returns the effects that were applied.
export function applyFreeform(p, what, verdict) {
  const out = [];
  const effects = Array.isArray(verdict && verdict.effects) ? verdict.effects.slice(0, 4) : [];
  for (const e of effects) {
    if (!e || !EFFECTS.includes(e.type)) continue;
    const n = +e.n || 0;
    if (e.type === 'mood') { const d = clamp(n, -10, 10); if (!d) continue; p.mood = clamp(p.mood + d, 0, 100); out.push({ type: 'mood', n: d }); }
    else if (e.type === 'rel') {
      const q = personById(+e.id); if (!q || q === p || !near(p, { x: q.x - .5, y: q.y - .5 })) continue;
      const d = clamp(n, -15, 15); if (!d) continue;
      bumpRel(p, q.id, d); bumpRel(q, p.id, Math.round(d / 2)); out.push({ type: 'rel', id: q.id, n: d });
    } else if (e.type === 'need') {
      const k = e.need; if (!['energy', 'social', 'food', 'thirst'].includes(k)) continue;
      let d = clamp(n, -20, 20); if ((k === 'food' || k === 'thirst') && d > 0) d = 0;   // effort, not a meal
      if (!d) continue; p.needs[k] = clamp(p.needs[k] + d, 0, 100); out.push({ type: 'need', need: k, n: d });
    } else if (e.type === 'item') {
      const k = e.item; if (!ITEMS[k]) continue;
      if (n < 0) { const d = Math.min(-n, inv(p, k), 3); if (!d) continue; addInv(p, k, -d); out.push({ type: 'item', item: k, n: -d }); }
      else if (n > 0) {
        const how = canGet(p, k); if (!how) continue;
        const d = Math.min(n, 2);
        const got = how === true ? d : how.out[k];
        if (how !== true) for (const [i, m] of Object.entries(how.in)) addInv(p, i, -m);
        addInv(p, k, got); out.push({ type: 'item', item: k, n: got });
      }
    } else if (e.type === 'skill') { if (!SKILLS[e.skill]) continue; practice(p, e.skill, .03); out.push({ type: 'skill', skill: e.skill }); }
    else if (e.type === 'hurt') { if (out.some(x => x.type === 'hurt')) continue; injure(p, 1, `I hurt myself trying to ${String(what).slice(0, 60)}.`); out.push({ type: 'hurt' }); }
    else if (e.type === 'knowledge') {
      if (!ideasFor(p).some(([k]) => k === e.k)) continue;   // only what is within their reach
      judgedIdea(p, e.k, null); out.push({ type: 'knowledge', k: e.k });
    }
  }
  const said = verdict && typeof verdict.outcome === 'string' ? verdict.outcome.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  const imp = clamp(Math.round(+(verdict && verdict.importance) || 4), 1, 8);
  remember(p, said || `I tried to ${String(what).slice(0, 80)}.`, imp);
  p.freeform = (p.freeform || 0) + 1;
  return out;
}
