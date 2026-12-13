# ---- let X be mutable, facing, fishing at sea, prayers, AI context, village tab
rep("const X=o.x*TS+TS/2,Y=o.y*TS+TS-3,v=o.v;","let X=o.x*TS+TS/2;const Y=o.y*TS+TS-3,v=o.v;")
rep("function fail(p,a,msg){","function faceTo(p,o){if(o&&Math.abs(o.x+.5-p.x)>.05)p.face=o.x+.5<p.x?-1:1}\nfunction fail(p,a,msg){")
rep("    a.t+=dt;while(a.t>=gi.time&&","    faceTo(p,o);a.t+=dt;while(a.t>=gi.time&&")
rep("const st=objById.get(a.sid);if(!st||st.type!=='site')return true;\n","const st=objById.get(a.sid);if(!st||st.type!=='site')return true;faceTo(p,st);\n")
rep("const f=objById.get(a.fid);if(!f)return fail(p,a,'the field vanished');a.t+=dt;","const f=objById.get(a.fid);if(!f)return fail(p,a,'the field vanished');faceTo(p,f);a.t+=dt;")
rep("const f=objById.get(a.fid);if(!f)return true;a.t+=dt;if(a.t>=15){","const f=objById.get(a.fid);if(!f)return true;faceTo(p,f);a.t+=dt;if(a.t>=15){")
i=s.index("  case 'fish':{");j=s.index("  case 'hunt':{")
blk=s[i:j].replace("of shore)","of shore.concat(seaShore))").replace("a.t+=dt;if(a.t>=60){","if(!a.wf){a.wf=1;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]])if(isWat(tAt(Math.floor(p.x)+dx,Math.floor(p.y)+dy))){if(dx)p.face=dx;break}}\n    a.t+=dt;if(a.t>=60){")
s=s[:i]+blk+s[j:]
rep("rebuildIndex();centerOnShrine();\n}","rebuildIndex();centerOnShrine();genTasks();\n}")
# prayers
rep("G.inbox.push({id:G.nextId++,pid:p.id,name:p.name,text:txt,t:G.T,answered:false});","G.inbox=G.inbox.filter(m=>m.answered||m.pid!==p.id);G.inbox.push({id:G.nextId++,pid:p.id,name:p.name,text:txt,t:G.T,answered:false});p.lastPray=G.T;(p.prayed=p.prayed||[]).push(txt);if(p.prayed.length>14)p.prayed.shift();p.prayN=(p.prayN||0)+1;")
rep("if(G.shrineBuilt&&rnd()<.04+p.faith*.1)return[{a:'pray'}];","if(G.shrineBuilt&&G.T-(p.lastPray||-1e9)>1.5*DAY&&!G.inbox.some(m=>m.pid===p.id&&!m.answered)&&G.inbox.filter(m=>!m.answered).length<6&&rnd()<.05+p.faith*.12)return[{a:'pray'}];")
i=s.index("function prayerText(p){");j=s.index("function findSite(")
s=s[:i]+r'''function prayerText(p){
  const n=p.needs,T=G.T,c=[],say=(...t)=>t.forEach(x=>c.push(x)),N=p.prayN||0;
  const lastMsg=G.inbox.filter(m=>m.pid===p.id).length;
  if(n.thirst<40)say('Voice, my throat is dry. Please guide us to water.','We thirst, Voice. Hear us.');
  if(n.food<40)say('Voice, we are hungry. Is there food you can show us?','I am hungry, Voice. Please do not forget us.');
  if(p.cold)say('The cold bites us, Voice. How do we keep warm through this season?','Voice, my hands are numb. Will the cold ever leave?');
  if(T<p.sickUntil)say('Voice, my belly burns and I feel weak. Can you heal me?','I am sick, Voice. Is it a punishment?');
  if(T<p.angryUntil)say('An anger sits in me that I did not choose. Where does it come from, Voice?');
  if(T<p.dreadUntil)say('Terrible dreams visit me each night, Voice. What do they mean?','I am afraid to sleep, Voice. Something dark whispers in my dreams.');
  if(p.preg)say('A child grows in me, Voice. Will you watch over us?','I am to be a mother, Voice. Teach me what I should know.');
  if(T-p.lastBirth<4*DAY)say('A new child has come into the world, Voice. What should we teach them about you?','Thank you for the child, Voice. She/he is so small.');
  if(p.partner){const q=personById(p.partner);if(q&&p.mood>60)say(`${q.name} and I are happy together, Voice. Thank you.`,`Is it you who brought ${q.name} to me, Voice?`);if(q&&p.mood<35)say(`${q.name} and I are drifting apart. How should I mend it, Voice?`)}
  if(G.stats.deaths>0)say('Some of us have died, Voice. Where do they go?','Why must the old ones leave us, Voice?');
  if(p.mem.some(m=>/pink/i.test(m)))say('What is the pink tree, Voice? Is its fruit meant for us?','Some say the pink fruit is forbidden. Is it true, Voice?');
  if(p.mem.some(m=>/shadow/i.test(m)))say('A dark shadow whispers to us, Voice. Is it your enemy?','The purple shadow told me you keep secrets. Is that so, Voice?');
  if(p.mission)say(`You said something about "${p.mission.slice(0,70)}". I told the others. Did I understand you rightly, Voice?`);
  const se=seasonIdx(T);
  say(['The flowers are opening, Voice. Is this your doing?','The new green makes my heart light, Voice.'][N%2],['The long warm days are good, Voice. Will they last?','The sun is high and generous, Voice. Thank you.'][N%2],['The leaves turn red and gold, Voice. Why do they die so beautifully?','Autumn is here. Should we store food before the cold comes, Voice?'][N%2],['Snow covers the island, Voice. How long will this last?','Winter is hard, Voice. Please let us see spring again.'][N%2]);
  c.splice(c.length-4,4,[c[c.length-4],c[c.length-3],c[c.length-2],c[c.length-1]][se]);
  if(G.people.length>=6)say('There are many of us now, Voice. How should we live together?','Some of us quarrel, Voice. Teach us to be kind.');
  if(byType.hut&&byType.hut.length)say('We built homes, Voice. Do you see them?');
  if(lastMsg>0&&G.inbox.filter(m=>m.pid===p.id&&m.answered).length===0)say('I spoke to you before and you were silent. Are you still listening, Voice?');
  const deep=['Voice, are you there? We built this place for you.','What do you want from us, Voice?','Who made the island, Voice? What lies beyond the water?','Why do we have hunger and cold, Voice?','Are we alone in the world, Voice?','What is our purpose here, Voice?','Voice, show us how we should live.','Is there more than this island, Voice?'];
  say(deep[Math.min(deep.length-1,N+ (p.id%3))%deep.length],pick(deep));
  const rec=G.inbox.slice(-8).map(m=>m.text);const fresh=c.filter(x=>!(p.prayed||[]).includes(x)&&!rec.includes(x));
  return pick(fresh.length?fresh:c);
}
'''+s[j:]
rep("kid.carer=m.id;","kid.carer=m.id;")
# fallback replies vary
rep("function fallbackReply(p,t){return pick([","const FOLLOW=['But how do we know you are real?','What should we do about the cold?','Who made the pink tree?','May we ask you for help when we hunger?','Where did the first of us come from?','Should I tell the others everything?'];\nfunction fallbackReply(p,t){return pick([")
# AI context
rep("existing:{fire:hasObj('fire'),","earlierPrayers:(p.prayed||[]).slice(-4),insideHut:!!p.inside,feelingCold:!!p.cold,openBuildSites:(byType.site||[]).slice(0,5).map(s=>({id:s.id,kind:s.kind,progress:Math.round(s.prog*100)+'%',stillNeeds:Object.entries(s.need).map(([k,v])=>k+':'+Math.max(0,v-(s.have[k]||0))).filter(x=>!x.endsWith(':0')).join(' ')||'only labour'})),litFires:litFires().length,existing:{fire:hasObj('fire'),")
rep("home:p.home?'has a hut':'no hut'","home:homeOf(p)?'has a hut':'no hut'")
rep("A small green valley ringed by mountains that cannot be crossed. A river and lake (drinkable),","Eden: a small green island surrounded by salty sea (not drinkable, cannot be crossed, but fish can be caught from the shore). A river, lake and pond (drinkable). The year has 36 days in four seasons of 9: winter is freezing (without a lit fire or a hut you lose health), food stops growing in winter, crops grow only in warm weather. Fire pits burn out unless someone adds wood (tend_fire). Villagers sleep inside their home hut. Building is cooperative: marked construction sites need materials and labour from anyone who joins (build with the site id). Prayers to the shrine: never repeat an earlier prayer (see earlierPrayers); each prayer must say something new that moves forward from your situation, questions or answers you were given. Also,")
rep("ripens in ~25 days","ripens in ~9 warm days")
rep("beginning with how they understood the Lord's words in their own terms","beginning with how they understood the Lord's words in their own terms, and ending with a NEW question or request of their own that has not been asked before")
# village tab
rep('<button data-t="chr">Chronicle</button>','<button data-t="vg">Village</button><button data-t="chr">Chronicle</button>')
rep("function renderChron(){",r'''function renderVillage(){
  const e=$('tabBody'),T=G.T,sea=seasonIdx(T),tp=temperature(T);
  const cnt=t=>(byType[t]||[]).length;
  let st={};for(const o of byType.storage||[])for(const k in o.inv)st[k]=(st[k]||0)+o.inv[k];
  const sites=(byType.site||[]).map(s=>{const need=Object.entries(s.need).map(([k,v])=>`${k} ${s.have[k]||0}/${v}`).join(', ');const who=s.forIds.map(i=>personById(i)).filter(Boolean).map(q=>q.name).join(', ');return `<div class="ev"><b>${{fire:'Fire pit',hut:'Hut',field:'Field',storage:'Storage'}[s.kind]}</b> · ${Math.round(s.prog*100)}% built<br><span class="note">${esc(need)}${who?' · for '+esc(who):''}</span></div>`}).join('')||'<p class="note">No open building tasks.</p>';
  const fires=(byType.fire||[]).map(f=>f.fuel>0?`lit (${Math.round(f.fuel)}h)`:'out').join(', ')||'none';
  const homeless=G.people.filter(p=>age(p)>=16&&!homeOf(p)).length;
  const h=`<div class="ev f1"><b>${SEASONS[sea]}</b>, day ${doyOf(T)%9+1} of 9 · ${Math.round(tp)}°C · ${isNight(T)?'night':'day'} (sun ${sunrise(T).toFixed(1)}–${sunset(T).toFixed(1)}h)</div>
  <div class="ev">Population <b>${G.people.length}</b> · huts <b>${cnt('hut')}</b> · homeless adults <b>${homeless}</b><br>Fires: ${fires}<br>Fields ${cnt('field')} · storage ${cnt('storage')}<br>Stored: ${Object.entries(st).map(([k,v])=>k+' '+v).join(', ')||'nothing'}</div>
  <h4 style="margin:10px 0 4px">Building tasks</h4>${sites}`;
  if(lastHtml.vg!==h){e.innerHTML=h;lastHtml.vg=h}
}
function renderChron(){''')
rep("else if(ui.tab==='chr')renderChron();","else if(ui.tab==='vg')renderVillage();else if(ui.tab==='chr')renderChron();")
rep("$('pop').textContent=`Pop ${G.people.length}`;","$('pop').textContent=`Pop ${G.people.length} · ${Math.round(temperature(G.T))}°C`;")

rep("I believe you said: \"${t.slice(0,60)}\".`])}","I believe you said: \"${t.slice(0,60)}\".`])+' '+pick(FOLLOW)}")
