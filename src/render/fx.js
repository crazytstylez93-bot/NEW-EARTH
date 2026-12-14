// Little moments in the world (Phase 9): hearts when two become partners, a burst when a child is born, a ghost
// that drifts up when someone dies, a bulb over a new idea, confetti and dust when a building stands, a shake when
// disaster strikes. Clicking a villager makes them hop and say something. Purely visual: nothing here touches the
// simulation, and it uses Math.random so the seeded world is not disturbed.
import { TS } from '../core/util.js';
import { G, ui, age } from '../state.js';
import { on } from '../sim/life.js';
import { KNOWLEDGE } from '../data/knowledge.js';

const mr = Math.random, R = (a, b) => a + mr() * (b - a);
const P = [];            // particles in world pixels: { x, y, vx, vy, g, t, life, kind, txt, col, size, spin }
const pokes = new Map(); // person id → { t, text }
export const shake = { t: -9, amp: 0 };
let now = 0;             // seconds, from the last frame
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const quiet = () => !G || ui.skip || reduced();

function add(p) { if (P.length < 500) P.push({ vx: 0, vy: 0, g: 0, t: now, life: 1.5, size: 16, spin: 0, ...p }); }
const at = o => ({ x: o.x * TS, y: o.y * TS });
function text(o, txt, opt = {}) { const { x, y } = at(o); add({ kind: 'txt', x, y: y - (opt.dy ?? 54), vy: -(opt.rise ?? 26), txt, life: opt.life ?? 2.2, size: opt.size ?? 13, col: opt.col ?? '#fff' }); }
function burst(o, chars, n, opt = {}) {
  const { x, y } = at(o);
  for (let i = 0; i < n; i++) { const a = R(-Math.PI * .9, -Math.PI * .1), sp = R(40, 110) * (opt.speed ?? 1);
    add({ kind: 'emo', x: x + R(-6, 6), y: y - (opt.dy ?? 30), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: opt.g ?? 90, txt: chars[i % chars.length], life: R(1.1, 1.9), size: R(12, 20) }); }
}
function confetti(o, n, dy = 30) {
  const { x, y } = at(o), cols = ['#ffd24a', '#ff7ab8', '#6ab7ff', '#6fcf7a', '#ff8a3d', '#c58bff'];
  for (let i = 0; i < n; i++) { const a = R(-Math.PI, 0), sp = R(60, 170); add({ kind: 'conf', x, y: y - dy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 260, col: cols[i % cols.length], life: R(1.2, 2), size: R(3, 6), spin: R(-12, 12) }); }
}
function dust(o, n) { const { x, y } = at(o); for (let i = 0; i < n; i++) add({ kind: 'dust', x: x + R(-22, 22), y: y + R(-4, 8), vx: R(-30, 30), vy: R(-22, -6), life: R(.7, 1.3), size: R(5, 11) }); }
function ring(o, col, dy = 20) { const { x, y } = at(o); add({ kind: 'ring', x, y: y - dy, col, life: .9, size: 60 }); }

on('birth', kid => { if (quiet()) return; ring(kid, 'rgba(255,170,215,.9)'); burst(kid, ['💖', '⭐', '✨'], 9); text(kid, `👶 Welcome, ${kid.name}!`, { col: '#ffe1f0', size: 14 }); });
on('woken', p => { if (quiet()) return; ring(p, 'rgba(150,230,255,.9)'); burst(p, ['❄️', '✨', '⭐'], 9); text(p, `🧊 ${p.name} wakes from cryosleep`, { col: '#dff6ff', size: 14 }); });
on('stalker', (p, killed) => { if (quiet()) return; ring(p, killed ? 'rgba(255,220,120,.9)' : 'rgba(255,60,90,.9)'); burst(p, killed ? ['🗡️', '✨'] : ['💢', '🩸'], 7); text(p, killed ? `🗡️ ${p.name} killed a night stalker!` : `⚠️ A night stalker attacked ${p.name}`, { col: killed ? '#ffe9b0' : '#ffc2cf', size: 14 }); });
on('tasted', (p, k, how) => { if (quiet()) return; burst(p, how === 'poison' ? ['🤢', '💚'] : how === 'medicine' ? ['💊', '✨'] : ['😋', '✨'], 6); text(p, how === 'poison' ? `🤢 ${p.name}: poison!` : how === 'medicine' ? `💊 ${p.name}: a medicine!` : `😋 ${p.name}: good to eat!`, { size: 13 }); });
on('death', (p, cause) => { if (quiet()) return; const { x, y } = at(p); add({ kind: 'ghost', x, y: y - 30, vy: -14, life: 3.6, size: 22 }); text(p, `Farewell, ${p.name}`, { col: '#dfe6ff', dy: 66, rise: 10, life: 3, size: 12 }); });
on('partners', (p, q) => { if (quiet()) return; const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; burst(m, ['❤️', '💕', '💗'], 10, { g: -10, speed: .6, dy: 40 }); text(m, `${p.name} 💞 ${q.name}`, { col: '#ffd0e4', dy: 70 }); });
on('discovery', (p, k, first) => { if (quiet()) return; const { x, y } = at(p);
  add({ kind: 'bulb', x, y: y - 62, life: first ? 2.4 : 1.4, size: first ? 26 : 18 });
  if (first) { confetti(p, 26, 60); text(p, `Eureka! ${KNOWLEDGE[k] ? KNOWLEDGE[k].name : ''}`, { col: '#ffe9a8', dy: 92, size: 14 }); } });
on('built', (o) => { if (quiet()) return; const c = { x: o.x + .5, y: o.y + .8 }; dust(c, 14); confetti(c, 18, 40); text(c, ['Ta-da!', 'Built!', 'Look at that!', 'Sturdy!'][Math.floor(mr() * 4)], { col: '#fff4c8', dy: 70 }); });
on('disaster', () => { if (quiet()) return; shake.t = now; shake.amp = 7; });

// A click from above. What they say depends on how they are.
const QUIPS = {
  asleep: ['Zzz… five more minutes…', 'Mmm… berries…', 'Zzz… *snore*'],
  child: ['Hehe! Again!', 'Who said that?', 'Mama! The sky poked me!', 'Tag, you\'re it!'],
  thirsty: ['Water… please…', 'Is that a river? Is it?'],
  hungry: ['Was that a snack?', 'My tummy is louder than you.'],
  ill: ['Not now… I feel awful.', '*cough* …hello?'],
  any: ['Huh? Who\'s there?', 'Did the sky just poke me?', 'I felt that!', 'Hey! I\'m working here.', 'Is that… you, ORA?', 'Oh! A sign?', 'Hello up there!', 'Stop it, that tickles!', 'Was that the wind?', 'I knew someone was watching.'],
  again: ['Yes, yes, I see you.', 'Okay, that\'s enough poking.', 'Do you need something?', 'I\'m starting to think this is a test.'],
};
export function poke(p) {
  const prev = pokes.get(p.id), n = prev && now - prev.t < 4 ? (prev.n || 1) + 1 : 1;
  const kind = n > 2 ? 'again' : p.asleep ? 'asleep' : age(p) < 12 ? 'child' : p.ill ? 'ill' : p.needs.thirst < 25 ? 'thirsty' : p.needs.food < 25 ? 'hungry' : 'any';
  const list = QUIPS[kind];
  pokes.set(p.id, { t: now, n, text: list[Math.floor(mr() * list.length)] });
  if (!reduced()) burst(p, ['✨'], 4, { speed: .5, dy: 40 });
}
// How high a poked person is hopping, in world pixels.
export function hop(p) { const k = pokes.get(p.id); if (!k || reduced()) return 0; const f = (now - k.t) / .45; return f < 0 || f > 1 ? 0 : Math.sin(f * Math.PI) * 14; }
export function pokeLine(p) { const k = pokes.get(p.id); return k && now - k.t < 2.6 ? k.text : null; }

// Speech bubbles pop in: scale for a bubble that appeared a moment ago.
const born = new WeakMap();
export function popScale(b) { if (!born.has(b)) born.set(b, now); const f = Math.min(1, (now - born.get(b)) / .28); return reduced() ? 1 : f >= 1 ? 1 : 1 + Math.sin(f * Math.PI) * .25 - (1 - f) * .9; }

// Small signs over people who are in a bad way (only those on screen; drawn by render/scene.js).
export function mood(p) { if (p.asleep) return null; if (p.ill) return '🤒'; if (p.needs.thirst < 18) return '💧'; if (p.needs.food < 15) return '🍖'; if (p.needs.energy < 10) return '🥱'; if (p.needs.social < 12) return '💭'; return null; }

export function tickFx(t) { now = t; for (let i = P.length - 1; i >= 0; i--) if (t - P[i].t > P[i].life) P.splice(i, 1); }
export function shakeOffset() { const f = now - shake.t; if (f > .8 || reduced()) return [0, 0]; const a = shake.amp * (1 - f / .8); return [Math.sin(now * 61) * a, Math.cos(now * 47) * a]; }

export function drawFx(c) {
  for (const p of P) {
    const f = (now - p.t) / p.life, dt = now - p.t, x = p.x + p.vx * dt, y = p.y + p.vy * dt + p.g * dt * dt / 2;
    const fade = f > .7 ? 1 - (f - .7) / .3 : 1;
    c.globalAlpha = Math.max(0, fade);
    if (p.kind === 'txt') { c.font = `700 ${p.size}px Fredoka, system-ui, sans-serif`; c.textAlign = 'center'; const s = Math.min(1, dt / .18); c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 3; c.strokeStyle = 'rgba(20,30,25,.7)'; c.strokeText(p.txt, 0, 0); c.fillStyle = p.col; c.fillText(p.txt, 0, 0); c.restore(); c.textAlign = 'left'; }
    else if (p.kind === 'emo') { c.font = `${p.size}px system-ui, sans-serif`; c.textAlign = 'center'; c.fillText(p.txt, x, y); c.textAlign = 'left'; }
    else if (p.kind === 'conf') { c.save(); c.translate(x, y); c.rotate(p.spin * dt); c.fillStyle = p.col; c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore(); }
    else if (p.kind === 'dust') { c.fillStyle = 'rgba(214,196,160,.75)'; c.beginPath(); c.arc(x, y, p.size * (1 + f * .8), 0, 7); c.fill(); }
    else if (p.kind === 'ring') { c.strokeStyle = p.col; c.lineWidth = 3 * (1 - f); c.beginPath(); c.ellipse(x, y, p.size * f + 6, (p.size * f + 6) * .5, 0, 0, 7); c.stroke(); }
    else if (p.kind === 'ghost') { const w = Math.sin(dt * 3) * 8; c.save(); c.translate(x + w, y); c.fillStyle = 'rgba(240,244,255,.9)'; c.beginPath(); c.arc(0, -10, 11, Math.PI, 0); c.lineTo(11, 8);
      for (let i = 0; i < 4; i++) c.lineTo(11 - (i + .5) * 5.5, 8 + (i % 2 ? 0 : 5) + Math.sin(dt * 8 + i) * 1.5); c.lineTo(-11, 8); c.closePath(); c.fill();
      c.fillStyle = '#2b2f45'; c.beginPath(); c.arc(-4, -11, 2, 0, 7); c.arc(4, -11, 2, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, -4, 2.2, 3, 0, 0, 7); c.fill(); c.restore(); }
    else if (p.kind === 'beam') { const g = c.createLinearGradient(x, y - 260, x, y); g.addColorStop(0, 'rgba(255,240,180,0)'); g.addColorStop(1, `rgba(255,240,180,${.55})`); c.fillStyle = g; const w = p.size * (1 - f * .5); c.fillRect(x - w / 2, y - 260, w, 260); c.fillStyle = 'rgba(255,240,180,.5)'; c.beginPath(); c.ellipse(x, y, w, w * .35, 0, 0, 7); c.fill(); }
    else if (p.kind === 'bulb') { const s = Math.min(1, dt / .2) * (1 + Math.sin(dt * 9) * .06); c.save(); c.translate(x, y - dt * 6); c.scale(s, s);
      c.strokeStyle = 'rgba(255,230,120,.9)'; c.lineWidth = 2.5; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + dt; c.beginPath(); c.moveTo(Math.cos(a) * 17, Math.sin(a) * 17); c.lineTo(Math.cos(a) * 25, Math.sin(a) * 25); c.stroke(); }
      c.font = `${p.size}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('💡', 0, 0); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.restore(); }
  }
  c.globalAlpha = 1;
}
export const fxCount = () => P.length;

// Miracles (Phase 10): some show over the whole screen (rain, a rainbow, a flash of lightning, the sun breaking
// through), some at their place in the world.
const scr = { rain: -9, rainbow: -9, flash: -9, flashCol: '255,255,255', sun: -9, bolt: null };
on('miracle', (id, t) => {
  if (!G || ui.skip) return;
  const r = reduced();
  if (id === 'rain') scr.rain = now;
  else if (id === 'sign') scr.rainbow = now;
  else if (id === 'calm') { scr.sun = now; scr.flash = now; scr.flashCol = '255,236,170'; }
  else if (id === 'bolt' && t) { scr.bolt = { t: now, x: t.x * TS, y: t.y * TS, seed: mr() }; scr.flash = now; scr.flashCol = '255,255,255'; if (!r) { shake.t = now; shake.amp = 9; } }
  if (r) return;
  if (id === 'heal' && t) { const o = { x: t.x, y: t.y }; add({ kind: 'beam', x: t.x * TS, y: t.y * TS, life: 1.8, size: 26 }); burst(o, ['💖', '✨', '💗'], 12, { g: -20, speed: .6, dy: 40 }); }
  if (id === 'bless') for (const f of (G.objs || []).filter(o => o.type === 'field' || o.type === 'fruit').slice(0, 40)) burst({ x: f.x + .5, y: f.y + .8 }, ['✨', '🌟'], 2, { speed: .4, g: -15, dy: 26 });
  if (id === 'forest') for (const f of (G.objs || []).filter(o => o.type === 'tree').sort(() => mr() - .5).slice(0, 36)) burst({ x: f.x + .5, y: f.y + .8 }, ['🍃', '🌱', '✨'], 2, { speed: .45, g: -12, dy: 40 });
  if (id === 'manna') { const s = (G.objs || []).find(o => o.type === 'storage') || G.shrinePos; for (let i = 0; i < 16; i++) add({ kind: 'emo', x: (s.x + .5) * TS + R(-50, 50), y: s.y * TS - R(180, 320), vx: R(-8, 8), vy: R(30, 60), g: 120, txt: ['🍞', '🥖', '🍎', '🧺'][i % 4], life: 2.4, size: R(16, 24) }); }
});
// Drawn by render/scene.js after the world, in screen pixels. toScreen turns world pixels into screen pixels.
export function drawScreenFx(c, W, H, toScreen) {
  const r = reduced();
  const rf = now - scr.rain; if (rf < 9) { const a = Math.min(1, rf / .6, (9 - rf) / 1.5); c.fillStyle = `rgba(60,80,110,${.18 * a})`; c.fillRect(0, 0, W, H);
    if (!r) { c.strokeStyle = `rgba(200,220,255,${.55 * a})`; c.lineWidth = 1.3; c.beginPath(); for (let i = 0; i < 220; i++) { const x = ((i * 97.3 + now * 90) % (W + 60)) - 30, y = ((i * 53.7 + now * (520 + i % 5 * 40)) % (H + 40)) - 20; c.moveTo(x, y); c.lineTo(x - 5, y + 15); } c.stroke(); } }
  const bf = now - scr.rainbow; if (bf < 12) { const a = Math.min(1, bf / 1.5, (12 - bf) / 2), cols = ['#ff4d4d', '#ff9a3d', '#ffe04a', '#5fd35f', '#4aa8ff', '#6a5cff', '#b65cff'], R0 = Math.max(W, H) * .55;
    c.save(); c.globalAlpha = .42 * a; c.lineWidth = Math.max(8, W / 90); for (let i = 0; i < cols.length; i++) { c.strokeStyle = cols[i]; c.beginPath(); c.arc(W / 2, H * 1.02, R0 - i * c.lineWidth, Math.PI, 2 * Math.PI); c.stroke(); } c.restore(); }
  const sf = now - scr.sun; if (sf < 3) { const a = Math.max(0, 1 - sf / 3); c.save(); c.translate(W / 2, -20); c.rotate(sf * .15); c.fillStyle = `rgba(255,236,170,${.22 * a})`; for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-40, H * 1.2); c.lineTo(40, H * 1.2); c.fill(); } c.restore(); }
  if (scr.bolt) { const f = now - scr.bolt.t; if (f > .6) scr.bolt = null; else { const [x, y] = toScreen(scr.bolt.x, scr.bolt.y); let px = x + 40 * Math.sin(scr.bolt.seed * 9), py = -10, k = 0;
    c.save(); c.globalAlpha = 1 - f / .6; c.strokeStyle = '#fff'; c.shadowColor = '#b9d8ff'; c.shadowBlur = 18; c.lineWidth = 4; c.beginPath(); c.moveTo(px, py);
    while (py < y - 8 && k++ < 40) { py = Math.min(y, py + (y + 10) / 9); px = x + (px - x) * .55 + Math.sin(scr.bolt.seed * 31 + k * 7) * 26 * (1 - py / Math.max(1, y)); c.lineTo(px, py); } c.lineTo(x, y); c.stroke(); c.restore(); } }
  const ff = now - scr.flash; if (ff < .35) { c.fillStyle = `rgba(${scr.flashCol},${.55 * (1 - ff / .35)})`; c.fillRect(0, 0, W, H); }
}
