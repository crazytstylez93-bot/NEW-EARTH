// Mouse, keyboard, camera, game speed and time skipping.
import { W, H, TS, clamp } from '../core/util.js';
import { DAY, YEAR, fmtT } from '../core/time.js';
import { G, ui, personById, chron } from '../state.js';
import { stepSim } from '../sim/world.js';
import { cv, cam, view, sideWidth } from '../render/scene.js';
import { $, toast } from './dom.js';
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
cv.addEventListener('wheel', e => { e.preventDefault(); const f = e.deltaY < 0 ? 1.12 : 1 / 1.12; cam.z = clamp(cam.z * f, .45, 3.2); }, { passive: false });

function clickWorld(sx, sy) {
  const sideW = sideWidth();
  const wx = (sx - (view.CW - sideW) / 2) / cam.z + cam.x, wy = (sy - view.CH / 2) / cam.z + cam.y;
  let best = null, bd = 28 * 28;
  for (const p of G.people) { const d = (p.x * TS - wx) ** 2 + (p.y * TS - 18 - wy) ** 2; if (d < bd) { bd = d; best = p; } }
  if (best) selectP(best.id); else ui.sel = null;
}

export function updateCamera(dt) {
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
  else if (e.key === 'Escape') { if (ui.map) closeMap(); ui.sel = null; ui.follow = null; }
  else if (e.key === 'f' && ui.sel) ui.follow = ui.follow ? null : ui.sel;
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
  chron(txt, 'f1'); toast(txt); saveWorld();
}
$('skipBtn').onclick = () => startSkip(+$('skipSel').value);
$('skipCancel').onclick = endSkip;

document.getElementById('mapBtn').onclick = () => toggleMap();
document.getElementById('wmClose').onclick = () => closeMap();
document.getElementById('worldmap').addEventListener('pointerdown', e => { if (e.target.id === 'worldmap') closeMap(); });
