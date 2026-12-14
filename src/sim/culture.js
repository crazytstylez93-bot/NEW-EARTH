// Culture (ROADMAP Phase 3, step 22): a language of the village's own, place names, stories that drift as they
// are retold, festivals, art and music.
//
// G.culture = {
//   lang {on, vo, en}       the sounds this village's words are made of (picked once per world)
//   village                 the village's name (given when the first chief is chosen)
//   places [{k, kind, x, y, name, by, t}]   landmarks; named by people who know storytelling
//   stories [{id, kind, t, f {who, place, n, thing}, drift, grand, told, changed, written, lost, first}]
//   festivals [{id, kind, name, season, day, since, held, last}]
//   art [{t, by, name, text}]
//   feast (time of a one-off feast the leaders called for)
// }
// People keep the stories they have heard in p.stories (ids). A story nobody alive knows is lost, unless it
// was written down; written stories stop changing.
import { rnd, pick, rr, W, H, K } from '../core/util.js';
import { DAY, YD, seasonIdx, doyOf, hourOf, yearOf, SEASONS } from '../core/time.js';
import { G, hooks, age, personById, remember, chron } from '../state.js';
import { STORY_KINDS, FESTIVALS } from '../data/society.js';
import { KNOWLEDGE, ERAS } from '../data/knowledge.js';
import { riverPt } from '../world/terrain.js';
import { byType } from '../world/objects.js';
import { villageKnows } from './tech.js';
import { nearbyPeople, bumpRel } from './people.js';
import { on } from './life.js';
import { setStoryHook } from './society.js';

const ON = ['b', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'r', 's', 't', 'v', 'z', 'br', 'kr', 'th', 'sh', 'ch', 'tr', 'gl', 'w', 'y', 'p'];
const VO = ['a', 'e', 'i', 'o', 'u', 'ia', 'ea', 'ou', 'ai', 'aa', 'ei'];
const EN = ['', 'n', 'l', 'r', 's', 'k', 'm', 'th', 'na', 'ra', 'la', 'el', 'en', 'or', 'ash', 'im'];
const sub = (a, n) => { const c = a.slice(); const out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; };

export function initCulture() {
  G.culture = { lang: { on: sub(ON, 10), vo: sub(VO, 5), en: sub(EN, 6) }, village: '', places: [], stories: [], festivals: [], art: [], nextStory: 1, feast: 0 };
  landmarks();
}
const C = () => G.culture || (initCulture(), G.culture);

// A word in the village's own language.
export function word(syl) {
  const L = C().lang; let w = '';
  for (let i = 0; i < (syl || (rnd() < .6 ? 2 : 1)); i++) w += pick(L.on) + pick(L.vo);
  w += pick(L.en); w = w[0].toUpperCase() + w.slice(1);
  return w.length < 3 ? w + pick(L.vo) : w.slice(0, 10);
}

// ---- places ----
const KINDS = {
  river: 'River', lake: 'Lake', pond: 'Pond', spring: 'Spring', ford: 'Ford', shore: 'Shore', wood: 'Wood',
  shrine: 'Holy Stones', pink: 'Tree', graves: 'Field of the Dead', fields: 'Fields',
};
function landmarks() {
  const P = C().places; const add = (k, kind, x, y) => P.push({ k, kind, x: Math.round(x), y: Math.round(y), name: '', by: '', t: 0 });
  const r = riverPt(.45); add('river', 'river', r.x, r.y);
  add('lake', 'lake', 56 * K, 50 * K); add('pond', 'pond', 24 * K, 52 * K); add('lakeN', 'lake', 58 * K, 22 * K); add('pondW', 'pond', 20 * K, 26 * K);
  add('creek', 'river', 18 * K, 40 * K);
  const s = riverPt(0); add('spring', 'spring', s.x, s.y);
  [.3, .55, .74].forEach((u, i) => { const f = riverPt(u); add('ford' + i, 'ford', f.x, f.y); });
  add('shoreN', 'shore', 40 * K, 11 * K); add('shoreS', 'shore', 40 * K, 69 * K); add('shoreW', 'shore', 11 * K, 40 * K); add('shoreE', 'shore', 69 * K, 34 * K);
}
// Things that come into being later: the shrine, the pink tree, the graves, the fields, the thickest wood.
function newLandmarks() {
  const P = C().places, has = k => P.some(p => p.k === k);
  const sh = (byType.shrine || [])[0]; if (sh && sh.built && !has('shrine')) P.push({ k: 'shrine', kind: 'shrine', x: sh.x, y: sh.y, name: '', by: '', t: 0 });
  const pk = (byType.pinktree || [])[0]; if (pk && !has('pink')) P.push({ k: 'pink', kind: 'pink', x: pk.x, y: pk.y, name: '', by: '', t: 0 });
  const gr = byType.grave || []; if (gr.length >= 3 && !has('graves')) P.push({ k: 'graves', kind: 'graves', x: gr[0].x, y: gr[0].y, name: '', by: '', t: 0 });
  const fl = byType.field || []; if (fl.length >= 6 && !has('fields')) P.push({ k: 'fields', kind: 'fields', x: fl[0].x, y: fl[0].y, name: '', by: '', t: 0 });
  const tr = byType.tree || [];
  if (tr.length > 20 && !has('wood')) {
    let best = null, bn = 0;
    for (const t of tr.filter((_, i) => i % 5 === 0)) { const n = tr.filter(o => Math.abs(o.x - t.x) < 5 && Math.abs(o.y - t.y) < 5).length; if (n > bn) { bn = n; best = t; } }
    if (best && bn >= 8) P.push({ k: 'wood', kind: 'wood', x: best.x, y: best.y, name: '', by: '', t: 0 });
  }
}
export function placeName(pl) { return !pl.name ? '' : pl.kind === 'shrine' || pl.kind === 'graves' ? `${pl.name}, the ${KINDS[pl.kind].toLowerCase()}` : `${pl.name} ${KINDS[pl.kind]}`; }
export const namedPlaces = () => C().places.filter(p => p.name);
// The name of the named place nearest to (x, y), within r tiles.
export function placeNear(x, y, r) {
  let best = null, bd = r || 12;
  for (const p of namedPlaces()) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best ? placeName(best) : '';
}
function nameSomething() {
  for (const pl of C().places) {
    if (pl.name) continue;
    const by = G.people.find(p => age(p) >= 12 && p.know.includes('language') && !p.asleep && Math.hypot(p.x - pl.x, p.y - pl.y) < 9);
    if (!by || rnd() > .03) continue;
    // Some places are named after a person (often the one who found them), most in the village's words.
    const after = rnd() < .3 ? pick([by, ...G.people.filter(q => age(q) >= 30)]) : null;
    pl.name = after && pl.kind !== 'shrine' ? `${after.name}'s` : word();
    pl.by = by.name; pl.t = G.T;
    chron(`${by.name} gives a name to the ${pl.kind === 'pink' ? 'pink tree' : pl.kind === 'graves' ? 'place of the graves' : pl.kind}: ${placeName(pl)}.`, '');
    remember(by, `I named the ${pl.kind === 'pink' ? 'pink tree' : pl.kind}: ${placeName(pl)}.`);
    return;
  }
}

// ---- stories ----
export function addStory(kind, f) {
  const c = C(); const d = STORY_KINDS[kind]; if (!d) return null;
  const s = { id: c.nextStory++, kind, t: G.T, f: { ...f }, f0: { ...f }, drift: 0, told: 0, changed: 0, written: false, lost: 0 };
  c.stories.push(s);
  if (c.stories.length > 60) { const i = c.stories.findIndex(x => x.lost || x.kind !== 'founding'); c.stories.splice(i >= 0 ? i : 0, 1); }
  // Everyone who lived through it knows it.
  for (const p of G.people) if (age(p) >= 4) (p.stories || (p.stories = [])).push(s.id);
  return s;
}
export function storyText(s, original) {
  const d = STORY_KINDS[s.kind], f = original ? s.f0 : s.f, dr = original ? 0 : s.drift;
  let t = d.base;
  const who = dr > 0 && d.grand.length ? d.grand[Math.min(d.grand.length, dr) - 1] : f.who || 'someone';
  t = t.replace('{who}', who).replace('{place}', f.place || 'a far place').replace('{n}', f.n || 'many').replace('{thing}', f.thing || 'something new');
  t = t[0].toUpperCase() + t.slice(1);
  if (!original && G.T - s.t > 30 * YD * DAY) t = 'Long ago, ' + t[0].toLowerCase() + t.slice(1);
  return t;
}
export const storyTitle = s => STORY_KINDS[s.kind].title.replace('{thing}', s.f.thing || 'something');

// Retelling changes a story a little, unless it is written down: names are forgotten and the dead become
// ancestors, numbers grow, places are lost.
function retell(s) {
  s.told++;
  if (s.written || rnd() > .07) return false;
  const r = rnd(), d = STORY_KINDS[s.kind];
  if (r < .45 && s.drift < d.grand.length) s.drift++;
  else if (r < .75 && s.f.n && /^\d+$/.test(String(s.f.n))) s.f.n = String(Math.round(+s.f.n * rr(1.4, 2.2)) + 1);
  else if (r < .9 && s.f.place) s.f.place = rnd() < .5 ? 'the land beyond the sea' : 'the beginning of the world';
  else if (s.drift < d.grand.length) s.drift++;
  s.changed++;
  return true;
}
// p tells a story to whoever is around (the tell action). Returns the story told, or null.
export function tellStory(p, listeners) {
  const c = C(); const known = (p.stories || []).map(id => c.stories.find(s => s.id === id)).filter(s => s && !s.lost);
  if (!known.length) return null;
  const s = pick(known);
  retell(s);
  for (const q of listeners) {
    if (!(q.stories || (q.stories = [])).includes(s.id)) q.stories.push(s.id);
    bumpRel(q, p.id, 2); q.needs.social = Math.min(100, q.needs.social + 10);
    if (age(q) >= 6) remember(q, `${p.name} told the story of ${storyTitle(s).toLowerCase()}: ${storyText(s)}`);
  }
  p.bubble = { text: storyText(s).slice(0, 120), until: G.T + 90 };
  return s;
}
const storyFor = (s) => C().stories.find(x => x.id === s);
export const storiesOf = p => (p.stories || []).map(storyFor).filter(s => s && !s.lost);

on('death', (p, cause) => {
  if (!C().stories.some(s => s.kind === 'death')) addStory('death', { who: p.name });
});
on('disaster', (kind, e) => {
  const k = { flood: 'flood', drought: 'drought', wildfire: 'fire', harsh_winter: 'winter', famine: 'famine' }[kind];
  if (!k) return;
  const recent = C().stories.some(s => s.kind === k && G.T - s.t < 10 * YD * DAY);
  if (!recent) addStory(k, { place: placeNear(e.x || W / 2, e.y || H / 2, 30 * K) || 'the landing zone', n: String(Math.max(2, Math.round(rr(2, 6)))) });
});
on('discovery', (p, k, first) => {
  if (!first) return;
  const d = KNOWLEDGE[k], firstOfEra = !Object.entries(G.tech || {}).some(([x, r]) => x !== k && r.t && !r.start && KNOWLEDGE[x].era === d.era);
  if (firstOfEra || k === 'writing' || k === 'alphabet' || rnd() < .15) addStory('discovery', { who: p.name, thing: d.name.toLowerCase() });
});
on('myth', (p, k) => { if (!C().stories.some(s => s.kind === 'voice' && s.f.thing === KNOWLEDGE[k].name.toLowerCase())) addStory('voice', { who: p.name, thing: KNOWLEDGE[k].name.toLowerCase() }); });
setStoryHook((kind, f) => {
  if (kind === 'chief' && f.first) {
    addStory('chief', { who: f.who });
    const c = C(); if (!c.village) { c.village = word(2); chron(`The people call their village ${c.village}.`, 'f1'); }
  }
  if (kind === 'exile') addStory('exile', { who: f.who });
});

// ---- festivals ----
export function foundFestival(kind, name) {
  const c = C(), F = FESTIVALS[kind]; if (!F || c.festivals.some(f => f.kind === kind)) return null;
  const f = { id: c.festivals.length + 1, kind, name: String(name || `${word()} (${F.what})`).slice(0, 40), season: F.season, day: F.day, since: G.T, held: 0, last: 0 };
  c.festivals.push(f);
  chron(`The village will hold ${f.name} every ${SEASONS[f.season].toLowerCase()}, ${F.why}.`, 'f1');
  for (const p of G.people) if (age(p) >= 8) remember(p, `Every ${SEASONS[f.season].toLowerCase()} we will hold ${f.name}, ${F.why}.`);
  return f.name;
}
hooks.foundFestival = foundFestival;
hooks.callFeast = () => callFeast();
// Is there a festival (or a feast the leaders called) today? Returns it, or null.
export function festivalToday() {
  const c = C(), s = seasonIdx(G.T), d = doyOf(G.T) % 9;
  const f = c.festivals.find(x => x.season === s && x.day === d);
  if (f) return f;
  if (c.feast && Math.floor(c.feast / DAY) === Math.floor(G.T / DAY)) return { kind: 'feast', name: 'the feast' };
  return null;
}
export const celebrating = () => { const h = hourOf(G.T); return h >= 16 && h < 22 && !!festivalToday(); };
// Where people gather: the shrine, else the biggest fire, else the middle of the village.
export function gatheringPlace() {
  const sh = (byType.shrine || [])[0]; if (sh && sh.built) return { x: sh.x, y: sh.y + 2 };
  const f = (byType.fire || [])[0]; if (f) return { x: f.x, y: f.y + 1 };
  return { x: G.shrinePos.x, y: G.shrinePos.y + 3 };
}
// A song: a few words of the village's language and a story title.
export function song(p) {
  const s = storiesOf(p);
  return '♪ ' + (s.length && rnd() < .6 ? storyTitle(pick(s)) : `${word(1)} ${word(1).toLowerCase()}, ${word(2).toLowerCase()}`) + ' ♪';
}

// ---- art ----
export function makeArt(p) {
  const subjects = [
    ...storiesOf(p).map(s => storyTitle(s).toLowerCase()),
    'deer running', 'the hunt', 'the river', 'the stars', 'a family by the fire', 'ORA at the terminal', 'the glowfruit tree',
  ];
  const sub = pick(subjects);
  const a = { t: G.T, by: p.name, text: `a painting of ${sub}` };
  const c = C(); c.art.push(a); if (c.art.length > 40) c.art.shift();
  if (c.art.length === 1) chron(`${p.name} paints ${sub} on a rock: the first painting in the village.`, 'f1');
  return a;
}

// ---- once a day ----
export function dailyCulture() {
  const c = C();
  newLandmarks(); nameSomething();
  // Stories nobody alive knows are lost; written ones stay; once the village writes, stories are written.
  const writes = villageKnows('writing') || villageKnows('alphabet');
  const known = new Set(); for (const p of G.people) for (const id of p.stories || []) known.add(id);
  for (const s of c.stories) {
    if (writes && !s.written && !s.lost) s.written = G.T;
    if (!s.lost && !s.written && !known.has(s.id) && G.people.length) { s.lost = G.T; }
  }
  // Festivals: count them when they come.
  const f = festivalToday();
  if (f && f.id && f.last !== Math.floor(G.T / DAY)) {
    f.last = Math.floor(G.T / DAY); f.held++;
    if (f.held === 1 || f.held % 10 === 0) chron(`The village gathers for ${f.name}${f.held > 1 ? ` for the ${f.held}th time` : ' for the first time'}.`, 'b1');
  }
  if (!c.stories.length && G.people.length) addStory('founding', { who: 'the first five', place: placeNear(G.shrinePos.x, G.shrinePos.y, 40) || 'the place where the ship fell' });
}
// The leaders called a feast: it is held tomorrow evening.
export function callFeast() { C().feast = (Math.floor(G.T / DAY) + 1) * DAY + 17 * 60; }
