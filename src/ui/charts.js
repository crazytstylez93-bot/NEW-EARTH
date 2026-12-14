// Small line charts for the History and Faith tabs (ROADMAP Phase 7). One measure per chart (no second axis),
// thin 2px lines, a quiet grid, the latest value labelled at the line's end, a legend when there are two or more
// lines, a crosshair with a readout of every line on hover, and a table view of the same numbers.
// Colours are passed in by the caller and follow the thing they stand for (a faith keeps its colour).
import { esc } from '../core/util.js';

export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const charts = new Map();   // id -> { series, x0, x1, y1, W, H, pad, fmt }

const nice = v => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

// series: [{ name, color, pts: [[x, y], ...] }]. Returns HTML (an SVG plus a table view).
export function lineChart({ title, series, fmt = v => String(Math.round(v)), xLabel = 'year', height = 120, note = '' }) {
  const all = series.flatMap(s => s.pts);
  if (all.length < 2) return `<div class="chart"><div class="chTitle">${esc(title)}</div><div class="note">Not enough years yet: the first point is drawn at the start of each year.</div></div>`;
  const id = 'ch-' + String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-');   // stable, so unchanged charts are not redrawn
  const W = 360, H = height, pad = { l: 34, r: 62, t: 8, b: 18 };
  const x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y1 = nice(Math.max(...all.map(p => p[1])) * 1.05 || 1);
  const sx = x => pad.l + (x - x0) / Math.max(1, x1 - x0) * (W - pad.l - pad.r), sy = y => H - pad.b - y / y1 * (H - pad.t - pad.b);
  charts.set(id, { series, x0, x1, y1, W, H, pad, fmt, xLabel });
  let g = '';
  for (const f of [0, .5, 1]) { const y = sy(y1 * f); g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,${f ? .07 : .18})"/><text x="${pad.l - 4}" y="${y + 3}" text-anchor="end" class="chAx">${esc(fmt(y1 * f))}</text>`; }
  g += `<text x="${pad.l}" y="${H - 4}" class="chAx">${xLabel} ${x0}</text><text x="${W - pad.r}" y="${H - 4}" text-anchor="end" class="chAx">${x1}</text>`;
  // End labels: the latest value of each line, nudged apart so they never overlap.
  const ends = series.filter(s => s.pts.length).map(s => ({ s, y: sy(s.pts.at(-1)[1]), v: s.pts.at(-1)[1] })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 11) ends[i].y = ends[i - 1].y + 11;
  for (const s of series) {
    if (!s.pts.length) continue;
    const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join('');
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  for (const e of ends) g += `<circle cx="${sx(e.s.pts.at(-1)[0])}" cy="${sy(e.v)}" r="3" fill="${e.s.color}" stroke="#0c1611" stroke-width="2"/><text x="${W - pad.r + 6}" y="${Math.min(H - pad.b, e.y) + 3}" class="chLab">${esc(fmt(e.v))}${series.length > 1 ? ' ' + esc(e.s.name.slice(0, 10)) : ''}</text>`;
  g += `<line class="chX" x1="0" x2="0" y1="${pad.t}" y2="${H - pad.b}" stroke="rgba(255,255,255,.45)" stroke-width="1" style="display:none"/>`;
  const legend = series.length > 1 ? `<div class="chLeg">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  const xs = [...new Set(all.map(p => p[0]))].sort((a, b) => a - b);
  const step = Math.max(1, Math.ceil(xs.length / 40));
  const rows = xs.filter((_, i) => i % step === 0 || i === xs.length - 1).reverse().map(x => `<tr><td>${x}</td>${series.map(s => { const p = s.pts.find(q => q[0] === x); return `<td>${p ? esc(fmt(p[1])) : '–'}</td>`; }).join('')}</tr>`).join('');
  return `<div class="chart"><div class="chTitle">${esc(title)}</div>${legend}
    <svg data-chart="${id}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(title)}">${g}<rect class="chHit" x="${pad.l}" y="0" width="${W - pad.l - pad.r}" height="${H}" fill="transparent"/></svg>
    <div class="chTip" style="display:none"></div>${note ? `<div class="note">${esc(note)}</div>` : ''}
    <details class="chTab"><summary>Table</summary><table><tr><th>${esc(xLabel)}</th>${series.map(s => `<th>${esc(s.name)}</th>`).join('')}</tr>${rows}</table></details></div>`;
}

// Hover: a crosshair snapped to the nearest year, with the value of every line. Delegated on a container.
export function chartHover(root) {
  root.addEventListener('pointermove', e => {
    const svg = e.target.closest && e.target.closest('svg[data-chart]'); if (!svg) return;
    const c = charts.get(svg.dataset.chart); if (!c) return;
    const r = svg.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * c.W;
    const xs = [...new Set(c.series.flatMap(s => s.pts.map(p => p[0])))];
    const x = c.x0 + (vx - c.pad.l) / (c.W - c.pad.l - c.pad.r) * Math.max(1, c.x1 - c.x0);
    const nx = xs.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a, xs[0]);
    const px = c.pad.l + (nx - c.x0) / Math.max(1, c.x1 - c.x0) * (c.W - c.pad.l - c.pad.r);
    const ln = svg.querySelector('.chX'); ln.setAttribute('x1', px); ln.setAttribute('x2', px); ln.style.display = '';
    const tip = svg.parentElement.querySelector('.chTip'); tip.textContent = '';
    const head = document.createElement('b'); head.textContent = `${c.xLabel} ${nx}`; tip.appendChild(head);
    for (const s of c.series) {
      const p = s.pts.find(q => q[0] === nx); if (!p) continue;
      const row = document.createElement('div'), sw = document.createElement('i'), v = document.createElement('b');
      sw.style.background = s.color; v.textContent = c.fmt(p[1]); row.append(sw, v, document.createTextNode(c.series.length > 1 ? ' ' + s.name : ''));
      tip.appendChild(row);
    }
    tip.style.display = ''; tip.style.left = Math.min(r.width - 130, Math.max(0, e.clientX - r.left + 12)) + 'px';
  });
  root.addEventListener('pointerout', e => {
    const svg = e.target.closest && e.target.closest('svg[data-chart]'); if (!svg || svg.contains(e.relatedTarget)) return;
    const ln = svg.querySelector('.chX'); if (ln) ln.style.display = 'none';
    const tip = svg.parentElement.querySelector('.chTip'); if (tip) tip.style.display = 'none';
  });
}
export function resetCharts() { charts.clear(); }
