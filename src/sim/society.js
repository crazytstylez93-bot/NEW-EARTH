// Society (ROADMAP Phase 3, steps 18–20 and 23): reputation, leaders, group decisions, norms and laws,
// crimes, cases and punishments, feuds between houses.
//
// G.society = {
//   stage   0 elders (a band: the eldest decide together) · 1 chief · 2 council (chief + heads of the houses)
//   chief, since, elders [ids], council [ids], chiefs [{id, name, t, end}]
//   project {k, t, why, by}           what the leaders asked everyone to put first (data/society.js PROJECTS)
//   norms {k: {w, t, src, written}}  customs and laws; w = how strongly they are held (0–1)
//   cases [{id, t, kind, a, b, item, n, wit, proven, open, verdict, why, by}]   crimes and complaints
//   decided (day of the last decision), speech (the last words of the leaders)
// }
// Once a day the leaders decide: rulings on open cases, the village project, a new norm, a festival. The
// rules below always work out a decision; when AI minds are on, the council's AI (ai/council.js) may decide
// instead (hooks.councilDecide), and its answer goes through the same checks (applyDecision).
import { rnd, rr, clamp, pick } from '../core/util.js';
import { DAY, seasonIdx, yearOf } from '../core/time.js';
import { G, hooks, age, personById, remember, chron } from '../state.js';
import { NORMS, PUNISH, PUNISH_ORDER, PROJECTS, FESTIVALS } from '../data/society.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { byType } from '../world/objects.js';
import { bumpRel, rel, leaveVillage, nearbyPeople, addInv, inv } from './people.js';
import { clanList, bumpClanRel, feuds, clanName, members } from './clans.js';
import { villageKnows } from './tech.js';
import { foodYears, foodBalance } from './food.js';
import { forestThin } from './planner.js';
import { on } from './life.js';
import { afterWork } from './work.js';

const ADULT = 16;
export const CHIEF_AT = 12, COUNCIL_AT = 30;   // adults needed for a chief, for a council (with 3 houses)

export function initSociety() {
  G.society = { stage: 0, chief: 0, since: 0, elders: [], council: [], chiefs: [], project: null, norms: {}, cases: [], decided: -1, speech: '', nextCase: 1 };
}
const S = () => G.society || (initSociety(), G.society);
export const adults = () => G.people.filter(p => age(p) >= ADULT);

// ---- reputation (p.rep, 0–100, 50 at birth) ----
export const repOf = p => (p.rep === undefined ? 50 : p.rep);
// Good deeds count for less the more respected someone already is; bad ones always count in full.
export function bumpRep(p, d) { if (p) { const r = repOf(p); p.rep = clamp(r + (d > 0 ? d * (100 - r) / 50 : d), 0, 100); } }
export const repWord = p => { const r = repOf(p); return r < 25 ? 'distrusted' : r < 42 ? 'doubted' : r < 60 ? 'ordinary' : r < 78 ? 'respected' : 'honoured'; };
const DEED = { teach: .5, heal: .8, give: .5, preach: .15, build: .1, deposit: .05, tend_fire: .05, experiment: .1 };
afterWork.push((p, a) => { const d = DEED[a.a]; if (d) bumpRep(p, d); });
on('discovery', (p, k, first) => bumpRep(p, first ? 8 : 2));

// How much weight someone carries with the others: reputation, years, skill, friends and family.
// Worked out once per person per moment of game time: the council sorts the village by it (Phase 8: speed).
const stCache = new Map(); let stT = -1, stWorld = null;
export function standing(p) {
  if (stT !== G.T || stWorld !== G) { stCache.clear(); stT = G.T; stWorld = G; }
  let v = stCache.get(p.id);
  if (v === undefined) stCache.set(p.id, v = standingNow(p));
  return v;
}
function standingNow(p) {
  const a = age(p);
  let friends = 0; for (const q of G.people) if (q !== p && rel(q, p) > 30) friends++;
  const sk = Object.values(p.skill || {}).reduce((s, v) => s + v, 0);
  const house = p.clan ? members(p.clan).length : 0;
  return repOf(p) + Math.min(a, 60) * .6 - Math.max(0, a - 70) * 2 + sk * 6 + Math.min(friends, 20) * 1.2 + Math.min(house, 30) * .4 + (p.traits.brave || .5) * 8;
}

// ---- leaders ----
export function leaders() {
  const s = S();
  const ids = s.stage === 2 ? s.council : s.stage === 1 ? [s.chief, ...s.elders.filter(id => id !== s.chief).slice(0, 2)] : s.elders;
  return ids.map(personById).filter(p => p && p.alive);
}
export const roleOf = p => {
  const s = S(); if (!p) return '';
  if (s.chief === p.id) return 'chief';
  if (s.stage === 2 && s.council.includes(p.id)) return 'council';
  if (s.elders.includes(p.id)) return 'elder';
  return '';
};

function chooseChief(why) {
  const s = S(), prev = personById(s.chief) || (s.chiefs.length ? { id: s.chiefs[s.chiefs.length - 1].id } : null);
  const cands = adults().filter(p => age(p) >= 22 && age(p) < 72 && repOf(p) >= 30);
  if (!cands.length) return;
  // The longer chiefs have ruled, the more the village looks to the old chief's children.
  const lineage = Math.min(30, s.chiefs.length * 6);
  const score = p => standing(p) + (prev && p.parents.includes(prev.id) ? lineage : 0) + rr(0, 8);
  const c = cands.sort((a, b) => score(b) - score(a))[0];
  const first = !s.chiefs.length;
  if (s.chiefs.length) s.chiefs[s.chiefs.length - 1].end = G.T;
  s.chief = c.id; s.since = G.T; s.chiefs.push({ id: c.id, name: c.name, t: G.T, why });
  if (s.chiefs.length > 60) s.chiefs.shift();
  if (s.stage < 1) s.stage = 1;
  bumpRep(c, 5); remember(c, `The village has chosen me as chief.`); c.urgent = true;
  for (const p of G.people) if (p !== c && age(p) >= 8) remember(p, `${c.name} is our chief now.`);
  chron(first ? `The elders gather and choose ${c.name} as the first chief of the village.`
    : `${why} ${c.name}${prev && c.parents.includes(prev.id) ? ', child of the old chief,' : ''} is chosen as chief.`, 'f1');
  hooks.societyEvent && hooks.societyEvent('chief', c);
  emitStory('chief', { who: c.name, first });
}
let emitStory = () => {};
export function setStoryHook(f) { emitStory = f; }

export function updateLeaders() {
  const s = S(), ad = adults();
  // Elders: the eldest three adults over forty who are not distrusted (or simply the eldest).
  const old = ad.filter(p => repOf(p) >= 30).sort((a, b) => a.born - b.born);
  s.elders = (old.filter(p => age(p) >= 40).length >= 2 ? old.filter(p => age(p) >= 40) : old).slice(0, 3).map(p => p.id);
  // A chief once the band is big enough; a new one when the chief dies, is driven out, grows too old or loses
  // the village's trust.
  const c = personById(s.chief);
  if (ad.length >= CHIEF_AT || s.stage >= 1) {
    if (!c) chooseChief(s.chief ? 'The chief is gone.' : '');
    else if (repOf(c) < 22) { remember(c, 'The village no longer follows me.'); bumpRep(c, -5); chooseChief(`The village has lost faith in ${c.name}.`); }
    else if (age(c) >= 75 && rnd() < .05) { remember(c, 'I am too old to lead. Someone younger must.'); chooseChief(`${c.name} is too old to lead and steps aside.`); }
  }
  // A council: the chief and the head (most respected member) of each house with at least three adults.
  const houses = clanList().map(h => ({ ...h, ad: members(h.id).filter(p => age(p) >= ADULT) })).filter(h => h.ad.length >= 3);
  if (s.stage >= 1 && houses.length >= 3 && ad.length >= COUNCIL_AT) {
    // With the knowledge of councils the whole village chooses the most respected, whatever their house.
    const seats = villageKnows('councils') ? ad.slice().sort((a, b) => standing(b) - standing(a)).slice(0, 7)
      : houses.slice(0, 7).map(h => h.ad.sort((a, b) => standing(b) - standing(a))[0]);
    const ids = [...new Set([s.chief, ...seats.map(p => p.id)])].filter(Boolean);
    if (s.stage < 2) { s.stage = 2; chron(`The heads of the houses now sit in council with chief ${personById(s.chief) ? personById(s.chief).name : ''}: ${seats.map(p => p.name).join(', ')}.`, 'f1'); }
    s.council = ids;
  } else if (s.stage === 2 && houses.length < 2) { s.stage = 1; s.council = []; }
}

// ---- norms ----
export const normW = k => { const n = S().norms[k]; return n ? n.w : 0; };
export function adoptNorm(k, src, why) {
  const s = S(); if (!NORMS[k]) return false;
  if (s.norms[k]) { s.norms[k].w = Math.min(1, s.norms[k].w + .15); return false; }
  s.norms[k] = { w: .35, t: G.T, src: src || 'custom', why: why || '' };
  chron(`A new custom: “${NORMS[k].text}”${why ? ` (${why})` : ''}`, 'f1');
  for (const p of G.people) if (age(p) >= 8) remember(p, `It is our custom now: ${NORMS[k].text}`);
  return true;
}
function upkeepNorms() {
  const s = S(), law = villageKnows('law');
  for (const [k, n] of Object.entries(s.norms)) {
    if (law && !n.written) { n.written = G.T; n.w = Math.max(n.w, .7); chron(`The custom “${NORMS[k].text}” is written down as law.`, 'f1'); }
    if (!n.written) n.w = Math.max(.2, n.w - .0005);   // a custom nobody upholds fades over decades
  }
}

// ---- crimes and cases ----
export function openCase(kind, a, b, extra) {
  const s = S();
  const c = Object.assign({ id: s.nextCase++, t: G.T, kind, a: a.id, an: a.name, b: b ? b.id : 0, bn: b ? b.name : '', wit: [], proven: false, open: true }, extra || {});
  s.cases.push(c); if (s.cases.length > 80) s.cases.shift();
  if (b && a.clan && b.clan && a.clan !== b.clan) bumpClanRel(a.clan, b.clan, kind === 'violence' ? -25 : -15);
  return c;
}
export const openCases = () => S().cases.filter(c => c.open);
export const priorOffences = id => S().cases.filter(c => c.a === id && !c.open && c.verdict && c.verdict !== 'none').length;

// Who saw it: awake people nearby notice with a chance (more if they are close).
export function witnesses(p, q, r) {
  return nearbyPeople(p, r || 7).filter(w => w !== q && w.alive && !w.asleep && age(w) >= 6 && rnd() < .55 - Math.hypot(w.x - p.x, w.y - p.y) * .05);
}

// Stealing (the steal action, sim/actions-society.js): p takes n of item from q.
export function stealFrom(p, q, item, n) {
  n = Math.min(n, inv(q, item)); if (n <= 0) return null;
  addInv(q, item, -n); addInv(p, item, n);
  const sees = !q.asleep && rnd() < .45, wit = witnesses(p, q);
  if (!sees && !wit.length) {
    remember(q, `Some of my ${item} are gone. Someone has taken them.`);
    remember(p, `I took ${n} ${item} from ${q.name} and nobody saw.`);
    S().hidden = (S().hidden || 0) + 1;
    return { seen: false };
  }
  const c = openCase('theft', p, q, { item, n, wit: wit.map(w => w.id), proven: true, seenBy: sees ? q.name : wit[0].name });
  bumpRel(q, p.id, -30); bumpRep(p, -10);
  for (const w of wit) { bumpRel(w, p.id, -10); remember(w, `I saw ${p.name} steal ${item} from ${q.name}.`); }
  remember(q, `${p.name} stole ${n} ${item} from me${sees ? '' : '. ' + wit[0].name + ' saw it'}!`); q.urgent = true;
  remember(p, `I took ${item} from ${q.name} and was seen.`);
  q.bubble = { text: pick(['Thief!', 'Give that back!', 'Stop! That is mine!']), until: G.T + 60 };
  return { seen: true, c };
}

// Anger (behaviour.js): someone who snaps may strike, if their temper is hot.
export function strike(p, q) {
  q.health = Math.max(1, q.health - rr(4, 12));
  bumpRel(q, p.id, -25); bumpRel(p, q.id, -5); bumpRep(p, -6);
  const wit = witnesses(p, q, 6);
  remember(q, `${p.name} struck me in anger!`); remember(p, `I struck ${q.name} in anger.`);
  q.bubble = { text: pick(['Ow!', 'Why did you hit me?', 'Help!']), until: G.T + 60 }; q.urgent = true;
  for (const w of wit) { bumpRel(w, p.id, -6); remember(w, `I saw ${p.name} strike ${q.name}.`); }
  // The one struck complains; it is proven if anyone saw it or the striker owns up.
  if (age(q) >= 10 || wit.length) openCase('violence', p, q, { wit: wit.map(w => w.id), proven: wit.length > 0 || (p.traits.kind || .5) > .6 });
}

// A complaint (the accuse action): proven if the accused really wronged the accuser and nobody judged it yet.
export function accuse(p, q, about) {
  const s = S();
  const real = s.cases.find(c => c.a === q.id && c.b === p.id && !c.proven && c.open);
  if (real) { real.proven = true; real.wit.push(p.id); remember(p, `I told the elders what ${q.name} did.`); return real; }
  const c = openCase('complaint', q, p, { about: String(about || '').slice(0, 120), proven: false, accuser: p.id });
  remember(p, `I accused ${q.name} before the elders: ${c.about || 'of wronging me'}.`); remember(q, `${p.name} accused me before the elders.`);
  bumpRel(q, p.id, -15);
  return c;
}

// ---- deciding ----
// What the rules would decide today. Same shape as the AI council's answer.
export function rulesDecision() {
  const s = S(), L = leaders();
  const avg = t => L.length ? L.reduce((x, p) => x + (p.traits[t] || .5), 0) / L.length : .5;
  const kind = avg('kind'), temper = avg('temper');
  const rulings = openCases().map(c => ({ case: c.id, verdict: rulingFor(c, kind, temper, s.stage) }));
  // The project: whatever the village needs most, weighed by the leaders' characters.
  const sc = projectScores(L);
  let best = Object.entries(sc).sort((a, b) => b[1] - a[1])[0];
  const cur = s.project && s.project.k;
  if (cur && sc[cur] !== undefined && G.T - s.project.t < 9 * DAY && sc[cur] * 1.3 >= best[1]) best = [cur, sc[cur]];
  const project = best && best[1] > .5 ? best[0] : null;
  // A norm: after the first case of its kind, or when hunger, death or the chief call for it.
  let norm = null;
  for (const c of openCases()) { const k = { theft: 'steal', violence: 'violence', cheating: 'cheat' }[c.kind]; if (k && !s.norms[k] && c.proven) { norm = k; break; } }
  if (!norm && !s.norms.share && foodYears() < .4 && G.people.length >= 6) norm = 'share';
  if (!norm && !s.norms.heed && s.stage >= 1 && G.T - s.since > 9 * DAY) norm = 'heed';
  if (!norm && !s.norms.dead && villageKnows('burial') && (G.dead || []).length >= 3) norm = 'dead';
  // A festival: once the village is big enough and keeps time (or has a chief), one new feast a year.
  let festival = null;
  const fests = (G.culture && G.culture.festivals) || [];
  if (G.people.length >= 15 && (villageKnows('calendar') || s.stage >= 1) && fests.length < 4 && !fests.some(f => G.T - f.since < 36 * DAY)) {
    const k = ['harvest', 'midwinter', 'sowing', 'remembrance'].find(x => !fests.some(f => f.kind === x));
    if (k && (k !== 'remembrance' || villageKnows('burial'))) festival = { kind: k };
  }
  const chief = personById(s.chief);
  const speech = project ? `${chief ? chief.name : 'The elders'}: ${PROJECTS[project].text}` : '';
  return { project, rulings, norm, festival, speech, by: 'rules' };
}

function rulingFor(c, kind, temper, stage) {
  if (!c.proven) {
    if (c.kind !== 'complaint') return 'none';
    const a = personById(c.a), b = personById(c.b);
    return a && b && standing(b) > standing(a) + 25 ? 'warn' : 'none';
  }
  const prior = priorOffences(c.a), nw = normW({ theft: 'steal', violence: 'violence', cheating: 'cheat', complaint: 'heed', sacrilege: 'pink' }[c.kind] || '');
  let i = 1 + prior + (nw > .6 ? 1 : 0) + (temper > .6 ? 1 : 0) - (kind > .65 ? 1 : 0) + (c.kind === 'theft' || c.kind === 'cheating' ? 1 : 0);
  i = clamp(i, 1, prior >= 3 && stage >= 1 ? 5 : 4);
  let v = PUNISH_ORDER[i];
  if (v === 'restitution' && !(c.kind === 'theft' || c.kind === 'cheating')) v = 'labour';
  return v;
}

export function projectScores(L) {
  const s = S(), y = foodYears(), b = foodBalance(), season = seasonIdx(G.T);
  const homeless = G.people.filter(p => age(p) >= ADULT && !p.home).length;
  const lean = t => L.length ? L.reduce((x, p) => x + (p.traits[t] || .5), 0) / L.length : .5;
  const faith = L.length ? L.reduce((x, p) => x + p.faith, 0) / L.length : .4;
  const sc = {
    food: (y < 1 ? 3 : y < 3 ? 1.2 : .3) + (b !== null && b < 1 ? 1 : 0),
    winter: (G.village && G.village.foresight && G.village.foresight.short ? 3 : 0) + (season === 2 ? .8 : 0),
    housing: homeless / 3,
    forest: forestThin() ? 2.2 : 0,
    faith: G.shrineBuilt ? .4 + faith * 1.2 + ((G.events || []).some(e => e.until > G.T) ? 1 : 0) : 0,
    learning: .4 + lean('curious') * .8,
    crafts: villageKnows('pottery') ? .3 + (villageKnows('markets') ? .8 : 0) : 0,
    // beyond the sea (sim/explore.js): once they can build boats; more when crowded or when ore lies waiting
    explore: villageKnows('raft') ? .2 + lean('curious') * .6 + (G.people.length > 60 ? homeless / 4 : 0)
      + (G.world && Object.keys(G.world.found).length && !villageKnows('copper') ? .8 : 0) : 0,
    feast: (feuds().length ? 2 : 0) + (G.people.length >= 10 && season === 2 && y > 1.5 ? .7 : 0) + (avgMood() < 40 ? 1 : 0),
  };
  if (s.project && s.project.k === 'feast' && G.T - s.project.t < 2 * DAY) sc.feast = 0;
  return sc;
}
const avgMood = () => G.people.length ? G.people.reduce((x, p) => x + p.mood, 0) / G.people.length : 60;

// Apply a decision (from the rules or the AI council). Anything invalid is dropped; returns what was applied.
export function applyDecision(d, fallback) {
  const s = S(), out = { rulings: [] };
  d = d || {};
  for (const r of Array.isArray(d.rulings) ? d.rulings : []) {
    const c = s.cases.find(x => x.id === +r.case && x.open);
    if (!c || !PUNISH[r.verdict]) continue;
    let v = r.verdict;
    if (v === 'exile' && (s.stage < 1 || priorOffences(c.a) < 2 || !c.proven)) v = 'shame';   // the rules guard the harshest sentence
    judge(c, v, r.why); out.rulings.push([c.id, v]);
  }
  // Cases the council did not rule on are decided by the rules.
  if (fallback) for (const r of fallback.rulings || []) { const c = s.cases.find(x => x.id === r.case && x.open); if (c) { judge(c, r.verdict); out.rulings.push([c.id, r.verdict]); } }
  if (d.project && PROJECTS[d.project] && (!s.project || s.project.k !== d.project)) {
    s.project = { k: d.project, t: G.T, why: String(d.why || '').slice(0, 160), by: d.by || 'rules' };
    chron(`The ${s.stage === 2 ? 'council asks' : s.stage === 1 ? 'chief asks' : 'elders ask'} everyone to put first: ${PROJECTS[d.project].label}.${d.speech ? ' ' + String(d.speech).slice(0, 160) : ''}`, '');
    for (const p of G.people) if (age(p) >= 12) remember(p, `The ${s.stage === 2 ? 'council' : s.stage === 1 ? 'chief' : 'elders'} asked us: ${PROJECTS[d.project].text}`);
    out.project = d.project;
    if (d.project === 'feast' && hooks.callFeast) hooks.callFeast();
  }
  if (d.norm && NORMS[d.norm] && adoptNorm(d.norm, s.stage === 2 ? 'council' : s.stage === 1 ? 'chief' : 'custom', d.normWhy)) out.norm = d.norm;
  if (d.festival && FESTIVALS[d.festival.kind] && hooks.foundFestival) out.festival = hooks.foundFestival(d.festival.kind, d.festival.name);
  if (d.speech) s.speech = String(d.speech).slice(0, 200);
  if (d.mediate) mediate();
  s.lastBy = d.by || 'rules';
  return out;
}

function judge(c, v, why) {
  const s = S(), a = personById(c.a), b = personById(c.b);
  c.open = false; c.verdict = v; c.why = why ? String(why).slice(0, 160) : ''; c.jt = G.T;
  c.by = s.stage === 2 ? 'council' : s.stage === 1 ? 'chief' : 'elders';
  if (!a) return;
  const P = PUNISH[v];
  bumpRep(a, P.rep);
  if (c.proven && v !== 'none') {
    const nk = { theft: 'steal', violence: 'violence', cheating: 'cheat', sacrilege: 'pink' }[c.kind];
    if (nk && s.norms[nk]) s.norms[nk].w = Math.min(1, s.norms[nk].w + .08);
  }
  if (v === 'none') {
    if (c.kind === 'complaint' && b) { bumpRep(b, -3); remember(b, `The ${c.by} did not believe me about ${a.name}.`); }
    remember(a, `The ${c.by} set me free.`);
    return;
  }
  if (v === 'restitution' && b) {
    const n = Math.min(inv(a, c.item) || 0, (c.n || 1) * 2);
    if (n > 0) { addInv(a, c.item, -n); addInv(b, c.item, n); }
    else { a.duty = G.T + 2 * DAY; a.dutyJob = 'woodcutter'; }
  }
  if (v === 'labour') { a.duty = G.T + 3 * DAY; a.dutyJob = pick(['woodcutter', 'builder']); }
  if (v === 'shame') { for (const q of G.people) if (q !== a && age(q) >= 8) bumpRel(q, a.id, -6); a.mood -= 25; }
  if (b) { bumpRel(b, a.id, 5); if (a.clan && b.clan && a.clan !== b.clan) bumpClanRel(a.clan, b.clan, 8); }   // justice done: anger cools
  remember(a, `The ${c.by} judged me for ${c.kind}: I was ${P.label}.`); a.urgent = true;
  if (b) remember(b, `The ${c.by} judged ${a.name} for what they did to me: ${P.label}.`);
  const what = c.kind === 'theft' ? `stealing ${c.item} from ${c.bn}` : c.kind === 'violence' ? `striking ${c.bn}` : c.kind === 'cheating' ? `cheating ${c.bn}` : c.kind === 'sacrilege' ? 'eating the forbidden pink fruit' : `what ${c.bn} accused them of`;
  if (v === 'exile') {
    chron(`${a.name} is driven out of the village for ${what}, after ${priorOffences(a.id)} earlier offences.`, 'd1');
    emitStory('exile', { who: a.name });
    leaveVillage(a, 'driven out of the village');
  } else if (v !== 'warn' || s.cases.filter(x => !x.open).length <= 3) chron(`${a.name} is ${P.label} for ${what}.`, '');
}

// The leaders bring feuding houses together: the worst feud is eased.
export function mediate() {
  const f = feuds().sort((a, b) => a.v - b.v)[0]; if (!f) return false;
  bumpClanRel(f.a, f.b, 35);
  chron(`The ${S().stage === 2 ? 'council' : 'chief'} brings the ${clanName(f.a)} and the ${clanName(f.b)} together to make peace.`, 'b1');
  return true;
}

// ---- once a day (morning) ----
export function dailySociety() {
  const s = S();
  for (const p of G.people) if (p.rep !== undefined) p.rep += (50 - p.rep) * .015;   // reputations settle back over a year or two
  for (const p of G.people) if (p.duty && p.duty < G.T) { p.duty = 0; p.dutyJob = ''; remember(p, 'My punishment is over.'); }
  updateLeaders(); upkeepNorms();
  const day = Math.floor(G.T / DAY);
  if (s.decided === day || !G.people.length) return;
  s.decided = day;
  const d = rulesDecision();
  if (hooks.councilDecide && hooks.councilDecide(d)) return;   // the AI council answers later, via applyDecision
  applyDecision(d);
}
