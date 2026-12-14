// The Society tab (ROADMAP Phase 3): leaders, the village project, customs and laws, cases, houses and feuds,
// festivals, stories, places and paintings. Plus the society lines of the Colonist tab.
import { esc } from '../core/util.js';
import { fmtT, yearOf, SEASONS } from '../core/time.js';
import { G, age, ageY, personById } from '../state.js';
import { NORMS, PROJECTS, PUNISH, FESTIVALS } from '../data/society.js';
import { roleOf, repWord, repOf, leaders, openCases } from '../sim/society.js';
import { clanList, clanName, clanRel, feuds, anyone, heirOf, livingDescendants } from '../sim/clans.js';
import { storyText, storyTitle, placeName, storiesOf } from '../sim/culture.js';

const pl = q => q && q.alive !== false && personById(q.id) ? `<span class="link" data-sel="${q.id}">${esc(q.name)}</span>` : q ? esc(q.name) + ' <span class="note">†</span>' : '—';
const dot = c => `<span style="color:${c};font-size:14px">●</span>`;

// Extra lines for the Colonist tab.
export function villagerSociety(p) {
  const c = G.clans && G.clans[p.clan];
  const gp = [...new Set(p.parents.map(anyone).filter(Boolean).flatMap(q => (q.parents || []).map(anyone).filter(Boolean)))];
  const heir = heirOf(p), role = roleOf(p), desc = livingDescendants(p).length;
  const st = storiesOf(p);
  return `<div class="sec">House and standing</div><div class="mem">
    ${c ? `${dot(c.color)} <b>${esc(c.name)}</b>` : '<span class="note">no house</span>'} · generation ${p.gen || 0}${role ? ` · <b>${role}</b>` : ''}<br>
    Standing: ${repWord(p)} (${Math.round(repOf(p))})${p.duty > G.T ? ` · <span style="color:var(--red)">punished: works as ${esc(p.dutyJob)} for the village</span>` : ''}<br>
    Grandparents: ${gp.map(pl).join(', ') || '—'}${desc ? `<br>Living descendants: ${desc}` : ''}<br>
    Heir: ${heir ? pl(heir) : '—'}</div>
    ${st.length ? `<div class="sec">Stories they know</div>${st.slice(-3).map(s => `<div class="mem"><b>${esc(storyTitle(s))}</b>: ${esc(storyText(s))}</div>`).join('')}` : ''}`;
}

export function renderSociety() {
  const s = G.society, cu = G.culture; if (!s || !cu) return '<p class="note">Nothing yet.</p>';
  const chief = personById(s.chief);
  const stage = ['A band led by its elders', 'A village with a chief', 'A village ruled by the chief and the council of the houses'][s.stage];
  const L = leaders();
  let h = `<div class="ev"><b>${esc(cu.village || 'The village')}</b> · ${stage}${chief ? ` · chief ${pl(chief)} since year ${yearOf(s.since)}` : ''}</div>`;
  h += `<div class="mem">${s.stage === 2 ? 'Council' : s.stage === 1 ? 'Chief and elders' : 'Elders'}: ${L.map(p => pl(p) + (p.clan ? ' ' + dot(G.clans[p.clan].color) : '')).join(', ') || '—'}</div>`;
  if (s.project) h += `<div class="ev f1">They ask everyone to put first: <b>${esc(PROJECTS[s.project.k].label)}</b> <span class="note">since ${fmtT(s.project.t).slice(0, -6)}${s.project.by === 'council AI' ? ' · decided by their own minds' : ''}</span>${s.project.why ? `<br><i>${esc(s.project.why)}</i>` : ''}</div>`;
  if (s.speech) h += `<div class="mem">“${esc(s.speech)}”</div>`;
  const past = s.chiefs.slice(0, -1).reverse().slice(0, 5);
  if (past.length) h += `<div class="note">Earlier chiefs: ${past.map(c => `${esc(c.name)} (${yearOf(c.t)}–${c.end ? yearOf(c.end) : '?'})`).join(', ')}</div>`;

  const norms = Object.entries(s.norms);
  h += `<div class="sec">Customs and laws</div>` + (norms.length ? norms.map(([k, n]) => `<div class="ev"><b>${esc(NORMS[k].text)}</b><br><span class="note">${n.written ? 'written law since year ' + yearOf(n.written) : 'custom since year ' + yearOf(n.t)} · held ${n.w > .7 ? 'strongly' : n.w > .4 ? 'fairly' : 'weakly'} (${Math.round(n.w * 100)}%)${n.src !== 'custom' ? ' · set by the ' + n.src : ''}</span></div>`).join('') : '<p class="note">No customs yet: they come from the first wrongs and hard times.</p>');

  const cases = s.cases.slice(-8).reverse();
  if (cases.length) h += `<div class="sec">Cases</div>` + cases.map(c => `<div class="ev ${c.verdict === 'exile' ? 'd1' : ''}"><time>${fmtT(c.t)}</time>${esc(c.an)}: ${esc(c.kind)}${c.item ? ` (${c.n || 1} ${esc(c.item)})` : ''}${c.bn ? ' against ' + esc(c.bn) : ''}${c.about ? ` – “${esc(c.about)}”` : ''} · ${c.proven ? 'seen' : 'unseen'}<br>${c.open ? '<span class="note">waiting for judgement</span>' : `<b>${esc(PUNISH[c.verdict].label)}</b> by the ${esc(c.by || '')}${c.why ? ` – <i>${esc(c.why)}</i>` : ''}`}</div>`).join('');
  if (s.hidden) h += `<div class="note">${s.hidden} thefts nobody saw.</div>`;

  const cl = clanList();
  h += `<div class="sec">Houses</div>` + (cl.length ? cl.map(c => {
    const bad = cl.filter(o => o.id !== c.id && clanRel(c.id, o.id) <= -30).map(o => esc(o.name));
    const good = cl.filter(o => o.id !== c.id && clanRel(c.id, o.id) >= 30).map(o => esc(o.name));
    return `<div class="ev">${dot(c.color)} <b>${esc(c.name)}</b> · ${c.n} living · head ${c.head ? pl(c.head) : '—'} <span class="note">founded year ${yearOf(c.founded)}${c.parent ? ', branch of the ' + esc(clanName(c.parent)) : ''}</span>${bad.length ? `<br><span style="color:var(--red)">Feuding with ${bad.join(', ')}</span>` : ''}${good.length ? `<br><span class="note">Close to ${good.join(', ')}</span>` : ''}</div>`;
  }).join('') : '<p class="note">The children of the first five found houses when they come of age.</p>');

  if (cu.festivals.length) h += `<div class="sec">Festivals</div>` + cu.festivals.map(f => `<div class="ev b1"><b>${esc(f.name)}</b> · ${SEASONS[f.season]} day ${f.day + 1} · ${esc(FESTIVALS[f.kind].why)} <span class="note">held ${f.held} times</span></div>`).join('');
  const sts = cu.stories.slice().reverse();
  if (sts.length) h += `<div class="sec">Stories</div>` + sts.slice(0, 12).map(st => `<div class="ev ${st.lost ? '' : 'pk'}"${st.lost ? ' style="opacity:.5"' : ''}><b>${esc(storyTitle(st))}</b> <span class="note">year ${yearOf(st.t)} · told ${st.told} times${st.changed ? `, changed ${st.changed}` : ''}${st.written ? ' · written down' : ''}${st.lost ? ' · forgotten' : ''}</span><br>${esc(storyText(st))}${st.changed ? `<br><span class="note">At first: ${esc(storyText(st, true))}</span>` : ''}</div>`).join('');
  const places = cu.places.filter(p => p.name);
  if (places.length) h += `<div class="sec">Places</div><div>${places.map(p => `<span class="tag" title="named by ${esc(p.by)} in year ${yearOf(p.t)}">${esc(placeName(p))}</span>`).join('')}</div>`;
  if (cu.art.length) h += `<div class="sec">Paintings</div>` + cu.art.slice(-5).reverse().map(a => `<div class="mem">${esc(a.by)}: ${esc(a.text)} <span class="note">year ${yearOf(a.t)}</span></div>`).join('');
  if (G.trades) h += `<div class="note" style="margin-top:8px">${G.trades} trades so far.</div>`;
  return h;
}
