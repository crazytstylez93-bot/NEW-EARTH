// ORA's encyclopedia (ROADMAP Phase 16): every living thing the colony has met, drawn as it looks in the world,
// with what the colony learned of it. Opened with E or the 🧬 button; species nobody has seen yet are shadows.
import { TS } from '../core/util.js';
import { G, ui } from '../state.js';
import { yearOf } from '../core/time.js';
import { SPECIES } from '../data/species.js';
import { codex, codexCount } from '../sim/codex.js';
import { drawObj, drawAnimal, drawSwarm } from '../render/sprites.js';
import { $ } from './dom.js';
import { esc } from '../core/util.js';
import { play } from '../audio/sound.js';

const TAG = (k, e) => {
  const s = SPECIES[k]; if (!e) return ['unseen', 'Not yet seen'];
  if (s.test && e.safe === undefined) return ['unknown', 'Never tasted'];
  if (e.safe === false && s.test) return ['bad', 'Poison'];
  if (e.med) return ['med', 'Medicine'];
  if (s.danger && e.notes.length > 1) return ['bad', 'Dangerous'];
  if (e.safe === true) return ['good', 'Safe to eat'];
  if (s.danger) return ['unknown', 'Unknown'];
  return ['', s.kind === 'grazer' ? 'Game' : s.kind === 'tree' ? 'Wood' : ''];
};
// A small picture of the species, drawn with the same code as the world.
function picture(k, seen) {
  const s = SPECIES[k], cv = document.createElement('canvas'); cv.width = 144; cv.height = 120;
  const c = cv.getContext('2d'); c.scale(2, 2);
  const tm = performance.now() / 1000;
  if (s.animal) { c.translate(36 - (s.animal === 'shellback' ? 0 : 4), 54); drawAnimal(c, { kind: s.animal, x: 0, y: 0, flee: 0 }, tm); }
  else if (k === 'glowmite') { c.translate(36, 60); drawSwarm(c, { x: 0, y: 0 }, tm); }
  else { c.translate(36 - TS / 2, 56 - (TS - 3)); drawObj(c, { id: -1, type: s.obj, x: 0, y: 0, v: .4, wood: 4, fruit: 4, berries: 3, sp: s.sp, n: 3, bornT: -1e9 }, tm); }
  if (!seen) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgba(20,30,40,.85)'; c.fillRect(0, 0, 144, 120); }
  return cv;
}
let sig = '';
export function openCodex() { play('book'); ui.codex = true; $('codex').classList.add('show'); sig = ''; renderCodex(); }
export function closeCodex() { ui.codex = false; $('codex').classList.remove('show'); }
export function renderCodex() {
  if (!ui.codex) return;
  const c = codex(), s2 = Object.entries(c).map(([k, e]) => k + e.notes.length + e.safe).join('|'); if (s2 === sig) return; sig = s2;
  const keys = Object.keys(SPECIES), groups = [['Animals', ['grazer', 'predator', 'swarm']], ['Plants', ['tree', 'plant']]];
  $('codexBody').innerHTML = `<p class="cxIntro">What the colony has learned of Eden's living things, kept by ORA. ${codexCount()} of ${keys.length} known.</p>`
    + groups.map(([g, kinds]) => `<h3>${g}</h3><div class="cx">${keys.filter(k => kinds.includes(SPECIES[k].kind)).map(k => {
      const e = c[k], s = SPECIES[k], [cls, tag] = TAG(k, e);
      return `<div class="cxE${e ? '' : ' unseen'}" data-k="${k}"><div class="cxPic"></div><div class="cxTx"><b>${e ? s.icon + ' ' + esc(s.name) : '???'}</b>${tag ? `<span class="cxTag ${cls}">${tag}</span>` : ''}`
        + (e ? `<small>${e.by ? `First seen by ${esc(e.by)}` : 'Seen'}${e.t ? ', year ' + yearOf(e.t) : ', at the landing'}</small><ul>${e.notes.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul>` : '<small>Nobody has seen it yet.</small>')
        + '</div></div>';
    }).join('')}</div>`).join('');
  for (const el of $('codexBody').querySelectorAll('.cxE')) el.querySelector('.cxPic').appendChild(picture(el.dataset.k, !el.classList.contains('unseen')));
}
export function tickCodex() { const n = $('codexN'); if (n) { const v = String(codexCount()); if (n.textContent !== v) n.textContent = v; } if (ui.codex) renderCodex(); }
$('codexBtn').onclick = () => (ui.codex ? closeCodex() : openCodex());
$('codexClose').onclick = closeCodex;
$('codex').addEventListener('pointerdown', e => { if (e.target.id === 'codex') closeCodex(); });
