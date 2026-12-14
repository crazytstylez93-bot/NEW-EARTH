// Construction sites: the village marks a place, anyone who knows how brings materials and labour.
import { rnd } from '../core/util.js';
import { G, age, personById, chron, remember } from '../state.js';
import { BUILDINGS, GATHER_KNOW, HOME_LEVELS } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { byType, addObj, delObj, findSite } from '../world/objects.js';
import { inv } from './people.js';
import { settleNewHut } from './housing.js';
import { villageFx, villageKnows } from './tech.js';
import { BOATS, BOAT_ORDER } from '../data/world.js';
import { rehouse, replaceOld, bestFor } from './growth.js';
import { emit } from './life.js';

export const canBuild = (p, kind) => !!BUILDINGS[kind] && knowsAll(p, BUILDINGS[kind].requires);

// Hull plates for one shelter, and how much of the wreck's metal is kept back for the machines to come (Phase 15).
export const PLATE = { metal: 6, wood: 2 };
export const METAL_RESERVE = 100;
export function wreckLeft() {
  let metal = 0, parts = 0;
  for (const o of byType.wreck || []) { if (o.found === false) continue; metal += o.metal || 0; parts += o.parts || 0; }
  return { metal, parts };
}
export function metalToSpare() {
  const stored = (byType.storage || []).reduce((n, z) => n + (z.inv.metal || 0), 0);
  const pending = (byType.site || []).reduce((n, z) => n + (z.mat === 'metal' ? Math.max(0, (z.need.metal || 0) - (z.have.metal || 0)) : 0), 0);
  return wreckLeft().metal + stored - pending - METAL_RESERVE;
}

export function createSite(kind, forIds, ax, ay) {
  const b = BUILDINGS[kind]; if (!b) return null;
  const sp = findSite(kind, Math.round(ax), Math.round(ay)); if (!sp) return null;
  const need = Object.assign({}, b.cost);
  if (kind === 'hut' && need.wood) need.wood = Math.max(3, need.wood - villageFx('hutWood'));   // mud brick saves wood
  // While the wreck has metal to spare, a new home is a shelter of hull plates (Phase 14): less wood, quicker.
  const mat = kind === 'hut' && metalToSpare() >= PLATE.metal ? 'metal' : undefined;
  if (mat) { delete need.stone; Object.assign(need, PLATE); }
  const s = addObj('site', sp[0], sp[1], { kind, need, have: {}, prog: 0, forIds: forIds || [], work: 0, made: G.T, mat });
  if (kind !== 'hut') bestFor(s);   // a new store, well or market is built as well as the village can (Phase 20)
  chron(`The villagers mark a place for ${b.article}.`, '');
  return s;
}

// A site nobody can reach (walled in by later buildings and trees) is given up after many tries, and what was
// brought to it goes to the nearest shed (Phase 8). The planner marks a new one where it is needed.
const GIVE_UP = 40;
export function siteUnreachable(s) {
  s.miss = (s.miss || 0) + 1;
  if (s.miss < GIVE_UP || s.prog > 0) return false;
  delObj(s);
  const shed = (byType.storage || []).slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
  if (shed) for (const k in s.have) shed.inv[k] = (shed.inv[k] || 0) + s.have[k];
  chron(`The villagers gave up the place marked for ${BUILDINGS[s.kind].article}: nobody could get to it.`, '');
  return true;
}

export function completeSite(s, p) {
  const kind = s.kind, b = BUILDINGS[kind];
  delObj(s);
  const o = addObj(kind, s.x, s.y, b.init());
  if (s.extra) Object.assign(o, s.extra);
  if (s.mat) o.mat = s.mat;
  else if (kind === 'boat') for (const k of BOAT_ORDER) if (villageKnows(BOATS[k].know)) o.boat = k;   // the best boat they know how to make
  if (kind === 'hut') { if (s.replaces) rehouse(s, o); else settleNewHut(o, s.forIds); }
  else if (s.replaces) replaceOld(s, o);
  emit('built', o, p);
  if (p) { remember(p, `I helped build a ${kind}.`); p.mood += 6; }
  if (!G.firsts[kind]) { G.firsts[kind] = 1; chron(`${p ? p.name : 'The villagers'} finished the first ${(b.label || kind).toLowerCase()}.`, b.holy ? 'pk' : 'f1'); }
  else if ((kind === 'hut' || kind === 'storage') && !s.replaces) chron(`A new ${kind === 'hut' && o.lvl ? 'home' : kind} stands: ${kind === 'hut' && o.lvl ? HOME_LEVELS[o.lvl].article : b.article}.`, 'f1');
  for (const q of G.people) if (q.siteId === s.id) { q.siteId = 0; q.siteKind = null; q.missing = null; }
}

export function siteMissing(p, s) {
  const m = {};
  for (const k in s.need) { const n = s.need[k] - (s.have[k] || 0) - inv(p, k); if (n > 0) m[k] = n; }
  return m;
}

// How many of a material one trip gathers.
const TRIP = { wood: 8, stone: 4, metal: 6 };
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

// Can this person get what the site still lacks (from a shed, or by gathering it)? A site waiting for clay is no
// use to someone who does not know pottery: they would only walk there and give up (Phase 13, seed 3).
export function canSupply(p, s) {
  const m = siteMissing(p, s);
  for (const k in m) if (!(byType.storage || []).some(z => (z.inv[k] || 0) >= 1) && !(GATHER_KNOW[k] && knowsAll(p, GATHER_KNOW[k]))) return false;
  return true;
}

export function pickSite(p) {
  const ss = byType.site || []; if (!ss.length) return null;
  let best = null, bd = 1e9;
  for (const s of ss) {
    if (!canBuild(p, s.kind) || !canSupply(p, s)) continue;
    const mine = s.forIds.includes(p.id) || s.forIds.some(i => personById(i) && (personById(i).partner === p.id || personById(i).parents.includes(p.id)));
    if (s.kind === 'hut' && !mine && rnd() < .5) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y) - (mine ? 30 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

