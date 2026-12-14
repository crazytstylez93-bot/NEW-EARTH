// The council's mind (ROADMAP Phase 3, step 19). Once a game day the village's leaders (the elders, the chief,
// or the council of the houses) decide together: rulings on open cases, the village project, perhaps a new
// custom, a festival, or making peace between feuding houses. With AI minds on, one AI call speaks for them,
// as those people would decide; its answer is checked and anything it leaves out or gets wrong is decided by
// the rules (sim/society.js applyDecision).
import { G, ui, hooks, age, personById, ageY } from '../state.js';
import { SEASONS, seasonIdx, yearOf } from '../core/time.js';
import { PROJECTS, PUNISH, NORMS, FESTIVALS } from '../data/society.js';
import { ai, callAI, parseJ } from './client.js';
import { applyDecision, leaders, openCases, priorOffences, repWord, roleOf } from '../sim/society.js';
import { clanName, feuds, clanList } from '../sim/clans.js';
import { foodYears } from '../sim/food.js';

let busy = false;
const word = (v, lo, mid, hi) => v < .35 ? lo : v > .65 ? hi : mid;

export function councilPrompt(d) {
  const s = G.society, L = leaders();
  const who = L.map(p => `${p.name} (${roleOf(p) || 'elder'}, ${ageY(p)}, ${clanName(p.clan) || 'no house'}, ${word(p.traits.kind, 'stern', 'fair', 'gentle')}, ${word(p.traits.temper, 'calm', 'steady', 'hot-tempered')}, ${word(p.faith, 'doubting', 'open', 'devout')})`).join('; ');
  const cases = openCases().map(c => {
    const a = personById(c.a);
    return `case ${c.id}: ${c.kind}${c.item ? ` of ${c.n || 1} ${c.item}` : ''}${c.about ? ` ("${c.about}")` : ''} – accused ${c.an}${a ? ` (${repWord(a)}, ${priorOffences(c.a)} earlier offences)` : ''}, wronged ${c.bn || '-'}; ${c.proven ? 'seen by ' + (c.seenBy || 'witnesses') : 'nobody saw it, only their word'}`;
  });
  const norms = Object.entries(s.norms).map(([k, n]) => `${k}: "${NORMS[k].text}" (${n.written ? 'written law' : n.w > .6 ? 'strong custom' : 'young custom'})`);
  const newNorms = Object.keys(NORMS).filter(k => !s.norms[k]);
  const fests = (G.culture && G.culture.festivals) || [];
  const v = G.village || {};
  return `You are the ${s.stage === 2 ? 'council' : s.stage === 1 ? 'chief and elders' : 'elders'} of a small village in a living-world simulation (technology no further than the classical era). Decide together for today, as these people would, from their characters: ${who}.

THE VILLAGE: ${G.people.length} people in ${clanList().length} houses, year ${yearOf(G.T)}, ${SEASONS[seasonIdx(G.T)]}. Food stored: ${foodYears().toFixed(1)} years. Needs: ${(v.needs || []).join('; ') || 'nothing pressing'}. Homeless adults: ${G.people.filter(p => age(p) >= 16 && !p.home).length}.
Current project: ${s.project ? PROJECTS[s.project.k].label : 'none'}. Feuds: ${feuds().map(f => `${clanName(f.a)} vs ${clanName(f.b)}`).join(', ') || 'none'}.
Customs: ${norms.join('; ') || 'none yet'}.
Festivals: ${fests.map(f => f.name).join(', ') || 'none yet'}.
OPEN CASES:
${cases.join('\n') || 'none'}

Choose:
- "project": one of ${Object.entries(PROJECTS).map(([k, p]) => `${k} (${p.label})`).join(', ')}, or null to keep the current one.
- "rulings": for each open case, a verdict: ${Object.entries(PUNISH).map(([k, p]) => `${k} (${p.label})`).join(', ')}. Exile only for someone who has offended again and again. Be fair: nobody saw it means doubt.
- "norm": a new custom from [${newNorms.join(', ')}] if today's events call for one, else null.
- "festival": {"kind": one of [${Object.keys(FESTIVALS).filter(k => !fests.some(f => f.kind === k)).join(', ')}], "name": a short name in your own words} if the village should start one, else null.
- "mediate": true to bring feuding houses together.
- "speech": one or two sentences the leader says to the village.
Reply with JSON only: {"project":...,"why":"...","rulings":[{"case":ID,"verdict":"...","why":"..."}],"norm":...,"festival":...,"mediate":false,"speech":"..."}`;
}

// Turn the AI's answer into a decision; null if it is no use.
export function readCouncil(r, d) {
  if (!r || typeof r !== 'object') return null;
  const out = { by: 'council AI', rulings: [], why: String(r.why || '').slice(0, 160), speech: String(r.speech || '').slice(0, 200) };
  out.project = PROJECTS[r.project] ? r.project : d.project;
  const open = new Set(openCases().map(c => c.id));
  for (const x of Array.isArray(r.rulings) ? r.rulings : []) if (x && open.has(+x.case) && PUNISH[x.verdict]) out.rulings.push({ case: +x.case, verdict: x.verdict, why: x.why });
  out.norm = NORMS[r.norm] && !G.society.norms[r.norm] ? r.norm : d.norm;
  const fests = (G.culture && G.culture.festivals) || [];
  out.festival = r.festival && FESTIVALS[r.festival.kind] && !fests.some(f => f.kind === r.festival.kind) ? { kind: r.festival.kind, name: String(r.festival.name || '').slice(0, 40) || undefined } : d.festival;
  out.mediate = !!r.mediate && feuds().length > 0;
  return out;
}

hooks.councilDecide = d => {
  if (!ai.sample || !G || !G.set.ai || busy || ui.skip || !leaders().length) return false;
  // Not worth a call on a quiet day with nothing to rule on and no reason to change course.
  if (!openCases().length && !d.norm && !d.festival && (!d.project || (G.society.project && G.society.project.k === d.project))) return false;
  busy = true;
  const g = G;
  (async () => {
    let dec = null;
    try { dec = readCouncil(parseJ(await callAI(councilPrompt(d), 'default', 'council')), d); } catch (e) { dec = null; }
    busy = false;
    if (G !== g) return;   // a new world was started meanwhile
    applyDecision(dec || d, dec ? d : null);
  })();
  return true;
};
