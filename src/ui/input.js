// Mouse, keyboard, camera, game speed and time skipping.
import { W, H, TS, clamp } from '../core/util.js';
import { DAY, YEAR, fmtT } from '../core/time.js';
import { G, ui, personById, chron, age } from '../state.js';
import { stepSim } from '../sim/world.js';
import { cv, cam, view, sideWidth, sideHeight } from '../render/scene.js';
import { poke } from '../render/fx.js';
import { play, toggleSound } from '../audio/sound.js';
import { $, toast } from './dom.js';
import { togglePanel, toggleFull, syncSoundBtn } from './chrome.js';
import { aim, aimClick, openBook, closeBook } from './powers.js';
import { openCodex, closeCodex } from './codex.js';
import { selectP } from './panels.js';
import { saveWorld } from './save.js';
import { toggleMap, closeMap } from './world-panel.js';

let drag = null;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; });
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; cv.classList.add('drag'); ui.follow = null; }
  if (drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; }
});
cv.addEventListener('pointerup', e => { cv.classList.remove('drag'); if (drag && !drag.moved) clickWorld(e.clientX, e.clientY); drag = null; });
// Zoom glides toward its target, keeping the spot under the pointer where it is (Phase 9).
const zoom = { to: null, sx: 0, sy: 0 };
cv.addEventListener('wheel', e => { e.preventDefault(); const f = e.deltaY < 0 ? 1.15 : 1 / 1.15; zoom.to = clamp((zoom.to ?? cam.z) * f, .2, 3.2); zoom.sx = e.clientX; zoom.sy = e.clientY; }, { passive: false });
cv.addEventListener('dblclick', e => { const p = personAt(e.clientX, e.clientY); if (p) { ui.follow = p.id; zoom.to = Math.max(cam.z, 2); zoom.sx = (view.CW - sideWidth()) / 2; zoom.sy = (view.CH - sideHeight()) / 2; } });

const toWorld = (sx, sy) => [(sx - (view.CW - sideWidth()) / 2) / cam.z + cam.x, (sy - (view.CH - sideHeight()) / 2) / cam.z + cam.y];
function personAt(sx, sy) {
  const [wx, wy] = toWorld(sx, sy);
  let best = null, bd = 28 * 28;
  for (const p of G.people) { if (p.inside) continue; const d = (p.x * TS - wx) ** 2 + (p.y * TS - 18 - wy) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
function clickWorld(sx, sy) {
  const p = personAt(sx, sy);
  if (ui.aim) { const [wx, wy] = toWorld(sx, sy); aimClick(p, wx / TS, wy / TS); return; }
  if (p) { selectP(p.id); poke(p); play('poke', age(p) < 12); if (G.lord) G.lord.pokes = (G.lord.pokes || 0) + 1; } else ui.sel = null;
}

export function updateCamera(dt) {
  if (zoom.to != null) {
    const [wx, wy] = toWorld(zoom.sx, zoom.sy), z0 = cam.z;
    cam.z += (zoom.to - cam.z) * Math.min(1, dt * 12);
    if (Math.abs(cam.z - zoom.to) < .002) { cam.z = zoom.to; zoom.to = null; }
    if (!ui.follow && cam.z !== z0) { const [wx2, wy2] = toWorld(zoom.sx, zoom.sy); cam.x += wx - wx2; cam.y += wy - wy2; }
  }
  if (ui.follow) {
    const p = personById(ui.follow);
    if (p) { cam.x += (p.x * TS - cam.x) * Math.min(1, dt * 4); cam.y += (p.y * TS - 18 - cam.y) * Math.min(1, dt * 4); } else ui.follow = null;
  }
  cam.x = clamp(cam.x, 0, W * TS); cam.y = clamp(cam.y, 0, H * TS);
}

addEventListener('keydown', e => {
  if (!G || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.code === 'Space') { e.preventDefault(); ui.paused ? setSpeed(ui.speed || 1) : setSpeed(0); }
  else if ('12345'.includes(e.key) && e.key.length === 1) setSpeed([1, 2, 4, 8, 16][+e.key - 1]);
  else if (e.key === 'm' || e.key === 'M') toggleMap();
  else if (e.key === 'Escape') { if (ui.aim) { aim(null); return; } if (ui.book) { closeBook(); return; } if (ui.codex) { closeCodex(); return; } if (ui.map) closeMap(); ui.sel = null; ui.follow = null; }
  else if (e.key === 'b' || e.key === 'B') (ui.book ? closeBook() : openBook());
  else if (e.key === 'e' || e.key === 'E') (ui.codex ? closeCodex() : openCodex());
  else if (e.key === 'f' && ui.sel) ui.follow = ui.follow ? null : ui.sel;
  else if (e.key === 'h' || e.key === 'H') togglePanel();
  else if (e.key === 'F') toggleFull();
  else if (e.key === 'v' || e.key === 'V') { const on = toggleSound(); syncSoundBtn(); toast(on ? 'Sound on.' : 'Sound off.', on ? '🔊' : '🔇'); }
  else if (e.key === '+' || e.key === '=') { zoom.to = clamp((zoom.to ?? cam.z) * 1.25, .2, 3.2); zoom.sx = (view.CW - sideWidth()) / 2; zoom.sy = (view.CH - sideHeight()) / 2; }
  else if (e.key === '-') { zoom.to = clamp((zoom.to ?? cam.z) / 1.25, .2, 3.2); zoom.sx = (view.CW - sideWidth()) / 2; zoom.sy = (view.CH - sideHeight()) / 2; }
  const m = 14 / cam.z;
  if (e.key === 'ArrowLeft' || e.key === 'a') { cam.x -= m; ui.follow = null; }
  if (e.key === 'ArrowRight' || e.key === 'd') { cam.x += m; ui.follow = null; }
  if (e.key === 'ArrowUp' || e.key === 'w') { cam.y -= m; ui.follow = null; }
  if (e.key === 'ArrowDown' || e.key === 's') { cam.y += m; ui.follow = null; }
});

export function setSpeed(s) { if (s === 0) ui.paused = true; else { ui.paused = false; ui.speed = s; } syncSpeeds(); }
export function syncSpeeds() { document.querySelectorAll('#speeds button').forEach(b => { const s = +b.dataset.s; b.classList.toggle('on', ui.paused ? s === 0 : s === ui.speed); }); }
document.querySelectorAll('#speeds button').forEach(b => b.onclick = () => setSpeed(+b.dataset.s));

/* skipping time */
function startSkip(days) {
  if (ui.skip || !G) return;
  if (G.convo) { toast('Let them go first, then skip time.'); return; }
  ui.skip = { target: G.T + days * DAY, start: G.T, b0: G.stats.births, d0: G.stats.deaths, p0: G.people.length };
  $('skipbar').classList.add('show');
}
export function doSkip() {
  const s = ui.skip, t0 = performance.now();
  while (G.T < s.target && performance.now() - t0 < 22) stepSim(Math.min(30, s.target - G.T));
  const f = (G.T - s.start) / (s.target - s.start);
  $('skipFill').style.width = (f * 100).toFixed(1) + '%';
  $('skipTxt').textContent = `Skipping… ${fmtT(G.T).slice(0, -6)} · population ${G.people.length}`;
  if (G.T >= s.target || !G.people.length) endSkip();
}
function endSkip() {
  const s = ui.skip; if (!s) return;
  ui.skip = null; $('skipbar').classList.remove('show');
  const yrs = ((G.T - s.start) / YEAR).toFixed(1);
  const txt = `Skipped ${yrs} years: ${G.stats.births - s.b0} births, ${G.stats.deaths - s.d0} deaths, population ${s.p0} → ${G.people.length}.`;
  if (G.T - s.start >= 50 * YEAR - DAY && G.lord) G.lord.bigSkip = 1;
  chron(txt, 'f1'); toast(txt, '⏩'); saveWorld();
}
$('skipBtn').onclick = () => startSkip(+$('skipSel').value);
$('skipCancel').onclick = endSkip;

document.getElementById('mapBtn').onclick = () => toggleMap();
document.getElementById('wmClose').onclick = () => closeMap();
document.getElementById('worldmap').addEventListener('pointerdown', e => { if (e.target.id === 'worldmap') closeMap(); });
