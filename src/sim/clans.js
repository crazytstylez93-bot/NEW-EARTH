// Households, clans, lineage and inheritance (ROADMAP Phase 3, step 17).
// - Lineage: every person has a generation (Adam and Eva are 0) and parents; the dead are remembered in G.dead
//   (and those driven out in G.gone), so grandparents can be named long after they died.
// - Clans: the children of Adam and Eva each found a house when they come of age. Children belong to their
//   father's house (their mother's if there is no father). A house that grows past CLAN_SPLIT living members
//   splits: the elder with the most descendants in it founds a new house, which takes those descendants along.
//   A house's head is its eldest adult. Houses like or dislike each other (G.clanRel): crimes between them
//   make feuds, marriages and feasts mend them.
// - Inheritance: when someone dies their belongings go to their heir (partner, then eldest child, then eldest
//   sibling); a hut whose owners are all gone passes to the heir if they have no hut of their own.
import { rnd, clamp } from '../core/util.js';
import { G, age, personById, remember, chron } from '../state.js';
import { objById, byType } from '../world/objects.js';
import { addInv } from './people.js';
import { on } from './life.js';

export const CLAN_SPLIT = 30;
const ADULT = 16;
const COLORS = ['#e07a5f', '#3d85c6', '#81b29a', '#f2cc8f', '#b07cc6', '#e6739f', '#5fb3b3', '#c9a227', '#8d99ae', '#d4a373', '#6a994e', '#bc4749'];

export function initClans() { G.clans = {}; G.nextClan = 1; G.clanRel = {}; }
export const clanOf = p => (G.clans && p && G.clans[p.clan]) || null;
export const clanName = id => (G.clans && G.clans[id] ? G.clans[id].name : '');

// Someone alive, dead or gone, by id: { id, name, parents, … }.
export function anyone(id) {
  return personById(id) || (G.dead || []).find(d => d.id === id) || (G.gone || []).find(d => d.id === id) || null;
}
export function generation(p) {
  const ps = (p.parents || []).map(anyone).filter(Boolean);
  return ps.length ? Math.max(...ps.map(q => q.gen || 0)) + 1 : (p.parents && p.parents.length ? 1 : 0);
}

function found(p, parent) {
  const id = G.nextClan++;
  const c = G.clans[id] = { id, name: `House of ${p.name}`, founder: p.id, founderName: p.name, founded: G.T, color: COLORS[(id - 1) % COLORS.length], parent: parent || 0 };
  return c;
}
// p founds a house; their clanless (or, when splitting, same-house) descendants join it.
function foundHouse(p, from) {
  const c = found(p, from || 0);
  const old = p.clan || 0;
  p.clan = c.id;
  for (const q of livingDescendants(p)) if ((q.clan || 0) === old) q.clan = c.id;
  remember(p, from ? `I have founded the ${c.name}, a branch of the ${clanName(from)}.` : `I am the head of a house of my own now: the ${c.name}.`);
  chron(from ? `The ${clanName(from)} has grown large: ${p.name} founds the ${c.name} with their descendants.` : `${p.name} comes of age and founds the ${c.name}.`, 'b1');
  return c;
}

export function livingDescendants(p) {
  const out = [], seen = new Set([p.id]), q = [...p.kids];
  while (q.length) { const id = q.shift(); if (seen.has(id)) continue; seen.add(id); const k = personById(id); if (k) { out.push(k); q.push(...k.kids); } }
  return out;
}

export function members(id) { return G.people.filter(p => p.clan === id); }
export function clanHead(id) { return members(id).filter(p => age(p) >= ADULT).sort((a, b) => a.born - b.born)[0] || null; }

// The village's houses with their living members, largest first.
export function clanList() {
  const n = {}; for (const p of G.people) if (p.clan) n[p.clan] = (n[p.clan] || 0) + 1;
  return Object.values(G.clans || {}).filter(c => n[c.id]).map(c => ({ ...c, n: n[c.id], head: clanHead(c.id) })).sort((a, b) => b.n - a.n);
}

const relKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;
export function clanRel(a, b) { if (!a || !b || a === b) return 0; return (G.clanRel && G.clanRel[relKey(a, b)]) || 0; }
export function bumpClanRel(a, b, d) {
  if (!a || !b || a === b) return;
  const k = relKey(a, b), v = clamp(((G.clanRel || (G.clanRel = {}))[k] || 0) + d, -100, 100);
  if (v <= -50 && (G.clanRel[k] || 0) > -50) chron(`Bad blood: the ${clanName(a)} and the ${clanName(b)} are feuding.`, 'd1');
  G.clanRel[k] = v;
}
export function feuds() {
  return Object.entries(G.clanRel || {}).filter(([, v]) => v <= -30).map(([k, v]) => { const [a, b] = k.split('|').map(Number); return { a, b, v }; })
    .filter(f => G.clans[f.a] && G.clans[f.b] && members(f.a).length && members(f.b).length);
}

// ---- once a day ----
export function dailyClans() {
  if (!G.clans) initClans();
  for (const p of G.people) {
    if (p.gen === undefined) p.gen = generation(p);
    // The children of the first couple (and anyone else without a house) found one when they come of age.
    if (!p.clan && p.gen >= 1 && age(p) >= ADULT) foundHouse(p);
  }
  // Large houses split.
  for (const c of clanList()) {
    if (c.n <= CLAN_SPLIT) continue;
    const head = c.head;
    let best = null, bn = 7;
    for (const p of members(c.id)) {
      if (p === head || age(p) < 35) continue;
      const n = livingDescendants(p).filter(q => q.clan === c.id).length;
      if (n > bn) { bn = n; best = p; }
    }
    if (best) { foundHouse(best, c.id); bumpClanRel(c.id, best.clan, 30); break; }
  }
  // Houses die out; bad blood fades slowly.
  for (const c of Object.values(G.clans)) if (!c.gone && G.T - c.founded > 1440 && !G.people.some(p => p.clan === c.id)) {
    c.gone = G.T; chron(`The last of the ${c.name} has died. The house is no more.`, 'd1');
  }
  for (const k in G.clanRel) { G.clanRel[k] *= .995; if (Math.abs(G.clanRel[k]) < .5) delete G.clanRel[k]; }
}

// ---- births, marriages and deaths ----
on('birth', kid => {
  const [m, f] = [personById(kid.parents[0]), personById(kid.parents[1])];
  kid.gen = generation(kid);
  kid.clan = (f && f.clan) || (m && m.clan) || 0;
  if (m && f && m.clan && f.clan && m.clan !== f.clan && rnd() < .5) bumpClanRel(m.clan, f.clan, 3);   // a shared grandchild
});

// The heir: the partner, then the eldest adult child, then the eldest adult sibling.
export function heirOf(p) {
  const alive = q => q && q.alive && q !== p;
  const part = personById(p.partner); if (alive(part) && age(part) >= ADULT) return part;
  const kids = p.kids.map(personById).filter(q => alive(q) && age(q) >= ADULT).sort((a, b) => a.born - b.born);
  if (kids.length) return kids[0];
  const sibs = G.people.filter(q => q !== p && age(q) >= ADULT && q.parents.some(x => p.parents.includes(x))).sort((a, b) => a.born - b.born);
  return sibs[0] || null;
}

on('death', p => {
  const heir = heirOf(p);
  const things = Object.entries(p.inv).filter(([, n]) => n > 0);
  if (heir && things.length) {
    for (const [k, n] of things) addInv(heir, k, n);
    remember(heir, `${p.name} left me what they had: ${things.map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  } else if (things.length) {
    const st = (byType.storage || []).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (st) for (const [k, n] of things) st.inv[k] = (st.inv[k] || 0) + n;
  }
  p.inv = {};
  // The hut: if nobody of the household is left to own it, it goes to the heir if they have no hut of their own.
  const h = objById.get(p.home);
  if (h && h.type === 'hut' && (h.owners || []).includes(p.id)) {
    const others = (h.owners || []).filter(id => id !== p.id && personById(id));
    const adultsLeft = G.people.some(q => q !== p && q.home === h.id && age(q) >= ADULT);
    if (!others.length && !adultsLeft && heir && !(objById.get(heir.home) && objById.get(heir.home).type === 'hut' && (objById.get(heir.home).owners || []).includes(heir.id))) {
      h.owners = [heir.id]; heir.home = h.id;
      const part = personById(heir.partner); if (part && part.alive) { part.home = h.id; h.owners.push(part.id); }
      remember(heir, `I have inherited the hut of ${p.name}.`);
      chron(`${heir.name} inherits the hut of ${p.name}.`, '');
    }
  }
});
