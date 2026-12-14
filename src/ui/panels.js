// The side panel: shrine inbox and conversation, and the Colonist / People / Village / Society / Knowledge / Chronicle / Options tabs.
import { wreckLeft, metalToSpare, PLATE } from '../sim/sites.js';
import { clamp, esc } from '../core/util.js';
import { SEASONS, fmtT, yearOf, seasonIdx, doyOf, hourOf, isNight, sunrise, sunset, temperature } from '../core/time.js';
import { G, ui, age, ageY, personById, memText } from '../state.js';
import { BUILDINGS, LEVELS } from '../data/registry.js';
import { KNOWLEDGE, ERAS } from '../data/knowledge.js';
import { techStatus, eraReached, eraIndex } from '../sim/research.js';
import { earthWord } from '../sim/earth.js';
import { fxText } from '../sim/tech.js';
import { villageKnows } from '../sim/tech.js';
import { liveCamps, campTitle, bestBoat } from '../sim/explore.js';
import { CAMPS } from '../data/world.js';
import { priceBoard } from '../sim/market.js';
import { marketDay } from '../sim/trade.js';
import { byType } from '../world/objects.js';
import { homeOf } from '../sim/people.js';
import { residents, HUT_CAP } from '../sim/housing.js';
import { foodYears } from '../sim/food.js';
import { JOBS } from '../sim/planner.js';
import { topSkills } from '../sim/skills.js';
import { ILLNESSES, healthCounts } from '../sim/health.js';
import { animalCounts, herdGoal } from '../sim/ecology.js';
import { activeEvents, DISASTERS } from '../sim/disasters.js';
import { actLabel } from '../sim/actions.js';
import { ai, initAI } from '../ai/client.js';
import { startConvo, endConvo, sendToPerson } from '../ai/shrine.js';
import { storage, deleteSave } from '../persist/storage.js';
import { $, toast, ask } from './dom.js';
import { TS as TS_ } from '../core/util.js';
import { drawPerson } from '../render/sprites.js';
import { saveWorld } from './save.js';
import { renderSociety, villagerSociety } from './society-panel.js';
import { renderFaith, villagerFaith, drawHolyMap } from './faith-panel.js';
import { renderHistory, catChips, drawThenNow } from './history-panel.js';
import { chartHover } from './charts.js';
import { CATS, catOf } from '../sim/history.js';
import { renderWorld, drawMini, drawBig, openMap } from './world-panel.js';
import { BUDGETS, KINDS, recent, budget } from '../ai/budget.js';
import { assignTiers, tierCounts } from '../ai/tiers.js';
// How the AI budget was spent (Options tab).
function aiUseText(){
  const r=recent(10),tot=Object.values(r).reduce((a,b)=>a+b,0),tc=tierCounts();
  const ref=Object.values(budget.refused).reduce((a,b)=>a+b,0);
  return `Minds: ${tc.key} key · ${tc.aware} aware · ${tc.routine} routine<br>AI calls in the last 10 minutes: ${tot}${tot?' ('+Object.entries(r).map(([k,n])=>`${KINDS[k]?KINDS[k].label:k} ${n}`).join(', ')+')':''}${ref?`<br><span class="note">${ref} calls left to the rules to stay within budget</span>`:''}`;
}
import { QUESTIONS } from '../data/faith.js';
import { snd, saveSound, wake } from '../audio/sound.js';
import { syncSoundBtn } from './chrome.js';

// How long the village could eat from what it has put by. Fewer children are born below three years.
function foodText() {
  const y = foodYears();
  const t = y >= 2 ? `<b>${Math.floor(y)} years</b>` : y >= 1 / 12 ? `<b>${Math.round(y * 12)} months</b>` : '<b>almost nothing</b>';
  return t + (y < .5 ? ' <span style="opacity:.7">(fewer children are born)</span>' : '');
}

export function selectP(id){ui.sel=id;setTab('vil');panel.force=true}
export function resetPanels(){lastHtml={};panel.force=true}

export const panel={force:true};let lastUI=0;export let lastHtml={};
export function setTab(t){const tb=$('tabBody');if(ui.tab!==t&&tb){tb.classList.remove('enter');void tb.offsetWidth;tb.classList.add('enter')}ui.tab=t;document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));panel.force=true;lastHtml={};if(t==='opt')renderOptions()}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.t));
const bar=(v,col)=>`<div class="bar"><i style="width:${clamp(v,0,100)}%;background:${col}"></i></div>`;
export function actText(p){if(p.asleep)return'Sleeping';if(p.held)return'Speaking with ORA';const a=p.cur;if(!a)return'Thinking';return actLabel(a)}
// The colonist card (Phase 9): a living portrait and need bars that glide, kept between updates so they can move;
// the rest of the card is redrawn only when it changes.
const NEEDS=[['food','Food','#e0a040','🍎'],['thirst','Water','#4aa8e8','💧'],['energy','Energy','#9a7be0','⚡'],['social','Company','#e87aa8','💬'],['health','Health','#6fcf7a','❤️'],['mood','Mood','#f2b84b','✨']];
const moodFace=p=>p.asleep?'😴':p.ill?'🤒':p.held?'🙏':p.mood>75?'😄':p.mood>50?'🙂':p.mood>28?'😐':'😢';
function needVal(p,k){return k==='health'?p.health:k==='mood'?p.mood:p.needs[k]}
function renderVillager(){
  const p=personById(ui.sel);const e=$('tabBody');
  if(!p){const h='<div class="vhead"><div class="vpic" style="display:grid;place-items:center;font-size:38px">👆</div><div><div class="vname">Pick someone</div><div class="note">Click a colonist on the map (they may jump), or open the People tab.</div></div></div><p class="note">Each one has needs, memories and opinions, and decides for themselves what to do. Double-click to follow one around.</p>';if(lastHtml.vil!==h){e.innerHTML=h;lastHtml.vil=h;e.dataset.vp=''}return}
  if(e.dataset.vp!==String(p.id)||!e.querySelector('#vRest')){
    e.dataset.vp=String(p.id);lastHtml.vil=null;
    e.innerHTML=`<div class="vhead"><canvas class="vpic" id="vpic" width="168" height="168" aria-hidden="true"></canvas><div style="min-width:0;flex:1"><div class="vname"><span id="vName"></span> <span class="mood" id="vMood"></span></div><div class="note" id="vWho"></div><span class="vact" id="vAct"></span><div class="vbtns"><button data-act="follow" id="vFollow">Follow</button><button data-act="call">🕯 Call</button></div></div></div>
    <div class="mem" id="vThought" style="margin-top:8px"></div><div class="note" id="vMind" style="margin-top:4px"></div>
    <div class="sec">Needs</div><div class="needs">${NEEDS.map(([k,l,c,ic])=>`<div><div class="lbl"><span>${ic} ${l}</span><span id="vn_${k}"></span></div><div class="bar" id="vb_${k}"><i style="width:0%;background-color:${c}"></i></div></div>`).join('')}</div><div id="vRest"></div>`;
  }
  const a=ageY(p),T=G.T;
  const st=[];if(p.ill)st.push('ill with '+ILLNESSES[p.ill.kind].name);else if(T<p.sickUntil)st.push('sick');if(p.injury)st.push('hurt');if(T<p.angryUntil)st.push('angry');if(T<p.dreadUntil)st.push('nightmares');if(p.curse)st.push('cursed');if(p.frail)st.push('frail');if(p.preg)st.push('pregnant');
  const set=(id,v)=>{const x=$(id);if(x&&x.textContent!==v)x.textContent=v};
  set('vName',p.name);set('vMood',moodFace(p));set('vWho',`${p.sex==='f'?'woman':'man'}${a<16?' (child)':''}, age ${a}`);
  set('vAct',actText(p)+(st.length?' · '+st.join(', '):''));set('vFollow',ui.follow===p.id?'Unfollow':'👁 Follow');
  set('vThought',p.thought?`“${p.thought}”`:'');$('vThought').style.fontStyle='italic';
  set('vMind',`Mind: ${{key:'key mind',aware:'aware',routine:'routine'}[p.tier||'routine']}${p.tierWhy&&p.tier!=='routine'?' · '+p.tierWhy:''}${p.tier==='routine'?' · follows the rules (AI goes to the people who matter most now)':''}`);
  for(const[k]of NEEDS){const v=clamp(needVal(p,k),0,100),b=$('vb_'+k);set('vn_'+k,String(Math.round(v)));if(b){const w=v.toFixed(0)+'%';if(b.firstChild.style.width!==w)b.firstChild.style.width=w;b.classList.toggle('low',v<20)}}
  const part=personById(p.partner);
  const fr=Object.entries(p.rel).map(([k,v])=>[personById(+k),v]).filter(([q])=>q).sort((x,y)=>y[1]-x[1]);
  const pl=q=>`<span class="link" data-sel="${q.id}">${esc(q.name)}</span>`;
  const h=`  <div class="sec">Family</div><div class="mem">Partner: ${part?pl(part):'none'}<br>Children: ${p.kids.map(personById).filter(Boolean).map(pl).join(', ')||'none'}<br>Parents: ${p.parents.map(personById).filter(Boolean).map(pl).join(', ')||'—'}</div>
  ${villagerSociety(p)}
  ${villagerFaith(p)}
  <div class="sec">Carrying</div><div>${Object.entries(p.inv).map(([k,v])=>`<span class="tag">${esc(k)} ${v}</span>`).join('')||'<span class="note">nothing</span>'}</div>
  <div class="sec">Character</div><div>${Object.entries(p.traits).map(([k,v])=>`<span class="tag">${k} ${Math.round(v*100)}</span>`).join('')}<span class="tag">faith ${Math.round(p.faith*100)}</span></div>
  <div class="sec">Work</div><div class="mem">${p.job&&JOBS[p.job]?'<b>'+esc(JOBS[p.job].label)+'</b> · '+esc(JOBS[p.job].why):age(p)<16?'too young to work':age(p)>=65?'too old to be given work':'no job yet'}</div>
  <div class="sec">Skills</div><div>${topSkills(p,4).map(s=>`<span class="tag">${esc(s.name)} · ${s.word}</span>`).join('')||'<span class="note">still learning everything</span>'}</div>
  ${Object.keys(p.hints||{}).length?`<div class="sec">Pondering</div><div>${Object.keys(p.hints).filter(k=>KNOWLEDGE[k]).map(k=>`<span class="tag" data-tech="${k}" style="border:1px solid var(--acc)">${esc(KNOWLEDGE[k].name)}</span>`).join('')}</div>`:''}
  <div class="sec">Knows how to</div><div>${p.know.map(k=>`<span class="tag" data-tech="${k}" style="cursor:pointer">${esc(KNOWLEDGE[k]?KNOWLEDGE[k].name:k)}</span>`).join('')||'<span class="note">nothing yet</span>'}</div>
  <div class="sec">Friends and rivals</div><div class="mem">${fr.slice(0,3).filter(x=>x[1]>5).map(([q,v])=>pl(q)+' ('+Math.round(v)+')').join(', ')||'—'}${fr.length&&fr[fr.length-1][1]<-5?'<br>Dislikes: '+fr.slice(-2).filter(x=>x[1]<-5).map(([q,v])=>pl(q)+' ('+Math.round(v)+')').join(', '):''}</div>
  ${p.beliefs.length?`<div class="sec">What they believe about the Voice</div>${p.beliefs.slice(-3).map(b=>`<div class="mem">${esc(b)}</div>`).join('')}`:''}
  ${(p.past||[]).length?`<div class="sec">Life so far</div>${p.past.slice(-6).reverse().map(x=>`<div class="mem">${esc(x.text)}${x.lesson?`<br><span class="note">Learned: ${esc(x.lesson)}</span>`:''}</div>`).join('')}`:''}
  <div class="sec">Memories</div>${p.mem.slice(-7).reverse().map(m=>`<div class="mem"${(m.imp||0)>=7?' style="border-left:2px solid var(--acc)"':''}>${esc(memText(m))}</div>`).join('')||'<div class="note">—</div>'}`;
  if(lastHtml.vil!==h){$('vRest').innerHTML=h;lastHtml.vil=h}
}
// The portrait moves every frame (called from main.js).
export function drawPortrait(tm){
  if(ui.tab!=='vil')return;const c=$('vpic');if(!c)return;const p=personById(ui.sel);if(!p)return;
  const x=c.getContext('2d'),k=2.7;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,c.width,c.height);
  x.setTransform(k,0,0,k,c.width/2-p.x*TS_*k,c.height*.9-p.y*TS_*k);drawPerson(x,p,tm,false);x.setTransform(1,0,0,1,0,0);
}
let pplFilter='';
function renderPeople(){
  const e=$('tabBody');
  if(!e.querySelector('#pf')){e.innerHTML='<input id="pf" placeholder="Search by name…" style="width:100%;background:#0a120d;border:1px solid var(--line);border-radius:8px;padding:7px 10px;margin-bottom:8px"><div id="pl"></div>';$('pf').value=pplFilter;$('pf').oninput=()=>{pplFilter=$('pf').value;listPeople()}}
  listPeople();
}
function listPeople(){
  const f=pplFilter.toLowerCase();let list=G.people.filter(p=>!f||p.name.toLowerCase().includes(f)).sort((a,b)=>age(b)-age(a));const tot=list.length;list=list.slice(0,150);
  const h=list.map(p=>`<div class="pr" data-sel="${p.id}"><span>${esc(p.name)} <small>${p.sex==='f'?'♀':'♂'} ${ageY(p)}</small></span><small>${esc(actText(p))}</small></div>`).join('')+(tot>150?`<div class="note">…and ${tot-150} more. Use search.</div>`:'');
  const pl=$('pl');if(pl&&lastHtml.ppl!==h){pl.innerHTML=h;lastHtml.ppl=h}
}
// What stands, and how far each kind has been rebuilt (Phase 20).
function buildingsSec(){
  const row=t=>{const L=LEVELS[t],n=L.map(()=>0);for(const o of byType[t]||[])n[Math.min(L.length-1,o.lvl||0)]++;return n.map((k,l)=>k?k+' '+L[l].label+(k>1&&!/s$/.test(L[l].label)?'s':''):'').filter(Boolean).join(', ')};
  const out=[['Homes','hut'],['Stores','storage'],['Water','well'],['Market','market']].map(([h,t])=>{const r=row(t);return r?`${h}: ${esc(r)}`:''}).filter(Boolean);
  const oth=['fire','altar','stones','temple','gate','rover','beacon','shipyard'].filter(t=>(byType[t]||[]).length).map(t=>`${(byType[t]).length} ${BUILDINGS[t].label.toLowerCase()}`);
  if(oth.length)out.push('Also: '+esc(oth.join(', ')));
  return `<div class="ev">${out.join('<br>')||'Nothing built yet.'}</div>`;
}
// What is left to salvage (Phase 14). Ship parts are kept for the machines of Phase 15.
function wreckSec(){
  const w=wreckLeft(),n=(byType.wreck||[]).filter(o=>o.metal>0).length,sh=(byType.hut||[]).filter(o=>o.mat==='metal'&&!o.lvl).length;
  return `<div class="ev">Hull metal left <b>${w.metal}</b> in ${n} piece${n===1?'':'s'} · ship parts <b>${w.parts}</b><br>Hull-plate shelters: <b>${sh}</b>${metalToSpare()<PLATE.metal?' · the last metal is kept for machines':''}</div>`;
}
function renderVillage(){
  const e=$('tabBody'),T=G.T,sea=seasonIdx(T),tp=temperature(T);
  const cnt=t=>(byType[t]||[]).length;
  let st={};for(const o of byType.storage||[])for(const k in o.inv)st[k]=(st[k]||0)+o.inv[k];
  const sites=(byType.site||[]).map(s=>{const need=Object.entries(s.need).map(([k,v])=>`${k} ${s.have[k]||0}/${v}`).join(', ');const who=s.forIds.map(i=>personById(i)).filter(Boolean).map(q=>q.name).join(', ');const lv=s.extra&&s.extra.lvl&&LEVELS[s.kind]?LEVELS[s.kind][s.extra.lvl].label:null;return `<div class="ev"><b>${esc(lv?lv[0].toUpperCase()+lv.slice(1):(BUILDINGS[s.kind]||{label:s.kind}).label)}</b>${s.replaces?' (rebuilt better)':''} · ${Math.round(s.prog*100)}% built<br><span class="note">${esc(need)}${who?' · for '+esc(who):''}</span></div>`}).join('')||'<p class="note">No open building tasks.</p>';
  const fires=(byType.fire||[]).map(f=>f.fuel>0?`lit (${Math.round(f.fuel)}h)`:'out').join(', ')||'none';
  const homeless=G.people.filter(p=>age(p)>=16&&!homeOf(p)).length;
  const h=`<div class="ev f1"><b>${SEASONS[sea]}</b>, day ${doyOf(T)%9+1} of 9 · ${Math.round(tp)}°C · ${isNight(T)?'night':'day'} (sun ${sunrise(T).toFixed(1)}–${sunset(T).toFixed(1)}h)</div>
  <div class="ev">Population <b>${G.people.length}</b> · homes <b>${cnt('hut')}</b> · homeless adults <b>${homeless}</b><br>Fires: ${fires}<br>Fields ${cnt('field')} · storage ${cnt('storage')}<br>Stored: ${Object.entries(st).map(([k,v])=>k+' '+v).join(', ')||'nothing'}<br>Food put by: ${foodText()}</div>
  ${troubles()}
  <h4 style="margin:10px 0 4px">The wreck of the Asterion</h4>${wreckSec()}
  <h4 style="margin:10px 0 4px">Work</h4>${work()}
  <h4 style="margin:10px 0 4px">Trade</h4>${tradeSec()}
  <h4 style="margin:10px 0 4px">Health and land</h4>${land()}
  <h4 style="margin:10px 0 4px">Buildings</h4>${buildingsSec()}
  <h4 style="margin:10px 0 4px">Building tasks</h4>${sites}
  <h4 style="margin:12px 0 4px">Homes</h4>${huts()}`;
  if(lastHtml.vg!==h){e.innerHTML=h;lastHtml.vg=h}
}
// Trade (Phase 12): prices, work camps over the water, what came home this year, the marketplace.
function tradeSec(){
  const M=G.market;if(!M)return '<p class="note">Nothing yet.</p>';
  const board=priceBoard().map(r=>{const cls=r.mult>=1.3?'short':r.mult<=.75?'plenty':'';return `<span class="price ${cls}" title="${r.have} in store or carried, the village wants about ${r.want}"><b>${esc(r.label)}</b> ×${r.mult.toFixed(1)}${r.trend>0?' ↑':r.trend<0?' ↓':''}</span>`}).join('');
  const camps=liveCamps().sort((a,b)=>b.last-a.last).slice(0,6).map(c=>{const out=G.world.parties.some(pt=>pt.kind==='camp'&&pt.target===c.k&&pt.good===c.good);const ago=Math.floor((G.T-c.last)/1440);
    return `<div class="ev">${CAMPS[c.good].icon} <b>${esc(campTitle(c))}</b> in ${esc(c.name)} · ${c.trips} trip${c.trips>1?'s':''}, ${Math.round(c.brought)} ${esc(c.good)} brought home<br><span class="note">${out?'a crew is there now':ago<36?`last crew ${ago} day${ago===1?'':'s'} ago`:`last crew ${Math.floor(ago/36)} year${ago>=72?'s':''} ago`}</span></div>`}).join('');
  const from=k=>Object.entries(M.imports[k]||{}).filter(([,n])=>n>0).map(([g,n])=>`${Math.round(n)} ${g.replace('_',' ')}`).join(', ');
  const imp=['camp','colony','ore'].filter(k=>M.imports[k]).map(k=>`<div>${{camp:'From work camps',colony:'From the colonies',ore:'Ore fetched'}[k]}: ${esc(from(k))}</div>`).join('');
  const mk=(byType.market||[]).length?`A marketplace stands${marketDay()?': <b>today is market day</b>':'; market day is the fifth day of each season'}.`:villageKnows('markets')?'The village knows markets; a marketplace will be built when it has 30 people.':'No marketplace yet (it takes the knowledge of markets).';
  const boat=bestBoat();
  return `<div class="prices">${board}</div><div class="note" style="margin:4px 0">Prices against normal: dear when the village is short, cheap when the sheds are full. They decide where work crews go and what traders bring home.</div>
  ${camps||`<p class="note">${boat?'No work camps yet: a crew goes over the water when the village is short of something the near lands have.':'Work camps over the water need a boat (rafts come with the knowledge of rafts).'}</p>`}
  ${imp?`<div class="ev">${imp}${M.year.camp||M.year.colony?`<div class="note">This year: ${Math.round((M.year.camp||0)+(M.year.colony||0)+(M.year.ore||0))} goods from beyond the sea.</div>`:''}</div>`:''}
  <p class="note">${mk}</p>`;
}
// Disasters now (sim/disasters.js).
function troubles(){
  const ev=activeEvents();if(!ev.length)return '';
  return `<div class="ev d1"><b>Hard times:</b> ${ev.map(e=>esc(DISASTERS[e.kind].name)+` (${Math.max(1,Math.ceil((e.until-G.T)/1440))} more day${Math.ceil((e.until-G.T)/1440)>1?'s':''})`).join(', ')}</div>`;
}
// Illness, animals, soil, discoveries (sim/health.js, ecology.js, learning.js).
function land(){
  const h=healthCounts(),an=animalCounts(),fl=byType.field||[];
  const tired=fl.filter(f=>(f.fert??1)<.4).length;
  const disc=(G.discoveries||[]).slice(-4).reverse().map(d=>`${esc(d.name)}: ${esc((KNOWLEDGE[d.k]||{name:d.k}).name.toLowerCase())}`).join(' · ');
  return `<div class="ev">Ill <b>${h.ill}</b> · hurt <b>${h.hurt}</b> · healers ${h.healers} · herbs stored ${h.herbs}<br>Deer ${an.deer} · rabbits ${an.rabbit}${herdGoal(G.T)?' <span class="note">(herds moving '+(seasonIdx(G.T)===3?'south':'north')+')</span>':''}<br>Worn-out fields: ${tired} of ${fl.length} · food spoiled so far: ${G.stats.spoiled||0}${disc?'<br>Discoveries: '+disc:''}</div>`;
}
// The planner's view (sim/planner.js): what the village needs and who does which job.
function work(){
  const v=G.village||{};const c={};for(const p of G.people)if(p.job)c[p.job]=(c[p.job]||0)+1;
  const jobs=Object.keys(JOBS).filter(k=>c[k]).map(k=>`<span class="tag">${esc(JOBS[k].label)} ${c[k]}</span>`).join('')||'<span class="note">nobody has a job yet</span>';
  const needs=(v.needs||[]).length?'Needs: '+esc(v.needs.join(', ')):'Nothing urgent.';
  const fs=v.foresight;const ahead=fs&&seasonIdx(G.T)<3?`<br>Winter in <b>${fs.daysToWinter}</b> days: ${fs.have} of ${fs.need} days of food per person will keep${fs.short?' <b>(not enough)</b>':''}`:'';
  const wood=v.wood?`<br>Wood put by: <b>${v.wood.have}</b> of ${v.wood.want} wanted${seasonIdx(G.T)>=2?' for winter':''}`:'';
  return `<div class="ev">${jobs}<br>${needs}${ahead}${wood}</div>`;
}
function huts(){
  const pl=q=>`<span class="link" data-sel="${q.id}">${esc(q.name)}</span>`;
  const rows=(byType.hut||[]).map(h=>{const rs=residents(h).sort((a,b)=>age(b)-age(a));const own=new Set(h.owners||[]);
    return `<div class="ev"><b>${rs.length}/${HUT_CAP}</b> ${rs.length?rs.map(q=>(own.has(q.id)?'<b>':'')+pl(q)+(own.has(q.id)?'</b>':'')+` <span class="note">${ageY(q)}</span>`).join(', '):'<span class="note">empty</span>'}</div>`}).join('');
  const out=G.people.filter(p=>age(p)>=16&&!homeOf(p));
  return (rows||'<p class="note">No huts yet.</p>')+(out.length?`<div class="ev d1">Without a home: ${out.map(pl).join(', ')}</div>`:'')+'<p class="note">Owners in bold. A hut holds at most 8 people.</p>';
}
// The research tree (Phase 2, step 16): every piece of knowledge by era, with what happened to it.
const TS={known:['known','#6fcf7a'],reach:['within reach','#f2b84b'],ripening:['not ready yet','#b59b5e'],rumour:['rumoured','#ff7ab8'],lost:['lost','#ff6b5b'],needs:['needs what this land lacks','#7d8a80'],far:['not yet','#56655b']};
function techDetail(k){
  const d=KNOWLEDGE[k],st=techStatus(k),r=st.r,who=G.people.filter(p=>p.know.includes(k));
  const lines=[];
  if(r.t&&!r.start)lines.push(`First worked out by <b>${esc(r.by||'?')}</b> in year ${yearOf(r.t)}${r.how&&r.how!=='doing'?' ('+esc({observing:'by watching the world',experiment:'by trying things out',voice:'after your words',reading:'from old tablets'}[r.how]||r.how)+')':''}.`);
  if(r.start)lines.push('Known since the landing.');
  if(r.re)lines.push(`Lost and found again ${r.re} time${r.re>1?'s':''}.`);
  if(r.lost)lines.push(`<span style="color:var(--red)">Lost in year ${yearOf(r.lost)}: the last who knew it died.</span>${r.written?' It is written on old tablets.':''}`);
  else if(r.written)lines.push('Written down on clay tablets.');
  if(r.rumour&&!st.knowers)lines.push('<span style="color:var(--pink)">Rumoured: ORA once spoke of it, and the story is still told.</span>');
  if(d.needs)lines.push(`Needs ${esc(d.needs)}, which is not found on this land.`);
  if(st.s==='ripening')lines.push(`<span style="color:#b59b5e">Some know what it builds on, but it needs ${esc(st.why)}.</span>`);
  const fx=fxText(k);
  return `<div class="ev" style="border-left:3px solid ${TS[st.s][1]};padding-left:8px"><b>${esc(d.name)}</b> <span class="note">${ERAS[d.era]} · ${TS[st.s][0]}</span><br>${esc(d.desc)}
  ${d.prereq.length?`<br><span class="note">Builds on: ${d.prereq.map(q=>esc(KNOWLEDGE[q].name)).join(', ')}</span>`:''}
  ${fx.length?`<br>Effect: ${esc(fx.join('; '))}`:''}${d.later?(d.later.startsWith('does: ')?`<br>Effect: ${esc(d.later.slice(6))}`:`<br><span class="note">Later: ${esc(d.later)}</span>`):''}
  ${lines.length?'<br>'+lines.join('<br>'):''}
  ${who.length?`<br>Known by ${who.length}: ${who.slice(0,12).map(p=>`<span class="tag" data-sel="${p.id}">${esc(p.name)}</span>`).join('')}${who.length>12?' …':''}`:''}</div>`;
}
function renderTree(){
  const e=$('tabBody');
  const all=Object.keys(KNOWLEDGE).map(k=>[k,techStatus(k)]);
  const n=s=>all.filter(([,t])=>t.s===s).length;
  const ei=eraIndex();
  const head=`<div class="ev">Era reached: <b>${eraReached()}</b>${ei.first>ei.e?` <span class="note">(first steps into the ${ERAS[ei.first]})</span>`:''} · known <b>${n('known')}</b> of ${all.length} · within reach ${n('reach')} · lost ${n('lost')} · rumoured ${n('rumour')}</div>
  <div class="ev">Memory of Earth: <b>${earthWord()}</b>${G.earthBooks&&Object.keys(G.earthBooks).length?` · written down: ${Object.keys(G.earthBooks).map(k=>esc(KNOWLEDGE[k].name)).join(', ')}`:''}</div>
  <div class="note">${Object.values(TS).map(([w,c])=>`<span style="color:${c}">●</span> ${w}`).join(' &nbsp;')}. Tap one for details.</div>`;
  const det=ui.tech&&KNOWLEDGE[ui.tech]?techDetail(ui.tech):'';
  const eras=ERAS.map((name,i)=>{
    const items=all.filter(([k])=>KNOWLEDGE[k].era===i).map(([k,t])=>`<span class="tag" data-tech="${k}" style="cursor:pointer;border:1px solid ${TS[t.s][1]};${t.s==='far'||t.s==='needs'?'opacity:.55;':''}${ui.tech===k?'background:rgba(242,184,75,.25)':''}">${esc(KNOWLEDGE[k].name)}${t.knowers?` <span class="note">${t.knowers}</span>`:''}</span>`).join('');
    return `<div class="sec">${name}</div><div>${items}</div>`;
  }).join('');
  const myths=(G.myths||[]).slice(-3).reverse().map(m=>`<div class="ev pk"><time>${fmtT(m.t)}</time>${esc(m.name)} tells: “${esc(m.text||'')}”</div>`).join('');
  const h=head+det+eras+(myths?'<div class="sec">Myths</div>'+myths:'');
  if(lastHtml.tree!==h){e.innerHTML=h;lastHtml.tree=h}
}
function renderChron(){
  const cat=ui.chrCat||'all';
  const e=$('tabBody');const h=catChips(cat,'data-ccat')+G.chron.filter(c=>cat==='all'||catOf(c.text,c.kind)===cat).slice(-150).reverse().map(c=>`<div class="ev ${c.kind==='d1'?'d1':c.kind==='b1'?'b1':c.kind==='f1'?'f1':c.kind==='dv'?'dv':c.kind==='pk'?'pk':''}"><time>${fmtT(c.t)}</time>${esc(c.text)}</div>`).join('')||'<p class="note">Nothing yet.</p>';
  if(lastHtml.chr!==h){e.innerHTML=h;lastHtml.chr=h}
}
export function renderOptions(){
  const s=G.set,e=$('tabBody');
  e.innerHTML=`<div class="opt"><span>Fertility<br><span class="note">how often couples have children</span></span><span><input type="range" min="0.3" max="4" step="0.1" value="${s.fert}" data-o="fert"> <b id="o_fert">${s.fert}×</b></span></div>
  <div class="opt"><span>How often minds think<br><span class="note">game hours between thoughts</span></span><span><input type="range" min="1" max="12" step="1" value="${s.think}" data-o="think"> <b id="o_think">${s.think}h</b></span></div>
  <div class="opt"><span>AI minds</span><input type="checkbox" ${s.ai?'checked':''} data-o="ai"></div>
  <div class="opt"><span>Key minds<br><span class="note">people who think with the AI at full pace</span></span><span><input type="range" min="2" max="20" step="1" value="${s.keyMinds}" data-o="keyMinds"> <b id="o_keyMinds">${s.keyMinds}</b></span></div>
  <div class="opt"><span>AI budget<br><span class="note">calls a minute; your words always go through</span></span><span><input type="range" min="0" max="${BUDGETS.length-1}" step="1" value="${Math.max(0,BUDGETS.indexOf(s.aiBudget))}" data-o="aiBudgetI"> <b id="o_aiBudgetI">${s.aiBudget}/min</b></span></div>
  <div class="mem" id="aiUse">${aiUseText()}</div>
  <div class="opt"><span>Names above colonists</span><input type="checkbox" ${s.tags?'checked':''} data-o="tags"></div>
  <div class="opt"><span>Day and night</span><input type="checkbox" ${s.night?'checked':''} data-o="night"></div>
  <div class="opt"><span>Slow to ×1 when someone calls ORA</span><input type="checkbox" ${s.autoSlow?'checked':''} data-o="autoSlow"></div>
  <div class="opt"><span>Siblings may pair<br><span class="note">needed for the first generation</span></span><input type="checkbox" ${s.kin?'checked':''} data-o="kin"></div>
  <div class="sec">Sound</div><div class="note">Birds, wind and the river, a quiet tune that changes with the seasons, and a sound for big moments. Kept in this browser, not in the save. V turns it on and off.</div>
  <div class="opt"><span>Sound</span><input type="checkbox" ${snd.on?'checked':''} data-snd="on"></div>
  ${[['vol','Volume'],['music','Music'],['amb','Nature'],['sfx','Effects']].map(([k,l])=>`<div class="opt"><span>${l}</span><span><input type="range" min="0" max="1" step="0.05" value="${snd[k]}" data-snd="${k}"> <b id="o_snd_${k}">${Math.round(snd[k]*100)}%</b></span></div>`).join('')}
  <div class="sec">Pop-up news</div><div class="note">Which kinds of news pop up at the bottom of the screen (everything stays in the Chronicle and the History tab).</div>
  ${Object.entries(CATS).map(([k,c])=>`<div class="opt"><span>${c.icon} ${esc(c.label)}</span><input type="checkbox" ${(s.mute||[]).includes(k)?'':'checked'} data-mute="${k}"></div>`).join('')}
  <div class="opt"><span>Autosave</span><input type="checkbox" ${s.autosave?'checked':''} data-o="autosave"></div>
  <div style="display:flex;gap:8px;margin-top:14px"><button id="saveNow">Save now</button><span class="note" id="saveInfo" style="align-self:center">${storage.backend==='none'?'':'saved in '+storage.backend}</span><button id="resetW" style="margin-left:auto;border-color:#a44">Delete save and restart</button></div>
  <p class="note" style="margin-top:14px">At ×1 one day lasts 60 seconds. Controls: drag to move, wheel to zoom, F follows the selected person.</p>`;
  e.querySelectorAll('[data-o]').forEach(i=>i.oninput=()=>{const k=i.dataset.o;if(i.type==='checkbox')G.set[k]=i.checked;else if(k==='aiBudgetI'){G.set.aiBudget=BUDGETS[+i.value];$('o_aiBudgetI').textContent=G.set.aiBudget+'/min'}else{G.set[k]=+i.value;const lab=$('o_'+k);if(lab)lab.textContent=k==='fert'?i.value+'×':k==='keyMinds'?i.value:i.value+'h';if(k==='keyMinds')assignTiers()}if(k==='ai'&&G.set.ai&&!ai.sample)initAI()});
  e.querySelectorAll('[data-snd]').forEach(i=>i.oninput=()=>{const k=i.dataset.snd;if(k==='on'){snd.on=i.checked;if(snd.on)wake();syncSoundBtn()}else{snd[k]=+i.value;$('o_snd_'+k).textContent=Math.round(snd[k]*100)+'%'}saveSound()});
  e.querySelectorAll('[data-mute]').forEach(i=>i.onchange=()=>{const k=i.dataset.mute,m=(G.set.mute||[]).filter(x=>x!==k);if(!i.checked)m.push(k);G.set.mute=m});
  $('saveNow').onclick=async()=>{const ok=await saveWorld();toast(ok?'World saved.':'Could not save the world.');const i=$('saveInfo');if(i)i.textContent=ok?'saved in '+storage.backend:''};
  $('resetW').onclick=async()=>{if(await ask({title:'Start over?',text:'The saved world and everyone in it will be gone for good. A new landing waits.',ok:'Delete and restart',cancel:'Keep my world',danger:true,icon:'🌋'})&&ui.restart)ui.restart()};
}
chartHover($('tabBody'));
$('tabBody').addEventListener('input',e=>{if(e.target.id==='tnYear'){ui.tnIdx=+e.target.value;drawThenNow()}});
$('tabBody').addEventListener('pointerdown',e=>{
  const hc=e.target.closest('[data-hcat]');if(hc){ui.histCat=hc.dataset.hcat;panel.force=true;return}
  const cc=e.target.closest('[data-ccat]');if(cc){ui.chrCat=cc.dataset.ccat;panel.force=true;return}
  const s=e.target.closest('[data-sel]');if(s){selectP(+s.dataset.sel);return}
  if(e.target.id==='wmini'){openMap();return}const t=e.target.closest('[data-tech]');if(t){if(ui.tab!=='tree'){ui.tech=t.dataset.tech;setTab('tree')}else ui.tech=ui.tech===t.dataset.tech?null:t.dataset.tech;panel.force=true;lastHtml={};return}
  const b=e.target.closest('[data-act]');if(!b)return;const p=personById(ui.sel);if(!p)return;
  if(b.dataset.act==='follow')ui.follow=ui.follow===p.id?null:p.id;if(b.dataset.act==='call')startConvo(p.id);
});
/* shrine panel */
function renderShrine(){
  const ss=$('shrineState');ss.textContent=!G.shrineBuilt?'being raised…':G.contacted?'ORA is known':'silent';
  const ib=$('inbox');
  if(!G.shrineBuilt){ib.innerHTML='<div class="note">The terminal has no power yet. When the crew brings it back, you may speak to them here.</div>'}
  else{const list=G.inbox.slice(-20).reverse();const h=list.map(m=>`<div class="msg ${m.answered?'done':''}"><span class="who">${m.kind&&QUESTIONS[m.kind]&&m.kind!=='other'?`<span title="${QUESTIONS[m.kind].label}">${QUESTIONS[m.kind].icon}</span> `:''}${esc(m.name)}${m.at?` <span class="note">at ${esc(m.at)}</span>`:''}</span><span class="when">${fmtT(m.t)}</span><div>“${esc(m.text)}”</div>${!m.answered&&(personById(m.pid)||m.remote)?`<div class="row"><button data-ans="${m.id}">Answer</button></div>`:''}</div>`).join('')||'<div class="note">No messages yet. You can call someone to the terminal below.</div>';
    if(lastHtml.inbox!==h){ib.innerHTML=h;lastHtml.inbox=h}}
  ib.style.display=G.convo?'none':'flex';
  const sel=$('callSel');const opts=G.people.slice().sort((a,b)=>a.name.localeCompare(b.name));const sig=opts.map(p=>p.id).join(',')+'|'+(sel.dataset.sig||'');
  if(sel.dataset.sig!==opts.map(p=>p.id).join(',')){const cur=sel.value;sel.innerHTML=opts.map(p=>`<option value="${p.id}">${esc(p.name)} (${ageY(p)})</option>`).join('');sel.dataset.sig=opts.map(p=>p.id).join(',');if(cur&&G.pmap.has(+cur))sel.value=cur}
  $('callBtn').disabled=!G.shrineBuilt||!!ui.skip;
  document.querySelector('.callrow').style.display=G.convo?'none':'flex';
}
$('inbox').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-ans]');if(!b)return;const m=G.inbox.find(x=>x.id===+b.dataset.ans);if(m)startConvo(m.pid,m.remote)});
$('callBtn').onclick=()=>{const v=+$('callSel').value;if(v)startConvo(v)};
export function renderConvo(force){
  const c=G.convo,box=$('convo');box.classList.toggle('show',!!c);if(!c){return}
  const p=personById(c.pid);if(!p){endConvo(true);return}
  $('cvHead').textContent=c.arrived?`${p.name} stands at the terminal and listens.`:`${p.name} feels a pull toward the terminal and is walking there…`;
  const log=$('cvLog');
  const h=(c.arrived&&!c.hist.length?'<div class="b sys">Speak. They will tell you how they understood it.</div>':'')+c.hist.map(m=>`<div class="b ${m.who==='lord'?'lord':'p'}">${m.who==='lord'?'':'<b>'+esc(p.name)+':</b> '}${esc(m.text)}</div>`).join('')+(c.busy?'<div class="b sys">…</div>':'');
  if(lastHtml.cv!==h){log.innerHTML=h;lastHtml.cv=h;log.scrollTop=log.scrollHeight}
  $('cvIn').disabled=!c.arrived||c.busy;$('cvSend').disabled=!c.arrived||c.busy;
}
$('cvForm').onsubmit=e=>{e.preventDefault();const v=$('cvIn').value;if(!v.trim())return;$('cvIn').value='';sendToPerson(v)};
$('cvEnd').onclick=()=>endConvo();
export function uiTick(now){
  if(now-lastUI<250&&!panel.force)return;lastUI=now;panel.force=false;
  $('clk').textContent=`Year ${yearOf(G.T)} · ${SEASONS[seasonIdx(G.T)]} ${doyOf(G.T)%9+1}/9`;$('clk2').textContent=`${String(hourOf(G.T)).padStart(2,'0')}:${String(Math.floor(G.T%60)).padStart(2,'0')}`;
  renderShrine();if(G.convo)renderConvo();
  if(ui.tab==='opt'){const u=$('aiUse');if(u){const h=aiUseText();if(u.innerHTML!==h)u.innerHTML=h}}
  if(ui.tab==='vil')renderVillager();else if(ui.tab==='ppl')renderPeople();else if(ui.tab==='vg')renderVillage();else if(ui.tab==='chr')renderChron();else if(ui.tab==='tree')renderTree();else if(ui.tab==='soc'){const h=renderSociety();if(lastHtml.soc!==h){$('tabBody').innerHTML=h;lastHtml.soc=h}}else if(ui.tab==='fth'){const h=renderFaith();if(lastHtml.fth!==h){$('tabBody').innerHTML=h;lastHtml.fth=h;drawHolyMap()}}else if(ui.tab==='his'){const h=renderHistory();if(lastHtml.his!==h){$('tabBody').innerHTML=h;lastHtml.his=h;drawThenNow()}}else if(ui.tab==='wld'){const h=renderWorld();if(lastHtml.wld!==h){$('tabBody').innerHTML=h;lastHtml.wld=h}drawMini()}
  drawBig();
}
