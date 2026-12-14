// The Faith tab (ROADMAP Phase 4): religions and sects, their teachings as first heard and as told now,
// commandments, signs, holy places and offerings, and what the Lord said and how it was understood.
// Plus the faith lines of the Villager tab.
import { esc } from '../core/util.js';
import { fmtT, yearOf } from '../core/time.js';
import { G, personById } from '../state.js';
import { NORMS } from '../data/society.js';
import { byType } from '../world/objects.js';
import { QUESTIONS, SIGNS } from '../data/faith.js';
import { the, religionOf, religionById, followers, holySite, heldBy } from '../sim/faith.js';

const pl = (id, name) => personById(id) ? `<span class="link" data-sel="${id}">${esc(personById(id).name)}</span>` : esc(name || '?') + ' <span class="note">†</span>';
const dot = c => `<span style="color:${c};font-size:14px">●</span>`;
const TEMPT = { greed: 'greed', drink: 'drink', pride: 'pride', envy: 'envy', sloth: 'sloth', pink: 'the pink fruit', doubt: 'doubt' };

export function villagerFaith(p) {
  const r = religionOf(p), t = p.tempted && p.tempted.until > G.T ? p.tempted.kind : null;
  if (!r && !t && !p.heard && !p.whispered) return '';
  const role = r && r.high === p.id ? 'high priest' : p.prophet ? 'prophet' : p.job === 'priest' ? 'priest' : '';
  const keeps = Object.keys((G.society || {}).norms || {}).filter(k => { const n = G.society.norms[k]; return (n.src === 'voice' || n.voice) && heldBy(p, k) > .5; });
  return `<div class="sec">Faith</div><div class="mem">
    ${r ? `${dot(r.color)} follows <b>${esc(the(r))}</b>${role ? ` · <b>${role}</b>` : ''}` : '<span class="note">follows no faith</span>'}
    ${p.heard ? `<br>Has heard you ${p.heard} time${p.heard > 1 ? 's' : ''}` : ''}
    ${keeps.length ? `<br>Keeps: ${keeps.map(k => esc(NORMS[k].text)).join(' ')}` : ''}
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

export function renderFaith() {
  const f = G.faith; if (!f) return '<p class="note">Nothing yet.</p>';
  let h = '';
  const rs = f.religions.slice().sort((a, b) => !!a.gone - !!b.gone || followers(b.id).length - followers(a.id).length);
  const none = G.people.filter(p => !p.religion).length;
  h += `<div class="sec">Faiths</div>` + (rs.length ? rs.map(religionHtml).join('') + `<div class="note">${none} follow no faith.</div>`
    : `<p class="note">${G.contacted ? 'No faith yet: it forms when enough people have heard you and tell it on.' : 'No faith yet. Speak to someone at the shrine.'}</p>`);
  if (f.pending.length) h += `<div class="note">Teachings waiting for a faith: ${f.pending.map(t => `“${esc(t.text)}”`).join(' ')}</div>`;

  const cm = Object.entries((G.society || {}).norms || {}).filter(([, n]) => n.src === 'voice' || n.voice);
  if (cm.length) h += `<div class="sec">Commandments</div>` + cm.map(([k, n]) => `<div class="ev"><b>${esc(NORMS[k].text)}</b><br><span class="note">held ${n.w > .7 ? 'strongly' : n.w > .4 ? 'fairly' : 'weakly'} (${Math.round(n.w * 100)}%)${n.written ? ' · written law' : ''}${n.src !== 'voice' ? ' · also an old custom' : ''}</span></div>`).join('');

  const sg = f.signs.slice(-8).reverse();
  if (sg.length) h += `<div class="sec">Signs</div>` + sg.map(s => `<div class="ev ${s.how === 'doubt' ? 'd1' : s.how === 'punishment' ? '' : 'b1'}"><time>${fmtT(s.t)}</time>${esc(SIGNS[s.what] || s.what)}: ${s.how === 'punishment' ? 'a punishment from you' : s.how === 'blessing' ? 'a blessing from you' : 'a reason to doubt you'}${s.n > 1 ? ` <span class="note">(${s.n} people)</span>` : ''}</div>`).join('');

  const holy = ['altar', 'stones', 'temple'].map(k => [k, (byType[k] || []).length]).filter(([, n]) => n);
  h += `<div class="sec">Practice</div><div class="mem">Offerings: ${f.offerings || 0} · pilgrimages: ${f.pilgrims || 0}${holy.length ? ' · ' + holy.map(([k, n]) => `${n} ${k === 'stones' ? 'stone ring' : k}${n > 1 ? 's' : ''}`).join(', ') : ''}</div>`;

  const ws = f.words.slice(-10).reverse();
  if (ws.length) h += `<div class="sec">Your words, as they were understood</div>` + ws.map(w => `<div class="ev"><time>${fmtT(w.t)}</time>${QUESTIONS[w.kind] ? QUESTIONS[w.kind].icon + ' ' : ''}To ${pl(w.pid, w.name)}: “${esc(w.said)}”${w.understood ? `<br><span class="note">Understood: ${esc(w.understood)}</span>` : ''}</div>`).join('');
  return h;
}
