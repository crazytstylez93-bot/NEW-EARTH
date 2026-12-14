// What knowledge changes in the world (ROADMAP Phase 2, step 15). The effects are data (KNOWLEDGE[k].fx);
// this module adds them up.
// - personFx(p, kind, key): effects that belong to the person who knows (faster or better work, teaching).
// - villageFx(kind): effects that help everyone as long as someone alive knows (warm clothes, granaries,
//   forestry, medicine…). Recomputed at most once a game hour.
import { G } from '../state.js';
import { KNOWLEDGE, knowGen } from '../data/knowledge.js';

let cacheKey = '', cacheWorld = null, vSet = new Set(), vFx = {};

function rebuild() {
  vSet = new Set(); vFx = {};
  for (const p of G.people) if (p.alive !== false) for (const k of p.know) vSet.add(k);
  for (const k of vSet) {
    const fx = KNOWLEDGE[k] && KNOWLEDGE[k].fx; if (!fx) continue;
    for (const [kind, v] of Object.entries(fx)) if (typeof v === 'number') vFx[kind] = (vFx[kind] || 0) + v;
  }
}
function fresh() {
  const key = `${Math.floor(G.T / 60)}|${G.people.length}|${knowGen}`;
  if (key !== cacheKey || cacheWorld !== G) { cacheKey = key; cacheWorld = G; rebuild(); }
}
// Call after changing what people know when the effect must show at once (tests, migrations).
export function refreshTech() { cacheKey = ''; }

export function villageKnows(k) { fresh(); return vSet.has(k); }
export function villageKnowledge() { fresh(); return vSet; }
export function villageFx(kind) { fresh(); return vFx[kind] || 0; }

// A share taken off something bad (spoilage, cold, illness): never more than 70%.
export const cut = kind => Math.max(.3, 1 - villageFx(kind));

// What someone's knowledge adds up to, cached per person until they learn something (their list only grows,
// or is replaced whole).
const pfx = new WeakMap();
export function personFx(p, kind, key) {
  let c = pfx.get(p);
  if (!c || c.know !== p.know || c.n !== p.know.length) pfx.set(p, c = { know: p.know, n: p.know.length, v: new Map() });
  const ck = key === undefined ? kind : kind + '|' + key;
  let s = c.v.get(ck);
  if (s !== undefined) return s;
  s = 0;
  for (const k of p.know) {
    const fx = KNOWLEDGE[k] && KNOWLEDGE[k].fx; if (!fx || fx[kind] === undefined) continue;
    s += typeof fx[kind] === 'number' ? fx[kind] : (fx[kind][key] || 0);
  }
  c.v.set(ck, s);
  return s;
}

// What the effects of a piece of knowledge are, in words, for the Knowledge tab.
const FX_TEXT = {
  speed: (o) => Object.entries(o).map(([k, v]) => `${k} work ${Math.round(v * 100)}% faster`),
  yield: (o) => Object.entries(o).map(([k, v]) => `${{ farm: 'harvests', fish: 'catches', hunt: 'meat from hunting' }[k] || k} +${Math.round(v * 100)}%`),
  teach: v => [`teaches ${Math.round(v * 100)}% better`],
  warm: v => [`${Math.round(v * 100)}% less harm from cold`],
  spoil: v => [`${Math.round(v * 100)}% less food spoils`],
  illness: v => [`${Math.round(v * 100)}% less illness`],
  soil: () => ['fields recover twice as fast'],
  forest: () => ['forests regrow and spread faster'],
  herds: v => [`${Math.round(v * 100)}% more animals`],
  preach: v => [`priests ${Math.round(v * 100)}% more moving`],
  life: v => [`+${v} years of life`],
  hutWood: v => [`huts need ${v} less wood`],
  irrigation: () => ['fields grow in droughts'],
  written: () => ['what is known is written down and not lost'],
};
export function fxText(k) {
  const d = KNOWLEDGE[k]; const out = [];
  for (const [kind, v] of Object.entries(d.fx || {})) if (FX_TEXT[kind]) out.push(...FX_TEXT[kind](v));
  return out;
}
