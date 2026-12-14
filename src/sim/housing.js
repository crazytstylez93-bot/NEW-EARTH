// Housing: who lives in which hut. A hut holds at most HUT_CAP people.
//
// Rules (ROADMAP 1.1):
// - A hut belongs to a household: its owners (a couple or a single adult) and the people living with them.
// - Children live with their parents (mother first) until 16. Adult children may stay until they find a
//   partner, as long as there is room.
// - A couple lives together: in a hut one of them owns, or else in a family hut with room, while their own
//   hut is built (the planner marks a site for every couple or adult without a hut of their own).
// - Homeless adults look for room: an empty hut, then family (old people first ask their adult children),
//   then close friends.
// - A hut over the limit sends people out, in this order: non-family, then couples who are waiting for their
//   own hut, then the oldest adult child. Owners and children never have to leave.
// - A woman does not become pregnant when her hut is full and nobody could make room.
//
// p.home is the single source of truth for where someone lives; hut.owners lists the household heads.
import { G, age, personById, remember, chron } from '../state.js';
import { DAY, YEAR } from '../core/time.js';
import { BUILDINGS } from '../data/registry.js';
import { objById, byType, delObj } from '../world/objects.js';
import { kinship, rel } from './people.js';

export const HUT_CAP = BUILDINGS.hut.capacity;
const ADULT = 16, ELDER = 55;

export const hutOf = p => { const h = objById.get(p.home); return h && h.type === 'hut' ? h : null; };
export const residents = h => G.people.filter(p => p.home === h.id);
export const isOwner = (p, h) => !!h && (h.owners || []).includes(p.id);

// The person a child lives with: the family that took them in when their own hut was full, else a parent
// with a home (mother first), then any living parent, then whoever cares for them.
export function guardianOf(p) {
  const f = personById(p.fosteredBy);
  if (f && f.alive && hutOf(f)) return f;
  const ps = p.parents.map(personById).filter(q => q && q.alive && age(q) >= ADULT);
  const c = personById(p.carer);
  return ps.find(q => hutOf(q)) || ps[0] || (c && c.alive ? c : null);
}

// Is q close family of p (parent, child, sibling, grandparent, partner)?
const family = (p, q) => p.partner === q.id || kinship(p, q) > 0;
const addOwner = (h, p) => { h.owners = h.owners || []; if (!h.owners.includes(p.id)) h.owners.push(p.id); };
const familyOfHousehold = (p, h) => (h.owners || []).some(id => { const o = personById(id); return o && (o === p || family(p, o)); });

// Who has to leave first when a hut is over the limit. Lower = leaves earlier. Infinity = never.
function leavePriority(p, h) {
  if (isOwner(p, h) || age(p) < ADULT) return Infinity;
  if (!familyOfHousehold(p, h)) return 0;                // friends and others
  if (p.partner) return 1;                               // a couple waiting for its own hut
  const owners = (h.owners || []).map(personById).filter(Boolean);
  const isElder = owners.some(o => o.parents.includes(p.id));
  if (isElder) return 3;                                 // an old parent of the owners leaves last
  return 2 - Math.min(.99, age(p) / 1000);               // adult children: the oldest leaves first
}

export function evictable(h, list) { return (list || residents(h)).filter(p => leavePriority(p, h) < Infinity); }

// Room for a baby in this woman's home? Counts babies already on the way.
export function roomForBaby(f) {
  const h = hutOf(f); if (!h) return true;
  const rs = residents(h), expecting = rs.filter(p => p.preg).length;
  const over = rs.length + expecting + 1 - HUT_CAP;
  return over <= 0 || evictable(h, rs).length >= over;
}

function moveTo(p, h, why) {
  if (p.home === h.id) return;
  p.home = h.id; p.inside = 0;
  const own = (h.owners || []).map(personById).filter(Boolean);
  const whose = isOwner(p, h) ? 'my own hut' : own.length ? `${own.map(o => o.name).join(' and ')}'s hut` : 'an empty hut';
  remember(p, `I moved into ${whose}${why ? ' ' + why : ''}.`);
}
function leave(p, h) {
  p.home = 0; p.inside = 0; p.leftHut = { id: h.id, t: G.T };
  if (h.owners) h.owners = h.owners.filter(id => id !== p.id);
  remember(p, 'There is no room for me in the hut any more. I need a home of my own.');
  p.urgent = true;
}

// Run every few game hours, before the planner (planner.js) marks building sites.
export function updateHousing() {
  const huts = byType.hut || [];
  if (!huts.length) { for (const p of G.people) if (p.home) p.home = 0; return; }
  const count = new Map(huts.map(h => [h.id, 0]));
  for (const p of G.people) {
    if (p.home && !count.has(p.home)) p.home = 0;     // the hut is gone
    if (p.home) count.set(p.home, count.get(p.home) + 1);
  }
  const room = h => HUT_CAP - count.get(h.id);
  const move = (p, h, why) => { if (p.home) count.set(p.home, count.get(p.home) - 1); count.set(h.id, count.get(h.id) + 1); moveTo(p, h, why); };

  // Owners must live in their hut; empty or ownerless huts are taken over by the adults living there.
  // An owner's partner living with them owns the hut too.
  for (const h of huts) {
    h.owners = (h.owners || []).filter(id => { const o = personById(id); return o && o.home === h.id; });
    if (!h.owners.length) {
      const adults = residents(h).filter(p => age(p) >= ADULT).sort((a, b) => age(b) - age(a));
      if (adults.length) h.owners = [adults[0].id];
    }
    for (const id of h.owners.slice()) { const q = personById(personById(id).partner); if (q && q.home === h.id) addOwner(h, q); }
  }

  // Children follow their parent.
  for (const p of G.people) {
    if (age(p) >= ADULT) continue;
    const g = guardianOf(p); if (!g || g.home === p.home) continue;
    if (!g.home) { if (p.home) { count.set(p.home, count.get(p.home) - 1); p.home = 0; } continue; }
    move(p, objById.get(g.home), 'with my family');
  }

  // Couples live together.
  for (const p of G.people) {
    const q = personById(p.partner);
    if (!q || q.id < p.id || p.home === q.home || age(p) < ADULT || age(q) < ADULT) continue;
    const hp = hutOf(p), hq = hutOf(q);
    // Into the hut one of them owns, if there is room or someone there could make room.
    const canJoin = h => room(h) > 0 || evictable(h).length > 0;
    if (isOwner(p, hp) && canJoin(hp)) { move(q, hp, 'to live with ' + p.name); addOwner(hp, q); continue; }
    if (isOwner(q, hq) && canJoin(hq)) { move(p, hq, 'to live with ' + q.name); addOwner(hq, p); continue; }
    if (hp && room(hp) > 0) move(q, hp, 'to live with ' + p.name);
    else if (hq && room(hq) > 0) move(p, hq, 'to live with ' + q.name);
  }

  // Homeless adults look for room.
  const recentlyLeft = (p, h) => p.leftHut && p.leftHut.id === h.id && G.T - p.leftHut.t < 2 * DAY;
  for (const p of G.people) {
    if (p.home || age(p) < ADULT) continue;
    const q = personById(p.partner), party = q && !q.home ? [p, q] : [p];
    const fits = h => room(h) >= party.length && !recentlyLeft(p, h);
    const empty = huts.find(h => count.get(h.id) === 0 && fits(h));
    if (empty) { empty.owners = party.map(x => x.id); party.forEach(x => move(x, empty, '')); continue; }
    const owned = huts.filter(h => fits(h) && h.owners.length);
    const ownersOf = h => h.owners.map(personById).filter(Boolean);
    const kids = h => ownersOf(h).some(o => o.parents.includes(p.id));
    const fam = h => ownersOf(h).some(o => family(p, o));
    const friend = h => ownersOf(h).some(o => rel(o, p) >= 30 && rel(p, o) >= 30);
    const pick = (age(p) >= ELDER && owned.find(kids)) || owned.find(fam) || owned.find(friend);
    if (pick) party.forEach(x => move(x, pick, fam(pick) ? 'with my family' : 'with a friend'));
  }

  // Households waiting for a hut of their own take an empty one before anyone builds a new one.
  for (const ids of householdsNeedingHuts()) {
    const h = huts.find(h => count.get(h.id) === 0); if (!h) break;
    const party = ids.map(personById).filter(Boolean);
    h.owners = party.filter(x => age(x) >= ADULT).map(x => x.id);
    for (const x of party) {
      const old = hutOf(x); if (old && old.owners) old.owners = old.owners.filter(id => id !== x.id);
      move(x, h, 'into a hut that stood empty');
    }
  }

  // A hut nobody has lived in for a year falls into ruin.
  for (const h of huts.slice()) {
    if (count.get(h.id)) { h.emptySince = 0; continue; }
    if (!h.emptySince) h.emptySince = G.T;
    else if (G.T - h.emptySince > YEAR) { delObj(h); chron('An empty hut has fallen into ruin.', ''); }
  }

  // Huts over the limit send people out. If only owners and children are left and it is still too full
  // (a big family with children from earlier partners, or orphans taken in), children go to live with
  // relatives that have room: foster children first, then the oldest.
  for (const h of huts) {
    if (count.get(h.id) <= HUT_CAP) continue;
    const out = evictable(h).sort((a, b) => leavePriority(a, h) - leavePriority(b, h));
    while (count.get(h.id) > HUT_CAP && out.length) { const p = out.shift(); count.set(h.id, count.get(h.id) - 1); leave(p, h); }
    if (count.get(h.id) <= HUT_CAP) continue;
    const ownKid = k => (h.owners || []).some(id => k.parents.includes(id));
    const kids = residents(h).filter(k => age(k) < ADULT).sort((a, b) => (ownKid(a) - ownKid(b)) || age(b) - age(a));
    for (const k of kids) {
      if (count.get(h.id) <= HUT_CAP) break;
      const host = fosterHome(k, h, room); if (!host) break;
      const o = personById(host.owners[0]);
      k.fosteredBy = o.id; k.carer = o.id;
      move(k, host, `with ${o.name}'s family, because our hut was full`);
    }
  }
}

// A hut with room for a child: relatives first, then friends of the family, then anyone.
function fosterHome(k, from, room) {
  const ok = (byType.hut || []).filter(h => h !== from && room(h) > 0 && (h.owners || []).some(id => personById(id)));
  const owners = h => h.owners.map(personById).filter(Boolean);
  const fromOwners = (from.owners || []).map(personById).filter(Boolean);
  return ok.find(h => owners(h).some(o => kinship(k, o) > 0))
    || ok.find(h => owners(h).some(o => fromOwners.some(f => rel(o, f) >= 30)))
    || ok[0] || null;
}

// Who needs a hut of their own: homeless adults, and couples living in someone else's hut.
// Returns groups [adult, partner?, ...children under 16].
export function householdsNeedingHuts() {
  const groups = [], seen = new Set();
  for (const p of G.people) {
    if (seen.has(p.id) || age(p) < ADULT) continue;
    const h = hutOf(p), q = personById(p.partner);
    const needs = !h || (q && !isOwner(p, h) && !isOwner(q, h));
    if (!needs) continue;
    const hq = q && hutOf(q);
    if (hq && isOwner(q, hq) && (h === hq || HUT_CAP - residents(hq).length > 0 || evictable(hq).length)) continue; // they move in there
    const ids = [p.id]; seen.add(p.id);
    if (q && age(q) >= ADULT) { ids.push(q.id); seen.add(q.id); }
    for (const k of p.kids.concat(q ? q.kids : [])) { const c = personById(k); if (c && age(c) < ADULT && !ids.includes(c.id)) ids.push(c.id); }
    groups.push(ids);
  }
  return groups;
}

// A finished hut: the household it was built for moves in and owns it.
export function settleNewHut(h, forIds) {
  const movers = forIds.map(personById).filter(p => p && p.alive && !(isOwner(p, hutOf(p)) && hutOf(p) !== h));
  h.owners = movers.filter(p => age(p) >= ADULT).map(p => p.id);
  for (const p of movers.slice(0, HUT_CAP)) moveTo(p, h, '');
}
