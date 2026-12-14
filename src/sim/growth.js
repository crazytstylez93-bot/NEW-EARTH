// The village grows visibly (ROADMAP Phase 13).
// - Homes improve with what the village knows: a landing shelter becomes a mud dome (mud brick), a brick habitat
//   (kiln), a sealed habitat (chemistry) and a powered habitat (electricity). The new home goes up beside the old
//   one; when it stands the family moves in and the old one is pulled down. Better homes rest people better and
//   keep illness away. Stores, wells and the market are rebuilt better the same way (Phase 20).
// - A well among the houses once the village knows mud brick, so nobody walks to the river to drink.
// - Walls and a gatehouse once the village knows how to build town walls: raiders from bitter colonies think twice.
// - A shipyard by the wreck once the colony knows how to build a starship (Phase 17).
// - A village square around the shrine once there is a chief or council and enough people to gather.
// - Every ten years the village is remembered as it stood (G.snaps), for the History tab's "then and now".
import { rr, W, H, K } from '../core/util.js';
import { yearOf } from '../core/time.js';
import { G, age, personById, remember, chron } from '../state.js';
import { HOME_LEVELS, LEVELS, BUILDINGS, GATHER_KNOW } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { byType, objById, delObj } from '../world/objects.js';
import { villageKnows } from './tech.js';
import { residents, HUT_CAP } from './housing.js';
import { createSite } from './sites.js';

export const homeLvl = p => { const h = p && objById.get(p.home); return (h && h.type === 'hut' && h.lvl) || 0; };
export const homeLevel = p => HOME_LEVELS[homeLvl(p)];
export const homeLabel = h => HOME_LEVELS[(h && h.lvl) || 0].label;
// The best home the village knows how to build.
export function bestHomeLevel() { return bestLevel('hut'); }
// The best level of a kind of building that the village knows how to build (Phase 20).
export function bestLevel(kind) { const L = LEVELS[kind]; let l = 0; if (L) for (let i = 1; i < L.length; i++) if (villageKnows(L[i].know)) l = i; return l; }

const openSites = kind => (byType.site || []).filter(s => s.kind === kind);
const adultsIn = h => residents(h).filter(p => age(p) >= 16);

// Run with the planner (every 3 game hours). Builders rebuild at most a few homes at a time, so huts and fields
// still come first; families who have lived longest in their hut go first.
export function planGrowth(v) {
  const pop = G.people.length, sh = G.shrinePos; if (!pop || !sh) return;
  const best = bestHomeLevel();
  if (best > 0 && canMake(HOME_LEVELS[best].cost, 'hut', [HOME_LEVELS[best].know])) {
    const busy = openSites('hut').filter(s => s.replaces).length, max = Math.max(1, Math.floor(pop / 50));
    const homeless = G.people.some(p => age(p) >= 16 && !p.home);
    if (busy < max && !homeless) {
      const h = (byType.hut || []).filter(o => (o.lvl || 0) < best && adultsIn(o).length && !openSites('hut').some(s => s.replaces === o.id))
        .sort((a, b) => (a.lvl || 0) - (b.lvl || 0) || a.id - b.id)[0];
      if (h) rebuild(h, best);
    }
  }
  // Stores, wells and the market are rebuilt better too (Phase 20), one at a time.
  for (const kind of ['storage', 'well', 'market']) upgradeOne(kind);
  // A well for every 40 people (fewer where they are pumps), among the houses and away from the river.
  const serves = (byType.well || []).reduce((n, o) => n + LEVELS.well[o.lvl || 0].serves, 0) + openSites('well').filter(s => !s.replaces).length * 40;
  if (villageKnows('mudbrick') && canMake(BUILDINGS.well.cost, 'well') && pop >= 20 && serves < pop && !openSites('well').length) {
    const huts = byType.hut || [];
    const cx = huts.length ? huts.reduce((s, o) => s + o.x, 0) / huts.length : sh.x, cy = huts.length ? huts.reduce((s, o) => s + o.y, 0) / huts.length : sh.y + 4;
    createSite('well', [], cx + rr(-4, 4), cy + rr(-4, 4));
  }
  // Walls and a gate when the village is big enough to be worth raiding.
  // A rover shed and a radio beacon by the wreck (Phase 19).
  if (villageKnows('engines') && canMake(BUILDINGS.rover.cost, 'rover') && !(byType.rover || []).length && !openSites('rover').length)
    createSite('rover', [], sh.x - 8, sh.y + 5);
  if (villageKnows('radio') && canMake(BUILDINGS.beacon.cost, 'beacon') && !(byType.beacon || []).length && !openSites('beacon').length)
    createSite('beacon', [], sh.x + 2, sh.y - 7);
  // A shipyard beside the wreck once the colony knows how to build a starship (Phase 17): the long road home.
  if (villageKnows('starship') && canMake(BUILDINGS.shipyard.cost, 'shipyard') && !(byType.shipyard || []).length && !openSites('shipyard').length)
    createSite('shipyard', [], sh.x + 8, sh.y + 5);
  if (villageKnows('walls') && canMake(BUILDINGS.gate.cost, 'gate') && pop >= 80 && !(byType.gate || []).length && !openSites('gate').length) createSite('gate', [], sh.x + rr(-2, 2), sh.y + wallRadius() - 1);
}
// Somebody who can build it can also get every material: from the sheds, or by gathering it (clay needs pottery).
function canMake(cost, kind, also = []) {
  return G.people.some(p => age(p) >= 16 && knowsAll(p, (BUILDINGS[kind].requires || []).concat(also))
    && Object.keys(cost).every(k => (byType.storage || []).some(z => (z.inv[k] || 0) >= cost[k]) || (GATHER_KNOW[k] && knowsAll(p, GATHER_KNOW[k]))));
}
function rebuild(h, lvl) {
  const L = HOME_LEVELS[lvl], s = createSite('hut', adultsIn(h).map(p => p.id), h.x + rr(-3, 3), h.y + rr(-2, 3)); if (!s) return null;
  s.need = Object.assign({}, L.cost); s.extra = { lvl }; s.replaces = h.id; delete s.mat;   // a better home is not of hull plates
  return s;
}

// A new home for a new household is built as well as the village can (no hut that is pulled down again at once).
export function bestHomeFor(s) { return bestFor(s); }
export function bestFor(s) {
  const kind = s && s.kind, best = bestLevel(kind), L = LEVELS[kind] && LEVELS[kind][best];
  if (s && best > 0 && canMake(L.cost, kind, [L.know])) { s.need = Object.assign({}, L.cost); s.extra = Object.assign(s.extra || {}, { lvl: best }); delete s.mat; }
  return s;
}
// Rebuild the oldest building of a kind that is below the best level the village knows (one at a time).
function upgradeOne(kind) {
  const best = bestLevel(kind); if (!best) return;
  const L = LEVELS[kind][best];
  if (openSites(kind).some(s => s.replaces) || !canMake(L.cost, kind, [L.know])) return;
  const o = (byType[kind] || []).filter(b => (b.lvl || 0) < best).sort((a, b) => (a.lvl || 0) - (b.lvl || 0) || a.id - b.id)[0];
  if (!o) return;
  const s = createSite(kind, [], o.x + rr(-3, 3), o.y + rr(-2, 3)); if (!s) return;
  s.need = Object.assign({}, L.cost); s.extra = { lvl: best }; s.replaces = o.id;
}
// When a better store, well or market stands: what was in the old one is carried over, and it comes down.
export function replaceOld(s, o) {
  const old = objById.get(s.replaces); if (!old || old.type !== o.type) return;
  if (old.inv) { o.inv = o.inv || {}; for (const k in old.inv) o.inv[k] = (o.inv[k] || 0) + old.inv[k]; }
  if (old.jars) o.jars = (o.jars || 0) + old.jars;
  for (const p of G.people) if (p.inside === old.id) p.inside = 0;
  delObj(old);
  const L = LEVELS[o.type][o.lvl];
  if (!G.firsts[o.type + o.lvl]) { G.firsts[o.type + o.lvl] = 1; chron(`The colony rebuilt its ${LEVELS[o.type][old.lvl || 0].label} as ${L.article}.`, 'f1'); }
}

// When the new home stands: the family moves in, the old hut comes down.
export function rehouse(s, o) {
  const old = objById.get(s.replaces);
  o.owners = old ? (old.owners || []).slice() : s.forIds.slice();
  const movers = old ? residents(old) : s.forIds.map(personById).filter(Boolean);
  for (const p of movers.slice(0, HUT_CAP)) { p.home = o.id; if (p.inside === s.replaces) p.inside = 0; remember(p, `We moved from our old hut into ${HOME_LEVELS[o.lvl].article}.`); }
  if (old) { for (const p of G.people) if (p.inside === old.id) p.inside = 0; delObj(old); }
  const names = movers.filter(p => age(p) >= 16).slice(0, 2).map(p => p.name);
  const L = HOME_LEVELS[o.lvl];
  if (!G.firsts['home' + o.lvl]) { G.firsts['home' + o.lvl] = 1; chron(`${names.join(' and ') || 'A family'} move${names.length === 1 ? 's' : ''} into the first ${L.label}: ${L.article}.`, 'f1'); }
  else chron(`${names.join(' and ') || 'A family'} move${names.length === 1 ? 's' : ''} into ${L.article}.`, '');
}

// How far the village reaches from the shrine (for the walls and the square), in tiles.
export function wallRadius() {
  const sh = G.shrinePos || { x: W / 2, y: H / 2 }; let r = 8;
  for (const o of byType.hut || []) r = Math.max(r, Math.hypot(o.x - sh.x, o.y - sh.y) + 3);
  return Math.min(30 * K, Math.round(r));
}
export const walled = () => (byType.gate || []).length > 0;
// A village square around the shrine: when there are leaders and people enough to gather (drawn only).
export const squareRadius = () => (G.society && G.society.stage >= 1 && G.people.length >= 30) ? Math.min(6, 3 + Math.floor(G.people.length / 60)) : 0;

// ---- then and now: every ten years, how the village stood ----
const SNAP_TYPES = { hut: 'h', storage: 's', fire: 'f', field: 'd', market: 'm', temple: 't', well: 'w', gate: 'g', altar: 'a', stones: 'o', shrine: 'r', boat: 'b' };
export function snapshot() {
  const parts = [];
  for (const [t, c] of Object.entries(SNAP_TYPES)) for (const o of byType[t] || []) parts.push(c + o.x + ',' + o.y + (o.lvl ? ',' + o.lvl : ''));
  return { y: yearOf(G.T), pop: G.people.length, b: parts.join(';'), walls: walled() ? wallRadius() : 0, sq: squareRadius() };
}
export function decodeSnap(s) {
  const inv = Object.fromEntries(Object.entries(SNAP_TYPES).map(([k, v]) => [v, k]));
  return (s.b ? s.b.split(';') : []).map(x => { const xy = x.slice(1).split(','); return { type: inv[x[0]], x: +xy[0], y: +xy[1], lvl: +(xy[2] || 0) }; });
}
// Once a day: a picture every ten years (and the first one in year 1).
export function dailyGrowth() {
  const S = G.snaps || (G.snaps = []), y = yearOf(G.T);
  if (!S.length || (y % 10 === 1 && S[S.length - 1].y !== y)) S.push(snapshot());
}
export const snapsWithNow = () => (G.snaps || []).concat([snapshot()]);
