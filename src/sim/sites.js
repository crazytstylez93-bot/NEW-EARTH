// Construction sites: the village marks a place, anyone who knows how brings materials and labour.
import { rnd, rr, pick } from '../core/util.js';
import { seasonIdx } from '../core/time.js';
import { G, age, personById, chron, remember } from '../state.js';
import { BUILDINGS, GATHER_KNOW } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { byType, addObj, delObj, findSite, openSites } from '../world/objects.js';
import { inv, homeOf } from './people.js';

export const canBuild = (p, kind) => !!BUILDINGS[kind] && knowsAll(p, BUILDINGS[kind].requires);
const someoneCanBuild = kind => G.people.some(p => age(p) >= 16 && canBuild(p, kind));

export function createSite(kind, forIds, ax, ay) {
  const b = BUILDINGS[kind]; if (!b) return null;
  const sp = findSite(kind, Math.round(ax), Math.round(ay)); if (!sp) return null;
  const s = addObj('site', sp[0], sp[1], { kind, need: Object.assign({}, b.cost), have: {}, prog: 0, forIds: forIds || [], work: 0, made: G.T });
  chron(`The villagers mark a place for ${b.article}.`, '');
  return s;
}

export function completeSite(s, p) {
  const kind = s.kind, b = BUILDINGS[kind];
  delObj(s);
  const o = addObj(kind, s.x, s.y, b.init());
  if (kind === 'hut') for (const id of s.forIds) { const q = personById(id); if (q && q.alive) q.home = o.id; }
  if (p) { p.skill.build = Math.min(1, p.skill.build + .04); remember(p, `I helped build a ${kind}.`); p.mood += 6; }
  if (!G.firsts[kind]) { G.firsts[kind] = 1; chron(`${p ? p.name : 'The villagers'} finished the first ${kind}.`, 'f1'); }
  else if (kind === 'hut' || kind === 'storage') chron(`A new ${kind} stands: ${b.article}.`, 'f1');
  for (const q of G.people) if (q.siteId === s.id) q.siteId = 0;
}

// Every 3 game hours: decide which buildings the village needs. (Phase 1 replaces this with a planner.)
export function genTasks() {
  const pop = G.people.length, sea = seasonIdx(G.T); if (!pop) return;
  const sh = G.shrinePos;
  if (someoneCanBuild('hut')) {
    const ad = G.people.filter(p => age(p) >= 16 && !homeOf(p));
    const groups = [], seen = new Set();
    for (const p of ad) {
      if (seen.has(p.id)) continue; seen.add(p.id);
      const ids = [p.id]; const q = personById(p.partner);
      if (q && !homeOf(q)) { seen.add(q.id); ids.push(q.id); }
      for (const k of p.kids.concat(q ? q.kids : [])) { const c = personById(k); if (c && age(c) < 16 && !ids.includes(c.id)) ids.push(c.id); }
      groups.push(ids);
    }
    const hs = openSites('hut');
    const covered = new Set(); for (const s of hs) for (const id of s.forIds) covered.add(id);
    for (const g of groups) {
      if (hs.length >= 3) break;
      if (g.some(id => covered.has(id))) continue;
      const s = createSite('hut', g, sh.x + rr(-6, 6), sh.y + rr(2, 9)); if (s) hs.push(s);
    }
  }
  const fires = (byType.fire || []).length + openSites('fire').length;
  if (someoneCanBuild('fire') && fires < Math.ceil(pop / 10) && openSites('fire').length < 1) {
    const hut = pick((byType.hut || []).concat([{ x: sh.x, y: sh.y + 3 }]));
    createSite('fire', [], hut.x + rr(-3, 3), hut.y + rr(1, 4));
  }
  const stor = (byType.storage || []).length + openSites('storage').length;
  if (someoneCanBuild('storage') && pop >= 4 && stor < Math.ceil(pop / 15) && !openSites('storage').length) createSite('storage', [], sh.x + rr(-5, 5), sh.y + rr(3, 7));
  const fld = (byType.field || []).length + openSites('field').length;
  if (someoneCanBuild('field') && sea !== 3 && pop >= 3 && fld < Math.ceil(pop / 3) && !openSites('field').length) {
    const hut = pick(byType.hut || [{ x: sh.x, y: sh.y + 3 }]);
    createSite('field', [], hut.x + rr(-5, 5), hut.y + rr(2, 6));
  }
}

export function siteMissing(p, s) {
  const m = {};
  for (const k in s.need) { const n = s.need[k] - (s.have[k] || 0) - inv(p, k); if (n > 0) m[k] = n; }
  return m;
}

// How many of a material one trip gathers.
const TRIP = { wood: 8, stone: 4 };
export function gatherFor(missing) {
  const out = [];
  for (const k in missing) if (GATHER_KNOW[k]) out.push({ a: 'gather', what: k, n: Math.min(TRIP[k] || missing[k], missing[k]) });
  return out;
}

export function siteWorkPlan(p, s) {
  const m = siteMissing(p, s), out = [];
  for (const k in m) {
    const st = (byType.storage || []).find(z => (z.inv[k] || 0) >= Math.min(m[k], 2));
    if (st) out.push({ a: 'withdraw', what: k });
    else out.push(...gatherFor({ [k]: m[k] }));
  }
  out.push({ a: 'build', kind: s.kind, sid: s.id });
  return out;
}

export function pickSite(p) {
  const ss = byType.site || []; if (!ss.length) return null;
  let best = null, bd = 1e9;
  for (const s of ss) {
    if (!canBuild(p, s.kind)) continue;
    const mine = s.forIds.includes(p.id) || s.forIds.some(i => personById(i) && (personById(i).partner === p.id || personById(i).parents.includes(p.id)));
    if (s.kind === 'hut' && !mine && rnd() < .5) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y) - (mine ? 30 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

