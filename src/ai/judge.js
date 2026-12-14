// The world judge (ROADMAP Phase 2, step 14): decides what the Lord's words and the villagers' own attempts
// have to do with the research tree. The AI only picks from a list it is given, and its answer is checked:
// a discovery must be within the person's reach (sim/research.js decides what happens).
// Without the AI, the Lord's words are matched by keywords and experiments follow the rules.
import { G, hooks } from '../state.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { ai, callAI, parseJ } from './client.js';
import { ideasFor, tryIdea, judgedIdea, hearHint, matchWords } from '../sim/research.js';

const on = () => !!(ai.sample && G && G.set.ai);
const line = k => `${k}: ${KNOWLEDGE[k].name} – ${KNOWLEDGE[k].desc}`;

// What the Lord said, as far as knowledge goes. Returns 'none' | 'known' | 'hint' | 'discovered' | 'myth'.
export async function judgeHint(p, text, understood) {
  let k = null, clarity = .5;
  if (on()) {
    try {
      const cands = Object.keys(KNOWLEDGE).filter(id => !p.know.includes(id));
      const prompt = `In a village simulation the Voice (the player) said to ${p.name}: "${String(text).slice(0, 400)}"\n${p.name} understood it as: "${String(understood || '').slice(0, 200)}"\n\nDoes this teach or hint at ONE of these pieces of knowledge? Only say yes if the words clearly point at it.\n${cands.map(line).join('\n')}\n\nOUTPUT JSON only: {"k":"<id from the list, or none>","clarity":0.0-1.0 (how clear and practical the hint is)}`;
      const r = parseJ(await callAI(prompt, 'quick'));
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
    const prompt = `In a village simulation (technology no further than the classical era), ${p.name} tries something: "${String(idea).slice(0, 200)}".\nCould this attempt, done by hand with what they have, lead to ONE of these discoveries? Be strict: only if the attempt is really about it.\n${ideas.map(line).join('\n')}\n\nOUTPUT JSON only: {"k":"<id from the list, or none>","what_happened":"one short first-person sentence by ${p.name} about how it went"}`;
    const r = parseJ(await callAI(prompt, 'quick'));
    if (G.people.includes(p)) judgedIdea(p, r && ideas.includes(r.k) ? r.k : null, r && r.what_happened);
  } catch (e) { if (G.people.includes(p)) tryIdea(p); }
  busy = false;
}

hooks.judgeIdea = (p, idea) => { judgeIdea(p, idea); };
