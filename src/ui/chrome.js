// The frame around the world (Phase 9): hide the side panel, full screen, the sun-and-moon clock, the season badge,
// and the population counter that bumps when someone is born or dies.
import { G, ui } from '../state.js';
import { hourOf, seasonIdx, nightAmt, temperature } from '../core/time.js';
import { $, toast } from './dom.js';
import { snd, toggleSound, play, wake } from '../audio/sound.js';

const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

export function setPanel(show) {
  ui.panel = show; document.body.classList.toggle('nopanel', !show);
  const b = $('panelBtn'); if (b) { b.classList.toggle('on', !show); b.title = show ? 'Hide the panel (H)' : 'Show the panel (H)'; b.setAttribute('aria-pressed', String(!show)); }
  store.set('eden.panel', show ? '1' : '0');
}
export const togglePanel = () => setPanel(ui.panel === false);

// Full screen needs the viewer's permission; when it is refused, hiding the panel is the next best thing.
export function toggleFull() {
  const d = document;
  if (d.fullscreenElement) { d.exitFullscreen().catch(() => {}); return; }
  const el = d.documentElement;
  if (!el.requestFullscreen) { refused(); return; }
  try { el.requestFullscreen({ navigationUI: 'hide' }).catch(refused); } catch { refused(); }
}
function refused() {
  if (ui.panel !== false) setPanel(false);
  toast('This viewer does not allow full screen from inside the page, so the panel is hidden instead (H brings it back). The viewer’s own expand button makes it bigger still.', '⛶');
}
document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; document.body.classList.toggle('full', on); const b = $('fullBtn'); if (b) b.classList.toggle('on', on); });
$('panelBtn').onclick = togglePanel;
$('fullBtn').onclick = toggleFull;

// Sound (Phase 11): the speaker button (V) and a soft click for every button; a tab gets its own sound.
export function syncSoundBtn() { const b = $('sndBtn'); if (!b) return; b.textContent = snd.on ? '🔊' : '🔇'; b.classList.toggle('on', !snd.on); b.title = snd.on ? 'Sound on (V)' : 'Sound off (V)'; b.setAttribute('aria-pressed', String(!snd.on)); }
$('sndBtn').onclick = () => { const on = toggleSound(); syncSoundBtn(); if (on) { wake(); play('click'); } };
syncSoundBtn();
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (!b || b.id === 'sndBtn') return; play(b.closest('#tabs') ? 'tab' : 'click'); }, true);
setPanel(store.get('eden.panel') !== '0');

// The little sky in the clock: the sun by day, the moon by night, moving across.
const SEASON = [['Spring', '🌸', '#ff9ccc'], ['Summer', '☀️', '#ffd24a'], ['Autumn', '🍂', '#ff8a3d'], ['Winter', '❄️', '#9fd8ff']];
let lastPop = -1, lastSeason = -1;
export function tickChrome() {
  if (!G) return;
  const c = $('dial'), x = c.getContext('2d'), W = c.width, H = c.height, h = hourOf(G.T) + (G.T % 60) / 60, n = G.set.night ? nightAmt(G.T) : 0;
  const day = [120, 200, 255], dusk = [255, 150, 90], night = [20, 28, 70];
  const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  const sky = n > .5 ? mix(dusk, night, (n - .5) * 2) : mix(day, dusk, n * 2);
  x.clearRect(0, 0, W, H); x.save(); x.beginPath(); x.arc(W / 2, H / 2, W / 2, 0, 7); x.clip();
  x.fillStyle = `rgb(${sky})`; x.fillRect(0, 0, W, H);
  const isNightNow = n > .5, a = ((isNightNow ? (h + 6) % 12 : (h - 6 + 24) % 24) / 12) * Math.PI;   // 0 at the left horizon, π at the right
  const bx = W / 2 - Math.cos(a) * W * .36, by = H * .78 - Math.sin(a) * H * .5;
  if (isNightNow) { x.fillStyle = '#f4f1d8'; x.beginPath(); x.arc(bx, by, 5, 0, 7); x.fill(); x.fillStyle = `rgb(${sky})`; x.beginPath(); x.arc(bx + 2.5, by - 1.5, 4.2, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 5; i++) x.fillRect((i * 13 + 5) % W, (i * 7 + 4) % (H * .6), 1.2, 1.2); }
  else { x.fillStyle = 'rgba(255,220,90,.35)'; x.beginPath(); x.arc(bx, by, 8, 0, 7); x.fill(); x.fillStyle = '#ffd94a'; x.beginPath(); x.arc(bx, by, 5, 0, 7); x.fill(); }
  x.fillStyle = ['#7fd37a', '#62c25e', '#d08a3c', '#eef5fb'][seasonIdx(G.T)]; x.beginPath(); x.ellipse(W / 2, H * .98, W * .7, H * .26, 0, 0, 7); x.fill();
  x.restore();
  const si = seasonIdx(G.T), sb = $('season');
  if (si !== lastSeason) { lastSeason = si; const [nm, ic, col] = SEASON[si]; sb.textContent = ic + ' ' + nm; sb.style.setProperty('--sc', col); sb.classList.remove('bump'); void sb.offsetWidth; sb.classList.add('bump'); }
  const t = Math.round(temperature(G.T)), te = $('temp'); te.textContent = `${t}°C`; te.className = t <= 0 ? 'cold' : t >= 26 ? 'hot' : '';
  const pop = G.people.length, pe = $('pop');
  $('popN').textContent = String(pop);
  if (lastPop >= 0 && pop !== lastPop && !ui.skip) {
    pe.classList.remove('bump'); void pe.offsetWidth; pe.classList.add('bump');
    const f = document.createElement('span'); f.className = 'popfly ' + (pop > lastPop ? 'up' : 'down'); f.textContent = (pop > lastPop ? '+' : '') + (pop - lastPop);
    pe.appendChild(f); setTimeout(() => f.remove(), 1300);
  }
  lastPop = pop;
}
export function resetChrome() { lastPop = -1; lastSeason = -1; }
