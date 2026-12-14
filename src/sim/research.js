// The research tree in motion (ROADMAP Phase 2, steps 13 and 14).
// - Knowledge belongs to people. G.tech keeps its history: when and by whom it was first known, whether it was
//   lost (its last knower died), rediscovered, written down, or only rumoured.
// - Discovery by doing: finishing related work (KNOWLEDGE[k].by) can lead to a new idea.
// - Discovery by observation: once a day people may notice something (a death, the stars, a drought…).
// - Discovery by experiment: the experiment action (and free-form "other" attempts, judged by the AI when it is
//   on) can work out something within reach.
// - Asking The Lord: words of the Voice about something within reach become a hint that makes the discovery
//   much likelier, sometimes at once; words about something far beyond reach become a myth, a rumour that
//   helps once the village gets close.
// - Writing: once someone knows how to write, what the village knows is written down; written knowledge whose
//   last knower died can be read again by those who can read.
import { rnd } from '../core/util.js';
import { DAY, YEAR, seasonIdx } from '../core/time.js';
import { G, age, remember, chron } from '../state.js';
import { KNOWLEDGE, ERAS, START_KNOWLEDGE, learn, withinReach, resources } from '../data/knowledge.js';
import { byType } from '../world/objects.js';
import { afterWork, actTag } from './work.js';
import { skill, skillFor } from './skills.js';
import { refreshTech, villageKnows } from './tech.js';
import { droughtNow, active } from './disasters.js';
import { emit } from './life.js';

export const rec = k => (G.tech || (G.tech = {}))[k] || (G.tech[k] = {});

// A new world: the crew know the start knowledge.
export function initTech() {
  G.tech = {}; G.myths = [];
  for (const k of START_KNOWLEDGE) Object.assign(rec(k), { t: G.T, by: 'the crew', start: true });
}

const curiosity = p => .5 + (p.traits.curious || .5);

// ---- the pace of history ----
// Ideas take time to settle: before anyone can work out something of era e, each thing it builds on must have
// been part of village life for MATURE[e] years (half that for someone the Voice has set thinking about it).
// Later eras also need an organised society (sim/society.js): specialists, a chief, a council. Together these
// spread the tree over centuries: the Stone Age over the first ~100 years, the Neolithic after that, the
// Bronze Age only after several generations, the Classical era after centuries (or sooner with the Voice).
export const MATURE = [0, 15, 40, 80, 120, 140, 160, 180, 200];
export const SOCIETY = [null, null, null, { stage: 1, pop: 30, text: 'a chief and at least 30 people' }, { stage: 2, pop: 60, text: 'a council and at least 60 people' },
  { stage: 2, pop: 80, text: 'a council and at least 80 people' }, { stage: 2, pop: 100, text: 'a council and at least 100 people' }, { stage: 2, pop: 120, text: 'a council and at least 120 people' }, { stage: 2, pop: 150, text: 'a council and at least 150 people' }];
// A hint from ORA, or what someone remembers of Earth's knowledge (Phase 17, sim/earth.js), worth half a hint.
const hintOf = (p, k) => Math.max((p && p.hints && p.hints[k]) || 0, p && p.lore ? (p.lore[k] || 0) * .5 : 0);
// Years still to wait before k can be worked out (0 = ready), and what it waits for.
export function ripeIn(k, hinted) {
  const d = KNOWLEDGE[k], need = MATURE[d.era] * (hinted ? .5 : 1);
  let wait = 0, on = null;
  for (const q of d.prereq) {
    // No record: known from before records were kept (old saves, tests): long settled.
    const r = G.tech && G.tech[q]; const since = !r || r.t === undefined ? -Infinity : r.lost ? null : r.t;
    const w = since === null ? need : need - (G.T - since) / YEAR;
    if (w > wait) { wait = w; on = q; }
  }
  return { years: Math.max(0, wait), on };
}
export function societyReady(k) {
  const s = SOCIETY[KNOWLEDGE[k].era]; if (!s) return true;
  return ((G.society && G.society.stage) || 0) >= s.stage && G.people.length >= s.pop;
}
// Can p work this out now (by doing, watching, trying or with a hint)?
export function canDiscover(p, k) {
  return withinReach(p, k) && societyReady(k) && ripeIn(k, hintOf(p, k) > 0).years <= 0;
}
// Later eras are harder to work out; RATE scales all discovery by doing and observing (tuned with the
// 100-year runs: the Neolithic fills in over the first century, writing comes late, the Classical era needs
// generations or the help of the Voice).
const HARD = [1, .8, .5, .2, .08, .06, .05, .04, .03], RATE = .3;
// How much likelier a discovery is for this person: a hint from the Voice, a rumour or myth, curiosity.
function boost(p, k) {
  const h = hintOf(p, k), r = G.tech && G.tech[k] && G.tech[k].rumour ? 2 : 1;
  return RATE * curiosity(p) * HARD[KNOWLEDGE[k].era] * (1 + 30 * h) * r;
}

export function discover(p, k, how) {
  if (!learn(p, k)) return false;
  const d = KNOWLEDGE[k], r = rec(k), again = !!r.lost;
  if (p.hints) delete p.hints[k];
  refreshTech();
  remember(p, `I have worked out something new: ${d.name.toLowerCase()}. ${d.desc}`);
  p.urgent = true;
  if (r.t && !again) { emit('discovery', p, k, false); return true; }   // others already knew it: worked out again, quietly
  r.t = G.T; r.by = p.name; r.byId = p.id; r.how = how || 'doing';
  r.lost = 0; if (again) r.re = (r.re || 0) + 1;
  const way = { doing: '', observing: ' by watching the world', experiment: ' by trying things out', voice: ' after the words of ORA', reading: ' by reading old tablets' }[how || 'doing'] || '';
  chron(`${p.name} ${again ? 'rediscovered' : 'discovered'} ${d.name.toLowerCase()}${way}: ${d.desc.charAt(0).toLowerCase() + d.desc.slice(1)}`, 'f1');
  (G.discoveries || (G.discoveries = [])).push({ k, t: G.T, by: p.id, name: p.name, how: how || 'doing' });
  if (G.discoveries.length > 200) G.discoveries.shift();
  emit('discovery', p, k, true);
  return true;
}

// ---- discovery by doing ----
const BY = {};
for (const [k, d] of Object.entries(KNOWLEDGE)) for (const [tag, ch] of d.by || []) (BY[tag] || (BY[tag] = [])).push([k, ch]);
afterWork.push((p, a) => {
  const t = actTag(a);
  const list = (BY[t] || []).concat(t !== a.a ? BY[a.a] || [] : []);
  if (!list.length) return;
  const sk = 1 + .5 * skill(p, skillFor(a));
  for (const [k, ch] of list) if (canDiscover(p, k) && rnd() < ch * sk * boost(p, k)) { discover(p, k, 'doing'); return; }
});

// ---- discovery by observation (once a day) ----
const recentDeath = () => G.dead.some(d => G.T - d.died < DAY);
const forestThin = () => { const t = byType.tree || []; return t.length > 0 && t.filter(o => o.wood > 0).length < t.length / 6; };
export const OBSERVE = {
  death: () => recentDeath(),          // grief: the dead are laid in the earth
  evening: () => true,                 // stories and pictures by the fire
  night: () => true,                   // the moon and stars
  sickness: () => G.people.some(q => q.ill),
  cold: () => seasonIdx(G.T) === 3,
  herd: () => seasonIdx(G.T) <= 1 && G.animals.length > 6,
  river: () => true,                   // logs floating down the river
  drought: () => droughtNow() || !!active('flood'),
  thinForest: () => forestThin(),
  quarrel: () => G.people.some(q => G.T < (q.angryUntil || 0)),
};
const OBS_LIST = Object.entries(KNOWLEDGE).filter(([, d]) => d.observe).map(([k, d]) => [k, d.observe[0], d.observe[1]]);

function observeDaily() {
  const now = {}; for (const w of Object.keys(OBSERVE)) now[w] = OBSERVE[w]();
  for (const p of G.people) {
    if (age(p) < 12) continue;
    for (const [k, w, ch] of OBS_LIST) if (now[w] && canDiscover(p, k) && rnd() < ch * boost(p, k)) { discover(p, k, 'observing'); break; }
  }
}

// ---- experiments ----
// What a person could work out now, with how strongly each draws them (hints, rumours, earlier eras first).
export function ideasFor(p) {
  const out = [];
  for (const k of Object.keys(KNOWLEDGE)) if (canDiscover(p, k)) {
    const w = (1 + 10 * ((p.hints && p.hints[k]) || 0)) * (G.tech && G.tech[k] && G.tech[k].rumour ? 3 : 1) / (1 + KNOWLEDGE[k].era);
    out.push([k, w]);
  }
  return out;
}
// The rules' outcome of an experiment (no AI): perhaps one idea within reach works out.
export function tryIdea(p, k) {
  const ideas = ideasFor(p); if (!ideas.length) return null;
  if (!k || !ideas.some(([x]) => x === k)) {
    let r = rnd() * ideas.reduce((s, [, w]) => s + w, 0);
    k = ideas[ideas.length - 1][0]; for (const [x, w] of ideas) { r -= w; if (r <= 0) { k = x; break; } }
  }
  const h = (p.hints && p.hints[k]) || 0;
  if (rnd() < (.02 + .05 * (p.traits.curious || .5)) * HARD[KNOWLEDGE[k].era] + .5 * h) { discover(p, k, 'experiment'); return k; }
  remember(p, 'I tried a new way of doing things, but it did not work. Yet.');
  if (p.hints && p.hints[k]) p.hints[k] = Math.min(1, p.hints[k] + .05);   // closer next time
  return null;
}
// The AI judge's verdict on a free-form attempt: k must be within reach, or nothing comes of it.
export function judgedIdea(p, k, said) {
  if (said) remember(p, String(said).slice(0, 140));
  if (!k || !withinReach(p, k)) return false;
  const h = (p.hints && p.hints[k]) || 0;
  if (canDiscover(p, k) && rnd() < .35 + .5 * h) return discover(p, k, 'experiment');
  (p.hints || (p.hints = {}))[k] = Math.max(h, .15);   // on the right track
  return false;
}

// ---- the Voice ----
// Map the Lord's words to a piece of knowledge without the AI: the entry whose words match best.
export function matchWords(text) {
  const t = ' ' + String(text).toLowerCase() + ' ';
  let best = null, bs = 0;
  for (const [k, d] of Object.entries(KNOWLEDGE)) {
    const s = (d.words || []).reduce((n, w) => n + (t.includes(w) ? w.length : 0), 0);
    if (s > bs) { bs = s; best = k; }
  }
  return bs >= 3 ? best : null;
}

// The Lord said something about k, as clearly as `clarity` (0–1). Returns what came of it.
export function hearHint(p, k, clarity, said) {
  const d = KNOWLEDGE[k]; if (!d) return 'none';
  clarity = Math.max(0, Math.min(1, +clarity || .5));
  if (p.know.includes(k)) return 'known';
  if (withinReach(p, k)) {
    const h = p.hints || (p.hints = {});
    h[k] = Math.max(h[k] || 0, clarity);
    if (canDiscover(p, k) && rnd() < .2 + .5 * clarity) { discover(p, k, 'voice'); return 'discovered'; }
    remember(p, canDiscover(p, k) ? `ORA set me thinking about ${d.name.toLowerCase()}. I must try it.`
      : `ORA spoke of ${d.name.toLowerCase()}. I understand a little, but we are not ready for it yet.`);
    return 'hint';
  }
  // Too far: a myth. Any step on the way that is within reach gets a little of the hint.
  const r = rec(k);
  if (!r.rumour) chron(`${p.name} tells of something ORA spoke of that nobody understands yet${d.needs ? '' : `, perhaps ${d.name.toLowerCase()}`}. It becomes a story.`, 'pk');
  r.rumour = true; r.rumourT = r.rumourT || G.T;
  (G.myths || (G.myths = [])).push({ k, t: G.T, by: p.id, name: p.name, text: String(said || '').slice(0, 200) });
  if (G.myths.length > 100) G.myths.shift();
  emit('myth', p, k, said);
  remember(p, `ORA spoke of things I cannot understand. I will tell it as a story: ${String(said || d.desc).slice(0, 100)}`);
  const steps = []; const seen = new Set();
  const walk = id => { if (seen.has(id)) return; seen.add(id); for (const q of KNOWLEDGE[id].prereq) { if (withinReach(p, q)) steps.push(q); else if (!p.know.includes(q)) walk(q); } };
  walk(k);
  for (const q of steps) { const h = p.hints || (p.hints = {}); h[q] = Math.max(h[q] || 0, clarity * .4); }
  return 'myth';
}

// ---- once a day: loss, writing, reading, observation ----
export function dailyResearch() {
  refreshTech();
  const writes = villageKnows('writing') || villageKnows('alphabet');
  if (writes && !G.firsts.writtenDown) { G.firsts.writtenDown = 1; chron('The villagers begin to write down what they know on clay tablets.', 'f1'); }
  for (const [k, r] of Object.entries(G.tech || {})) {
    if (!r.t) continue;
    const known = villageKnows(k);
    if (known && writes) r.written = true;
    if (!known && !r.lost && G.people.length) {
      r.lost = G.T;
      chron(r.written ? `Nobody alive remembers ${KNOWLEDGE[k].name.toLowerCase()} any more, but it is written on old tablets.`
        : `${KNOWLEDGE[k].name} has been lost: the last person who knew it has died.`, 'd1');
    }
  }
  // Those who read may learn written knowledge again (lost or not).
  if (writes) for (const p of G.people) {
    if (age(p) < 10 || !(p.know.includes('writing') || p.know.includes('alphabet')) || rnd() > .05) continue;
    const opts = Object.entries(G.tech).filter(([k, r]) => r.written && withinReach(p, k)).map(([k]) => k);
    if (opts.length) { const k = opts[Math.floor(rnd() * opts.length)]; if (G.tech[k].lost) discover(p, k, 'reading'); else { learn(p, k); remember(p, `I read about ${KNOWLEDGE[k].name.toLowerCase()} on the old tablets.`); } }
  }
  // Hints fade if nothing comes of them.
  for (const p of G.people) if (p.hints) for (const k in p.hints) { p.hints[k] -= .005; if (p.hints[k] <= 0 || p.know.includes(k)) delete p.hints[k]; }
  observeDaily();
}

// ---- for the Knowledge tab ----
// known · lost · reach (someone alive could work it out now) · ripening (they know what it builds on, but the
// time or the society is not ready) · rumour · needs (not on this island) · far.
export function techStatus(k) {
  const d = KNOWLEDGE[k], r = (G.tech && G.tech[k]) || {};
  let knowers = 0; for (const p of G.people) if (p.know.includes(k)) knowers++;
  if (knowers) return { s: 'known', knowers, r };
  if (r.t && r.lost) return { s: 'lost', knowers, r };
  if (d.needs && !resources.has(d.needs)) return { s: 'needs', knowers, r };
  if (G.people.some(p => canDiscover(p, k))) return { s: 'reach', knowers, r };
  if (G.people.some(p => withinReach(p, k))) {
    const rp = ripeIn(k, false), so = SOCIETY[d.era];
    const why = rp.years > 0 ? `${Math.ceil(rp.years)} more years of ${KNOWLEDGE[rp.on].name.toLowerCase()} in village life`
      : !societyReady(k) ? so.text : 'time';
    return { s: 'ripening', knowers, r, why };
  }
  return { s: r.rumour ? 'rumour' : 'far', knowers, r };
}
// The era the village lives in: the latest one of which it knows at least half (what this island can have).
// `first` is the latest era it has set foot in at all.
export function eraIndex() {
  let e = 0, first = 0;
  for (let i = 0; i < ERAS.length; i++) {
    const ks = Object.keys(KNOWLEDGE).filter(k => KNOWLEDGE[k].era === i && !KNOWLEDGE[k].needs);
    const n = ks.filter(k => villageKnows(k)).length;
    if (n) first = i;
    if (ks.length && n >= ks.length / 2) e = i;
  }
  return { e, first };
}
export function eraReached() { return ERAS[eraIndex().e]; }
