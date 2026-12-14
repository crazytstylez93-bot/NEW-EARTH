// Save format and migrations. Pure functions: no storage, no DOM, so they are tested in Node.
//
// Envelope: { app: 'eden', version, savedAt, world }. Older saves (v2) are the bare world object.
// Every change to the shape of the world bumps SAVE_VERSION and adds MIGRATIONS[oldVersion].
import { START_KNOWLEDGE } from '../data/knowledge.js';
import { fillSkills } from '../sim/skills.js';
import { startCodex } from '../sim/codex.js';
import { giveLore } from '../sim/earth.js';

export const SAVE_VERSION = 20;
// Saves from before the landing (Phase 14: a new land four times as large, a new story) cannot continue: the
// migrations below are kept for the record, but nothing older than version 15 loads.
export const OLDEST_SUPPORTED = 15;
export const PRE_LANDING = 'pre-landing';

// Fields that only exist while the game runs.
const TRANSIENT_WORLD = ['pmap', '_sf', '_si'];
const TRANSIENT_PERSON = ['aiBusy'];

const renameVerb = a => (a && a.a === 'craft_spear' ? Object.assign({}, a, { a: 'craft', what: 'spear' }) : a);

export const MIGRATIONS = {
  // v2 → v3: knowledge per person, generic craft verb, world seed.
  2(g) {
    g.seed = g.seed || 1337;
    for (const p of g.people || []) {
      if (!Array.isArray(p.know)) p.know = START_KNOWLEDGE.slice();
      p.plan = (p.plan || []).map(renameVerb);
      p.cur = renameVerb(p.cur);
    }
    g.v = 3;
    return g;
  },
  // v3 → v4: huts have owners (the eldest adult living there, with their partner). Overfull huts are
  // sorted out by sim/housing.js once the world runs.
  3(g) {
    const yr = 36 * 1440, age = p => (g.T - p.born) / yr;
    for (const h of g.objs) {
      if (h.type !== 'hut' || Array.isArray(h.owners)) continue;
      const adults = g.people.filter(p => p.home === h.id && age(p) >= 16).sort((a, b) => a.born - b.born);
      h.owners = [];
      if (adults[0]) { h.owners.push(adults[0].id); const q = adults.find(p => p.id === adults[0].partner); if (q) h.owners.push(q.id); }
    }
    g.v = 4;
    return g;
  },
  // v4 → v5 (Phase 1): every skill, field fertility, disasters list, jobs.
  4(g) {
    for (const p of g.people || []) { fillSkills(p); if (typeof p.job !== 'string') p.job = ''; if (typeof p.faith0 !== 'number') p.faith0 = Math.min(p.faith, .65); }
    for (const o of g.objs || []) if (o.type === 'field' && typeof o.fert !== 'number') o.fert = 1;
    if (!Array.isArray(g.events)) g.events = [];
    g.v = 5;
    return g;
  },
  // 5 → 6 (Phase 2): the history of each piece of knowledge, and myths.
  5(g) {
    if (!g.tech) {
      g.tech = {};
      for (const k of START_KNOWLEDGE) g.tech[k] = { t: 0, by: 'the crew', start: true };
      for (const d of g.discoveries || []) if (!g.tech[d.k]) g.tech[d.k] = { t: d.t, by: d.name, how: 'doing' };
      for (const p of g.people || []) for (const k of p.know || []) if (!g.tech[k]) g.tech[k] = { t: g.T, by: 'the elders' };
    }
    if (!Array.isArray(g.myths)) g.myths = [];
    g.v = 6;
    return g;
  },
  // v6 → v7: society (Phase 3). Houses, leaders, customs and culture start from nothing and are set up when the
  // world runs (sim/world.js restoreWorld, then once a day): the adults found houses, the elders choose a chief.
  6(g) {
    for (const p of g.people || []) { if (p.rep === undefined) p.rep = 50; if (!Array.isArray(p.stories)) p.stories = []; }
    g.v = 7;
    return g;
  },
  // v7 → v8: faith (Phase 4) and the lighter skin tones. Religions start from nothing and form as the world runs
  // (sim/world.js restoreWorld sets up G.faith); everyone keeps the same place in the range of skin tones.
  7(g) {
    const OLD = ['#f6d3b3', '#e8b48a', '#c98c5e', '#a56a3f', '#7a4a2a'], NEW = ['#fde7d6', '#f9dcc4', '#f6d3b3', '#f1c7a5', '#ecbf9a'];
    for (const p of g.people || []) {
      const i = OLD.indexOf(p.skin); if (i >= 0) p.skin = NEW[i];
      if (p.religion === undefined) p.religion = 0;
      if (p.heard === undefined) p.heard = 0;
    }
    g.v = 8;
    return g;
  },
  // v8 → v9: the wide world (Phase 5). The world beyond the sea, voyages, colonies and roads start from nothing
  // when the world runs (sim/world.js restoreWorld): the village knows only Eden until someone sails out.
  8(g) {
    for (const p of g.people || []) { if (p.voyage === undefined) p.voyage = 0; p.aboard = false; }
    g.v = 9;
    return g;
  },
  // v9 → v10: minds at scale (Phase 6). Memories become records with an importance; everyone starts a life story
  // (p.past) that fills as the years are looked back on.
  9(g) {
    const imp = t => /died|death|drowned/i.test(t) ? 10 : /voice|lord|born|child|driven out/i.test(t) ? 8 : /partner|love|judged|founded|beyond the sea/i.test(t) ? 7 : 4;
    for (const p of g.people || []) {
      p.mem = (p.mem || []).map((m, i, a) => {
        if (typeof m !== 'string') return m;
        const c = m.indexOf(': '), text = c > 0 ? m.slice(c + 2) : m;
        return { t: (g.T || 0) - (a.length - i) * 60, d: c > 0 ? m.slice(0, c) : '', text, imp: imp(text) };
      });
      if (!Array.isArray(p.past)) p.past = [];
    }
    g.v = 10;
    return g;
  },
  // v10 → v11: following along (Phase 7). The yearly record and the history book start when the world runs
  // (sim/history.js restoreHistory takes the firsts and faith from the chronicle); notifications are all on.
  10(g) {
    if (!Array.isArray(g.hist)) g.hist = [];
    if (g.set && !Array.isArray(g.set.mute)) g.set.mute = [];
    g.v = 11;
    return g;
  },
  // 11 → 12 (Phase 10): the Lord's grace and powers, and the Book of Deeds (earned again as the world runs).
  11(g) {
    if (!g.lord) g.lord = { grace: g.shrineBuilt ? 20 : 0, last: {}, used: {}, count: 0, recent: [], log: [], pokes: 0, given: 0 };
    if (!g.deeds) g.deeds = {};
    g.v = 12;
    return g;
  },
  // 12 → 13 (Phase 12): work camps in the near lands, and prices (set from the stocks when the world loads).
  12(g) {
    if (g.world && !g.world.camps) g.world.camps = {};
    g.v = 13;
    return g;
  },
  // 13 → 14 (Phase 13): pictures of the village every ten years (from now on).
  13(g) {
    if (!Array.isArray(g.snaps)) g.snaps = [];
    g.v = 14;
    return g;
  },
  // 15 → 16 (Phase 15): the reactor, energy from fuel, the sleepers in the pod.
  15(g) {
    if (!g.power) g.power = { fuel: 40, fed: 0, made: 0, used: 0, brown: false, brownouts: 0, lights: true, sleepers: 6, woken: 0, warnUntil: 0, shieldUntil: 0, tools: [], scans: [], lit: 0 };
    g.v = 16;
    return g;
  },
  // 16 → 17 (Phase 16): ORA's encyclopedia and the glowmite swarms. New plants and animals find their own way in
  // from the wild parts of the land (sim/wildlife.js, sim/ecology.js).
  16(g) {
    if (!g.codex) g.codex = startCodex();
    if (!g.swarms) g.swarms = [];
    g.v = 17;
    return g;
  },
  // 17 → 18 (Phase 17): what the colony remembers of Earth. The crew remember it and their trade's lore; the
  // generations after them a little less each.
  17(g) {
    for (const p of g.people) {
      if (p.earth === undefined) p.earth = p.crew ? 1 : Math.round(Math.pow(.6, p.gen || 1) * 100) / 100;
      if (p.crew && !p.lore) giveLore(p);
    }
    g.v = 18;
    return g;
  },
  // 18 → 19 (Phase 18): trust in the machine. Factions are sorted out at the next dawn; the Hum starts at nothing.
  18(g) {
    if (!g.factions) g.factions = {};
    g.v = 19;
    return g;
  },
  // 19 → 20 (Phase 19): the drop pods and the ruins are laid on the land when the world is restored
  // (restoreWorld calls genFrontier when G.frontier is missing).
  19(g) {
    g.v = 20;
    return g;
  },
};

export function serialize(G) {
  const world = {};
  for (const k in G) if (!TRANSIENT_WORLD.includes(k)) world[k] = G[k];
  const json = JSON.stringify({ app: 'eden', version: SAVE_VERSION, savedAt: Date.now(), world }, (k, v) => (TRANSIENT_PERSON.includes(k) ? undefined : v));
  return json;
}

// Returns a world object at SAVE_VERSION, or throws with a readable message.
export function deserialize(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const g = data && data.app === 'eden' ? data.world : data;
  if (!g || !Array.isArray(g.people) || !Array.isArray(g.objs)) throw new Error('This is not an Eden save.');
  let v = g.v || 1;
  if (v < OLDEST_SUPPORTED) { const e = new Error('This world is from Eden before the landing. It cannot continue in this version: start a new landing.'); e.code = PRE_LANDING; throw e; }
  if (v > SAVE_VERSION) throw new Error(`Save version ${v} is newer than this game (${SAVE_VERSION}).`);
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v]; if (!step) throw new Error(`No migration from save version ${v}.`);
    step(g); if (g.v <= v) throw new Error(`Migration from version ${v} did not advance.`);
    v = g.v;
  }
  return g;
}
