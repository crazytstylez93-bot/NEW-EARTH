// The map of the world beyond the sea (ROADMAP Phase 5, step 36): only what the village knows is drawn.
// Lands drawn on maps (charted) are clear; lands only remembered by the living are faded; the rest is fog.
// Used by the World tab (small) and the full-screen map (M or the 🗺 button).
import { G } from '../state.js';
import { BIOMES, RESOURCES, CAMPS } from '../data/world.js';
import { YEAR } from '../core/time.js';
import { regionK, unkey, key } from '../world/macro.js';
import { liveSettlements, liveCamps } from '../sim/explore.js';

const RES_ICON = { copper_ore: '⬢', tin: '◆', iron_ore: '■', gold: '★', obsidian: '▲', amber: '●' };
export const RES_COLOR = { copper_ore: '#e07a3a', tin: '#c9d3dc', iron_ore: '#7b4b3a', gold: '#ffd23f', obsidian: '#222', amber: '#ffb347' };

// The square of regions to show: what is known, with a margin of fog.
export function mapView() {
  let r = 4;
  for (const k of Object.keys(G.world.known)) { const [x, y] = unkey(k); r = Math.max(r, Math.abs(x) + 2, Math.abs(y) + 2); }
  return Math.min(r, 40);
}

export function drawWorldMap(cv, opts = {}) {
  const c = cv.getContext('2d'), Wd = G.world, r = mapView(), n = 2 * r + 1;
  const size = Math.min(cv.width, cv.height), cs = size / n, ox = (cv.width - size) / 2, oy = (cv.height - size) / 2;
  const px = x => ox + (x + r + .5) * cs, py = y => oy + (y + r + .5) * cs;
  c.fillStyle = '#0d1b2a'; c.fillRect(0, 0, cv.width, cv.height);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const k = key(x, y), e = Wd.known[k];
    const X = ox + (x + r) * cs, Y = oy + (y + r) * cs;
    if (!e) { c.fillStyle = (x + y) & 1 ? '#16263a' : '#14233a'; c.fillRect(X, Y, cs + .5, cs + .5); continue; }
    const reg = regionK(k), b = x === 0 && y === 0 ? { color: '#6cc46a' } : BIOMES[reg.biome];
    c.globalAlpha = Wd.charted[k] || e.home ? 1 : .62;
    c.fillStyle = b.color; c.fillRect(X, Y, cs + .5, cs + .5);
    c.globalAlpha = 1;
  }
  // Ways worn by voyages: trails, then sea roads.
  c.lineCap = 'round';
  for (const [rk, rt] of Object.entries(Wd.routes)) {
    if (!rt.level) continue;
    const [a, b] = rk.split('>').map(unkey);
    c.strokeStyle = rt.level >= 2 ? 'rgba(255,236,170,.9)' : 'rgba(255,255,255,.45)'; c.lineWidth = Math.max(1, cs * (rt.level >= 2 ? .18 : .1));
    c.setLineDash(rt.level >= 2 ? [] : [cs * .25, cs * .2]);
    c.beginPath(); c.moveTo(px(a[0]), py(a[1])); c.lineTo(px(b[0]), py(b[1])); c.stroke();
  }
  c.setLineDash([]);
  // What was found.
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [k, l] of Object.entries(Wd.found)) {
    if (!Wd.known[k]) continue;
    const [x, y] = unkey(k);
    l.forEach((res, i) => { c.fillStyle = RES_COLOR[res]; c.font = `${Math.max(8, cs * .55)}px sans-serif`; c.fillText(RES_ICON[res] || '•', px(x) + (i - (l.length - 1) / 2) * cs * .45, py(y)); });
  }
  // Eden, colonies, boats at sea.
  const label = (t, x, y) => { if (!opts.labels) return; c.font = `${Math.max(10, cs * .5)}px sans-serif`; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(t, x, y); c.fillStyle = '#fff'; c.fillText(t, x, y); };
  c.fillStyle = '#fff'; c.beginPath(); c.arc(px(0), py(0), Math.max(3, cs * .32), 0, 7); c.fill();
  c.fillStyle = '#e94f8a'; c.beginPath(); c.arc(px(0), py(0), Math.max(2, cs * .2), 0, 7); c.fill();
  label('Eden', px(0), py(0) - cs * .75);
  for (const s of liveSettlements()) {
    const [x, y] = unkey(s.k), R = Math.max(3, cs * (.22 + Math.min(.2, s.people.length / 200)));
    c.fillStyle = s.rel < -30 ? '#e74c3c' : s.free ? '#f5b041' : '#fff'; c.beginPath(); c.arc(px(x), py(y), R, 0, 7); c.fill();
    c.strokeStyle = '#000'; c.lineWidth = 1; c.stroke();
    label(`${s.name} (${s.people.length})`, px(x), py(y) - cs * .75);
  }
  // Work camps (Phase 12): a dotted line home and the camp's sign; faded when no crew has been there for years.
  for (const cm of liveCamps()) {
    const [x, y] = unkey(cm.k), old = G.T - cm.last > 3 * YEAR;
    c.globalAlpha = old ? .4 : 1; c.strokeStyle = '#f5d76e'; c.lineWidth = 1.5; c.setLineDash([2, 3]);
    c.beginPath(); c.moveTo(px(0), py(0)); c.lineTo(px(x), py(y)); c.stroke(); c.setLineDash([]);
    const same = liveCamps().filter(o => o.k === cm.k), i = same.indexOf(cm);
    c.font = `${Math.max(10, cs * .62)}px sans-serif`; c.fillText(CAMPS[cm.good].icon, px(x) + (i - (same.length - 1) / 2) * cs * .6, py(y) + cs * .05);
    c.globalAlpha = 1;
  }
  for (const pt of Wd.parties) {
    if (!pt.pos) continue;
    const [x, y] = unkey(pt.pos);
    c.font = `${Math.max(10, cs * .7)}px sans-serif`; c.fillText('⛵', px(x), py(y));
  }
  // Names of lands.
  if (opts.labels) for (const [k, nm] of Object.entries(Wd.names)) {
    if (!Wd.known[k] || liveSettlements().some(s => s.k === k)) continue;
    const [x, y] = unkey(k); c.globalAlpha = .85; label(nm, px(x), py(y) + cs * .8); c.globalAlpha = 1;
  }
  return { r, cs };
}
export const RES_LEGEND = () => Object.entries(RESOURCES).map(([k, d]) => `<span style="color:${RES_COLOR[k]}">${RES_ICON[k]}</span> ${d.label}`).join(' · ');
