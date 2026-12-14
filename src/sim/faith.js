// Faith as a system (ROADMAP Phase 4, steps 24–32).
//
// G.faith = {
//   religions [{ id, name, founder, founderName, founded, parent, color, site, tenets [Tenet], text (when written),
//                high (high priest id), false (founded by a false prophet), gone }]
//   words [{ t, pid, name, said, understood, kind }]   what the Lord said and how it was understood
//   signs [{ t, what, how: 'blessing'|'punishment'|'doubt', n }]   events credited to or blamed on the Lord
//   pending [{k, text, by}]   tenets heard before any religion exists
//   offerings, pilgrims, nextRel
// }
// Tenet = { k, text, base, strict, w, by, t, drift, false }
// People: p.religion (id or 0), p.heard (talks with the Lord), p.prophet, p.tempted {kind, until}, p.whispered.
//
// - Religions form once the Lord has spoken: the first is founded by whoever heard the Lord most (or the most
//   devout priest), with the tenets heard so far. People join when they hear it preached and their faith is
//   high enough; children follow their mother; the faithless drift away.
// - Tenets come from the Lord's words as understood (ai/faith-judge.js, or keywords), and drift as they are
//   preached, until they are written down as a holy text.
// - Sects split off over a reading of a tenet; false prophets, urged by the shadow, found sects of their own.
// - Commandments: a tenet with a norm becomes a custom of the village (G.society.norms, src 'voice'), held as
//   strongly as the share and faith of its followers; each person keeps it as far as their own faith goes.
// - Signs: disasters, good harvests, healings and answered prayers are credited to or blamed on the Lord.
import { rnd, pick } from '../core/util.js';
import { DAY, YEAR, seasonIdx, yearOf } from '../core/time.js';
import { G, age, personById, remember, chron } from '../state.js';
import { TENETS, FALSE_TENETS, RELIGION_FORMS, SECT_FORMS, VERDICT_WORDS, SIGNS, TEMPTATIONS } from '../data/faith.js';
import { NORMS, PROJECTS } from '../data/society.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { byType } from '../world/objects.js';
import { rel } from './people.js';
import { villageKnows } from './tech.js';
import { foodYears } from './food.js';
import { on } from './life.js';
import { word, namedPlaces, placeName } from './culture.js';
import { applyDecision, openCases, roleOf, leaders, bumpRep } from './society.js';
import { withinReach } from '../data/knowledge.js';
import { canDiscover } from './research.js';

const ADULT = 16;
// One colour per faith, in a fixed order checked for colour-blind readers on the dark panel (dataviz palette).
const COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

export function initFaith() { G.faith = { religions: [], words: [], signs: [], pending: [], offerings: 0, pilgrims: 0, nextRel: 1 }; }
const F = () => G.faith || (initFaith(), G.faith);
// "the Way of Lia", but "The Children of Lia" stays as it is.
export const the = r => (/^the /i.test(r.name) ? r.name.replace(/^The /, 'the ') : 'the ' + r.name);
export const religionById = id => F().religions.find(r => r.id === id) || null;
export const religionOf = p => (p && p.religion ? religionById(p.religion) : null);
export const followers = id => G.people.filter(p => p.religion === id);
export const liveReligions = () => F().religions.filter(r => !r.gone);
export function mainReligion() {
  let best = null, bn = 0; for (const r of liveReligions()) { const n = followers(r.id).length; if (n > bn) { bn = n; best = r; } }
  return best;
}
export const tenetOf = (r, k) => (r ? r.tenets.find(t => t.k === k) : null);
export const holds = (p, k) => !!tenetOf(religionOf(p), k);

// ---- religions and tenets ----
function nameFor(founder, parent) {
  if (parent) return pick(SECT_FORMS).replace('{w}', word(2)).replace('{f}', founder.name);
  const site = namedPlaces().find(pl => pl.kind === 'shrine');
  return pick(RELIGION_FORMS).replace('{w}', site && rnd() < .5 ? site.name : word(2));
}
function mkTenet(k, text, by, strict, isFalse) {
  return { k, text, base: text, strict: strict || 0, w: .4, by: by ? by.name : '', t: G.T, drift: 0, false: !!isFalse };
}
export function foundReligion(founder, tenets, parent, isFalse) {
  const f = F();
  const r = { id: f.nextRel++, name: nameFor(founder, parent), founder: founder.id, founderName: founder.name, founded: G.T, parent: parent ? parent.id : 0,
    color: COLORS[(f.nextRel - 2) % COLORS.length], site: 'shrine', tenets: [], text: 0, high: founder.id, false: !!isFalse };
  for (const t of tenets || []) r.tenets.push(t);
  f.religions.push(r);
  founder.religion = r.id;
  remember(founder, parent ? `I have broken with ${the(parent)}. We follow ${the(r)} now.` : `We who listen to the Voice are one people of faith now: ${the(r)}.`);
  chron(parent ? `${founder.name} breaks with ${the(parent)} and founds ${the(r)}${isFalse ? ', claiming the Voice spoke to them in the night' : ''}.`
    : `${founder.name} gathers those who listen to the Voice: ${the(r)} is founded.`, 'pk');
  return r;
}
// Add or strengthen a tenet in a religion. Returns the tenet.
export function addTenet(r, k, text, by, w) {
  const d = TENETS[k] || FALSE_TENETS[k]; if (!r || !d) return null;
  let t = tenetOf(r, k);
  if (t) { t.w = Math.min(1, t.w + (w || .15)); return t; }
  t = mkTenet(k, text || (d.readings ? d.readings[0][0] : d.text), by, d.readings ? 0 : 0, !!FALSE_TENETS[k]);
  t.w = w || .4; r.tenets.push(t);
  chron(`${the(r).replace(/^t/, 'T')} now teaches: “${t.text}”${by ? ` (as ${by.name} understood the Voice)` : ''}`, 'pk');
  return t;
}

// The Lord has spoken with p; `tenets` are what p took from it ([{k, text}]).
export function hearLord(p, tenets, said, understood, kind) {
  const f = F();
  p.heard = (p.heard || 0) + 1;
  f.words.push({ t: G.T, pid: p.id, name: p.name, said: String(said || '').slice(0, 300), understood: String(understood || '').slice(0, 200), kind: kind || 'other', tenets: tenets.map(t => t.k) });
  if (f.words.length > 80) f.words.shift();
  if (!p.prophet && p.heard >= 3 && p.faith >= .6) {
    p.prophet = true; bumpRep(p, 6);
    chron(`${p.name} has heard the Voice again and again. People begin to call them a prophet.`, 'pk');
  }
  let r = religionOf(p);
  if (!r && liveReligions().length && p.faith > .3) { r = mainReligion(); if (r) p.religion = r.id; }
  for (const t of tenets) {
    if (r) addTenet(r, t.k, t.text, p, p.prophet || r.high === p.id ? .5 : .3);
    else f.pending.push({ k: t.k, text: t.text, by: p.id });
  }
  if (!r) maybeFound(p);
}
function maybeFound(p) {
  const f = F();
  if (liveReligions().length || !G.contacted) return;
  const heardBy = new Set(f.words.map(w => w.pid));
  if (heardBy.size + f.pending.length < 3 && !(p && p.faith > .7 && p.heard >= 2)) return;
  const founder = (p && p.faith >= .5 ? p : null) || G.people.filter(q => age(q) >= ADULT && (q.job === 'priest' || q.heard)).sort((a, b) => (b.heard || 0) + b.faith - (a.heard || 0) - a.faith)[0];
  if (!founder) return;
  const tenets = [];
  for (const x of f.pending) if (!tenets.some(t => t.k === x.k)) tenets.push(mkTenet(x.k, x.text, personById(x.by), 0));
  f.pending = [];
  if (!tenets.length) tenets.push(mkTenet('creation', TENETS.creation.readings[0][0], founder, 0));
  const r = foundReligion(founder, tenets);
  for (const q of G.people) if (q !== founder && q.faith >= .45 && age(q) >= 8) q.religion = r.id;
}

// A sermon: the listener may join the preacher's faith, and the tenet preached may drift (step 25).
export function sermon(p, listeners) {
  const r = religionOf(p); if (!r || !r.tenets.length) return null;
  const t = pick(r.tenets);
  for (const q of listeners) {
    if (q.religion === r.id) continue;
    const other = religionOf(q);
    if (q.faith > .35 && (!other || rnd() < .15 * (1 + rel(q, p) / 100))) {
      if (other) remember(q, `${p.name} has won me over from ${the(other)}.`);
      q.religion = r.id; remember(q, `I follow ${the(r)} now.`);
    }
  }
  if (!r.text && !t.false && rnd() < .03) driftTenet(r, t);
  return t;
}
export function driftTenet(r, t) {
  const rd = (TENETS[t.k] || {}).readings; if (!rd || rd.length < 2) return false;
  const opts = rd.filter(([text]) => text !== t.text); const [text, strict] = pick(opts);
  t.text = text; t.strict = strict; t.drift++;
  chron(`In the telling, the teaching “${t.base}” has become “${text}”.`, 'pk');
  return true;
}

// ---- sects and schisms (step 26), false prophets (step 32) ----
export function schisms() {
  // Splits are rare: a faith needs years to settle, and splits at most once a generation; the village holds a few.
  if (liveReligions().length >= 4) return;
  for (const r of liveReligions()) {
    const fs = followers(r.id); if (fs.length < 20) continue;
    if (G.T - r.founded < 5 * YEAR || G.T - (r.split || -1e12) < 15 * YEAR) continue;
    const drifted = r.tenets.filter(t => t.drift > 0).length;
    const tension = Math.min(4, drifted + (r.tenets.some(t => t.strict > 0) ? 1 : 0) + fs.filter(q => (q.whispered || 0) >= 2).length / 10);
    if (rnd() > .0008 * tension) continue;
    const lead = fs.filter(q => age(q) >= 25 && q.faith > .55 && q.id !== r.high && ((q.traits.temper || .5) > .6 || (q.traits.curious || .5) > .7 || q.prophet))
      .sort((a, b) => b.faith - a.faith)[0];
    if (!lead) continue;
    const tenets = r.tenets.map(t => ({ ...t }));
    const t = pick(tenets.filter(x => (TENETS[x.k] || {}).readings && TENETS[x.k].readings.length > 1)); if (!t) continue;
    const [text, strict] = pick(TENETS[t.k].readings.filter(([x]) => x !== t.text)); t.text = text; t.strict = strict;
    const s = foundReligion(lead, tenets, r); r.split = G.T;
    chron(`They part over one teaching: ${the(r)} says “${tenetOf(r, t.k).text}”, ${the(s)} says “${text}”.`, 'pk');
    // Kin and friends of the leader follow, but never more than half the faith.
    let n = 0; for (const q of fs) if (q !== lead && n < fs.length * .4 && ((q.clan && q.clan === lead.clan) || rel(q, lead) > 30) && rnd() < .6) { q.religion = s.id; n++; }
    return;
  }
}
export function falseProphets() {
  // Only once there is a faith worth twisting, and a village large enough to split.
  const m = mainReligion(); if (!m || followers(m.id).length < 12 || G.people.filter(q => age(q) >= ADULT).length < 15) return;
  if (liveReligions().filter(r => r.false).length || G.T - (F().lastFalse || -1e12) < 20 * YEAR || liveReligions().length >= 4) return;
  for (const p of G.people) {
    if ((p.whispered || 0) < 3 || (p.traits.kind || .5) > .4 || age(p) < 20 || p.faith < .25 || rnd() > .004) continue;
    if (religionOf(p) && religionOf(p).false) continue;
    const k = pick(Object.keys(FALSE_TENETS));
    const base = religionOf(p);
    const tenets = (base ? base.tenets.filter(t => t.k !== 'pink').map(t => ({ ...t })) : []).concat([mkTenet(k, FALSE_TENETS[k].text, p, 1, true)]);
    const s = foundReligion(p, tenets, base, true); F().lastFalse = G.T;
    for (const q of G.people) if (q !== p && ((q.whispered || 0) >= 1 || (q.faith < .35 && rel(q, p) > 20)) && rnd() < .5) q.religion = s.id;
    return;
  }
}

// ---- commandments (step 29) ----
// The share of adults who follow a religion holding tenet k, times their faith: how strongly the village holds it.
export function commandmentWeight(k) {
  const ad = G.people.filter(p => age(p) >= ADULT); if (!ad.length) return 0;
  let s = 0; for (const p of ad) { const t = tenetOf(religionOf(p), k); if (t && !t.false) s += p.faith * (1 + .3 * t.strict); }
  return Math.min(1, s / ad.length * 1.6);
}
export function commandments() {
  const soc = G.society; if (!soc) return;
  const ks = new Set(); for (const r of liveReligions()) for (const t of r.tenets) if (TENETS[t.k] && TENETS[t.k].norm && !t.false) ks.add(TENETS[t.k].norm);
  for (const k of ks) {
    const w = commandmentWeight(k); if (w < .15 || !NORMS[k]) continue;
    const n = soc.norms[k];
    if (!n) { soc.norms[k] = { w, t: G.T, src: 'voice', why: 'the Voice' }; chron(`The words of the Voice become a commandment for the village: “${NORMS[k].text}”`, 'pk'); }
    else { if (n.src !== 'voice') n.voice = true; n.w = n.written ? Math.max(n.w, w) : Math.max(n.w, w); n.cw = w; }
  }
}
// How strongly p keeps norm k: a commandment binds believers by their faith; customs bind everyone alike.
export function heldBy(p, k) {
  const n = G.society && G.society.norms[k]; if (!n) return 0;
  if (n.src === 'voice' || n.voice) return Math.min(1, n.w * (holds(p, k) ? .5 + .6 * p.faith : .4));
  return n.w;
}

// ---- signs (step 28) ----
export function sign(what, how, n, quiet) {
  const f = F(); f.signs.push({ t: G.T, what, how, n }); f.signN = (f.signN || 0) + 1; if (f.signs.length > 60) f.signs.shift();
  if (!quiet) chron(how === 'punishment' ? `The faithful say ${SIGNS[what] || what} was the Voice's anger at our wrongs.`
    : how === 'blessing' ? `The faithful give thanks to the Voice for ${SIGNS[what] || what}.`
      : `After ${SIGNS[what] || what}, some say the Voice does not care for us.`, 'pk');
}
on('disaster', kind => {
  if (!liveReligions().length) return;
  const sins = (G.society ? G.society.cases.filter(c => G.T - c.t < 18 * DAY && c.proven).length : 0);
  let pun = 0, doubt = 0;
  for (const p of G.people) {
    if (age(p) < 10) continue;
    if (p.religion && (p.faith > .55 || sins >= 2)) { p.faith = Math.min(1, p.faith + .03); pun++; remember(p, `The ${kind.replace('_', ' ')} is a punishment from the Voice. We must do better.`); }
    else if (p.faith < .35) { p.faith = Math.max(0, p.faith - .03); doubt++; remember(p, `Where was the Voice when the ${kind.replace('_', ' ')} came?`); }
  }
  if (pun >= doubt) { sign(kind, 'punishment', pun); for (const [k, n] of Object.entries((G.society || {}).norms || {})) if (n.src === 'voice' || n.voice) n.w = Math.min(1, n.w + .05); }
  else sign(kind, 'doubt', doubt);
});
on('discovery', (p, k, first) => {
  if (!first || !G.faith || !p.hints) return;
  const fromVoice = (G.discoveries || []).at(-1); if (!fromVoice || fromVoice.how !== 'voice') return;
  p.faith = Math.min(1, p.faith + .05); sign('discovery', 'blessing', 1, true);
});
// Prayers that were asked and then came true are credited to the Lord.
export function noteAsk(p, topic) { (p.asks || (p.asks = [])).push({ topic, t: G.T }); if (p.asks.length > 4) p.asks.shift(); }
const RESOLVED = {
  food: p => p.needs.food > 70, thirst: p => p.needs.thirst > 70, cold: p => !p.cold && seasonIdx(G.T) !== 3,
  sick: p => !p.ill && G.T >= p.sickUntil, hurt: p => !p.injury, child: p => !p.preg && G.T - p.lastBirth < 2 * DAY,
  rain: () => !(G.events || []).some(e => e.kind === 'drought' && e.until > G.T),
};
function answeredPrayers() {
  for (const p of G.people) {
    if (!p.asks || !p.asks.length) continue;
    p.asks = p.asks.filter(a => {
      if (G.T - a.t > 9 * DAY) return false;
      if (!RESOLVED[a.topic] || !RESOLVED[a.topic](p)) return true;
      const answered = (G.inbox || []).some(m => m.pid === p.id && m.answered && m.t >= a.t - DAY);
      p.faith = Math.min(1, p.faith + (answered ? .05 : .015));
      remember(p, `I prayed, and it came to pass. ${answered ? 'The Voice answered me.' : 'The Voice heard me.'}`);
      if (answered && rnd() < .3) sign({ sick: 'healed', hurt: 'healed', child: 'child', rain: 'rain', food: 'harvest' }[a.topic] || 'harvest', 'blessing', 1, true);
      return false;
    });
  }
}

// ---- typed questions (step 24) ----
// A prayer that asks the Lord something particular. Returns { text, kind, ref, topic } or null.
const lower = s => s.charAt(0).toLowerCase() + s.slice(1).replace(/\.$/, '');
export function typedPrayer(p) {
  const T = G.T, opts = [];
  // Grief: someone close died in the last days.
  const d = (G.dead || []).slice().reverse().find(x => T - x.died < 6 * DAY && (p.partner === x.id || p.parents.includes(x.id) || p.kids.includes(x.id) || (p.rel[x.id] || 0) > 50));
  if (d) {
    const who = p.partner === d.id ? 'my partner' : p.parents.includes(d.id) ? 'my parent' : p.kids.includes(d.id) ? 'my child' : 'my friend';
    opts.push({ kind: 'grief', ref: d.id, text: pick([`Voice, ${who} ${d.name} has died. Where have they gone? Will I see them again?`, `${d.name} is in the earth now, Voice. Why did you take them from me?`]) });
  }
  // A dispute: a wrong done to p, still waiting for judgement, or a feud.
  const c = G.society && G.society.cases.find(x => x.open && x.b === p.id);
  if (c) opts.push({ kind: 'dispute', ref: c.id, text: `Voice, ${c.an} ${c.kind === 'theft' ? `took ${c.item} from me` : c.kind === 'violence' ? 'struck me' : c.kind === 'cheating' ? 'cheated me' : 'wronged me'}. What should be done with them?` });
  // A decision: the leaders ask which way the village should go.
  if (roleOf(p) && G.society.project) {
    const sc = Object.keys(PROJECTS).filter(k => k !== G.society.project.k);
    const alt = pick(sc);
    opts.push({ kind: 'decision', ref: [G.society.project.k, alt], text: `Voice, the village asks: should we keep to ${PROJECTS[G.society.project.k].label}, or turn to ${PROJECTS[alt].label}?` });
  }
  // The world: something they almost understand.
  const k = Object.keys(p.hints || {})[0] || Object.keys(KNOWLEDGE).find(x => withinReach(p, x) && !canDiscover(p, x) && rnd() < .2) || Object.keys(KNOWLEDGE).find(x => canDiscover(p, x) && rnd() < .1);
  if (k && KNOWLEDGE[k]) opts.push({ kind: 'discovery', ref: k, text: `Voice, I keep wondering: could we ${lower(KNOWLEDGE[k].desc)}? How?` });
  return opts.length && rnd() < .7 ? pick(opts) : null;
}

// Keyword readings of the Lord's words, for when the AI is off (and to check what it says).
export function matchTenets(text) {
  const t = ' ' + String(text).toLowerCase() + ' ', out = [];
  for (const [k, d] of Object.entries(TENETS)) {
    // Whole words only ("kin" is not in "kind"), allowing plurals.
    const n = d.words.filter(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?\\b`).test(t)).length;
    if (n >= (d.words.length > 5 ? 2 : 1) || (n && /\b(be|must|should|do not|don't|never|always)\b/.test(t))) out.push({ k, text: d.readings[0][0] });
  }
  return out.slice(0, 3);
}
export function verdictFromWords(text) {
  const t = String(text).toLowerCase();
  for (const [v, ws] of VERDICT_WORDS) if (ws.some(w => t.includes(w))) return v;
  return null;
}
export function projectFromWords(text, options) {
  const t = String(text).toLowerCase();
  const sc = options.map(k => [k, (PROJECTS[k].label + ' ' + PROJECTS[k].text).toLowerCase().split(/\W+/).filter(w => w.length > 3 && t.includes(w)).length + (t.includes(k) ? 3 : 0)]);
  sc.sort((a, b) => b[1] - a[1]);
  return sc[0] && sc[0][1] > 0 ? sc[0][0] : null;
}

// What an answer to a typed question does (the AI may supply verdict/project; else the words decide).
export function answerTyped(p, q, said, understood, ai) {
  if (!q) return null;
  const words = `${said} ${understood || ''}`;
  if (q.kind === 'grief') {
    p.mood = Math.min(100, p.mood + 20); p.faith = Math.min(1, p.faith + .04);
    remember(p, `The Voice comforted me about ${(personById(q.ref) || (G.dead || []).find(d => d.id === q.ref) || { name: 'the one I lost' }).name}.`);
    return 'comforted';
  }
  if (q.kind === 'dispute') {
    const c = G.society && G.society.cases.find(x => x.id === q.ref && x.open); if (!c) return null;
    const v = (ai && ai.verdict) || verdictFromWords(words); if (!v) return null;
    const L = leaders(), faith = L.length ? L.reduce((s, x) => s + x.faith, 0) / L.length : 0;
    if (faith < .35) { remember(p, 'I told the leaders what the Voice said, but they would not listen.'); return 'ignored'; }
    applyDecision({ rulings: [{ case: c.id, verdict: v, why: 'as the Voice said' }], by: 'the Voice' });
    chron(`${p.name} brings the word of the Voice on ${c.an}'s case, and the leaders follow it.`, 'pk');
    return 'judged';
  }
  if (q.kind === 'decision') {
    const k = (ai && ai.project) || projectFromWords(words, q.ref); if (!k || !PROJECTS[k]) return null;
    if (G.society.project && G.society.project.k === k) { G.society.project.t = G.T; G.society.project.by = 'the Voice'; return 'kept'; }
    applyDecision({ project: k, why: 'The Voice has spoken.', by: 'the Voice' });
    return 'decided';
  }
  return null;
}

// ---- holy texts, holy places, leaders of the faith (step 30, 31) ----
function upkeep() {
  const writes = villageKnows('writing') || villageKnows('alphabet');
  for (const r of liveReligions()) {
    const fs = followers(r.id);
    if (!fs.length && G.T - r.founded > DAY) { r.gone = G.T; chron(`No one follows ${the(r)} any more.`, 'pk'); continue; }
    if (writes && !r.text && r.tenets.length >= 2) { r.text = G.T; chron(`The teachings of ${the(r)} are written down on clay: a holy text. They will not change in the telling any more.`, 'pk'); }
    const hp = personById(r.high);
    if (!hp || hp.religion !== r.id) {
      const c = fs.filter(q => age(q) >= ADULT).sort((a, b) => (b.job === 'priest' ? 1 : 0) + b.faith + (b.prophet ? .5 : 0) - (a.job === 'priest' ? 1 : 0) - a.faith - (a.prophet ? .5 : 0))[0];
      if (c) { r.high = c.id; remember(c, `I lead ${the(r)} now.`); }
    }
    // A holy site of their own: sects take a named place of their own; the first keeps the shrine.
    if (r.parent && r.site === 'shrine') { const pl = namedPlaces().find(x => x.kind !== 'shrine' && !liveReligions().some(o => o.site === x.k)); if (pl) { r.site = pl.k; chron(`${the(r).replace(/^t/, 'T')} hold ${placeName(pl)} holy.`, 'pk'); } }
  }
  for (const p of G.people) {
    if (p.religion && p.faith < .15 && age(p) >= 14 && rnd() < .05) { remember(p, `I no longer believe what the ${religionOf(p) ? religionOf(p).name : 'faithful'} teach.`); p.religion = 0; }
    if (p.tempted && p.tempted.until < G.T) p.tempted = null;
  }
}
export function holySite(r) {
  const pl = r && r.site !== 'shrine' && (G.culture ? G.culture.places.find(x => x.k === r.site) : null);
  if (pl) return { x: pl.x, y: pl.y, name: placeName(pl) };
  const sh = (byType.shrine || [])[0]; return sh ? { x: sh.x, y: sh.y + 2, name: 'the shrine' } : null;
}

// Children follow their mother's faith (else their father's).
on('birth', kid => {
  const m = personById(kid.parents[0]), f = personById(kid.parents[1]);
  kid.religion = (m && m.religion) || (f && f.religion) || 0;
});

// ---- once a day ----
export function dailyFaithSystem() {
  const f = F();
  if (G.contacted && !liveReligions().length) maybeFound(null);
  upkeep(); commandments(); answeredPrayers(); schisms(); falseProphets();
  // A good harvest in autumn is a blessing (once a year).
  if (liveReligions().length && seasonIdx(G.T) === 2 && foodYears() > 2 && f.lastHarvestSign !== yearOf(G.T)) {
    f.lastHarvestSign = yearOf(G.T); sign('harvest', 'blessing', G.people.length);
    for (const p of G.people) if (p.religion) p.faith = Math.min(1, p.faith + .01);
  }
}

// The shadow's temptation, chosen by what the village knows (used by sim/devil.js).
export function temptationFor(p) {
  const ks = Object.entries(TEMPTATIONS).filter(([, t]) => !t.needs || villageKnows(t.needs)).map(([k]) => k);
  if ((byType.pinktree || []).length && rnd() < .15) return 'pink';
  return pick(ks.filter(k => k !== 'pink'));
}
export const tempted = (p, kind) => !!(p.tempted && p.tempted.kind === kind && p.tempted.until > G.T);
