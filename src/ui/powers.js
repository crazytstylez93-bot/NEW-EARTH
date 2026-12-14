// The Lord's hand (Phase 10): the power bar, aiming a power at a colonist or a place, the grace orb, the Book of
// Deeds, and the banner when a deed is earned. The powers themselves live in sim/miracles.js, the deeds in sim/deeds.js.
import { G, ui, personById } from '../state.js';
import { fmtT, yearOf } from '../core/time.js';
import { esc } from '../core/util.js';
import { MIRACLES, MIRACLE_ORDER, whyNot, readiness, cast, graceCap } from '../sim/miracles.js';
import { P, fuelCap, burnRate, energyPer, TRICKLE, TERMINAL_COST, LIGHT_COST, litHomes } from '../sim/power.js';
import { DEEDS, deedCount } from '../sim/deeds.js';
import { on } from '../sim/life.js';
import { $, toast } from './dom.js';
import { play } from '../audio/sound.js';

const bar = $('powers');
bar.innerHTML = MIRACLE_ORDER.map(id => { const m = MIRACLES[id]; return `<button class="pw" data-pw="${id}" aria-label="${esc(m.name)}"><span class="ring"></span><i>${m.icon}</i><b>${m.cost}</b><span class="tip"><strong>${esc(m.name)}</strong> · ${m.cost} energy<br>${esc(m.desc)}<em></em></span></button>`; }).join('');

// Click a power: use it at once, or aim it. Heal goes to the selected colonist when there is one.
bar.addEventListener('click', e => {
  const b = e.target.closest('[data-pw]'); if (!b || !G) return;
  const id = b.dataset.pw, m = MIRACLES[id];
  if (ui.aim === id) { aim(null); return; }
  if (m.need === 'person') {
    const p = personById(ui.sel); if (p && !whyNot(id, p)) { use(id, p); return; }
    const w = whyNot(id, null); if (w && !/^Choose/.test(w)) { nope(b, w); return; }
    aim(id); return;
  }
  const w = whyNot(id, m.need === 'place' ? { x: 0, y: 0 } : undefined); if (w) { nope(b, w); return; }
  if (m.need === 'place') { play('aim'); aim(id); } else use(id);
});
function nope(b, why) { play('nope'); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); toast(why, '🙅'); }
export function use(id, target) {
  const r = cast(id, target);
  if (r.ok) toast(r.text, MIRACLES[id].icon); else { play('nope'); toast(r.text, '🙅'); }
  aim(null);
  return r.ok;
}
// Aiming: the next click on the world picks the target (input.js asks aimClick). Esc cancels.
export function aim(id) {
  ui.aim = id; document.body.classList.toggle('aiming', !!id);
  const h = $('aimHint'); h.textContent = id ? (MIRACLES[id].need === 'person' ? `Click a colonist to ${MIRACLES[id].name.toLowerCase()} · Esc cancels` : `Click where the ${MIRACLES[id].name.toLowerCase()} should strike · Esc cancels`) : '';
  bar.querySelectorAll('.pw').forEach(b => b.classList.toggle('aim', b.dataset.pw === id));
}
// Called by input.js on a click while aiming, with the person there (or null) and the tile.
export function aimClick(person, tx, ty) {
  const id = ui.aim, m = MIRACLES[id]; if (!m) return false;
  if (m.need === 'person') { if (!person) { toast('Click on a colonist.', '👆'); return true; } use(id, person); return true; }
  use(id, { x: tx, y: ty }); return true;
}

// Every quarter second: costs, waits, the grace orb.
let lastTick = 0;
export function tickPowers(now) {
  if (!G || !G.lord || now - lastTick < 250) return; lastTick = now;
  const l = G.lord, cap = graceCap();
  bar.classList.toggle('sleep', !G.shrineBuilt);
  for (const b of bar.children) {
    const id = b.dataset.pw, m = MIRACLES[id], r = readiness(id), why = whyNot(id, m.need === 'person' ? personById(ui.sel) : m.need === 'place' ? { x: 0, y: 0 } : undefined);
    const blocked = /^(Needs|Ready again|Your power)/.test(why);
    b.classList.toggle('off', blocked); b.style.setProperty('--r', r.toFixed(3));
    const em = b.querySelector('em'), t = why && !/^Choose/.test(why) ? why : m.need === 'person' ? (ui.sel ? 'Click to use on the selected colonist.' : 'Click, then click a colonist.') : m.need === 'place' ? 'Click, then click the world.' : 'Ready.';
    if (em.textContent !== t) em.textContent = t;
  }
  const f = Math.min(1, l.grace / cap);
  $('graceFill').style.height = (f * 100).toFixed(1) + '%'; $('graceN').textContent = Math.floor(l.grace);
  $('deedsN').textContent = `${deedCount()}/${DEEDS.length}`;
  $('graceBtn').title = `Energy ${Math.floor(l.grace)} of ${cap}. The reactor charges ORA's cells every day. Click for the Book of Deeds.`;
  reactorLine();
  if (ui.book) renderBook();
}

// The reactor under the terminal's title (Phase 15): fuel, energy a day, the lights; dark in a brownout.
let rSig = '';
function reactorLine() {
  const pw = P(), cap = fuelCap(), burn = Math.min(pw.fuel, burnRate()), lit = litHomes().length;
  const net = burn * energyPer() + TRICKLE - TERMINAL_COST - lit * LIGHT_COST;
  const sig = [Math.round(pw.fuel), cap, pw.brown, pw.lights, lit, net.toFixed(1)].join('|'); if (sig === rSig) return; rSig = sig;
  const e = $('reactor'); e.classList.toggle('brown', pw.brown); $('shrine').classList.toggle('dark', pw.brown);
  e.innerHTML = `<span title="Fuel in the reactor">⚛ ${Math.round(pw.fuel)}/${cap}</span><span class="fuel"><i style="width:${Math.min(100, pw.fuel / cap * 100).toFixed(0)}%"></i></span>`
    + `<span title="Energy a day after the terminal and the lights">${pw.brown ? 'Brownout' : (net >= 0 ? '+' : '') + net.toFixed(1) + ' ⚡/day'}</span>`
    + `<button id="lightsBtn" title="Electric light in the homes near the wreck at night">${pw.lights ? '💡 on' : '💡 off'}</button>`;
  $('lightsBtn').onclick = () => { pw.lights = !pw.lights; rSig = ''; reactorLine(); };
}

// The Book of Deeds: what you and the village have done, and what is still ahead.
let bookSig = '';
export function openBook() { play('book'); ui.book = true; $('book').classList.add('show'); bookSig = ''; renderBook(); }
export function closeBook() { ui.book = false; $('book').classList.remove('show'); }
function renderBook() {
  const got = G.deeds || {}, l = G.lord, sig = Object.keys(got).length + '|' + l.count + '|' + Math.floor(l.grace);
  if (sig === bookSig) return; bookSig = sig;
  const groups = [...new Set(DEEDS.map(d => d.group))];
  $('bookBody').innerHTML = `<div class="bkTop"><div class="bkStat"><b>${deedCount()}</b><span>of ${DEEDS.length} deeds</span></div><div class="bkStat"><b>${Math.floor(l.grace)}</b><span>energy now</span></div><div class="bkStat"><b>${l.count}</b><span>interventions</span></div><div class="bkStat"><b>${Math.round(l.given)}</b><span>energy from the reactor</span></div></div>
  ${groups.map(g => `<h3>${esc(g)}</h3><div class="deeds">${DEEDS.filter(d => d.group === g).map(d => `<div class="deed${got[d.id] != null ? ' got' : ''}"><i>${d.icon}</i><div><b>${esc(d.title)}</b><span>${esc(d.text)}</span><small>${got[d.id] != null ? 'Year ' + yearOf(got[d.id]) : '+' + d.grace + ' grace'}</small></div></div>`).join('')}</div>`).join('')}
  ${l.log.length ? `<h3>Your interventions</h3>${l.log.slice(-12).reverse().map(x => `<div class="ev pk"><time>${fmtT(x.t)}</time>${MIRACLES[x.id] ? MIRACLES[x.id].icon : ''} ${esc(x.text)}</div>`).join('')}` : ''}`;
}
$('graceBtn').onclick = () => (ui.book ? closeBook() : openBook());
$('bookClose').onclick = closeBook;
$('book').addEventListener('pointerdown', e => { if (e.target.id === 'book') closeBook(); });

// A deed earned: a banner drops in from the top.
const queue = []; let showing = false;
on('deed', d => { if (ui.skip) { queue.length = 0; return; } if (queue.length >= 2) { toast(`Deed done: ${d.title} (+${d.grace} energy)`, d.icon); return; } queue.push(d); if (!showing) next(); });
function next() {
  const d = queue.shift(); if (!d) { showing = false; return; } showing = true;
  const b = $('deedBanner'); b.innerHTML = `<i>${d.icon}</i><div><small>Deed done</small><b>${esc(d.title)}</b><span>${esc(d.text)} · +${d.grace} energy</span></div>`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  setTimeout(() => { b.classList.remove('show'); setTimeout(next, 450); }, 3800);
}
