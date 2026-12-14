// One frame: terrain, season tint, water, objects/people/animals by depth, labels, weather, night lights.
import { placeName } from '../sim/culture.js';
import { W, H, TS, clamp, hash2 } from '../core/util.js';
import { DAY, seasonIdx, doyOf, nightAmt } from '../core/time.js';
import { G, ui, age } from '../state.js';
import { ter, seaDist, T_WATER, T_SEA } from '../world/terrain.js';
import { byType } from '../world/objects.js';
import { terrain, drawGroundPieces } from './terrain.js';
import { RS, LEAF, TREEC, drawObj, drawPerson, drawAnimal, drawDevil, drawSwarm, bubble, drawBoat } from './sprites.js';
import { roadLvl, roadInfo } from '../sim/roads.js';
import { drawGround } from './village.js';
import { villageKnows } from '../sim/tech.js';
import { litHomes } from '../sim/power.js';
import { drawFx, tickFx, hop, pokeLine, popScale, mood, shakeOffset, drawScreenFx } from './fx.js';

const mr = Math.random, mrr = (a, b) => a + mr() * (b - a);   // visual randomness only

export const cv = document.getElementById('cv');
const cx = cv.getContext('2d');
export const view = { DPR: 1, CW: 0, CH: 0 };
let DPR = 1, CW = 0, CH = 0;
export const cam = { x: 0, y: 0, z: 1.5 };
// The side panel covers part of the canvas: on wide screens a column on the right, on narrow ones the lower half.
// ui.panel === false hides it (Phase 9), giving the world the whole screen.
export const sideWidth = () => (CW > 900 && ui.panel !== false ? 400 : 0);
export const sideHeight = () => (CW <= 900 && ui.panel !== false ? Math.round(CH * .48) : 0);

export function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1); CW = Math.max(1, innerWidth); CH = Math.max(1, innerHeight);
  cv.width = CW * DPR; cv.height = CH * DPR;
  Object.assign(view, { DPR, CW, CH });
}
addEventListener('resize', resize); resize();

export function centerOnShrine() { cam.x = G.shrinePos.x * TS + TS / 2; cam.y = (G.shrinePos.y + 3) * TS; cam.z = 1.5; }

const butterflies = Array.from({ length: 14 }, (_, i) => ({ x: hash2(i, 1) * W, y: hash2(i, 2) * H, a: hash2(i, 3) * 6, c: ['#5ff2e6', '#ff5fb0', '#d7ff5a', '#b59bff'][i % 4] }));

export function render(now){
  // The frame can start at no size (a viewer that opens hidden) and miss the resize event: check every frame.
  if(innerWidth&&innerHeight&&(innerWidth!==CW||innerHeight!==CH||Math.min(2,devicePixelRatio||1)!==DPR))resize();
  tickFx(now);
  const tm=now,z=cam.z,[shx,shy]=shakeOffset();
  cx.setTransform(DPR,0,0,DPR,0,0);cx.fillStyle='hsl(194,48%,27%)';cx.fillRect(0,0,CW,CH);
  {const sI=seasonIdx(G.T),pos=doyOf(G.T)%9;RS.SEAI=seasonIdx(G.T+DAY*.6);RS.LC=LEAF[RS.SEAI];RS.TC=TREEC[RS.SEAI];G._sf=clamp((pos-6.5)/2.5,0,1);G._si=sI;RS.INHUT.clear();RS.WORKOBJ.clear();for(const q of G.people){if(q.inside)RS.INHUT.set(q.inside,1);const a=q.cur;if(a&&a.s==='work'&&a.oid&&a.a==='gather')RS.WORKOBJ.set(a.oid,1)}}
  const sideW=sideWidth(),sideH=sideHeight(),VH=CH-sideH;
  cx.save();cx.translate((CW-sideW)/2+shx,VH/2+shy);cx.scale(z,z);cx.translate(-cam.x,-cam.y);
  const vx0=cam.x-(CW-sideW)/2/z-40,vx1=cam.x+(CW-sideW)/2/z+40,vy0=cam.y-VH/2/z-60,vy1=cam.y+VH/2/z+40;
  drawGroundPieces(cx,vx0,vy0,vx1,vy1,z);
  {const s0=G._si,s1=(s0+1)%4,f=G._sf;cx.globalAlpha=1-f;cx.drawImage(terrain.seasons[s0],0,0,W*TS,H*TS);if(f>0){cx.globalAlpha=f;cx.drawImage(terrain.seasons[s1],0,0,W*TS,H*TS)}cx.globalAlpha=1}
  if(roadInfo.trails||roadInfo.roads)drawRoads(cx,vx0,vy0,vx1,vy1,z);
  drawGround(cx,tm,[vx0,vx1,vy0,vy1]);   // the square and the walls (Phase 13)
  RS.SMOKE=G.tmp<12||(G.set.night&&nightAmt(G.T)>.3);RS.FENCE=villageKnows('domestication');
  // water shimmer
  cx.strokeStyle='rgba(255,255,255,.35)';cx.lineWidth=1.5;
  const tx0=Math.max(0,Math.floor(vx0/TS)),tx1=Math.min(W-1,Math.floor(vx1/TS)),ty0=Math.max(0,Math.floor(vy0/TS)),ty1=Math.min(H-1,Math.floor(vy1/TS));
  for(let y=ty0;y<=ty1;y++)for(let x=tx0;x<=tx1;x++){const tt=ter[y*W+x];if(tt!==T_WATER&&tt!==T_SEA)continue;const h=hash2(x,y);if(h>(tt===T_SEA?.25:.45)||(tt===T_SEA&&seaDist[y*W+x]>12))continue;if(RS.SEAI===3&&tt===T_WATER&&h>.1)continue;const ph=tm*.8+h*20,ox=Math.sin(ph)*5;cx.beginPath();cx.moveTo(x*TS+6+ox,y*TS+10+h*12);cx.quadraticCurveTo(x*TS+14+ox,y*TS+6+h*12,x*TS+22+ox,y*TS+10+h*12);cx.stroke()}
  // drawables
  const dr=[];
  for(const o of G.objs){const px=o.x*TS,py=o.y*TS;if(px<vx0||px>vx1||py<vy0||py>vy1+60)continue;dr.push([o.type==='field'?o.y*TS-100:o.y*TS+TS,0,o])}
  for(const p of G.people){if(p.inside)continue;const px=p.x*TS,py=p.y*TS;if(px<vx0||px>vx1||py<vy0||py>vy1)continue;dr.push([py,1,p])}
  for(const a of G.animals){const px=a.x*TS,py=a.y*TS;if(px<vx0||px>vx1||py<vy0||py>vy1)continue;dr.push([py,2,a])}
  dr.sort((a,b)=>a[0]-b[0]);
  for(const[,k,e]of dr){if(k===0)drawObj(cx,e,tm);else if(k===1){const h=hop(e);if(h){cx.save();cx.translate(0,-h);drawPerson(cx,e,tm,e.id===ui.sel);cx.restore()}else drawPerson(cx,e,tm,e.id===ui.sel)}else drawAnimal(cx,e,tm)}
  // butterflies
  for(const b of butterflies){b.a+=.02;b.x+=Math.cos(b.a)*.012;b.y+=Math.sin(b.a*1.3)*.012;const X=b.x*TS,Y=b.y*TS-20+Math.sin(tm*3+b.a)*3,w=Math.abs(Math.sin(tm*14+b.a))*5+1;cx.fillStyle=b.c;cx.beginPath();cx.ellipse(X-w/2,Y,w,3,0,0,7);cx.ellipse(X+w/2,Y,w,3,0,0,7);cx.fill()}
  drawDevil(cx,G.devil,tm);
  for(const w of G.swarms||[]){const px=w.x*TS,py=w.y*TS;if(px>vx0&&px<vx1&&py>vy0&&py<vy1+40)drawSwarm(cx,w,tm)}
  // ORA's scans (Phase 15): a ring and what was found, for a few days
  if(G.power)for(const sc of G.power.scans){const X=sc.x*TS,Y=sc.y*TS,R=sc.r*TS,f=1-(G.T-sc.t)/(4*DAY);cx.save();cx.globalAlpha=Math.max(.15,f);cx.strokeStyle='#7ff7e0';cx.lineWidth=2/z;cx.setLineDash([10/z,8/z]);cx.lineDashOffset=-tm*30;cx.beginPath();cx.arc(X,Y,R,0,7);cx.stroke();cx.setLineDash([]);
    cx.font=`${12/Math.max(z,.5)}px system-ui,sans-serif`;cx.textAlign='center';cx.fillStyle='rgba(4,30,32,.75)';const tw=cx.measureText(sc.text).width;cx.fillRect(X-tw/2-6/z,Y-R-22/z,tw+12/z,18/z);cx.fillStyle='#bffcf2';cx.fillText(sc.text,X,Y-R-9/z);cx.textAlign='left';cx.restore()}
  drawFx(cx);
  // place names the villagers gave (Phase 3, culture)
  if(G.culture&&z<=1.6){cx.font=`italic ${13/z}px Georgia,serif`;cx.textAlign='center';for(const p of G.culture.places){if(!p.name)continue;const X=p.x*TS+TS/2,Y=p.y*TS;if(X<vx0||X>vx1||Y<vy0||Y>vy1)continue;const t=placeName(p);cx.fillStyle='rgba(0,0,0,.35)';cx.fillText(t,X+1/z,Y+1/z);cx.fillStyle='rgba(255,250,230,.85)';cx.fillText(t,X,Y)}cx.textAlign='left'}
  // labels and bubbles
  if(z>=.9){for(const[,k,e]of dr){if(k!==1)continue;if(G.set.tags||e.id===ui.sel){cx.font=`${11/z}px system-ui,sans-serif`;const nm=e.name;const w=cx.measureText(nm).width;const yy=e.y*TS-(age(e)<16?40:48)*(age(e)<16?.7:1);cx.fillStyle='rgba(0,0,0,.45)';cx.beginPath();cx.roundRect(e.x*TS-w/2-4/z,yy-10/z,w+8/z,14/z,5/z);cx.fill();cx.fillStyle='#fff';cx.fillText(nm,e.x*TS-w/2,yy)}}
    // signs of trouble over heads, then speech bubbles (they pop in); a poked villager's answer comes first
    cx.font=`${15/Math.max(z,.9)}px system-ui,sans-serif`;cx.textAlign='center';let ne=0;
    for(const[,k,e]of dr){if(k!==1||ne>60)continue;const m=mood(e);if(!m)continue;ne++;const yy=e.y*TS-(age(e)<16?44:58)-hop(e)+Math.sin(tm*3+e.id)*2.5;cx.fillText(m,e.x*TS+12,yy)}cx.textAlign='left';
    let nb=0;for(const[,k,e]of dr){if(k!==1||nb>10)continue;const pl=pokeLine(e),b=pl?null:e.bubble;if(!pl&&!b)continue;nb++;const bx=e.x*TS,by=e.y*TS-58*(age(e)<16?.7:1)-hop(e),sc=b?popScale(b):1;
      if(sc!==1){cx.save();cx.translate(bx,by);cx.scale(sc,sc);cx.translate(-bx,-by);bubble(cx,bx,by,pl||b.text,z);cx.restore()}else bubble(cx,bx,by,pl||b.text,z)}}
  cx.restore();
  weather(cx,tm,sideW,VH);
  drawScreenFx(cx,CW-sideW,VH,(wx,wy)=>[(wx-cam.x)*z+(CW-sideW)/2,(wy-cam.y)*z+VH/2]);
  // boats putting out to sea or coming home (sim/explore.js), over about six hours
  if(G.world)for(const a of G.world.anims){const f=(G.T-a.t)/360;if(f<0||f>1)continue;const sh=byType.shrine&&byType.shrine[0]||{x:W/2,y:H/2};let dx=a.x-sh.x,dy=a.y-sh.y;const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;const d=(a.dir<0?f:1-f)*7;cx.globalAlpha=Math.min(1,(1-(a.dir<0?f:1-f))*1.6);{cx.save();cx.translate((CW-sideW)/2,VH/2);cx.scale(z,z);cx.translate(-cam.x,-cam.y);drawBoat(cx,(a.x+.5+dx*d)*TS,(a.y+.9+dy*d)*TS,a.boat,tm,false);cx.restore()};cx.globalAlpha=1}
  // night
  const na=G.set.night?nightAmt(G.T):0;
  if(na>.02){const nc=nightCanvas(CW,CH);const n=nc.getContext('2d');n.globalCompositeOperation='source-over';n.clearRect(0,0,CW,CH);n.fillStyle=`rgba(16,10,50,${.64*na})`;n.fillRect(0,0,CW,CH);n.globalCompositeOperation='destination-out';
    const light=(wx,wy,r,a)=>{const sx=(wx*TS-cam.x)*z+(CW-sideW)/2,sy=(wy*TS-cam.y)*z+VH/2;const g=n.createRadialGradient(sx,sy,0,sx,sy,r*z);g.addColorStop(0,`rgba(0,0,0,${a})`);g.addColorStop(1,'rgba(0,0,0,0)');n.fillStyle=g;n.beginPath();n.arc(sx,sy,r*z,0,7);n.fill()};
    for(const o of byType.fire||[])if(o.fuel>0)light(o.x+.5,o.y+.3,130,.9);const LIT=new Set(litHomes().map(h=>h.id));for(const o of byType.hut||[])if(LIT.has(o.id))light(o.x+.5,o.y-.2,95,.8);else if(RS.INHUT.get(o.id))light(o.x+.5,o.y,60,.55);const sh=byType.shrine&&byType.shrine[0];if(sh&&sh.built)light(sh.x+.5,sh.y-.3,150,.85);
    for(const o of byType.pinktree||[])light(o.x+.5,o.y-.6,60,.35);
    cx.drawImage(nc,0,0,CW,CH);
    // Phase 14: at night the planet's plants glow (lantern pods amber, coral berries cyan), only those in view.
    if(na>.25){const vx0=cam.x-(CW-sideW)/2/z,vy0=cam.y-VH/2/z,vx1=vx0+(CW-sideW)/z,vy1=vy0+VH/z;cx.save();cx.globalCompositeOperation='lighter';
      const glow=(wx,wy,r,col)=>{const X=wx*TS,Y=wy*TS;if(X<vx0-40||X>vx1+40||Y<vy0-40||Y>vy1+40)return;const sx=(X-cam.x)*z+(CW-sideW)/2,sy=(Y-cam.y)*z+VH/2,g=cx.createRadialGradient(sx,sy,0,sx,sy,r*z);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=g;cx.beginPath();cx.arc(sx,sy,r*z,0,7);cx.fill()};
      const a=(na-.25)/.75;for(const o of byType.fruit||[])if(o.fruit>0)glow(o.x+.5,o.y+.1,22,`rgba(255,170,60,${.35*a})`);for(const o of byType.bush||[])if(o.berries>0)glow(o.x+.5,o.y+.6,14,`rgba(80,240,230,${.3*a})`);for(const w of G.swarms||[])glow(w.x,w.y-.6,34,`rgba(190,255,120,${.4*a})`);for(const s of G.animals)if(s.kind==='stalker')glow(s.x+.55,s.y-.5,9,`rgba(255,60,90,${.6*a})`);
      for(const o of byType.hut||[]){if(o.mat==='metal'&&!o.lvl)glow(o.x+.85,o.y-.5,8,`rgba(120,255,230,${.5*a})`);if(LIT.has(o.id))glow(o.x+.5,o.y-.4,40,`rgba(200,250,255,${.22*a})`)}cx.restore()}}
}
const PART=[];let lastW=0;
function weather(c,tm,sideW,VH){
  const dt=Math.min(.05,Math.max(0,tm-lastW));lastW=tm;const si=RS.SEAI,vw=CW-sideW;
  const want=si===3?160:si===2?26:si===0?30:0;
  while(PART.length<want&&PART.length<260)PART.push({x:mr()*vw,y:-10-mr()*CH*.3,vx:mrr(-12,12),vy:si===3?mrr(30,60):mrr(18,34),r:mrr(.8,1.8)+(si===3?0:1.3),ph:mr()*6});
  while(PART.length>want)PART.pop();
  for(const q of PART){q.ph+=dt*2;q.x+=(q.vx+Math.sin(q.ph)*14)*dt;q.y+=q.vy*dt;if(q.y>VH+10||q.x<-20||q.x>vw+20){q.y=-10;q.x=mr()*vw}
    if(si===3){c.fillStyle='rgba(255,255,255,.85)';c.beginPath();c.arc(q.x,q.y,q.r,0,7);c.fill()}
    else{c.fillStyle=si===2?(q.ph%2>1?'#c2205e':'#7a2f6e'):si===0?'rgba(150,255,230,.85)':'rgba(255,170,205,.9)';c.save();c.translate(q.x,q.y);c.rotate(q.ph);c.beginPath();c.ellipse(0,0,q.r*1.6,q.r*.9,0,0,7);c.fill();c.restore()}}
}
let _nc=null;function nightCanvas(w,h){if(!_nc||_nc.width!==w||_nc.height!==h){_nc=document.createElement('canvas');_nc.width=w;_nc.height=h}return _nc}

// Worn trails and paved roads (sim/roads.js), drawn where they are in view (Phase 14: no picture of the whole land).
function drawRoads(c,x0,y0,x1,y1,z){
  const a=Math.max(0,Math.floor(x0/TS)),b=Math.min(W-1,Math.floor(x1/TS)),d=Math.max(0,Math.floor(y0/TS)),e=Math.min(H-1,Math.floor(y1/TS)),fine=z>=.45;
  for(let y=d;y<=e;y++)for(let x=a;x<=b;x++){const l=roadLvl[y*W+x];if(!l)continue;const h=hash2(x,y);
    if(l===1){c.fillStyle=`rgba(150,60,80,${.3+h*.1})`;if(fine){c.beginPath();c.roundRect(x*TS+3,y*TS+3,TS-6,TS-6,9);c.fill()}else c.fillRect(x*TS+3,y*TS+3,TS-6,TS-6)}
    else{c.fillStyle='#b9a3ad';if(!fine){c.fillRect(x*TS+1,y*TS+1,TS-2,TS-2);continue}c.beginPath();c.roundRect(x*TS+1,y*TS+1,TS-2,TS-2,4);c.fill();c.fillStyle='rgba(110,90,110,.6)';for(let k=0;k<5;k++){c.beginPath();c.ellipse(x*TS+5+hash2(x+k,y)*22,y*TS+5+hash2(x,y+k)*22,4,3,0,0,7);c.fill()}}}
}
