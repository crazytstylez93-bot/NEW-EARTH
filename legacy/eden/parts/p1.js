/* ====================== constants & helpers ====================== */
const W=80,H=80,TS=32,DAY=1440,YD=36,YEAR=YD*DAY,CAP=12;
const $=id=>document.getElementById(id);
const rnd=Math.random,rr=(a,b)=>a+rnd()*(b-a),ri=(a,b)=>Math.floor(rr(a,b+1)),pick=a=>a[Math.floor(rnd()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hash2(x,y){let h=(x*374761393+y*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296}
/* time: a year is 36 days, four seasons of 9 days */
const SEASONS=['Spring','Summer','Autumn','Winter'];
const dayOf=t=>Math.floor(t/DAY),hourOf=t=>Math.floor(t/60)%24,doyOf=t=>dayOf(t)%YD,yearOf=t=>Math.floor(dayOf(t)/YD)+1,seasonIdx=t=>Math.floor(doyOf(t)/9),hf=t=>(t/60)%24;
function fmtT(t){return `Y${yearOf(t)} ${SEASONS[seasonIdx(t)].slice(0,3)} ${doyOf(t)%9+1} ${String(hourOf(t)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`}
const sunHalf=t=>(12+3.6*Math.cos(2*Math.PI*(doyOf(t)-13.5)/YD))/2,sunrise=t=>12-sunHalf(t),sunset=t=>12+sunHalf(t);
const isNight=t=>{const h=hf(t);return h<sunrise(t)-.3||h>sunset(t)+.8};
function temperature(t){return 11+13*Math.cos(2*Math.PI*(doyOf(t)-13.5)/YD)-(isNight(t)?6:0)+2*Math.sin((hf(t)-9)/24*2*Math.PI)}
function nightAmt(t){const h=hf(t),sr=sunrise(t),ss=sunset(t);if(h>=sr+1&&h<=ss-1)return 0;if(h<sr-1||h>ss+1)return 1;if(h<sr+1)return clamp((sr+1-h)/2,0,1);return clamp((h-(ss-1))/2,0,1)}
const T_GRASS=0,T_WATER=1,T_SAND=2,T_FORD=4,T_SEA=5;
const SOLID=new Set(['tree','fruit','bush','rock','pinktree','shrine','hut','storage','fire','site']);
const FV={cooked:55,meat:35,fish:30,crop:30,fruit:25,berries:12};
const ORDER=['cooked','meat','fish','crop','fruit','berries'];
const COST={fire:{wood:3,stone:1},hut:{wood:10,stone:2},field:{wood:4,seeds:2},storage:{wood:8,stone:2}};
const BT={fire:60,hut:360,field:120,storage:300};
const SKIN=['#f6d3b3','#e8b48a','#c98c5e','#a56a3f','#7a4a2a'],HAIR=['#2b1b12','#5a3520','#8a5a2b','#d9a441','#c2452d','#e6e0d0','#1a1a22'],TUNIC=['#d96a4a','#5aa0d6','#6cc070','#e6b84a','#a76bd1','#e8e2c8','#d6728f','#4fc1b0'];

/* ====================== terrain: an island in the sea ====================== */
let ter=new Uint8Array(W*H),occ=new Int32Array(W*H),shore=[],seaShore=[],seaDist=new Float32Array(W*H),terrCanvas=null,seasonOv=[];
const tAt=(x,y)=>x<0||y<0||x>=W||y>=H?T_SEA:ter[y*W+x];
const isWat=t=>t===T_WATER||t===T_FORD||t===T_SEA;
function riverPt(u){return{x:30+26*u+Math.sin(u*7)*4,y:18+32*u}}
function genTerrain(){
  ter.fill(T_SEA);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const dx=x+.5-40,dy=y+.5-40,an=Math.atan2(dy,dx),R=31+2.6*Math.sin(3*an+1)+2*Math.sin(5*an+2.3)+1.5*Math.sin(2*an+4)+1.2*Math.sin(x*.4+y*.3);
    if(Math.hypot(dx,dy)<R)ter[y*W+x]=T_GRASS;
  }
  const carve=(cx,cy,r)=>{for(let y=Math.floor(cy-r-1);y<=cy+r+1;y++)for(let x=Math.floor(cx-r-1);x<=cx+r+1;x++){if(x<0||y<0||x>=W||y>=H)continue;if(Math.hypot(x+.5-cx,y+.5-cy)<=r&&ter[y*W+x]===T_GRASS)ter[y*W+x]=T_WATER}};
  for(let u=0;u<=1;u+=.002){const p=riverPt(u);carve(p.x,p.y,1.3+.5*Math.sin(u*13)+(u>.85?.9:0))}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const dd=Math.hypot(x+.5-56,y+.5-50);if(dd<6+1.1*Math.sin(x*.5)+1.1*Math.cos(y*.45)&&ter[y*W+x]===T_GRASS)ter[y*W+x]=T_WATER}
  carve(24,52,3.1);
  for(const u of[.3,.55,.74]){const p=riverPt(u);for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const x=Math.round(p.x)+dx,y=Math.round(p.y)+dy;if(x>=0&&y>=0&&x<W&&y<H&&ter[y*W+x]===T_WATER&&Math.hypot(dx,dy)<=2.4)ter[y*W+x]=T_FORD}}
  // beaches: one ring round all water, two rings round the sea
  const ring=(pred)=>{const s=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(ter[y*W+x]!==T_GRASS)continue;let n=false;for(let dy=-1;dy<=1&&!n;dy++)for(let dx=-1;dx<=1;dx++)if(pred(tAt(x+dx,y+dy))){n=true;break}if(n)s.push(y*W+x)}for(const i of s)ter[i]=T_SAND};
  ring(isWat);
  const s2=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(ter[y*W+x]!==T_GRASS)continue;let n=false;for(let dy=-2;dy<=2&&!n;dy++)for(let dx=-2;dx<=2;dx++)if(tAt(x+dx,y+dy)===T_SEA){n=true;break}if(n)s2.push(y*W+x)}
  for(const i of s2)ter[i]=T_SAND;
  shore=[];seaShore=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=ter[y*W+x];if(t===T_WATER||t===T_SEA)continue;
    if(tAt(x+1,y)===T_WATER||tAt(x-1,y)===T_WATER||tAt(x,y+1)===T_WATER||tAt(x,y-1)===T_WATER)shore.push([x,y]);
    if(tAt(x+1,y)===T_SEA||tAt(x-1,y)===T_SEA||tAt(x,y+1)===T_SEA||tAt(x,y-1)===T_SEA)seaShore.push([x,y])}
  // distance of sea tiles from land, for colour
  seaDist.fill(99);const q=[];for(let i=0;i<W*H;i++)if(ter[i]!==T_SEA){seaDist[i]=0;q.push(i)}
  for(let h=0;h<q.length;h++){const i=q[h],x=i%W,y=(i/W)|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const j=ny*W+nx;if(seaDist[j]>seaDist[i]+1){seaDist[j]=seaDist[i]+1;q.push(j)}}}
}
function renderTerrain(){
  const cv=document.createElement('canvas');cv.width=W*TS;cv.height=H*TS;const c=cv.getContext('2d');
  const rrect=(x,y,w,h,r)=>{c.beginPath();c.roundRect?c.roundRect(x,y,w,h,r):c.rect(x,y,w,h)};
  c.fillStyle='#1d5f9a';c.fillRect(0,0,W*TS,H*TS);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=ter[y*W+x];if(t===T_SEA){const d=Math.min(seaDist[y*W+x],9);c.fillStyle=`hsl(${196+d*2},${70-d*1.5}%,${60-d*3.2}%)`;c.fillRect(x*TS,y*TS,TS+1,TS+1)}}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=ter[y*W+x];if(t===T_SEA)continue;const h=hash2(x,y);c.fillStyle=`hsl(${98+h*10},${52+h*8}%,${55+h*7}%)`;c.fillRect(x*TS,y*TS,TS+1,TS+1)}
  for(let i=0;i<500;i++){const x=hash2(i,7)*W*TS,y=hash2(i,9)*H*TS;if(tAt(Math.floor(x/TS),Math.floor(y/TS))!==T_GRASS)continue;c.fillStyle=`rgba(${hash2(i,3)>.5?'255,255,170':'40,120,60'},.07)`;c.beginPath();c.ellipse(x,y,30+hash2(i,5)*50,20+hash2(i,6)*30,0,0,7);c.fill()}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(ter[y*W+x]===T_SAND){c.fillStyle=`hsl(${44+hash2(x,y)*5},62%,${76+hash2(y,x)*5}%)`;rrect(x*TS-2,y*TS-2,TS+4,TS+4,12);c.fill()}}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=ter[y*W+x];if(t===T_WATER||t===T_FORD){c.fillStyle=t===T_FORD?'#8fdcee':`hsl(${197+hash2(x,y)*6},68%,${52+hash2(y,x)*5}%)`;rrect(x*TS-1,y*TS-1,TS+2,TS+2,t===T_FORD?4:13);c.fill()}}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(ter[y*W+x]===T_FORD){c.fillStyle='rgba(120,130,125,.9)';for(let k=0;k<4;k++){c.beginPath();c.ellipse(x*TS+6+hash2(x+k,y)*20,y*TS+6+hash2(x,y+k)*20,4,3,0,0,7);c.fill()}}}
  c.strokeStyle='rgba(255,255,255,.4)';c.lineWidth=2;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=ter[y*W+x];if(t!==T_WATER&&t!==T_SEA)continue;const e=(dx,dy)=>!isWat(tAt(x+dx,y+dy));
    c.beginPath();if(e(0,-1)){c.moveTo(x*TS+4,y*TS+3);c.lineTo(x*TS+TS-4,y*TS+3)}if(e(0,1)){c.moveTo(x*TS+4,y*TS+TS-3);c.lineTo(x*TS+TS-4,y*TS+TS-3)}if(e(-1,0)){c.moveTo(x*TS+3,y*TS+4);c.lineTo(x*TS+3,y*TS+TS-4)}if(e(1,0)){c.moveTo(x*TS+TS-3,y*TS+4);c.lineTo(x*TS+TS-3,y*TS+TS-4)}c.stroke()}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(ter[y*W+x]!==T_GRASS)continue;const h=hash2(x*3,y*5);
    if(h<.5){c.strokeStyle='rgba(40,120,50,.55)';c.lineWidth=1.6;const px=x*TS+hash2(x,y+1)*TS,py=y*TS+hash2(x+1,y)*TS;c.beginPath();c.moveTo(px-3,py);c.lineTo(px-4,py-5);c.moveTo(px,py);c.lineTo(px,py-7);c.moveTo(px+3,py);c.lineTo(px+4,py-5);c.stroke()}
    if(h>.93){const px=x*TS+hash2(x,y+2)*TS,py=y*TS+hash2(x+2,y)*TS;c.fillStyle=['#fff','#ffe36b','#ff9ad0','#9ad0ff'][Math.floor(hash2(x,y+9)*4)];for(let k=0;k<5;k++){c.beginPath();c.arc(px+Math.cos(k*1.256)*3,py+Math.sin(k*1.256)*3,2,0,7);c.fill()}c.fillStyle='#f6a31b';c.beginPath();c.arc(px,py,1.6,0,7);c.fill()}}
  terrCanvas=cv;
  // seasonal colour overlays (8px per tile, stretched and smoothed)
  seasonOv=[];
  for(let s=0;s<4;s++){const o=document.createElement('canvas');o.width=W*8;o.height=H*8;const k=o.getContext('2d');
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=ter[y*W+x],n=.75+.25*hash2(x+s*9,y);let col=null;
      if(t===T_GRASS)col=[`rgba(120,255,160,${.10*n})`,`rgba(255,235,120,${.07*n})`,`rgba(215,125,35,${.30*n})`,`rgba(246,250,255,${.78*n})`][s];
      else if(t===T_SAND)col=[null,null,`rgba(200,150,90,.12)`,`rgba(246,250,255,${.55*n})`][s];
      else if((t===T_WATER||t===T_FORD)&&s===3)col=`rgba(225,242,255,${.5*n})`;
      if(col){k.fillStyle=col;k.fillRect(x*8,y*8,8,8)}}
    seasonOv.push(o)}
}
