// Paints the island once into an offscreen canvas, plus one colour overlay per season.
import { W, H, TS, hash2 } from '../core/util.js';
import { ter, seaDist, tAt, isWat, T_GRASS, T_WATER, T_SAND, T_FORD, T_SEA } from '../world/terrain.js';

export const terrain = { canvas: null, seasons: [] };

export function renderTerrain() {
  const cv = document.createElement('canvas'); cv.width = W * TS; cv.height = H * TS;
  const c = cv.getContext('2d');
  const rrect = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
  c.fillStyle = '#1d5f9a'; c.fillRect(0, 0, W * TS, H * TS);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (ter[y * W + x] === T_SEA) { const d = Math.min(seaDist[y * W + x], 9); c.fillStyle = `hsl(${196 + d * 2},${70 - d * 1.5}%,${60 - d * 3.2}%)`; c.fillRect(x * TS, y * TS, TS + 1, TS + 1); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (ter[y * W + x] === T_SEA) continue;
    const h = hash2(x, y); c.fillStyle = `hsl(${98 + h * 10},${52 + h * 8}%,${55 + h * 7}%)`; c.fillRect(x * TS, y * TS, TS + 1, TS + 1);
  }
  for (let i = 0; i < 500; i++) {
    const x = hash2(i, 7) * W * TS, y = hash2(i, 9) * H * TS;
    if (tAt(Math.floor(x / TS), Math.floor(y / TS)) !== T_GRASS) continue;
    c.fillStyle = `rgba(${hash2(i, 3) > .5 ? '255,255,170' : '40,120,60'},.07)`;
    c.beginPath(); c.ellipse(x, y, 30 + hash2(i, 5) * 50, 20 + hash2(i, 6) * 30, 0, 0, 7); c.fill();
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (ter[y * W + x] === T_SAND) { c.fillStyle = `hsl(${44 + hash2(x, y) * 5},62%,${76 + hash2(y, x) * 5}%)`; rrect(x * TS - 2, y * TS - 2, TS + 4, TS + 4, 12); c.fill(); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ter[y * W + x];
    if (t === T_WATER || t === T_FORD) { c.fillStyle = t === T_FORD ? '#8fdcee' : `hsl(${197 + hash2(x, y) * 6},68%,${52 + hash2(y, x) * 5}%)`; rrect(x * TS - 1, y * TS - 1, TS + 2, TS + 2, t === T_FORD ? 4 : 13); c.fill(); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (ter[y * W + x] === T_FORD) { c.fillStyle = 'rgba(120,130,125,.9)'; for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x * TS + 6 + hash2(x + k, y) * 20, y * TS + 6 + hash2(x, y + k) * 20, 4, 3, 0, 0, 7); c.fill(); } }
  }
  c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ter[y * W + x]; if (t !== T_WATER && t !== T_SEA) continue;
    const e = (dx, dy) => !isWat(tAt(x + dx, y + dy));
    c.beginPath();
    if (e(0, -1)) { c.moveTo(x * TS + 4, y * TS + 3); c.lineTo(x * TS + TS - 4, y * TS + 3); }
    if (e(0, 1)) { c.moveTo(x * TS + 4, y * TS + TS - 3); c.lineTo(x * TS + TS - 4, y * TS + TS - 3); }
    if (e(-1, 0)) { c.moveTo(x * TS + 3, y * TS + 4); c.lineTo(x * TS + 3, y * TS + TS - 4); }
    if (e(1, 0)) { c.moveTo(x * TS + TS - 3, y * TS + 4); c.lineTo(x * TS + TS - 3, y * TS + TS - 4); }
    c.stroke();
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (ter[y * W + x] !== T_GRASS) continue;
    const h = hash2(x * 3, y * 5);
    if (h < .5) {
      c.strokeStyle = 'rgba(40,120,50,.55)'; c.lineWidth = 1.6;
      const px = x * TS + hash2(x, y + 1) * TS, py = y * TS + hash2(x + 1, y) * TS;
      c.beginPath(); c.moveTo(px - 3, py); c.lineTo(px - 4, py - 5); c.moveTo(px, py); c.lineTo(px, py - 7); c.moveTo(px + 3, py); c.lineTo(px + 4, py - 5); c.stroke();
    }
    if (h > .93) {
      const px = x * TS + hash2(x, y + 2) * TS, py = y * TS + hash2(x + 2, y) * TS;
      c.fillStyle = ['#fff', '#ffe36b', '#ff9ad0', '#9ad0ff'][Math.floor(hash2(x, y + 9) * 4)];
      for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(px + Math.cos(k * 1.256) * 3, py + Math.sin(k * 1.256) * 3, 2, 0, 7); c.fill(); }
      c.fillStyle = '#f6a31b'; c.beginPath(); c.arc(px, py, 1.6, 0, 7); c.fill();
    }
  }
  terrain.canvas = cv;
  // seasonal colour overlays (8px per tile, stretched and smoothed)
  terrain.seasons = [];
  for (let s = 0; s < 4; s++) {
    const o = document.createElement('canvas'); o.width = W * 8; o.height = H * 8; const k = o.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = ter[y * W + x], n = .75 + .25 * hash2(x + s * 9, y); let col = null;
      if (t === T_GRASS) col = [`rgba(120,255,160,${.10 * n})`, `rgba(255,235,120,${.07 * n})`, `rgba(215,125,35,${.30 * n})`, `rgba(246,250,255,${.78 * n})`][s];
      else if (t === T_SAND) col = [null, null, 'rgba(200,150,90,.12)', `rgba(246,250,255,${.55 * n})`][s];
      else if ((t === T_WATER || t === T_FORD) && s === 3) col = `rgba(225,242,255,${.5 * n})`;
      if (col) { k.fillStyle = col; k.fillRect(x * 8, y * 8, 8, 8); }
    }
    terrain.seasons.push(o);
  }
}
