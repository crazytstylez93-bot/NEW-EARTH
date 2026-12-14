// The History tab (ROADMAP Phase 7, step 44): graphs of the village over the years and a timeline, the history
// book, with its pages filtered by kind (step 46).
import { esc } from '../core/util.js';
import { yearOf } from '../core/time.js';
import { G, ui } from '../state.js';
import { ERAS, KNOWLEDGE } from '../data/knowledge.js';
import { CATS } from '../sim/history.js';
import { lineChart, SERIES } from './charts.js';
import { TS, W, H } from '../core/util.js';
import { HOME_LEVELS } from '../data/registry.js';
import { snapsWithNow, decodeSnap } from '../sim/growth.js';
import { terrain } from '../render/terrain.js';

const pts = (k, f = v => v) => G.hist.map(h => [h.y, f(h[k] || 0)]);
export const catChips = (sel, attr) => `<div class="chips">${[['all', 'All', ''], ...Object.entries(CATS).map(([k, c]) => [k, c.label, c.icon])].map(([k, l, i]) => `<button class="chip2${sel === k ? ' on' : ''}" ${attr}="${k}">${i ? i + ' ' : ''}${esc(l)}</button>`).join('')}</div>`;

export function renderHistory() {
  const H = G.hist || [], last = H.at(-1);
  if (!last) return '<p class="note">History begins at the start of the first year.</p>';
  let h = `<div class="mem">Year ${yearOf(G.T)} · ${G.people.length} people · the ${esc(ERAS[last.era])} · ${last.known} of ${Object.keys(KNOWLEDGE).length} known · ${G.stats.births} born and ${G.stats.deaths} died since Adam and Eva</div>`;
  h += `<div class="sec">The village over the years</div>`;
  h += lineChart({ title: 'People', series: [{ name: 'people', color: SERIES[0], pts: pts('pop') }] });
  h += lineChart({ title: 'Births and deaths each year', series: [{ name: 'births', color: SERIES[0], pts: pts('births') }, { name: 'deaths', color: SERIES[1], pts: pts('deaths') }] });
  h += lineChart({ title: 'Knowledge the village holds', series: [{ name: 'known', color: SERIES[2], pts: pts('known') }], note: 'Knowledge is lost when the last who knows it dies, unless it is written down.' });
  h += lineChart({ title: 'Food put by (years of eating)', series: [{ name: 'years of food', color: SERIES[3], pts: pts('food') }], fmt: v => v.toFixed(1) });
  h += lineChart({ title: 'Faith (average, %)', series: [{ name: 'faith', color: SERIES[6], pts: pts('faith', v => v * 100) }], fmt: v => Math.round(v) + '%' });
  if (H.some(x => x.colonists || x.regions > 9)) h += lineChart({ title: 'Beyond the sea: people in colonies', series: [{ name: 'colonists', color: SERIES[5], pts: pts('colonists') }] });

  // Then and now (Phase 13): the village every ten years, on a slider.
  const S = snapsWithNow();
  h += `<div class="sec">The village then and now</div><canvas id="thenNow" width="340" height="230"></canvas>
  <input type="range" id="tnYear" min="0" max="${S.length - 1}" value="${S.length - 1}" step="1"><div class="note" id="tnCap"></div>`;
  const cat = ui.histCat || 'all';
  const A = (G.annals || []).filter(a => cat === 'all' || a.cat === cat);
  h += `<div class="sec">The history book</div>${catChips(cat, 'data-hcat')}`;
  if (!A.length) h += '<p class="note">Nothing of this kind yet.</p>';
  let y = -1, n = 0;
  for (const a of A.slice().reverse()) {
    if (n++ > 220) { h += '<p class="note">…and earlier pages.</p>'; break; }
    const ay = yearOf(a.t);
    if (ay !== y) { y = ay; h += `<div class="tlYear">Year ${ay}</div>`; }
    h += `<div class="ev ${a.kind === 'era' ? 'f1 tlEra' : a.kind}">${CATS[a.cat] ? CATS[a.cat].icon + ' ' : ''}${esc(a.text)}</div>`;
  }
  return h;
}

// Draw one picture of the village (index i of the snapshots, the last is now).
const COL = { storage: '#e08a3a', fire: '#ff8a1f', field: '#c8b04a', market: '#e05a47', temple: '#f2efe6', well: '#4fa3d1', gate: '#9aa0a3', altar: '#b9c2c6', stones: '#a3aaae', shrine: '#ff7eb6', boat: '#8a5a2b' };
const HOME = ['#c9d2d8', '#c98f5e', '#b5654a', '#9fd8e6', '#e8ecef'];
export function drawThenNow() {
  const c = document.getElementById('thenNow'); if (!c || !terrain.mini) return;
  const S = snapsWithNow(), sl = document.getElementById('tnYear');
  let i = ui.tnIdx == null || ui.tnIdx >= S.length ? S.length - 1 : ui.tnIdx;
  if (sl && +sl.value !== i) sl.value = i;
  const all = S.flatMap(decodeSnap); if (!all.length) return;
  let x0 = Math.min(...all.map(o => o.x)) - 6, x1 = Math.max(...all.map(o => o.x)) + 6, y0 = Math.min(...all.map(o => o.y)) - 6, y1 = Math.max(...all.map(o => o.y)) + 6;
  const k = Math.min(c.width / ((x1 - x0) * TS), c.height / ((y1 - y0) * TS));
  const cx = (x0 + x1) / 2 * TS, cy = (y0 + y1) / 2 * TS, g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, c.width / 2 - cx * k, c.height / 2 - cy * k);
  g.drawImage(terrain.mini, 0, 0, W * TS, H * TS);
  const s = S[i], L = decodeSnap(s), sh = L.find(o => o.type === 'shrine');
  if (sh && s.sq) { g.fillStyle = 'rgba(201,184,154,.9)'; g.beginPath(); g.ellipse((sh.x + .5) * TS, (sh.y + .5) * TS, s.sq * TS, s.sq * TS * .8, 0, 0, 7); g.fill(); }
  if (sh && s.walls) { g.strokeStyle = '#8a9093'; g.lineWidth = 10; g.beginPath(); g.ellipse((sh.x + .5) * TS, (sh.y + .5) * TS, s.walls * TS, s.walls * TS * .9, 0, 0, 7); g.stroke(); }
  for (const o of L) {
    const X = o.x * TS, Y = o.y * TS;
    if (o.type === 'field') { g.fillStyle = COL.field; g.fillRect(X + 2, Y + 2, TS - 4, TS - 4); continue; }
    if (o.type === 'hut') { g.fillStyle = HOME[o.lvl] || HOME[0]; g.beginPath(); g.ellipse(X + TS / 2, Y + TS, TS * .75, TS * .9, 0, Math.PI, 0); g.fill(); if (o.lvl >= 2) { g.fillStyle = '#2b4f7a'; g.fillRect(X + 2, Y + 4, TS - 4, 6); } continue; }
    g.fillStyle = COL[o.type] || '#fff'; g.beginPath(); g.arc(X + TS / 2, Y + TS / 2, o.type === 'shrine' || o.type === 'temple' || o.type === 'gate' ? 20 : 13, 0, 7); g.fill();
  }
  const homes = L.filter(o => o.type === 'hut'), lv = HOME_LEVELS.map((_, l) => homes.filter(o => o.lvl === l).length);
  const cap = document.getElementById('tnCap');
  if (cap) cap.textContent = `${i === S.length - 1 ? 'Now, year ' + s.y : 'Year ' + s.y} · ${s.pop} people · ${homes.length} homes` + (lv.some((n, l) => l && n) ? ` (${lv.map((n, l) => n ? n + ' ' + HOME_LEVELS[l].label + (n > 1 ? 's' : '') : '').filter(Boolean).join(', ')})` : '') + (s.walls ? ' · walled' : '');
}
