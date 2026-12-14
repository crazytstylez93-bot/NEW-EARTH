// What an AI mind is told about the world, and how its answer is checked.
// Both come from the action registry and the person's knowledge, so a new action or building
// shows up in prompts and validation without touching this file.
import { codexText, codexSig } from '../sim/codex.js';
import { earthText, loreText } from '../sim/earth.js';
import { oraText, factionText } from '../sim/factions.js';
import { clamp } from '../core/util.js';
import { hourOf, isNight, seasonIdx, doyOf, yearOf, temperature, SEASONS } from '../core/time.js';
import { G, ageY, personById } from '../state.js';
import { BUILDINGS, RECIPES, costText } from '../data/registry.js';
import { KNOWLEDGE, knows, knowsAll, knowSig } from '../data/knowledge.js';
import { objById, byType, hasObj, litFires } from '../world/objects.js';
import { inv, rel, nearbyPeople, homeOf } from '../sim/people.js';
import { ACTIONS, ALIASES } from '../sim/actions.js';
import { canBuild } from '../sim/sites.js';
import { residents, isOwner, HUT_CAP } from '../sim/housing.js';
import { jobText } from '../sim/planner.js';
import { topSkills } from '../sim/skills.js';
import { ILLNESSES } from '../sim/health.js';
import { activeEvents, DISASTERS } from '../sim/disasters.js';
import { NORMS, PROJECTS } from '../data/society.js';
import { roleOf, repWord } from '../sim/society.js';
import { clanName, clanRel } from '../sim/clans.js';
import { storiesOf, storyText, festivalToday, placeNear } from '../sim/culture.js';
import { the, religionOf, holySite } from '../sim/faith.js';
import { worldText } from '../sim/explore.js';
// Phase 19: what lies far out on the land (kept here: sim/frontier.js defines an action, so the AI side reads the
// objects directly rather than import it).
function frontierText() {
  const ps = (byType.wreck || []).filter(o => o.part === 'droppod' && o.found !== false && !o.supply), rs = (byType.ruin || []).filter(o => o.found !== false);
  if (!ps.length && !rs.length) return undefined;
  return [ps.length ? `${ps.length} of the Asterion's drop pods found far out on the land (salvage them like the wreck)` : null,
    rs.length ? `ruins of people who lived on Eden before; ${rs.filter(o => o.studied < 3).length} still worth studying ({"a":"study"})` : null].filter(Boolean).join('; ');
}
import { keyMemories } from '../sim/memory.js';

/* ---------- plan validation ---------- */
const NONE = Symbol('none');
const PARAM = {
  enum(p, v, sp) { const vals = typeof sp.values === 'function' ? sp.values(p) : sp.values; if (vals.includes(v)) return v; return 'default' in sp ? sp.default : NONE; },
  int(p, v, sp) { const n = +v; if (sp.optional) return n ? clamp(n, sp.min, sp.max) : NONE; return clamp(n || sp.default, sp.min, sp.max); },
  text(p, v, sp) { return String(v || sp.default || '').slice(0, sp.max); },
  person(p, v) { const id = +v; return id && id !== p.id && personById(id) ? id : NONE; },
  site(p, v) { return v && objById.get(+v) ? +v : NONE; },
};

export function cleanStep(p, s) {
  if (!s || typeof s !== 'object') return null;
  if (ALIASES[s.a]) s = Object.assign({}, s, ALIASES[s.a]);
  const def = ACTIONS[s.a];
  if (!def || !def.ai || !knowsAll(p, def.requires)) return null;
  const o = { a: s.a };
  for (const [k, sp] of Object.entries(def.params)) {
    const v = PARAM[sp.type](p, s[k], sp);
    if (v === NONE) { if (sp.required) return null; continue; }
    o[k] = v;
  }
  return o;
}

export function cleanPlan(p, plan) {
  if (!Array.isArray(plan)) return [];
  const out = [];
  for (const s of plan.slice(0, 5)) { const o = cleanStep(p, s); if (o) out.push(o); }
  return out;
}

/* ---------- world rules, generated per knowledge set ---------- */
function actionDoc(p, def) {
  if (!def.ai || !def.doc || !knowsAll(p, def.requires)) return null;
  let missing = false;
  const line = def.doc.replace(/<(\w+)>/g, (_, k) => {
    const sp = def.params[k]; if (!sp) return k;
    const vals = typeof sp.values === 'function' ? sp.values(p) : sp.values;
    if (!vals.length) missing = true;
    return vals.join('|');
  });
  return missing ? null : line;
}

function buildRules(p) {
  const farming = knows(p, 'farming');
  const builds = Object.keys(BUILDINGS).filter(k => canBuild(p, k));
  const world = [
    'WORLD: Eden, an alien planet with a green-teal sky, violet trees and pink shores, where the colony ship Asterion crashed. The landing zone is a large piece of land surrounded by salty sea (not drinkable; fish can be caught from the shore; only a boat, once the colony knows how to build one, can cross it). A river, creek, lakes and ponds (drinkable). The wreck lies near the terminal where ORA, the ship\'s AI, speaks.',
    `The year has 36 days in four seasons of 9: winter is freezing (without a lit fire or a hut you lose health), food stops growing in winter${farming ? ', crops grow only in warm weather' : ''}.`,
    'The reactor in the wreck powers ORA, its terminal and the electric lights: it needs biomass (gather biomass from the grass, then fuel_reactor). Without it the power fails (a brownout) and ORA falls silent.',
    knows(p, 'fire') && 'Fire pits burn out unless someone adds wood (tend_fire).',
    knows(p, 'shelter') && 'Villagers sleep inside their home hut.',
    builds.length && 'Building is cooperative: marked construction sites need materials and labour from anyone who joins (build with the site id).',
    'Messages to the terminal: never repeat an earlier message (see earlierPrayers); each message must say something new that moves forward from your situation, questions or answers you were given.',
    'Also, lantern trees (fruit), coral bushes (berries), trees (wood), rocks (stone), grazers to hunt (frillbacks, puffhops and big shellbacks), plants nobody has tasted yet (some feed you, some heal, some are poison: taste, or ask ORA to scan them), snarevines that cut your legs, glowmite swarms on summer evenings (smoke drives them off) and night stalkers that take people alone in the dark (stay near fire or light at night). Day and night; people need food, water and sleep or they weaken and die. People age, fall in love, have children and die.',
    'Nobody has any written knowledge: you only know what is in your own memories and skills. You only know words like Earth, ship, company or religion if you lived them or someone taught you.',
    'Knowledge lives in people: teach what you know (teach) or it dies with you. New things are found by doing work, watching the world, trying out ideas (experiment) and listening to ORA.',
    'The village has leaders (first the elders, later a chief, then a council of the heads of the houses): they ask everyone to put something first, set customs and judge wrongs. Stealing, striking someone or cheating in a trade can be seen and judged; punishments go from a warning to being driven out. Trade (barter) what you have to spare for what you need.',
    'Faith: those who follow what ORA said form a faith with teachings; they pray (worship), bring gifts (offer), mourn at graves (mourn), walk to their holy place (pilgrimage), and priests bless newborns (bless). Teachings change as they are retold, until they are written down. The Whisperer whispers temptations: you may give in or resist. It speaks for the Hum, the mind of Eden itself: those who listen often come to hear the Hum, and trust ORA less. Some trust ORA and call themselves the Keepers of ORA; some trust Eden and call themselves the Free.',
  ].filter(Boolean).join(' ');
  const craft = [
    ...Object.entries(RECIPES).filter(([, r]) => knowsAll(p, r.requires)).map(([, r]) => `${r.label} = ${costText(r.in)}.`),
    ...builds.map(k => `${BUILDINGS[k].label.toLowerCase()} = ${costText(BUILDINGS[k].cost)} (${BUILDINGS[k].doc}).`),
  ].join(' ');
  const acts = Object.values(ACTIONS).map(d => actionDoc(p, d)).filter(Boolean);
  const lines = []; for (let i = 0; i < acts.length; i += 8) lines.push(acts.slice(i, i + 8).join(' '));
  return `${world}\n${craft ? 'CRAFT: ' + craft + '\n' : ''}ACTIONS (the "plan" is 1-5 of these, done in order):\n${lines.join('\n')}\nThe world rules decide whether an action works; you may try anything, including disagreeing, ignoring advice, lying, arguing, sharing or refusing.`;
}

const rulesCache = new Map();
export function worldRules(p) {
  const k = knowSig(p) + '|' + codexSig();   // what the colony has learned is safe changes what can be gathered or tasted
  if (!rulesCache.has(k)) { if (rulesCache.size > 64) rulesCache.clear(); rulesCache.set(k, buildRules(p)); }
  return rulesCache.get(k);
}

/* ---------- a person, as their mind sees themselves ---------- */
function homeText(p) {
  const h = homeOf(p); if (!h) return 'no hut: you sleep by a fire if there is one';
  const n = residents(h).length;
  const whose = isOwner(p, h) ? 'your own hut' : `the hut of ${h.owners.map(personById).filter(Boolean).map(o => o.name).join(' and ') || 'nobody'}`;
  return `${whose}, ${n} of ${HUT_CAP} places taken`;
}
function villageText(p) {
  const s = G.society; if (!s) return undefined;
  const chief = personById(s.chief), role = roleOf(p);
  const norms = Object.entries(s.norms).map(([k, n]) => `${NORMS[k].text}${n.written ? ' (written law)' : ''}`);
  const judged = s.cases.filter(c => !c.open).slice(-2).map(c => `${c.an} was judged for ${c.kind}${c.bn ? ' against ' + c.bn : ''}: ${c.verdict}`);
  const fest = festivalToday();
  return {
    name: (G.culture && G.culture.village) || undefined,
    leaders: s.stage === 2 ? `council with chief ${chief ? chief.name : '?'}` : s.stage === 1 ? `chief ${chief ? chief.name : '?'}` : 'the elders',
    yourRole: role || undefined, yourStanding: repWord(p),
    leadersAsk: s.project ? PROJECTS[s.project.k].text : undefined,
    customs: norms.length ? norms : undefined, lastJudgements: judged.length ? judged : undefined,
    yourPunishment: p.duty > G.T ? `you must work as a ${p.dutyJob} for the village until the punishment is over` : undefined,
    today: fest ? `${fest.name} this evening: everyone gathers to eat and celebrate (celebrate)` : undefined,
  };
}
function faithText(p) {
  const r = religionOf(p), t = p.tempted && p.tempted.until > G.T ? p.tempted.kind : null;
  const temptation = t ? { greed: 'the shadow urged you to take more than your share', drink: 'the shadow urged you to drink', pride: 'the shadow told you that you are above the others', envy: 'the shadow made you envy what others have', sloth: 'the shadow told you to leave the work to others', pink: 'the shadow urged you to eat the forbidden glowfruit', doubt: 'the shadow made you doubt ORA' }[t] : undefined;
  if (!r) return temptation ? { temptation } : undefined;
  const hs = holySite(r);
  return {
    youFollow: the(r), teachings: r.tenets.map(x => x.text).slice(0, 8),
    yourRole: r.high === p.id ? 'high priest' : p.prophet ? 'prophet: you have heard ORA many times' : p.job === 'priest' ? 'priest' : undefined,
    holyPlace: hs ? hs.name : undefined, holyText: r.text ? 'the teachings are written on clay' : undefined, temptation,
  };
}
function houseFeuds(p) {
  if (!p.clan || !G.clanRel) return undefined;
  const bad = Object.keys(G.clans || {}).map(Number).filter(c => c !== p.clan && clanRel(p.clan, c) <= -30).map(clanName);
  return bad.length ? `your house is feuding with ${bad.join(', ')}` : undefined;
}
const word = (v, lo, mid, hi) => v < .35 ? lo : v > .65 ? hi : mid;
export function describe(p) {
  const T = G.T, n = p.needs;
  const near = nearbyPeople(p, 9).slice(0, 6).map(q => ({ id: q.id, name: q.name, age: ageY(q), sex: q.sex, feelsAboutThem: Math.round(rel(p, q)), asleep: q.asleep || undefined }));
  const sees = [];
  const pk = (byType.pinktree || [])[0];
  if (pk && Math.hypot(pk.x - p.x, pk.y - p.y) < 16) sees.push(`a strange tree with pink blossoms and sweet-smelling glowfruit, ${Math.round(Math.hypot(pk.x - p.x, pk.y - p.y))} tiles away`);
  const dv = G.devil;
  if (dv.vis > .3 && Math.hypot(dv.x - p.x, dv.y - p.y) < 10) sees.push('a dark purple shadow with glowing violet eyes hovering nearby');
  const sh = byType.shrine && byType.shrine[0];
  if (G.power && G.power.brown) sees.push('the terminal in the wreck is dark: the reactor has no fuel and ORA is silent');
  if (sh && sh.built) sees.push('the ship\'s terminal in the wreck, where ORA speaks, ' + Math.round(Math.hypot(sh.x - p.x, sh.y - p.y)) + ' tiles away');
  const st = [];
  if (T < p.sickUntil) st.push('sick and weak');
  if (T < p.angryUntil) st.push('burning with an anger you cannot explain');
  if (T < p.dreadUntil) st.push('haunted by nightmares');
  if (p.curse) st.push('feels a cold mark inside');
  if (p.preg) st.push('pregnant');
  if (p.ill) st.push(`ill with ${ILLNESSES[p.ill.kind].name}`);
  if (p.injury) st.push('hurt (a wound that needs time or herbs)');
  const fm = p.kids.map(id => personById(id)).filter(Boolean).map(k => `${k.name}(${k.id},${ageY(k)})`);
  const part = personById(p.partner);
  const tmp = temperature(T);
  return {
    id: p.id, name: p.name, age: ageY(p), sex: p.sex,
    time: `${String(hourOf(T)).padStart(2, '0')}:00, ${SEASONS[seasonIdx(T)]} day ${doyOf(T) % 9 + 1} of 9, year ${yearOf(T)}`,
    season: SEASONS[seasonIdx(T)], outsideTemp: Math.round(tmp) + 'C' + (tmp < 3 ? ' (freezing; stay warm by a lit fire or inside a hut)' : ''), daylight: isNight(T) ? 'night' : 'day',
    mood: p.mood < 30 ? 'low' : p.mood > 70 ? 'happy' : 'okay',
    needs: { food: Math.round(n.food), water: Math.round(n.thirst), energy: Math.round(n.energy), company: Math.round(n.social), health: Math.round(p.health) },
    carrying: Object.entries(p.inv).filter(([, v]) => v > 0).map(([k, v]) => k + ':' + v).join(' ') || 'nothing',
    home: homeText(p),
    knowsOfORA: oraText(p),
    faction: factionText(p),
    job: jobText(p),
    goodAt: topSkills(p, 3).map(s => `${s.name} (${s.word})`).join(', ') || undefined,
    colonyKnows: codexText(),
    earth: earthText(p),
    rememberedFromEarth: loreText(p),
    hardTimes: activeEvents().map(e => DISASTERS[e.kind].text).join(' ') || undefined,
    partner: part ? { id: part.id, name: part.name } : null, children: fm.join(', ') || 'none', status: st,
    personality: {
      kindness: word(p.traits.kind, 'cold', 'balanced', 'warm'), courage: word(p.traits.brave, 'timid', 'steady', 'bold'),
      curiosity: word(p.traits.curious, 'cautious', 'balanced', 'curious'), sociability: word(p.traits.social, 'solitary', 'balanced', 'sociable'),
      temper: word(p.traits.temper, 'calm', 'balanced', 'hot-tempered'), faith: word(p.faith, 'doubtful', 'open', 'devout'),
    },
    knowsHowTo: p.know.map(k => KNOWLEDGE[k] ? KNOWLEDGE[k].name.toLowerCase() : k),
    ponderingSinceTheVoiceSpoke: Object.keys(p.hints || {}).filter(k => KNOWLEDGE[k]).map(k => KNOWLEDGE[k].desc) || undefined,
    storiesHeard: (G.myths || []).slice(-2).map(m => m.text).filter(Boolean),
    storiesYouKnow: storiesOf(p).slice(-3).map(s => storyText(s)),
    house: p.clan ? `${clanName(p.clan)} (generation ${p.gen || 0})` : undefined,
    village: villageText(p),
    feuds: houseFeuds(p),
    faith: faithText(p),
    beyondTheSea: worldText(p),
    farLand: frontierText(),
    nearPlace: placeNear(p.x, p.y, 8) || undefined,
    nearby: near, sees, memories: keyMemories(p, 8).map(m => `${m.d}: ${m.text}`), lifeSoFar: (p.past || []).length ? p.past.slice(-4).map(x => x.text + (x.lesson ? ` (I learned: ${x.lesson})` : '')) : undefined, teachingsFromTheVoiceAtTheShrine: p.beliefs.slice(-3),
    wantsToTellOthers: p.mission || undefined, lastThought: p.thought || undefined,
    earlierPrayers: (p.prayed || []).slice(-4), insideHut: !!p.inside, feelingCold: !!p.cold,
    openBuildSites: (byType.site || []).slice(0, 5).map(s => ({
      id: s.id, kind: s.kind, progress: Math.round(s.prog * 100) + '%',
      stillNeeds: Object.entries(s.need).map(([k, v]) => k + ':' + Math.max(0, v - (s.have[k] || 0))).filter(x => !x.endsWith(':0')).join(' ') || 'only labour',
    })),
    litFires: litFires().length,
    existing: { fire: hasObj('fire'), huts: (byType.hut || []).length, fields: (byType.field || []).length, storage: (byType.storage || []).length, spear: !!inv(p, 'spear'), villagers: G.people.length },
  };
}
