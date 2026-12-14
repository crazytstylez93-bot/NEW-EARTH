// Shared constants and small helpers. No DOM access here: the simulation must run in Node too.

// The landing zone: 160 × 160 tiles (Phase 14: four times Eden's old 80 × 80). K scales the old map's lengths.
export const W = 160, H = 160, TS = 32, CAP = 12, K = W / 80;

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Simulation randomness. Math.random by default; tests call seedRandom(n) for repeatable runs.
// Rendering code uses Math.random directly so that drawing never disturbs the simulation.
let _rnd = Math.random;
export const rnd = () => _rnd();
export function seedRandom(seed) { _rnd = seed == null ? Math.random : mulberry32(seed); }

export const rr = (a, b) => a + rnd() * (b - a);
export const ri = (a, b) => Math.floor(rr(a, b + 1));
export const pick = a => a[Math.floor(rnd() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
