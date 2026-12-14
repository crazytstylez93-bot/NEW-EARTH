// The faith judge (ROADMAP Phase 4, steps 24–25): what a villager took from the Lord's words at the shrine.
// With the AI it picks teachings from the fixed list of tenets (in the villager's own words), and for a typed
// question a verdict or a project from fixed lists; every answer is checked against those lists. Without the AI
// the words are matched by keywords (sim/faith.js). The sim then decides what follows (hearLord, answerTyped).
import { G } from '../state.js';
import { TENETS } from '../data/faith.js';
import { PUNISH_ORDER, PROJECTS } from '../data/society.js';
import { ai, callAI, parseJ } from './client.js';
import { matchTenets, verdictFromWords, projectFromWords, hearLord, answerTyped } from '../sim/faith.js';

const on = () => !!(ai.sample && G && G.set.ai);

// Returns { tenets: [{k, text}], verdict, project }.
export async function judgeWords(p, said, understood, q) {
  let out = null;
  if (on()) {
    try {
      const list = Object.entries(TENETS).map(([k, t]) => `${k}: ${t.readings[0][0]}`).join('\n');
      const ask = q && q.kind === 'dispute' ? `\nThe villager had asked about a dispute. Which verdict do ORA's words point to? One of: ${PUNISH_ORDER.join(', ')}, or null if none.`
        : q && q.kind === 'decision' ? `\nThe villager had asked which way the village should go: ${q.ref.map(k => `${k} (${PROJECTS[k].label})`).join(' or ')}. Which do ORA's words choose? One of those ids, or null.` : '';
      const prompt = `In a village simulation ORA (the player: the crashed colony ship's AI, which later generations may take for something holy) said to ${p.name}: "${String(said).slice(0, 400)}"\n${p.name} understood it as: "${String(understood || '').slice(0, 200)}"\n${q ? `${p.name} had asked: "${String(q.text).slice(0, 200)}"\n` : ''}\nWhich of these teachings, if any, would ${p.name} take from it and tell the others? Only those the words clearly carry (0 to 3). Put each in ${p.name}'s own simple words (at most 20 words), as they would retell it; they may misread it a little.\n${list}${ask}\n\nOUTPUT JSON only: {"tenets":[{"k":"<id from the list>","text":"..."}],"verdict":null,"project":null}`;
      const r = parseJ(await callAI(prompt, 'quick', 'faith'));
      if (r) {
        const ts = (Array.isArray(r.tenets) ? r.tenets : []).filter(t => t && TENETS[t.k]).slice(0, 3).map(t => ({ k: t.k, text: String(t.text || TENETS[t.k].readings[0][0]).slice(0, 160) }));
        const verdict = PUNISH_ORDER.includes(r.verdict) ? r.verdict : null;
        const project = q && q.kind === 'decision' && q.ref.includes(r.project) ? r.project : null;
        out = { tenets: ts, verdict, project };
      }
    } catch (e) { out = null; }
  }
  if (!out) {
    const words = `${said} ${understood || ''}`;
    out = { tenets: matchTenets(words), verdict: q && q.kind === 'dispute' ? verdictFromWords(words) : null, project: q && q.kind === 'decision' ? projectFromWords(words, q.ref) : null };
  }
  return out;
}

// What the shrine does with it: teachings heard, the question answered. Returns { tenets, outcome }.
export async function faithFromWords(p, said, understood, q) {
  const j = await judgeWords(p, said, understood, q);
  if (!G.people.includes(p)) return { tenets: [], outcome: null };
  hearLord(p, j.tenets, said, understood, q ? q.kind : 'other');
  const outcome = q ? answerTyped(p, q, said, understood, j) : null;
  return { tenets: j.tenets, outcome };
}
