// Roads from foot traffic (ROADMAP Phase 5, step 39). Every step wears the ground a little; ground walked
// every day becomes a trail, and once the village knows how to build roads, the busiest trails are paved.
// Trails and roads are faster to walk and the pathfinder prefers them, so busy ways get busier.
// G.roads = { w: { tileIndex: wear } } (sparse). The wear fades each day, so trails no one walks grow over.
import { W, H } from '../core/util.js';
import { G, chron } from '../state.js';
import { ter, T_GRASS, T_SAND } from '../world/terrain.js';

export const TRAIL = 1, ROAD = 2;
export const roadLvl = new Uint8Array(W * H);
export const roadInfo = { ver: 0, trails: 0, roads: 0 };
const TRAIL_AT = 30, ROAD_AT = 90, FADE = .93;
// How much faster, and how much cheaper for the pathfinder.
export const ROAD_SPEED = [1, 1.15, 1.45], ROAD_COST = [1, .82, .6];

export function initRoads() { G.roads = { w: {} }; roadLvl.fill(0); roadInfo.ver++; roadInfo.trails = roadInfo.roads = 0; }
export function restoreRoads() { if (!G.roads) G.roads = { w: {} }; relevel(); }

// One person stepped onto tile i (world/path.js).
export function wear(i) {
  const t = ter[i]; if (t !== T_GRASS && t !== T_SAND) return;
  const w = G.roads.w; w[i] = Math.min(400, (w[i] || 0) + 1);
}
function relevel() {
  const paving = G.tech && G.people.some(p => p.know.includes('roads'));
  let tr = 0, rd = 0, changed = false;
  const next = new Uint8Array(W * H);
  for (const [k, v] of Object.entries(G.roads.w)) {
    const l = v >= ROAD_AT && paving ? ROAD : v >= TRAIL_AT ? TRAIL : 0;
    // A paved road stays a road while it is used at all.
    next[+k] = roadLvl[+k] === ROAD && v >= TRAIL_AT / 2 ? ROAD : l;
  }
  for (let i = 0; i < next.length; i++) { if (next[i] !== roadLvl[i]) changed = true; if (next[i] === TRAIL) tr++; else if (next[i] === ROAD) rd++; }
  roadLvl.set(next);
  if (changed) roadInfo.ver++;
  roadInfo.trails = tr; roadInfo.roads = rd;
}
export function dailyRoads() {
  const w = G.roads.w;
  for (const k in w) { w[k] *= FADE; if (w[k] < .5) delete w[k]; }
  relevel();
  if (roadInfo.trails >= 8 && !G.firsts.trail) { G.firsts.trail = 1; chron('Feet have worn trails through the grass between the huts, the stores and the fields.', ''); }
  if (roadInfo.roads && !G.firsts.road) { G.firsts.road = 1; chron('The busiest trail is paved with stones: the first road.', 'f1'); }
}
