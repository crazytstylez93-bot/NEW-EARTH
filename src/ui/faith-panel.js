// The Faith tab (ROADMAP Phase 4): religions and sects, their teachings as first heard and as told now,
// commandments, signs, holy places and offerings, and what the Lord said and how it was understood.
// Plus the faith lines of the Colonist tab.
import { esc } from '../core/util.js';
import { fmtT, yearOf } from '../core/time.js';
import { G, personById } from '../state.js';
import { NORMS } from '../data/society.js';
import { byType } from '../world/objects.js';
import { QUESTIONS, SIGNS } from '../data/faith.js';
import { the, religionOf, religionById, followers, holySite, heldBy } from '../sim/faith.js';
import { W, H, TS } from '../core/util.js';
import { terrain } from '../render/terrain.js';
import { lineChart } from './charts.js';
import { FACTIONS, members, leaderOf, oraTrust, trustWord, oraName, attuned } from '../sim/factions.js';

// ---- Phase 7, step 45: the family of faiths, followers over time, the holy places on the land ----
function treeHtml(rs, parent) {
  const kids = rs.filter(r => (r.parent || 0) === parent);
  if (!kids.length) return '';
  return `<ul class="tree">${kids.map(r => `<li><span style="color:${r.color}">●</span> <b${r.gone ? ' style="opacity:.55"' : ''}>${esc(r.name)}</b> <span class="note">${yearOf(r.founded)}${r.gone ? '–' + yearOf(r.gone) : ''} · ${r.gone ? 'gone' : followers(r.id).length + ' now'}${r.false ? ' · false prophet' : ''}${r.left ? ' · left over the sea' : ''}</span>${treeHtml(rs, r.id)}</li>`).join('')}</ul>`;
}
function followersChart(f) {
  const ids = [...new Set((G.hist || []).flatMap(h => Object.keys(h.rel || {}).map(Number)))];
  if (!ids.length) return '';
  const byPeak = ids.map(id => [id, Math.max(...G.hist.map(h => (h.rel && h.rel[id]) || 0))]).sort((a, b) => b[1] - a[1]);
  const top = byPeak.slice(0, 5).map(([id]) => id), rest = byPeak.slice(5).map(([id]) => id);
  const series = top.map(id => { const r = religionById(id) || { name: 'faith ' + id, color: '#888' }; return { name: r.name, color: r.color, pts: G.hist.map(h => [h.y, (h.rel && h.rel[id]) || 0]) }; });
  if (rest.length) series.push({ name: 'others', color: '#8a8f8c', pts: G.hist.map(h => [h.y, rest.reduce((s, id) => s + ((h.rel && h.rel[id]) || 0), 0)]) });
  return lineChart({ title: 'Followers over the years', series });
}
// The island with its holy places, drawn after the tab's HTML is in place.
export function drawHolyMap() {
  const cv = document.getElementById('holyMap'); if (!cv || !G.faith || !terrain.mini) return;
  const c = cv.getContext('2d'), s = cv.width / (W * TS);
  c.drawImage(terrain.mini, 0, 0, cv.width, cv.height);
  c.fillStyle = 'rgba(8,14,10,.35)'; c.fillRect(0, 0, cv.width, cv.height);
  const at = (x, y) => [(x + .5) * TS * s, (y + .5) * TS * s];
  const mark = (x, y, color, r, ring) => { const [X, Y] = at(x, y); c.beginPath(); c.arc(X, Y, r, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 2; c.strokeStyle = ring || '#0c1611'; c.stroke(); };
  for (const o of byType.altar || []) { const r = G.faith.religions.find(q => { const hs = holySite(q); return hs && Math.hypot(hs.x - o.x, hs.y - o.y) < 4; }); mark(o.x, o.y, r ? r.color : '#cfd6d2', 5); }
  for (const o of byType.stones || []) mark(o.x, o.y, '#b9c2c6', 6, '#f2b84b');
  for (const o of byType.temple || []) mark(o.x, o.y, '#f2b84b', 8);
  const sh = (byType.shrine || [])[0]; if (sh) mark(sh.x, sh.y, '#ffffff', 7, '#ff7ab8');
  c.font = '12px system-ui'; c.textAlign = 'center';
  for (const r of G.faith.religions.filter(q => !q.gone)) {
    const hs = holySite(r); if (!hs) continue;
    const [X, Y] = at(hs.x, hs.y);
    c.beginPath(); c.arc(X, Y, 11, 0, 7); c.lineWidth = 2; c.strokeStyle = r.color; c.stroke();
    c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(r.name, X, Y - 15); c.fillStyle = '#eef3e8'; c.fillText(r.name, X, Y - 15);
  }
}

const pl = (id, name) => personById(id) ? `<span class="link" data-sel="${id}">${esc(personById(id).name)}</span>` : esc(name || '?') + ' <span class="note">†</span>';
const dot = c => `<span style="color:${c};font-size:14px">●</span>`;
const TEMPT = { greed: 'greed', drink: 'drink', pride: 'pride', envy: 'envy', sloth: 'sloth', pink: 'the glowfruit', doubt: 'doubt' };

export function villagerFaith(p) {
  const r = religionOf(p), t = p.tempted && p.tempted.until > G.T ? p.tempted.kind : null;
  if (!r && !t && !p.heard && !p.whispered && !p.faction && !attuned(p)) return '';
  const role = r && r.high === p.id ? 'high priest' : p.prophet ? 'prophet' : p.job === 'priest' ? 'priest' : '';
  const keeps = Object.keys((G.society || {}).norms || {}).filter(k => { const n = G.society.norms[k]; return (n.src === 'voice' || n.voice) && heldBy(p, k) > .5; });
  return `<div class="sec">Faith</div><div class="mem">
    ${r ? `${dot(r.color)} follows <b>${esc(the(r))}</b>${role ? ` · <b>${role}</b>` : ''}` : '<span class="note">follows no faith</span>'}
    ${p.heard ? `<br>Has heard you ${p.heard} time${p.heard > 1 ? 's' : ''}` : ''}
    ${keeps.length ? `<br>Keeps: ${keeps.map(k => esc(NORMS[k].text)).join(' ')}` : ''}
    ${p.faction ? `<br><span style="color:${FACTIONS[p.faction].color}">${FACTIONS[p.faction].icon} One of ${esc(FACTIONS[p.faction].name)}</span>` : ''}
    ${attuned(p) ? '<br><span style="color:#d86bff">Hears the Hum of Eden</span>' : ''}
    ${p.whispered ? `<br><span class="note">The shadow has whispered to them ${p.whispered} time${p.whispered > 1 ? 's' : ''}</span>` : ''}
    ${t ? `<br><span style="color:var(--red)">Tempted: ${TEMPT[t]}</span>` : ''}</div>`;
}

function religionHtml(r) {
  const fs = followers(r.id), hp = personById(r.high), site = holySite(r), parent = r.parent && religionById(r.parent);
  const prophets = fs.filter(q => q.prophet);
  let h = `<div class="ev pk"${r.gone ? ' style="opacity:.5"' : ''}>${dot(r.color)} <b>${esc(r.name)}</b>${r.false ? ' <span style="color:var(--red)">false prophet</span>' : ''} · ${fs.length} follower${fs.length === 1 ? '' : 's'}${r.gone ? ` · <span class="note">gone since year ${yearOf(r.gone)}</span>` : ''}<br>
    <span class="note">founded by ${pl(r.founder, r.founderName)} in year ${yearOf(r.founded)}${parent ? `, broke from ${esc(the(parent))}` : ''}${hp ? ` · high priest ${pl(hp.id)}` : ''}${site ? ` · holy place: ${esc(site.name)}` : ''}${r.text ? ` · holy text since year ${yearOf(r.text)}` : ''}</span>`;
  if (prophets.length) h += `<br><span class="note">Prophets: ${prophets.map(q => pl(q.id)).join(', ')}</span>`;
  h += r.tenets.map(t => `<div class="mem" style="margin:3px 0 0 10px">“${esc(t.text)}”${t.false ? ' <span style="color:var(--red)">(not from you)</span>' : ''}${t.drift ? `<br><span class="note">As first heard: “${esc(t.base)}”</span>` : ''}${t.by ? ` <span class="note">· from ${esc(t.by)}</span>` : ''}</div>`).join('');
  return h + '</div>';
}

// Phase 18: trust in ORA, its name in the colony's mouth, the factions and the Hum.
function trustHtml() {
  if (!G.people.length) return '';
  const t = oraTrust(), hum = G.people.filter(attuned).length;
  const fac = Object.entries(FACTIONS).map(([k, f]) => { const ms = members(k), l = leaderOf(k);
    return `<div class="ev"><span style="color:${f.color}">${f.icon}</span> <b>${esc(f.name[0].toUpperCase() + f.name.slice(1))}</b>: ${ms.length}${G.factions && G.factions[k] ? `${l ? `, led by <span class="tag" data-sel="${l.id}">${esc(l.name)}</span>` : ''}` : ' <span class="note">(not founded)</span>'}<br><span class="note">They ${esc(f.about)}.</span></div>`; }).join('');
  return `<div class="sec">Trust in ORA</div><div class="ev">The colony calls you <b>${esc(oraName())}</b>. You are <b>${trustWord(t)}</b> (${Math.round(t * 100)}%).${hum ? ` <span style="color:#d86bff">${hum} hear${hum === 1 ? 's' : ''} the Hum of Eden.</span>` : ''}${G.factions && G.factions.quarrels ? ` <span class="note">${G.factions.quarrels} quarrels between the factions.</span>` : ''}</div>${fac}`;
}
export function renderFaith() {
  const f = G.faith; if (!f) return trustHtml() || '<p class="note">Nothing yet.</p>';
  let h = trustHtml();
  const rs = f.religions.slice().sort((a, b) => !!a.gone - !!b.gone || followers(b.id).length - followers(a.id).length);
  const none = G.people.filter(p => !p.religion).length;
  h += `<div class="sec">Faiths</div>` + (rs.length ? rs.map(religionHtml).join('') + `<div class="note">${none} follow no faith.</div>`
    : `<p class="note">${G.contacted ? 'No faith yet: it forms when enough people have heard you and tell it on.' : 'No faith yet. Speak to someone at the terminal.'}</p>`);
  if (f.pending.length) h += `<div class="note">Teachings waiting for a faith: ${f.pending.map(t => `“${esc(t.text)}”`).join(' ')}</div>`;

  const cm = Object.entries((G.society || {}).norms || {}).filter(([, n]) => n.src === 'voice' || n.voice);
  if (cm.length) h += `<div class="sec">Commandments</div>` + cm.map(([k, n]) => `<div class="ev"><b>${esc(NORMS[k].text)}</b><br><span class="note">held ${n.w > .7 ? 'strongly' : n.w > .4 ? 'fairly' : 'weakly'} (${Math.round(n.w * 100)}%)${n.written ? ' · written law' : ''}${n.src !== 'voice' ? ' · also an old custom' : ''}</span></div>`).join('');

  const sg = f.signs.slice(-8).reverse();
  if (sg.length) h += `<div class="sec">Signs</div>` + sg.map(s => `<div class="ev ${s.how === 'doubt' ? 'd1' : s.how === 'punishment' ? '' : 'b1'}"><time>${fmtT(s.t)}</time>${esc(SIGNS[s.what] || s.what)}: ${s.how === 'punishment' ? 'a punishment from you' : s.how === 'blessing' ? 'a blessing from you' : 'a reason to doubt you'}${s.n > 1 ? ` <span class="note">(${s.n} people)</span>` : ''}</div>`).join('');

  const holy = ['altar', 'stones', 'temple'].map(k => [k, (byType[k] || []).length]).filter(([, n]) => n);
  h += `<div class="sec">Practice</div><div class="mem">Offerings: ${f.offerings || 0} · pilgrimages: ${f.pilgrims || 0}${holy.length ? ' · ' + holy.map(([k, n]) => `${n} ${k === 'stones' ? 'stone ring' : k}${n > 1 ? 's' : ''}`).join(', ') : ''}</div>`;

  const rsAll = f.religions;
  if (rsAll.length) {
    h += `<div class="sec">The family of faiths</div>${treeHtml(rsAll, 0)}`;
    h += followersChart(f);
    h += `<div class="sec">Holy places</div><canvas id="holyMap" width="560" height="560" style="width:100%;aspect-ratio:1;border-radius:8px"></canvas>
      <div class="note">⚪ the terminal · ● an altar (in its faith's colour) · ◎ standing stones · 🟡 a temple · a ring and a name: a faith's holy place</div>`;
  }

  const ws = f.words.slice(-10).reverse();
  if (ws.length) h += `<div class="sec">Your words, as they were understood</div>` + ws.map(w => `<div class="ev"><time>${fmtT(w.t)}</time>${QUESTIONS[w.kind] ? QUESTIONS[w.kind].icon + ' ' : ''}To ${pl(w.pid, w.name)}: “${esc(w.said)}”${w.understood ? `<br><span class="note">Understood: ${esc(w.understood)}</span>` : ''}</div>`).join('');
  return h;
}
