// The world judge (ROADMAP Phase 2, step 14): decides what the Lord's words and the villagers' own attempts
// have to do with the research tree. The AI only picks from a list it is given, and its answer is checked:
// a discovery must be within the person's reach (sim/research.js decides what happens).
// Without the AI, the Lord's words are matched by keywords and experiments follow the rules.
import { G, hooks, remember } from '../state.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { ai, callAI, parseJ } from './client.js';
import { ideasFor, tryIdea, judgedIdea, hearHint, matchWords } from '../sim/research.js';
import { applyFreeform } from '../sim/freeform.js';
import { inv, nearbyPeople } from '../sim/people.js';
import { SKILLS } from '../sim/skills.js';
import { ITEMS } from '../data/registry.js';

const on = () => !!(ai.sample && G && G.set.ai);
const line = k => `${k}: ${KNOWLEDGE[k].name} – ${KNOWLEDGE[k].desc}`;

// What the Lord said, as far as knowledge goes. Returns 'none' | 'known' | 'hint' | 'discovered' | 'myth'.
export async function judgeHint(p, text, understood) {
  let k = null, clarity = .5;
  if (on()) {
    try {
      const cands = Object.keys(KNOWLEDGE).filter(id => !p.know.includes(id));
      const prompt = `In a colony simulation ORA (the player: the crashed ship's AI) said to ${p.name}: "${String(text).slice(0, 400)}"\n${p.name} understood it as: "${String(understood || '').slice(0, 200)}"\n\nDoes this teach or hint at ONE of these pieces of knowledge? Only say yes if the words clearly point at it.\n${cands.map(line).join('\n')}\n\nOUTPUT JSON only: {"k":"<id from the list, or none>","clarity":0.0-1.0 (how clear and practical the hint is)}`;
      const r = parseJ(await callAI(prompt, 'quick', 'judge'));
      if (r && KNOWLEDGE[r.k]) { k = r.k; clarity = +r.clarity || .5; }
      else if (r && r.k === 'none') return 'none';
    } catch (e) { k = null; }
  }
  if (!k) k = matchWords(text);
  if (!k || !G.people.includes(p)) return 'none';
  return hearHint(p, k, clarity, understood || text);
}

// A villager's own attempt ("experiment" or a free-form "other" action).
let busy = false, last = 0;
export async function judgeIdea(p, idea) {
  const ideas = ideasFor(p).map(([k]) => k);
  if (!on() || busy || Date.now() - last < 8000 || !ideas.length) { tryIdea(p); return; }
  busy = true; last = Date.now();
  try {
    const prompt = `In a colony simulation (colonists on an alien planet who lost their ship's tools; what they make by hand goes no further than the classical era), ${p.name} tries something: "${String(idea).slice(0, 200)}".\nCould this attempt, done by hand with what they have, lead to ONE of these discoveries? Be strict: only if the attempt is really about it.\n${ideas.map(line).join('\n')}\n\nOUTPUT JSON only: {"k":"<id from the list, or none>","what_happened":"one short first-person sentence by ${p.name} about how it went"}`;
    const r = parseJ(await callAI(prompt, 'quick', 'judge'));
    if (G.people.includes(p)) judgedIdea(p, r && ideas.includes(r.k) ? r.k : null, r && r.what_happened);
  } catch (e) { if (G.people.includes(p)) tryIdea(p); }
  busy = false;
}

hooks.judgeIdea = (p, idea) => { judgeIdea(p, idea); };

// The world judge for free-form actions (ROADMAP Phase 6, step 42). The AI describes what happened as a few effects
// from a fixed menu; sim/freeform.js checks every one against the world before it happens.
export function actionPrompt(p, what) {
  const near = nearbyPeople(p, 8).slice(0, 5).map(q => `${q.id}: ${q.name}`).join(', ') || 'nobody';
  const carry = Object.entries(p.inv).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing';
  const ideas = ideasFor(p).map(([k]) => k);
  return `In a living-world village simulation (technology no further than the classical era), ${p.name} tries: "${String(what).slice(0, 200)}".
They carry: ${carry}. Nearby: ${near}. Mood ${Math.round(p.mood)}/100, energy ${Math.round(p.needs.energy)}, company ${Math.round(p.needs.social)}.
Say plainly and realistically what comes of it, as a few effects. Small, believable outcomes; often nothing much happens.
Effects (0 to 3), only from this menu:
{"type":"mood","n":-10..10}
{"type":"rel","id":<id of someone nearby>,"n":-15..15}
{"type":"need","need":"energy|social|food|thirst","n":-20..20}   (effort costs food and water; only rest or company restore)
{"type":"item","item":"<${Object.keys(ITEMS).join('|')}>","n":-3..2}   (gain only what could be gathered or made right there)
{"type":"skill","skill":"<${Object.keys(SKILLS).join('|')}>"}
{"type":"hurt"}   (only if it was risky)
${ideas.length ? `{"type":"knowledge","k":"<${ideas.join('|')}>"}   (only if the attempt is really about it)` : ''}
OUTPUT JSON only: {"outcome":"one short first-person sentence by ${p.name} about how it went","effects":[...],"importance":1-8}`;
}
let aBusy = false;
export async function judgeAction(p, what) {
  if (!on() || aBusy) { remember(p, `I tried: ${String(what).slice(0, 100)}`, 3); p.mood += 1; return null; }
  aBusy = true;
  let applied = null;
  try {
    const r = parseJ(await callAI(actionPrompt(p, what), 'quick', 'judge'));
    if (G.people.includes(p)) applied = applyFreeform(p, what, r || {});
  } catch (e) { if (G.people.includes(p)) { remember(p, `I tried: ${String(what).slice(0, 100)}`, 3); p.mood += 1; } }
  aBusy = false;
  return applied;
}
hooks.judgeAction = (p, what) => { judgeAction(p, what); };
