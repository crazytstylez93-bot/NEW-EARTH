// Trust in the machine (ROADMAP Phase 18).
// - p.faith is how far a colonist trusts ORA (and what it says). ORA's standing is the trust of all adults.
// - Factions (p.faction): the **Keepers of ORA** trust it (faith .65 or more; they leave below .5) and tend the
//   reactor gladly; **the Free** do not (faith .2 or less and touched by the Hum, or .35 or less and attuned to
//   it; they come back above .45). The Free will not tend the reactor (except in a brownout: they need light too), and Keepers and the Free quarrel. A faction is founded
//   (G.factions[k] = { formed: T, leader: id }) once it has three members and the colony twelve people.
// - The Hum (p.hum, 0..1) is Eden's own mind, the alien influence the Whisperer speaks for. It grows in those who
//   give in to a whisper, eat the glowfruit or live near the glowfruit trees, and fades slowly. At .5 a colonist
//   is **attuned**: stalkers pass them by and snarevines do not catch them, but their trust in ORA wanes.
// - ORA as a myth: what the colony calls ORA changes as those who knew it as a machine die (oraStage).
// - ORA can win trust back: its help (heal, rain, manna, med bay...) raises the trust of the Free who see it.
import { rnd, pick } from '../core/util.js';
import { DAY } from '../core/time.js';
import { G, age, personById, chron, remember } from '../state.js';
import { byType } from '../world/objects.js';
import { bumpRel } from './people.js';
import { emit, on } from './life.js';
import { earthMemory } from './earth.js';

export const FACTIONS = {
  keepers: { name: 'the Keepers of ORA', short: 'Keeper', color: '#7fd3ff', icon: '🛰️', about: 'trust ORA, tend the reactor and keep its words' },
  free: { name: 'the Free', short: 'Free', color: '#d86bff', icon: '🌿', about: 'trust Eden, not the machine in the wreck; they will not tend its reactor' },
};
const MIN = 3, MIN_POP = 12, ATTUNED = .5;

export const attuned = p => !!p && (p.hum || 0) >= ATTUNED;
export const factionOf = p => (p && p.faction) || null;
export const members = k => G.people.filter(p => p.faction === k);
export const formed = k => !!(G.factions && G.factions[k]);
export function initFactions() { if (!G.factions) G.factions = {}; }

// Trust in ORA: the mean faith of everyone 14 or older (0..1).
export function oraTrust() {
  const a = G.people.filter(p => age(p) >= 14);
  return a.length ? a.reduce((s, p) => s + (p.faith || 0), 0) / a.length : 0;
}
export const trustWord = t => t >= .75 ? 'trusted by nearly all' : t >= .55 ? 'trusted' : t >= .4 ? 'doubted by many' : t >= .25 ? 'distrusted' : 'scorned';

// What the colony calls ORA, as those who knew it die.
export const ORA_STAGES = [
  ['machine', 'the ship\'s AI', 'ORA is the ship\'s AI. Some who walk on Eden served with it on the Asterion.'],
  ['first five', 'the machine of the first five', 'Nobody alive served with ORA any more. It is the machine the first five brought, their children say.'],
  ['voice', 'the Voice in the wreck', 'ORA is the Voice in the wreck now: few remember it was ever a machine.'],
  ['myth', 'Mother ORA, of the old stories', 'ORA has become a myth: Mother ORA, who came down from the stars with the first five.'],
];
export function oraStage() {
  if (G.people.some(p => p.crew)) return 0;
  const m = earthMemory();
  return m >= .5 ? 1 : m >= .2 ? 2 : 3;
}
export const oraName = () => ORA_STAGES[oraStage()][1];
// What one colonist thinks ORA is (for the AI minds).
export function oraText(p) {
  if (p.crew) return 'the ship\'s AI, made by Solvane Interstellar; you served with it';
  const s = oraStage();
  if ((p.earth || 0) >= .5) return 'the ship\'s AI your parents told you of, made by a company on Earth';
  return s <= 2 ? 'the old voice in the ship\'s terminal; a machine from Earth, some say' : 'Mother ORA of the old stories: the voice from the time of the first five; nobody knows what it really is';
}

// The Hum grows in someone (the alien influence).
export function hum(p, n, why) {
  const was = attuned(p);
  p.hum = Math.max(0, Math.min(1, (p.hum || 0) + n));
  if (!was && attuned(p)) {
    remember(p, `I hear it now: a hum under everything, the land of Eden itself${why ? ` (${why})` : ''}. It does not need the machine in the wreck.`, 7);
    chron(`${p.name} hears the Hum of Eden: something of this world has taken root in them.`, 'dv');
    if (!G.firsts.attuned) G.firsts.attuned = G.T;
    emit('attuned', p);
  }
}

// ORA's help seen by the Free wins a little trust back.
on('miracle', id => {
  if (!['heal', 'rain', 'manna', 'bless', 'calm', 'forest', 'fabricate', 'wake', 'archive'].includes(id)) return;
  for (const p of G.people) if (p.faction === 'free' && rnd() < .5) p.faith = Math.min(1, (p.faith || 0) + .03);
});

function sortFaction(p) {
  const f = p.faith || 0, touched = (p.hum || 0) >= .3 && (p.whispered || 0) >= 3;
  if (p.faction === 'keepers' && f < .5) p.faction = null;
  if (p.faction === 'free' && f > .45 && !attuned(p)) p.faction = null;
  if (!p.faction && age(p) >= 14) {
    if (f >= .65 && !attuned(p)) p.faction = 'keepers';
    else if ((f <= .2 && touched) || (f <= .35 && attuned(p))) p.faction = 'free';
  }
}

const nearGlowfruit = p => (byType.pinktree || []).some(o => Math.abs(o.x - p.x) < 10 && Math.abs(o.y - p.y) < 10);

// Once a day.
export function dailyFactions() {
  initFactions();
  const F = G.factions;
  for (const p of G.people) {
    // The Hum: near the glowfruit it grows; elsewhere it fades. The attuned trust ORA less.
    if (nearGlowfruit(p)) hum(p, .001, 'near the glowfruit trees');
    else if (p.hum) p.hum = Math.max(0, p.hum - .003);
    if (attuned(p)) p.faith = Math.max(0, (p.faith || 0) - .003);
    sortFaction(p);
  }
  // Founding.
  if (G.people.length >= MIN_POP) for (const k of Object.keys(FACTIONS)) {
    const ms = members(k);
    if (!F[k] && ms.length >= MIN) {
      const lead = ms.slice().sort((a, b) => (k === 'keepers' ? b.faith - a.faith : (b.hum || 0) - (a.hum || 0)) || a.id - b.id)[0];
      F[k] = { formed: G.T, leader: lead.id };
      chron(k === 'keepers'
        ? `${lead.name} and ${ms.length - 1} others call themselves the Keepers of ORA: they trust the machine in the wreck and swear to keep it fed.`
        : `${lead.name} and ${ms.length - 1} others call themselves the Free: they trust Eden, not the machine in the wreck.`, k === 'keepers' ? 'pk' : 'dv');
      for (const p of ms) remember(p, `I am one of ${FACTIONS[k].name}.`, 5);
      emit('faction', k);
    }
    // A new leader when the old one has died or left.
    if (F[k] && ms.length && !ms.some(p => p.id === F[k].leader)) {
      const lead = ms.slice().sort((a, b) => b.faith - a.faith || a.id - b.id)[k === 'free' ? ms.length - 1 : 0];
      F[k].leader = lead.id;
    }
  }
  // Quarrels: a Free colonist and a Keeper fall out now and then.
  const ks = members('keepers'), fs = members('free');
  if (ks.length && fs.length) for (const p of fs) if (rnd() < .02) {
    const q = pick(ks);
    bumpRel(p, q.id, -6); bumpRel(q, p.id, -6);
    remember(p, `${q.name} keeps praising the machine in the wreck as if it were alive. I told them so.`, 3);
    remember(q, `${p.name} called ORA a dead machine. The Hum has them.`, 3);
    F.quarrels = (F.quarrels || 0) + 1;
    if (G.T - (F.lastQuarrelChron || -1e12) > 20 * DAY) {
      F.lastQuarrelChron = G.T;
      chron(`${q.name} of the Keepers and ${p.name} of the Free quarrel over ORA.`, '');
    }
  }
  // ORA's name in the colony's mouth.
  const st = oraStage();
  if (G.oraStage === undefined) G.oraStage = st;
  if (st > G.oraStage) { G.oraStage = st; chron(ORA_STAGES[st][2], 'pk'); emit('oramyth', st); }
}
// What the AI minds and the Colonist tab say of a person's faction.
export function factionText(p) {
  const f = p.faction && FACTIONS[p.faction];
  return [f ? `one of ${f.name} (${f.about})` : null, attuned(p) ? 'you hear the Hum of Eden, the land\'s own mind' : null].filter(Boolean).join('; ') || undefined;
}
export const leaderOf = k => G.factions && G.factions[k] && personById(G.factions[k].leader);
