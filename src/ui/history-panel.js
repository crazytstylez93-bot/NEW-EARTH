// The History tab (ROADMAP Phase 7, step 44): graphs of the village over the years and a timeline, the history
// book, with its pages filtered by kind (step 46).
import { esc } from '../core/util.js';
import { yearOf } from '../core/time.js';
import { G, ui } from '../state.js';
import { ERAS, KNOWLEDGE } from '../data/knowledge.js';
import { CATS } from '../sim/history.js';
import { lineChart, SERIES } from './charts.js';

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
