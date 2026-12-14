// The village grows visibly (ROADMAP Phase 13).
// - Homes improve with what the village knows: with mud brick a family's hut is rebuilt as a cottage, with the
//   kiln as a house of fired brick with a tiled roof. The new home goes up beside the old one; when it stands the
//   family moves in and the old hut is pulled down. Better homes rest people better and keep illness away.
// - A well among the houses once the village knows mud brick, so nobody walks to the river to drink.
// - Walls and a gatehouse once the village knows how to build town walls: raiders from bitter colonies think twice.
// - A shipyard by the wreck once the colony knows how to build a starship (Phase 17).
// - A village square around the shrine once there is a chief or council and enough people to gather.
// - Every ten years the village is remembered as it stood (G.snaps), for the History tab's "then and now".
import { rr, W, H, K } from '../core/util.js';
import { yearOf } from '../core/time.js';
import { G, age, personById, remember, chron } from '../state.js';
import { HOME_LEVELS, BUILDINGS, GATHER_KNOW } from '../data/registry.js';
import { knowsAll } from '../data/knowledge.js';
import { byType, objById, delObj } from '../world/objects.js';
import { villageKnows } from './tech.js';
import { residents, HUT_CAP } from './housing.js';
import { createSite } from './sites.js';

export const homeLvl = p => { const h = p && objById.get(p.home); return (h && h.type === 'hut' && h.lvl) || 0; };
export const homeLevel = p => HOME_LEVELS[homeLvl(p)];
export const homeLabel = h => HOME_LEVELS[(h && h.lvl) || 0].label;
// The best home the village knows how to build.
export function bestHomeLevel() { let l = 0; for (let i = 1; i < HOME_LEVELS.length; i++) if (villageKnows(HOME_LEVELS[i].know)) l = i; return l; }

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
  // A well for every 40 people, among the houses and away from the river.
  const wells = (byType.well || []).length + openSites('well').length;
  if (villageKnows('mudbrick') && canMake(BUILDINGS.well.cost, 'well') && pop >= 20 && wells < Math.ceil(pop / 40) && !openSites('well').length) {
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
export function bestHomeFor(s) {
  const best = bestHomeLevel(), L = HOME_LEVELS[best];
  if (s && best > 0 && canMake(L.cost, 'hut', [L.know])) { s.need = Object.assign({}, L.cost); s.extra = { lvl: best }; }
  return s;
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
  for (const [t, c] of Object.entries(SNAP_TYPES)) for (const o of byType[t] || []) parts.push(c + o.x + ',' + o.y + (t === 'hut' && o.lvl ? ',' + o.lvl : ''));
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
