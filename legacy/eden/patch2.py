# ---- homes, fire fuel, cold, construction sites, task board
rep("function die(p,cause){", r'''function homeOf(p){
  let h=objById.get(p.home);if(h&&h.type==='hut')return h;
  const q=personById(p.partner);if(q){h=objById.get(q.home);if(h&&h.type==='hut'){p.home=h.id;return h}}
  if(age(p)<16)for(const id of p.parents){const m=personById(id);if(m){h=objById.get(m.home);if(h&&h.type==='hut'){p.home=h.id;return h}}}
  return null}
const litFires=()=>(byType.fire||[]).filter(f=>f.fuel>0);
function nearFire(p,r){for(const f of litFires())if(Math.hypot(f.x+.5-p.x,f.y+.5-p.y)<=r)return f;return null}
function createSite(kind,forIds,ax,ay){
  const sp=findSite(kind,Math.round(ax),Math.round(ay));if(!sp)return null;
  const s=addObj('site',sp[0],sp[1],{kind,need:Object.assign({},COST[kind]),have:{},prog:0,forIds:forIds||[],work:0,made:G.T});
  chron(`The villagers mark a place for ${({fire:'a fire pit',hut:'a hut',field:'a field',storage:'a storage shed'})[kind]}.`,'');return s}
function completeSite(s,p){
  const kind=s.kind;delObj(s);
  const o=addObj(kind,s.x,s.y,kind==='hut'?{}:kind==='field'?{state:'empty',plantT:0,grow:0}:kind==='storage'?{inv:{}}:{fuel:24});
  if(kind==='hut')for(const id of s.forIds){const q=personById(id);if(q&&q.alive)q.home=o.id}
  if(p){p.skill.build=Math.min(1,p.skill.build+.04);remember(p,`I helped build a ${kind}.`);p.mood+=6}
  const nm={fire:'a fire pit',hut:'a hut',field:'a field',storage:'a storage shed'}[kind];
  if(!G.firsts[kind]){G.firsts[kind]=1;chron(`${p?p.name:'The villagers'} finished the first ${kind}.`,'f1')}else if(kind==='hut'||kind==='storage')chron(`A new ${kind} stands: ${nm}.`,'f1');
  for(const q of G.people)if(q.siteId===s.id)q.siteId=0;
}
function openSites(kind){return(byType.site||[]).filter(s=>!kind||s.kind===kind)}
function genTasks(){
  const pop=G.people.length,sea=seasonIdx(G.T);if(!pop)return;
  const ad=G.people.filter(p=>age(p)>=16&&!homeOf(p));
  const groups=[],seen=new Set();
  for(const p of ad){if(seen.has(p.id))continue;seen.add(p.id);const ids=[p.id];const q=personById(p.partner);if(q&&!homeOf(q)){seen.add(q.id);ids.push(q.id)}
    for(const k of p.kids.concat(q?q.kids:[])){const c=personById(k);if(c&&age(c)<16&&!ids.includes(c.id))ids.push(c.id)}groups.push(ids)}
  const hs=openSites('hut');
  const covered=new Set();for(const s of hs)for(const id of s.forIds)covered.add(id);
  for(const g of groups){if(hs.length>=3)break;if(g.some(id=>covered.has(id)))continue;
    const c=personById(g[0]);const sh=G.shrinePos;const s=createSite('hut',g,sh.x+rr(-6,6),sh.y+rr(2,9));if(s)hs.push(s)}
  const fires=(byType.fire||[]).length+openSites('fire').length;
  if(fires<Math.ceil(pop/10)&&openSites('fire').length<1){const hut=pick((byType.hut||[]).concat([{x:G.shrinePos.x,y:G.shrinePos.y+3}]));createSite('fire',[],hut.x+rr(-3,3),hut.y+rr(1,4))}
  const stor=(byType.storage||[]).length+openSites('storage').length;
  if(pop>=4&&stor<Math.ceil(pop/15)&&!openSites('storage').length)createSite('storage',[],G.shrinePos.x+rr(-5,5),G.shrinePos.y+rr(3,7));
  const fld=(byType.field||[]).length+openSites('field').length;
  if(sea!==3&&pop>=3&&fld<Math.ceil(pop/3)&&!openSites('field').length){const hut=pick(byType.hut||[{x:G.shrinePos.x,y:G.shrinePos.y+3}]);createSite('field',[],hut.x+rr(-5,5),hut.y+rr(2,6))}
}
function siteMissing(p,s){const m={};for(const k in s.need){const n=s.need[k]-(s.have[k]||0)-inv(p,k);if(n>0)m[k]=n}return m}
function siteWorkPlan(p,s){
  const m=siteMissing(p,s),out=[];
  for(const k in m){const st=(byType.storage||[]).find(z=>(z.inv[k]||0)>=Math.min(m[k],2));
    if(st){out.push({a:'withdraw',what:k})}else if(k==='wood')out.push({a:'gather',what:'wood',n:Math.min(8,m[k])});else if(k==='stone')out.push({a:'gather',what:'stone',n:Math.min(4,m[k])});else if(k==='seeds')out.push({a:'gather',what:'seeds',n:m[k]})}
  out.push({a:'build',kind:s.kind,sid:s.id});return out}
function pickSite(p){
  const ss=byType.site||[];if(!ss.length)return null;
  let best=null,bd=1e9;for(const s of ss){const mine=s.forIds.includes(p.id)||s.forIds.some(i=>personById(i)&&(personById(i).partner===p.id||personById(i).parents.includes(p.id)));
    if(s.kind==='hut'&&!mine&&rnd()<.5)continue;const d=Math.hypot(s.x-p.x,s.y-p.y)-(mine?30:0);if(d<bd){bd=d;best=s}}return best}
function die(p,cause){''')
# fire: fuel + hourly decay + draw handled later
rep("for(const o of byType.rock||[])if(o.stone<6&&rnd()<.0021)o.stone++;","for(const o of byType.rock||[])if(o.stone<6&&rnd()<.0021)o.stone++;\n  for(const o of byType.fire||[])if(o.fuel>0)o.fuel=Math.max(0,o.fuel-1);\n  if(hod%3===0)genTasks();")
rep("G.T+=dt;const T=G.T;","G.T+=dt;const T=G.T;G.tmp=temperature(T);")
# new build action
i=s.index("  case 'build':{\n    const kind=a.kind;")
j=s.index("  case 'raise':{")
s=s[:i]+r'''  case 'build':{
    const kind=a.kind;if(!COST[kind])return fail(p,a,'did not know how to build that');
    if(!a.s){let site=a.sid&&objById.get(a.sid);if(!site||site.type!=='site'){site=null;let bd=1e9;for(const z of openSites(kind)){const d=Math.hypot(z.x-p.x,z.y-p.y);if(d<bd){bd=d;site=z}}}
      if(!site){let ax=G.shrinePos.x,ay=G.shrinePos.y+3;const home=homeOf(p);if(a.near==='home'&&home){ax=home.x;ay=home.y}else if(a.near==='here'){ax=p.x;ay=p.y}else if(a.near==='river'&&shore.length){const sh=pick(shore);ax=sh[0];ay=sh[1]}
        site=createSite(kind,kind==='hut'?[p.id,p.partner].filter(Boolean).concat(p.kids.filter(k=>personById(k)&&age(personById(k))<16)):[],ax,ay);if(!site)return fail(p,a,'found no good place')}
      a.sid=site.id;if(!setPathTo(p,site.x,site.y,true))return fail(p,a,'could not reach the building place');a.s='go';a.t=0}
    if(a.s==='go'){if(moveAlong(p,dt)){a.s='work';a.dl=0}else return false}
    const st=objById.get(a.sid);if(!st||st.type!=='site')return true;
    if(!a.dl){a.dl=1;for(const k in st.need){const g=Math.min(inv(p,k),st.need[k]-(st.have[k]||0));if(g>0){addInv(p,k,-g);st.have[k]=(st.have[k]||0)+g}}}
    const miss={};for(const k in st.need){const m=st.need[k]-(st.have[k]||0);if(m>0)miss[k]=m}
    if(Object.keys(miss).length){p.missing=miss;p.siteId=st.id;p.siteKind=kind;return true}
    st.prog+=dt*(1+p.skill.build*.5)*(age(p)<16?.5:1)/BT[kind];st.work=G.T;
    if(st.prog>=1){completeSite(st,p);return true}return false}
  case 'tend_fire':{
    if(!a.s){if(inv(p,'wood')<1)return fail(p,a,'had no wood for the fire');let best=null,bd=1e9;for(const f of byType.fire||[]){const d=Math.hypot(f.x-p.x,f.y-p.y);if((f.fuel||0)<30&&d<bd){bd=d;best=f}}if(!best)return true;a.fid=best.id;if(!setPathTo(p,best.x,best.y,true))return fail(p,a,'could not reach the fire');a.s='go';a.t=0}
    if(a.s==='go'){if(moveAlong(p,dt))a.s='work';else return false}
    const f=objById.get(a.fid);if(!f)return true;a.t+=dt;if(a.t>=15){const n=Math.min(inv(p,'wood'),3);addInv(p,'wood',-n);f.fuel=Math.min(40,(f.fuel||0)+8*n);if(f.fuel>=8)remember(p,'I fed the fire.');return true}return false}
  case 'warm':{
    if(!a.s){const f=nearFire(p,40);if(!f)return true;a.fid=f.id;if(!setPathTo(p,f.x,f.y,true))return true;a.s='go';a.t=0}
    if(a.s==='go'){if(moveAlong(p,dt))a.s='work';else return false}
    a.t+=dt;p.needs.social=Math.min(100,p.needs.social+dt*.03);return a.t>=(a.d||80)}
'''+s[j:]
# cook needs lit fire
rep("const o=pathToNearest(p,'fire');if(!o)return fail(p,a,'there was no fire');","const o=pathToNearest(p,'fire',f=>f.fuel>0);if(!o)return fail(p,a,'there was no lit fire');")
# sleep inside / by fire
i=s.index("  case 'sleep':{");j=s.index("  case 'rest':{")
s=s[:i]+r'''  case 'sleep':{
    if(!a.s){const home=homeOf(p);let tg=null;if(home)tg=home;else{tg=nearFire(p,30)}
      if(tg&&Math.hypot(tg.x+.5-p.x,tg.y+.5-p.y)>1.6){if(setPathTo(p,tg.x,tg.y,true))a.s='go';else a.s='sleep'}else a.s='sleep'}
    if(a.s==='go'){if(moveAlong(p,dt))a.s='sleep';else return false}
    if(a.s==='sleep'){p.asleep=true;p.path=[];a.s='z';const home=homeOf(p);a.inhome=!!home&&Math.hypot(home.x+.5-p.x,home.y+.5-p.y)<2.4;p.inside=a.inhome?home.id:0;a.warm=!!nearFire(p,5)}
    return false}
'''+s[j:]
# wake rules
rep("if(crit||(p.needs.energy>=96)||(p.needs.energy>=65&&h>=6&&h<12)){p.asleep=false;p.cur=null;p.kneel=false}","if(crit||(p.needs.energy>=96)||(p.needs.energy>=60&&!isNight(T))){p.asleep=false;p.cur=null;p.kneel=false;p.inside=0}")
rep("if(kid){const c=personById(p.carer);if(c){p.asleep=c.asleep;","if(kid){const c=personById(p.carer);if(c){p.asleep=c.asleep;p.inside=c.asleep?c.inside:0;")
# cold
rep("  const sick=T<p.sickUntil;\n","  const sick=T<p.sickUntil;\n  const cold=G.tmp<3&&!p.inside&&!nearFire(p,4);p.cold=cold;\n  if(cold){p.health-=(G.tmp<-3?1.2:.5)*hrs;if(!p.asleep&&!kid)p.needs.energy=Math.max(0,p.needs.energy-1.2*hrs)}\n")
rep("-(p.needs.social<20?10:0)+(p.partner?5:0)","-(p.needs.social<20?10:0)-(cold?10:0)+(p.partner?5:0)")
rep("const c=p.needs.thirst<=0?'thirst':","const c=cold&&p.health<=0&&p.needs.food>0&&p.needs.thirst>0?'cold':p.needs.thirst<=0?'thirst':")
# partnership: keep one hut
rep("const h=objById.get(p.home)||objById.get(q.home);if(h){p.home=h.id;q.home=h.id}","const h=homeOf(p)||homeOf(q);if(h){p.home=h.id;q.home=h.id}")
# fallback planning: remove old building bits
rep("if(!hasObj('fire')&&inv(p,'wood')>=3&&inv(p,'stone')>=1)return[{a:'build',kind:'fire',near:'shrine'}];\n  if(!p.home&&inv(p,'wood')>=10&&inv(p,'stone')>=2)return[{a:'build',kind:'hut',near:'shrine'}];\n","const sitePick=pickSite(p);if(sitePick&&(rnd()<.8))return siteWorkPlan(p,sitePick);\n  const lf=litFires();if(inv(p,'wood')>0&&(byType.fire||[]).some(f=>(f.fuel||0)<12&&Math.hypot(f.x-p.x,f.y-p.y)<25)&&rnd()<.6)return[{a:'tend_fire'}];\n  if((byType.fire||[]).some(f=>(f.fuel||0)<10)&&inv(p,'wood')<2&&rnd()<.3)return[{a:'gather',what:'wood',n:6},{a:'tend_fire'}];\n")
rep("if(G.people.length>=4&&!st.length&&inv(p,'wood')>=8&&inv(p,'stone')>=2)return[{a:'build',kind:'storage',near:'shrine'}];\n","")
rep("if(inv(p,'seeds')>=2&&inv(p,'wood')>=4&&G.people.length>=3&&(byType.field||[]).length<Math.ceil(G.people.length/3))return[{a:'build',kind:'field',near:'home'}];\n  if(!p.home&&inv(p,'wood')<10)return[{a:'gather',what:'wood',n:6}];\n  if(!p.home&&inv(p,'stone')<2)return[{a:'gather',what:'stone',n:2}];\n  if(!hasObj('fire')&&inv(p,'wood')<3)return[{a:'gather',what:'wood',n:4}];\n  if(!hasObj('fire')&&inv(p,'stone')<1)return[{a:'gather',what:'stone',n:1}];\n","if(!homeOf(p)&&inv(p,'wood')<6)return[{a:'gather',what:'wood',n:6}];\n  if(G.tmp<5&&!p.inside&&!nearFire(p,4)&&lf.length&&rnd()<.7)return[{a:'warm',d:80}];\n")
rep("if(inv(p,'meat')+inv(p,'fish')>0&&hasObj('fire'))return[{a:'cook'}];","if(inv(p,'meat')+inv(p,'fish')>0&&litFires().length)return[{a:'cook'}];")
# missing materials plan: go back to the same site
rep("const m=p.missing;p.missing=null;const out=[];","const m=p.missing,sk=p.siteKind,sid=p.siteId;p.missing=null;const out=[];")
rep("else if(k==='seeds')out.push({a:'gather',what:'seeds',n:m[k]})}if(out.length)return out}","else if(k==='seeds')out.push({a:'gather',what:'seeds',n:m[k]})}if(out.length){if(sk)out.push({a:'build',kind:sk,sid});return out}}")
# sleep / night in fallback: rest at night but only by fire if cold
rep("if(night)return[{a:'rest',d:60}];","if(night){if(G.tmp<5&&litFires().length&&!nearFire(p,4))return[{a:'warm',d:90}];return[{a:'rest',d:60}]}")
# AI: valid verbs
rep("'pray','other','say']);","'pray','other','say','tend_fire','warm']);")
rep("else if(s.a==='build'){if(!COST[s.kind])continue;o.kind=s.kind;","else if(s.a==='build'){if(!COST[s.kind])continue;o.kind=s.kind;if(s.sid&&objById.get(+s.sid))o.sid=+s.sid;")
rep("{\"a\":\"sleep\"} {\"a\":\"rest\"}","{\"a\":\"tend_fire\"} {\"a\":\"warm\"} {\"a\":\"sleep\"} {\"a\":\"rest\"}")
