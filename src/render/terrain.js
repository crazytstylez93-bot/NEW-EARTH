// Paints the land in pieces (Phase 14): the landing zone is 160 × 160 tiles, far too big for one picture at full
// detail (5,120 px square, more than phones and tablets allow), so the ground is painted 16 × 16 tiles at a time
// when that part comes into view, and kept while there is room. A small picture of the whole land (8 px a tile)
// serves when zoomed far out, and for the maps in the History and Trust tabs. Colours from the owner's painting:
// sea-blue-green water, teal ground, pink and red earth on the shores.
import { W, H, TS, hash2 } from '../core/util.js';
import { ter, seaDist, tAt, isWat, T_GRASS, T_WATER, T_SAND, T_FORD, T_SEA } from '../world/terrain.js';

export const CHK = 16, CPX = CHK * TS;                      // tiles and pixels a side per piece
const MAX_CHUNKS = 72;                                      // pieces kept (about 1 MB each)
export const terrain = { mini: null, seasons: [], ver: 0 };
const chunks = new Map();                                    // 'cx,cy' → canvas, oldest first

// The palette (alien, Phase 14).
// Smooth noise (value noise over cells of 6 tiles): colours drift across the land instead of changing tile by tile.
const sn = (x, y, k = 0) => {
  const gx = x / 6, gy = y / 6, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix + k * 97, iy), b = hash2(ix + 1 + k * 97, iy), c = hash2(ix + k * 97, iy + 1), d = hash2(ix + 1 + k * 97, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const PAL = {
  sea: d => `hsl(${176 + d * 2},${66 - d * 2}%,${54 - d * 3}%)`,
  ground: h => `hsl(${152 + h * 14},${40 + h * 8}%,${44 + h * 5}%)`,
  sand: (a, b) => `hsl(${344 + a * 10},${46 + b * 8}%,${70 + b * 6}%)`,
  water: (a, b) => `hsl(${170 + a * 8},${62 + b * 6}%,${48 + b * 6}%)`,
  ford: '#9ff2dc',
  patch: i => hash2(i, 3) > .55 ? 'rgba(236,70,150,.07)' : hash2(i, 4) > .5 ? 'rgba(40,10,80,.08)' : 'rgba(120,255,220,.06)',
  tuft: 'rgba(8,70,64,.6)', frond: 'rgba(200,40,120,.55)',
  flowers: ['#7dfbe8', '#ff5fb0', '#d7ff5a', '#b59bff'], flowerEye: '#fff3a8',
};
const PATCHES = Math.round(500 * W * H / 6400);
const patch = i => ({ x: hash2(i, 7) * W * TS, y: hash2(i, 9) * H * TS, rx: 30 + hash2(i, 5) * 50, ry: 20 + hash2(i, 6) * 30 });

export function renderTerrain() {
  chunks.clear(); terrain.ver++;
  // The whole land, small.
  const m = document.createElement('canvas'); m.width = W * 8; m.height = H * 8; const k = m.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ter[y * W + x], h = hash2(x, y);
    k.fillStyle = t === T_SEA ? PAL.sea(Math.min(seaDist[y * W + x], 9)) : t === T_SAND ? PAL.sand(sn(x, y, 1), sn(x, y, 2)) : t === T_FORD ? PAL.ford : t === T_WATER ? PAL.water(sn(x, y, 3), sn(x, y, 4)) : PAL.ground(sn(x, y));
    k.fillRect(x * 8, y * 8, 8, 8);
  }
  terrain.mini = m;
  // Seasonal colour overlays (8 px a tile, stretched and smoothed): teal spring, a pink summer haze, crimson autumn,
  // blue frost in winter.
  terrain.seasons = [];
  for (let s = 0; s < 4; s++) {
    const o = document.createElement('canvas'); o.width = W * 8; o.height = H * 8; const c = o.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = ter[y * W + x], n = .75 + .25 * hash2(x + s * 9, y); let col = null;
      if (t === T_GRASS) col = [`rgba(120,255,220,${.10 * n})`, `rgba(255,120,210,${.06 * n})`, `rgba(170,30,110,${.26 * n})`, `rgba(220,240,255,${.72 * n})`][s];
      else if (t === T_SAND) col = [null, null, 'rgba(150,40,90,.12)', `rgba(225,240,255,${.5 * n})`][s];
      else if ((t === T_WATER || t === T_FORD) && s === 3) col = `rgba(215,245,255,${.5 * n})`;
      if (col) { c.fillStyle = col; c.fillRect(x * 8, y * 8, 8, 8); }
    }
    terrain.seasons.push(o);
  }
}

// One piece of ground at full detail. Every layer is painted over the piece and a margin round it, in the same
// order as for the whole land, so the pieces meet without seams.
function paintChunk(cx, cy) {
  const cv = document.createElement('canvas'); cv.width = CPX; cv.height = CPX;
  const c = cv.getContext('2d'); c.translate(-cx * CPX, -cy * CPX);
  const x0 = Math.max(0, cx * CHK - 3), y0 = Math.max(0, cy * CHK - 3), x1 = Math.min(W - 1, (cx + 1) * CHK + 2), y1 = Math.min(H - 1, (cy + 1) * CHK + 2);
  const rrect = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
  const each = f => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(x, y, ter[y * W + x]); };
  each((x, y, t) => { c.fillStyle = t === T_SEA ? PAL.sea(Math.min(seaDist[y * W + x], 9)) : PAL.ground(sn(x, y)); c.fillRect(x * TS, y * TS, TS + 1, TS + 1); });
  const L = cx * CPX - 90, R = (cx + 1) * CPX + 90, T = cy * CPX - 90, B = (cy + 1) * CPX + 90;
  for (let i = 0; i < PATCHES; i++) {
    const e = patch(i); if (e.x < L || e.x > R || e.y < T || e.y > B) continue;
    if (tAt(Math.floor(e.x / TS), Math.floor(e.y / TS)) !== T_GRASS) continue;
    c.fillStyle = PAL.patch(i); c.beginPath(); c.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, 7); c.fill();
  }
  each((x, y, t) => { if (t === T_SAND) { c.fillStyle = PAL.sand(sn(x, y, 1), sn(x, y, 2)); rrect(x * TS - 2, y * TS - 2, TS + 4, TS + 4, 12); c.fill(); } });
  each((x, y, t) => { if (t === T_WATER || t === T_FORD) { c.fillStyle = t === T_FORD ? PAL.ford : PAL.water(sn(x, y, 3), sn(x, y, 4)); rrect(x * TS - 1, y * TS - 1, TS + 2, TS + 2, t === T_FORD ? 4 : 13); c.fill(); } });
  each((x, y, t) => { if (t === T_FORD) { c.fillStyle = 'rgba(70,90,110,.85)'; for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x * TS + 6 + hash2(x + k, y) * 20, y * TS + 6 + hash2(x, y + k) * 20, 4, 3, 0, 0, 7); c.fill(); } } });
  c.strokeStyle = 'rgba(225,255,250,.45)'; c.lineWidth = 2;
  each((x, y, t) => {
    if (t !== T_WATER && t !== T_SEA) return;
    const e = (dx, dy) => !isWat(tAt(x + dx, y + dy));
    c.beginPath();
    if (e(0, -1)) { c.moveTo(x * TS + 4, y * TS + 3); c.lineTo(x * TS + TS - 4, y * TS + 3); }
    if (e(0, 1)) { c.moveTo(x * TS + 4, y * TS + TS - 3); c.lineTo(x * TS + TS - 4, y * TS + TS - 3); }
    if (e(-1, 0)) { c.moveTo(x * TS + 3, y * TS + 4); c.lineTo(x * TS + 3, y * TS + TS - 4); }
    if (e(1, 0)) { c.moveTo(x * TS + TS - 3, y * TS + 4); c.lineTo(x * TS + TS - 3, y * TS + TS - 4); }
    c.stroke();
  });
  each((x, y, t) => {
    if (t !== T_GRASS) return;
    const h = hash2(x * 3, y * 5);
    if (h < .5) {
      const px = x * TS + hash2(x, y + 1) * TS, py = y * TS + hash2(x + 1, y) * TS;
      c.strokeStyle = h < .12 ? PAL.frond : PAL.tuft; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(px - 3, py); c.quadraticCurveTo(px - 6, py - 3, px - 5, py - 6); c.moveTo(px, py); c.lineTo(px, py - 8); c.moveTo(px + 3, py); c.quadraticCurveTo(px + 6, py - 3, px + 5, py - 6); c.stroke();
    }
    if (h > .93) {
      const px = x * TS + hash2(x, y + 2) * TS, py = y * TS + hash2(x + 2, y) * TS;
      c.fillStyle = PAL.flowers[Math.floor(hash2(x, y + 9) * PAL.flowers.length)];
      for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(px + Math.cos(k * 1.256) * 3, py + Math.sin(k * 1.256) * 3, 2, 0, 7); c.fill(); }
      c.fillStyle = PAL.flowerEye; c.beginPath(); c.arc(px, py, 1.6, 0, 7); c.fill();
    }
  });
  return cv;
}
export function chunk(cx, cy) {
  const key = cx + ',' + cy; let cv = chunks.get(key);
  if (cv) { chunks.delete(key); chunks.set(key, cv); return cv; }   // most recently used last
  cv = paintChunk(cx, cy); chunks.set(key, cv);
  while (chunks.size > MAX_CHUNKS) chunks.delete(chunks.keys().next().value);
  return cv;
}
export const chunkCount = () => chunks.size;

// Draw the ground seen in the world rectangle [x0, x1] × [y0, y1] (pixels). Far out, the small picture will do.
// At most a few new pieces are painted a frame; the rest wait for the next frame, with the small picture under them.
export function drawGroundPieces(c, x0, y0, x1, y1, z) {
  if (z < .45) { c.drawImage(terrain.mini, 0, 0, W * TS, H * TS); return; }
  const a = Math.max(0, Math.floor(x0 / CPX)), b = Math.min(Math.ceil(W / CHK) - 1, Math.floor(x1 / CPX));
  const d = Math.max(0, Math.floor(y0 / CPX)), e = Math.min(Math.ceil(H / CHK) - 1, Math.floor(y1 / CPX));
  let fresh = 0;
  for (let cy = d; cy <= e; cy++) for (let cx = a; cx <= b; cx++) {
    const key = cx + ',' + cy;
    if (!chunks.has(key) && fresh >= 6) { c.drawImage(terrain.mini, cx * CHK * 8, cy * CHK * 8, CHK * 8, CHK * 8, cx * CPX, cy * CPX, CPX, CPX); continue; }
    if (!chunks.has(key)) fresh++;
    c.drawImage(chunk(cx, cy), cx * CPX, cy * CPX);
  }
}
