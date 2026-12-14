// The World tab and the full-screen world map (ROADMAP Phase 5): what the village knows beyond the sea,
// boats and voyages, colonies and how they get on with Eden, what was found, coins and roads.
import { esc } from '../core/util.js';
import { yearOf, fmtT, DAY } from '../core/time.js';
import { G, ui } from '../state.js';
import { BOATS, PARTY_KINDS, RESOURCES, BIOMES } from '../data/world.js';
import { byType } from '../world/objects.js';
import { regionK } from '../world/macro.js';
import { bestBoat, liveSettlements, worldStats } from '../sim/explore.js';
import { religionById, the } from '../sim/faith.js';
import { roadInfo } from '../sim/roads.js';
import { drawWorldMap, RES_LEGEND } from '../render/worldmap.js';

const relWord = r => r < -40 ? '<span style="color:var(--red)">hostile</span>' : r < -10 ? 'cold' : r < 30 ? 'wary' : r < 60 ? 'friendly' : 'close';
const sig = () => { const w = G.world; return `${Object.keys(w.known).length}|${Object.keys(w.found).length}|${w.parties.map(p => p.pos).join()}|${liveSettlements().map(s => s.people.length).join()}|${Object.keys(w.routes).length}`; };

export function renderWorld() {
  if (!G.world) return '<p class="note">Nothing yet.</p>';
  const W = G.world, st = worldStats(), boat = bestBoat(), boats = byType.boat || [];
  let h = `<canvas id="wmini" width="560" height="560" style="width:100%;aspect-ratio:1;border-radius:8px;cursor:zoom-in" title="Open the world map (M)"></canvas>
    <div class="note" style="margin-top:3px">${RES_LEGEND()}</div>`;
  h += `<div class="sec">Beyond the sea</div><div class="mem">`;
  h += boat ? `The village can build ${BOATS[boat].label === 'raft' ? 'rafts' : BOATS[boat].label + 's'} (up to ${BOATS[boat].crew} people, ${BOATS[boat].deep ? 'across open sea' : 'along shallow water only'}).`
    : 'Eden is an island and no one knows how to cross the sea yet. A raft needs cordage and fishing.';
  h += `<br>Boats at the shore: ${boats.length ? boats.map(b => BOATS[b.boat].label).join(', ') : 'none'}${(byType.site || []).some(s => s.kind === 'boat') ? ' · one being built' : ''}`;
  h += `<br>Known: ${st.known} regions (${st.land} of them land)${Object.keys(W.charted).length ? ` · ${Object.keys(W.charted).length} drawn on maps` : ' · not on any map: what the explorers saw dies with them'}`;
  h += `<br>Voyages home: ${st.voyages} · trade voyages: ${st.trades}${st.coins ? ` · coins struck: ${st.coins}` : ''}`;
  h += `<br>Trails on the island: ${roadInfo.trails} tiles${roadInfo.roads ? ` · paved road: ${roadInfo.roads} tiles` : ''}</div>`;

  if (W.parties.length) h += `<div class="sec">At sea</div>` + W.parties.map(pt => {
    const crew = pt.state === 'gather' ? pt.wait.length : pt.crew.length;
    const where = pt.state === 'gather' ? 'gathering at the boat' : pt.state === 'stay' ? `ashore at ${esc(W.names[pt.target] || 'a far land')}` : pt.leg === 'home' ? 'sailing home' : `on the way${pt.toName ? ' to ' + esc(pt.toName) : W.names[pt.target] ? ' to ' + esc(W.names[pt.target]) : ' to unknown land'}`;
    return `<div class="ev">⛵ <b>${PARTY_KINDS[pt.kind].label}</b> · ${crew} aboard a ${esc(BOATS[pt.boat].label)} · ${where}${pt.departed ? ` · ${Math.round((G.T - pt.departed) / DAY)} days out` : ''}${pt.dead.length ? `<br><span class="note">lost: ${esc(pt.dead.join(', '))}</span>` : ''}</div>`;
  }).join('');

  const L = liveSettlements(), gone = W.settlements.filter(s => s.gone);
  if (L.length || gone.length) h += `<div class="sec">Settlements</div>` + L.map(s => {
    const reg = regionK(s.k), r = s.religion && religionById(s.religion);
    const kids = s.people.filter(x => (G.T - x.born) / (36 * DAY) < 16).length;
    return `<div class="ev"><b>${esc(s.name)}</b> · ${s.people.length} people (${kids} children) · ${esc(BIOMES[reg.biome].label)}<br>
      <span class="note">founded year ${yearOf(s.founded)} by ${esc(s.founderName)} · with Eden: ${relWord(s.rel)}${s.free ? ' · rules itself' : ''}${r ? ` · ${esc(the(r))}` : ''}${s.altar ? ' · has an altar' : ''} · food ${Math.round(s.food)}</span>
      ${s.events.length ? `<br><span class="note">Lately: ${esc(s.events.slice(-3).join('; '))}</span>` : ''}</div>`;
  }).join('') + (gone.length ? `<div class="note">Abandoned: ${gone.map(s => `${esc(s.name)} (year ${yearOf(s.founded)}–${yearOf(s.gone)})`).join(', ')}</div>` : '');

  const found = Object.entries(W.found).filter(([k]) => W.known[k]);
  if (found.length) h += `<div class="sec">Found</div>` + found.map(([k, l]) => `<div class="ev">${l.map(r => esc(RESOURCES[r].label)).join(', ')} in <b>${esc(W.names[k] || 'a far land')}</b> <span class="note">(${esc(BIOMES[regionK(k).biome].label)})</span></div>`).join('');
  return h;
}

// Draw the small map after the tab's HTML is in place (called each panel update; redraws only on change).
let miniSig = '';
export function drawMini(force) {
  const cv = document.getElementById('wmini'); if (!cv || !G.world) return;
  const s = sig(); if (!force && s === miniSig && cv.dataset.drawn) return;
  miniSig = s; cv.dataset.drawn = 1; drawWorldMap(cv, { labels: false });
}

// ---- the full-screen map ----
export function openMap() {
  const el = document.getElementById('worldmap'); if (!el || !G.world) return;
  el.classList.add('show'); ui.map = true; drawBig();
}
export function closeMap() { const el = document.getElementById('worldmap'); if (el) el.classList.remove('show'); ui.map = false; }
export const toggleMap = () => (ui.map ? closeMap() : openMap());
let bigSig = '';
export function drawBig(force) {
  if (!ui.map) return;
  const cv = document.getElementById('wmCanvas'); if (!cv) return;
  const s = sig() + innerWidth + 'x' + innerHeight; if (!force && s === bigSig) return; bigSig = s;
  const side = Math.min(innerWidth - 40, innerHeight - 110);
  cv.width = cv.height = Math.max(200, side) * (devicePixelRatio || 1); cv.style.width = cv.style.height = Math.max(200, side) + 'px';
  const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0);
  const st = worldStats();
  drawWorldMap(cv, { labels: true });
  document.getElementById('wmInfo').textContent = `${st.known} regions known · ${st.settlements} settlement${st.settlements === 1 ? '' : 's'} · ${st.parties} boat${st.parties === 1 ? '' : 's'} at sea · ${fmtT(G.T).slice(0, -6)}`;
}
