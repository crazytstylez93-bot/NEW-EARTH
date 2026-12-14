// Sprites: objects, people, animals, the shadow, speech bubbles. Drawn with canvas paths, no images.
import { TS, clamp } from '../core/util.js';
import { G, age } from '../state.js';
import { inv } from '../sim/people.js';
import { marketDay } from '../sim/trade.js';

// Per-frame state set by render/scene.js: leaf colours, visual season, occupied huts, objects being worked.
export const RS = { LC: ['#16786a', '#1f9c86', '#45c9ad'], TC: ['#4a0f3c', '#931a52', '#cf2f5e', '#ff6b8e'], SEAI: 1, INHUT: new Map(), WORKOBJ: new Map(), SMOKE: false, FENCE: false };
export const LEAF = [['#1f8f7d', '#2bb59a', '#6fe3c8'], ['#16786a', '#1f9c86', '#45c9ad'], ['#6a2a7a', '#8f3f99', '#c06fc6'], ['#6f8c94', '#93aeb5', '#d5e6ec']];   // alien teal crowns (Phase 14)

// A garden beside a cottage or house (Phase 13): a little fence and flowers, different for every home.
function garden(c,X,Y,o,lv){const h=(o.id*2654435761>>>0)/4294967296,side=h<.5?-1:1,gx=X+side*34,cols=['#ff6fa8','#ffd24a','#b08cff','#ff8a5c','#ffffff'];
  c.fillStyle='rgba(110,80,40,.35)';c.fillRect(gx-10,Y-8,20,9);for(let i=0;i<6;i++){c.fillStyle='#3e8f3e';c.fillRect(gx-8+i*3.2,Y-10+((i*7)%3),1.4,5);c.fillStyle=cols[(i+Math.floor(h*10))%cols.length];c.beginPath();c.arc(gx-7.4+i*3.2,Y-11+((i*7)%3),1.9,0,7);c.fill()}
  c.fillStyle='#9b6b3a';for(let i=0;i<4;i++)c.fillRect(gx-11+i*7,Y-6,1.6,7);c.fillRect(gx-11,Y-4,22,1.3);
  if(lv>=2){c.fillStyle='#8c5c30';c.fillRect(X-side*30-7,Y-6,14,2.5);c.fillRect(X-side*30-6,Y-4,2,4);c.fillRect(X-side*30+4,Y-4,2,4)}}
// Alien trees (Phase 14, after the owner's painting): three kinds, chosen by the tree's own number.
// Spire trees: a bulbous violet trunk and tiers of crimson blades; weepers: a bent trunk, a teal crown with magenta
// spines and hanging vines; fan trees: a fan of long pointed leaves round a glowing heart.
export const TREEC=[['#5a1446','#a8205e','#e2406f','#ff8fb0'],['#4a0f3c','#931a52','#cf2f5e','#ff6b8e'],['#2e1240','#5b1f6e','#8c2f8f','#c76bd0'],['#4a3a5c','#7d6d92','#b9aed0','#eef0ff']];
function blades(c,x,y,w,h,n,col,a0=1.12,a1=1.88){c.fillStyle=col;c.beginPath();for(let i=0;i<n;i++){const a=Math.PI*(a0+(a1-a0)*(n>1?i/(n-1):.5)),tx=x+Math.cos(a)*w,ty=y+Math.sin(a)*h;
  c.moveTo(x+Math.cos(a-.5)*w*.18,y+Math.sin(a-.5)*h*.18);c.quadraticCurveTo(x+Math.cos(a-.12)*w*.75,y+Math.sin(a-.12)*h*.75,tx,ty);c.quadraticCurveTo(x+Math.cos(a+.12)*w*.75,y+Math.sin(a+.12)*h*.75,x+Math.cos(a+.5)*w*.18,y+Math.sin(a+.5)*h*.18);c.closePath()}c.fill()}
function bulb(c,X,Y,w,h,col,hi){c.fillStyle=col;c.beginPath();c.moveTo(X-w,Y);c.bezierCurveTo(X-w*1.5,Y-h*.45,X-w*.35,Y-h*.8,X-w*.3,Y-h);c.lineTo(X+w*.3,Y-h);c.bezierCurveTo(X+w*.35,Y-h*.8,X+w*1.5,Y-h*.45,X+w,Y);c.closePath();c.fill();if(hi){c.fillStyle=hi;c.fillRect(X-w*.45,Y-h*.85,w*.3,h*.7)}}
export function alienTree(c,X,Y,v,tm){const T=RS.TC,s=.85+v*.4,snow=RS.SEAI===3;
  if(v<.42){bulb(c,X,Y,7*s,22*s,'#2a1238','#4b2363');
    for(let k=0;k<4;k++){const ty=Y-15*s-k*9.5*s;blades(c,X,ty,(28-k*5.5)*s,(19-k*2.6)*s,9-k,T[k===3?3:k],1.04,1.96);}
    blades(c,X,Y-52*s,5*s,12*s,1,T[3]);if(snow){ell(c,X-4,Y-40*s,9*s,3*s,'rgba(255,255,255,.9)');ell(c,X+6,Y-28*s,8*s,2.5*s,'rgba(255,255,255,.85)')}return}
  if(v<.75){const sw=Math.sin(tm*1.6+v*9)*1.5;c.strokeStyle='#2a1238';c.lineWidth=7*s;c.lineCap='round';c.beginPath();c.moveTo(X,Y);c.bezierCurveTo(X-6*s,Y-14*s,X+9*s,Y-22*s,X+3*s,Y-32*s);c.stroke();c.lineCap='butt';
    const cx=X+3*s,cy=Y-36*s;ell(c,cx,cy,22*s,12*s,RS.LC[0]);ell(c,cx-10*s,cy+3*s,12*s,8*s,RS.LC[1]);ell(c,cx+11*s,cy+2*s,12*s,8*s,RS.LC[1]);
    blades(c,cx,cy-6*s,20*s,14*s,6,T[1]);blades(c,cx,cy-8*s,11*s,9*s,4,T[3]);
    c.strokeStyle=T[0];c.lineWidth=1.6;c.beginPath();for(let i=0;i<5;i++){const hx=cx-18*s+i*9*s;c.moveTo(hx,cy+6*s);c.quadraticCurveTo(hx+sw*(1+i%2),cy+16*s,hx+sw*2,cy+(20+(i*7)%9)*s)}c.stroke();
    if(snow)ell(c,cx,cy-9*s,16*s,4*s,'rgba(255,255,255,.9)');return}
  bulb(c,X,Y,6*s,12*s,'#2a1238','#4b2363');blades(c,X,Y-12*s,26*s,30*s,9,T[0],1.02,1.98);blades(c,X,Y-12*s,20*s,24*s,7,T[1],1.08,1.92);blades(c,X,Y-12*s,11*s,15*s,5,T[2],1.15,1.85);
  const gl=.6+.4*Math.sin(tm*2+v*20);ell(c,X,Y-14*s,4*s,4*s,`rgba(125,251,232,${gl})`);if(snow)ell(c,X,Y-30*s,10*s,3*s,'rgba(255,255,255,.88)')}
export function ell(c,x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fill()}
export function drawObj(c,o,tm){
  let X=o.x*TS+TS/2;const Y=o.y*TS+TS-3,v=o.v;
  switch(o.type){
  case'tree':{ell(c,X,Y,15,6,'rgba(0,0,0,.2)');if(o.wood<=0){c.fillStyle='#3d1d4a';c.fillRect(X-6,Y-8,12,8);ell(c,X,Y-8,6,3,'#8c4f86');return}
    const w=RS.WORKOBJ.get(o.id),sh=w?Math.sin(tm*14)*2.2:0;alienTree(c,X+sh,Y,v,tm);
    if(w){const ph=(tm*7)%1;c.fillStyle='#e7a6c8';for(let i=0;i<3;i++){c.fillRect(X+(i-1)*9*ph+8,Y-14-ph*10+ph*ph*22+i*2,3,2)}}return}
  case'fruit':{ell(c,X,Y,15,6,'rgba(0,0,0,.2)');{const sh=RS.WORKOBJ.get(o.id)?Math.sin(tm*12)*1.6:0;X+=sh}
    // A lantern tree: a violet trunk, drooping teal fronds and glowing amber pods (Phase 14).
    c.fillStyle='#3f2552';c.beginPath();c.moveTo(X-4,Y);c.quadraticCurveTo(X-2,Y-14,X-5,Y-26);c.lineTo(X+3,Y-26);c.quadraticCurveTo(X+5,Y-12,X+4,Y);c.closePath();c.fill();
    const lc=[['#1f8f86','#2fb7a6'],['#17806f','#25a890'],['#7a3a6a','#a8506e'],['#6f8a90','#c9dfe6']][RS.SEAI||0];for(let i=0;i<7;i++){const a=-2.7+i*.36,sw=Math.sin(tm*1.3+i+v*5)*1.5;c.fillStyle=i%2?lc[0]:lc[1];c.beginPath();c.moveTo(X-1,Y-28);c.quadraticCurveTo(X+Math.cos(a)*24,Y-30+Math.sin(a)*18-10,X+Math.cos(a)*20+sw,Y-18+Math.sin(a)*4);c.quadraticCurveTo(X+Math.cos(a)*12,Y-28+Math.sin(a)*8,X+1,Y-28);c.fill()}
    ell(c,X,Y-31,9,6,'#5bd6c2');if(RS.SEAI===3)ell(c,X,Y-36,9,3,'rgba(255,255,255,.9)');
    for(let i=0;i<o.fruit;i++){const fx=X-12+((i*9+v*20)%24),fy=Y-14-((i*7)%10)-4;c.fillStyle='rgba(255,190,80,.35)';c.beginPath();c.arc(fx,fy,5.5,0,7);c.fill();c.fillStyle='#ffb347';c.beginPath();c.ellipse(fx,fy,2.6,3.6,0,0,7);c.fill();c.fillStyle='#fff2b0';c.fillRect(fx-1,fy-2,1.5,1.5)}return}
  case'bush':{ell(c,X,Y,12,4,'rgba(0,0,0,.18)');{const sh=RS.WORKOBJ.get(o.id)?Math.sin(tm*12)*1.4:0;X+=sh}
    // A coral bush: magenta branches with cyan berries (Phase 14).
    const bc=RS.SEAI===2?'#b8325e':RS.SEAI===3?'#9a6a8a':'#d63f8e';c.strokeStyle=bc;c.lineCap='round';
    for(let i=0;i<5;i++){const a=-2.5+i*.5+Math.sin(tm+i+v*4)*.04;c.lineWidth=3;c.beginPath();c.moveTo(X,Y-1);const ex=X+Math.cos(a)*13,ey=Y-2+Math.sin(a)*13;c.quadraticCurveTo(X+Math.cos(a)*5,Y-8,ex,ey);c.stroke();c.lineWidth=1.8;c.beginPath();c.moveTo((X+ex)/2+Math.cos(a)*2,(Y+ey)/2-3);c.lineTo(ex+Math.cos(a+.8)*5,ey+Math.sin(a+.8)*5);c.stroke();ell(c,ex,ey,2.4,2.4,'#ff8fc8')}
    c.lineCap='butt';if(RS.SEAI===3)ell(c,X,Y-12,8,2.5,'rgba(255,255,255,.85)');
    for(let i=0;i<o.berries;i++){c.fillStyle='#5ff2e6';c.beginPath();c.arc(X-8+((i*7+v*9)%16),Y-5-((i*5)%9),2.3,0,7);c.fill()}return}
  // Phase 16: the plants nobody has eaten, and the snarevine.
  case'plant':{const sw=Math.sin(tm*1.4+v*9)*1.2;
    if(o.sp==='sweetroot'){ell(c,X,Y,9,3,'rgba(0,0,0,.18)');if(o.n>0){ell(c,X,Y-2,5,3,'#e8762e')}c.fillStyle='#2f9a5a';for(let i=0;i<5;i++){const a=-2.6+i*.45;c.beginPath();c.moveTo(X,Y-3);c.quadraticCurveTo(X+Math.cos(a)*7+sw,Y-3+Math.sin(a)*10,X+Math.cos(a)*11+sw,Y-3+Math.sin(a)*13);c.quadraticCurveTo(X+Math.cos(a)*4,Y-5+Math.sin(a)*6,X,Y-3);c.fill()}c.strokeStyle='#ff9b4a';c.lineWidth=1;c.beginPath();c.moveTo(X,Y-3);c.lineTo(X+sw,Y-13);c.stroke();return}
    if(o.sp==='ashpod'){ell(c,X,Y,8,3,'rgba(0,0,0,.18)');c.strokeStyle='#5e7a6a';c.lineWidth=2;c.beginPath();c.moveTo(X,Y);c.quadraticCurveTo(X+sw,Y-9,X+sw*1.5,Y-16);c.stroke();for(let i=0;i<o.n;i++){const px=X+sw+(i-1)*5,py=Y-9-i*3;c.fillStyle='#9fb3a0';c.beginPath();c.ellipse(px,py,2.4,4,(i-1)*.5,0,7);c.fill();c.fillStyle='#6f7d72';c.fillRect(px-.5,py-3,1,6)}return}
    if(o.sp==='bloodcap'){ell(c,X,Y,8,3,'rgba(0,0,0,.2)');for(let i=0;i<Math.max(1,o.n);i++){const dx=(i-1)*6,h=7+((i*5+v*10)%4);c.fillStyle='#efe0d6';c.fillRect(X+dx-1.2,Y-h,2.4,h);c.fillStyle=o.n>0?'#c21f3a':'#6e3a44';c.beginPath();c.ellipse(X+dx,Y-h,5,3.2,0,Math.PI,0);c.fill();c.fillStyle='#ffd0d8';c.fillRect(X+dx-2,Y-h-2,1.2,1.2);c.fillRect(X+dx+1,Y-h-1,1,1)}return}
    // snarevine: low creeping vines with hooked barbs
    c.strokeStyle='#4f8a3a';c.lineWidth=2;for(let i=0;i<4;i++){const a=i*1.6+v*3;c.beginPath();c.moveTo(X-14*Math.cos(a),Y-3-2*Math.sin(a));c.bezierCurveTo(X-5,Y-9+sw,X+5,Y+2-sw,X+14*Math.cos(a+.6),Y-4);c.stroke()}
    c.fillStyle='#d6ff6a';for(let i=0;i<7;i++){const bx=X-12+((i*7+v*13)%24),by=Y-3-((i*3)%6);c.beginPath();c.moveTo(bx,by);c.lineTo(bx+2,by-3);c.lineTo(bx+1,by);c.fill()}return}
  case'rock':{ell(c,X,Y,13,5,'rgba(0,0,0,.2)');if(RS.WORKOBJ.get(o.id)&&Math.sin(tm*8)>.6){c.fillStyle='#ffe27a';for(let i=0;i<4;i++)c.fillRect(X+Math.cos(i*1.7+tm*20)*9,Y-12+Math.sin(i*2.3+tm*20)*7,2,2)}const s=.7+o.stone*.08;c.fillStyle='#8c9399';c.beginPath();c.moveTo(X-13*s,Y);c.lineTo(X-9*s,Y-14*s);c.lineTo(X+2*s,Y-19*s);c.lineTo(X+13*s,Y-8*s);c.lineTo(X+14*s,Y);c.closePath();c.fill();c.fillStyle='#b6bdc2';c.beginPath();c.moveTo(X-9*s,Y-14*s);c.lineTo(X+2*s,Y-19*s);c.lineTo(X+3*s,Y-9*s);c.closePath();c.fill();return}
  case'pinktree':{const g=clamp((G.T-o.bornT)/180,0,1);if(g<=0)return;const s=g,pu=.7+.3*Math.sin(tm*1.6);ell(c,X,Y,16*s,6*s,'rgba(0,0,0,.2)');c.save();c.translate(X,Y);c.scale(s,s);
    // The glowfruit tree: a pale twisted trunk and a crown that glows from inside.
    c.fillStyle='#d9c8f0';c.beginPath();c.moveTo(-5,0);c.bezierCurveTo(-9,-10,4,-14,-2,-26);c.lineTo(4,-26);c.bezierCurveTo(10,-14,-2,-10,5,0);c.closePath();c.fill();
    const gl=c.createRadialGradient(0,-38,4,0,-38,34);gl.addColorStop(0,`rgba(255,240,170,${.9*pu})`);gl.addColorStop(.5,'rgba(120,255,225,.55)');gl.addColorStop(1,'rgba(120,255,225,0)');c.fillStyle=gl;c.beginPath();c.arc(0,-38,34,0,7);c.fill();
    ell(c,0,-38,20,16,'rgba(90,230,210,.75)');ell(c,-11,-30,12,10,'rgba(60,200,190,.8)');ell(c,11,-31,12,10,'rgba(60,200,190,.8)');ell(c,-2,-46,11,8,'rgba(190,255,240,.85)');
    for(let i=0;i<o.fruit;i++){c.fillStyle='#ffe36b';c.shadowColor='#ffe36b';c.shadowBlur=8;c.beginPath();c.arc(-14+((i*10)%28),-24-((i*6)%14),3.4,0,7);c.fill();c.shadowBlur=0}
    c.restore();c.fillStyle='rgba(170,255,235,.85)';for(let i=0;i<6;i++){const a=tm*.7+i*1.05,py=((tm*14+i*23)%46);c.beginPath();c.arc(X+Math.sin(a)*22,Y-60+py,1.6,0,7);c.fill()}return}
  case'shrine':{const X0=o.x*TS+TS/2,Y0=o.y*TS+TS/2+8,pu=.6+.4*Math.sin(tm*2);ell(c,X0,Y0+8,46,15,'rgba(0,0,0,.25)');
    // ORA's core (Phase 14): the Asterion's nose, half buried, with the terminal and the reactor beside it.
    c.fillStyle='#5d6b7c';c.beginPath();c.moveTo(X0-44,Y0+6);c.quadraticCurveTo(X0-46,Y0-30,X0-14,Y0-38);c.lineTo(X0+8,Y0-34);c.lineTo(X0+4,Y0+8);c.closePath();c.fill();
    c.fillStyle='#8796a8';c.beginPath();c.moveTo(X0-40,Y0-4);c.quadraticCurveTo(X0-40,Y0-28,X0-14,Y0-34);c.lineTo(X0-12,Y0-24);c.quadraticCurveTo(X0-30,Y0-20,X0-30,Y0-2);c.closePath();c.fill();
    c.strokeStyle='#3f4a57';c.lineWidth=1.5;for(let k=0;k<3;k++){c.beginPath();c.moveTo(X0-30+k*11,Y0+6);c.quadraticCurveTo(X0-32+k*12,Y0-18,X0-18+k*10,Y0-34+k*1.5);c.stroke()}
    c.fillStyle='#1d3b4a';c.beginPath();c.ellipse(X0-26,Y0-18,7,4.5,-.5,0,7);c.fill();c.fillStyle=`rgba(120,255,230,${.35*pu})`;c.beginPath();c.ellipse(X0-27,Y0-19,4,2,-.5,0,7);c.fill();
    c.fillStyle='rgba(30,20,30,.35)';c.beginPath();c.ellipse(X0-2,Y0-8,9,14,0,0,7);c.fill();
    c.fillStyle='#ffffff';c.fillRect(X0-22,Y0-6,16,3);c.fillStyle='#2f4f86';c.fillRect(X0-22,Y0-3,16,2);
    // the reactor
    c.fillStyle='#4a5563';c.beginPath();c.roundRect(X0+16,Y0-26,18,32,5);c.fill();c.fillStyle='#6f7d8d';c.fillRect(X0+16,Y0-26,18,5);
    const rg=c.createLinearGradient(0,Y0-20,0,Y0);rg.addColorStop(0,`rgba(90,255,210,${.95*pu})`);rg.addColorStop(1,'rgba(40,160,180,.6)');c.fillStyle=rg;c.fillRect(X0+21,Y0-19,8,20);
    c.strokeStyle='#2d3540';c.lineWidth=2;c.beginPath();c.moveTo(X0+16,Y0-4);c.quadraticCurveTo(X0+6,Y0+4,X0+2,Y0-6);c.stroke();
    // the terminal
    c.fillStyle='#39424e';c.fillRect(X0+1,Y0-14,4,18);c.fillStyle='#2b323b';c.beginPath();c.roundRect(X0-8,Y0-30,22,17,3);c.fill();
    c.fillStyle=o.built?`rgba(80,240,220,${.55+.35*pu})`:'#1b2229';c.fillRect(X0-6,Y0-28,18,13);
    if(o.built){c.fillStyle='rgba(10,40,45,.8)';for(let k=0;k<3;k++)c.fillRect(X0-4,Y0-26+k*4,6+((k*5+Math.floor(tm*3))%9),1.5);
      const g=c.createRadialGradient(X0+3,Y0-22,2,X0+3,Y0-22,40);g.addColorStop(0,`rgba(120,255,230,${.35*pu})`);g.addColorStop(1,'rgba(120,255,230,0)');c.fillStyle=g;c.beginPath();c.arc(X0+3,Y0-22,40,0,7);c.fill();
      c.fillStyle='#9ff7e8';c.beginPath();c.arc(X0+3,Y0-40+Math.sin(tm*2)*2,3.5,0,7);c.fill()}return}
  case'wreck':{const f=clamp(o.metal/(o.m0||o.metal||1),0,1),s=.55+.45*f;ell(c,X,Y+2,26*s,8*s,'rgba(0,0,0,.25)');
    if(RS.WORKOBJ.get(o.id)&&Math.sin(tm*9)>.5){c.fillStyle='#bff9ff';for(let i=0;i<5;i++)c.fillRect(X+Math.cos(i*1.9+tm*24)*11,Y-14+Math.sin(i*2.1+tm*24)*8,2,2)}
    if(o.metal<=0){c.fillStyle='#4d5560';c.fillRect(X-10,Y-3,20,3);c.fillStyle='#6b7480';c.fillRect(X-6,Y-6,7,3);return}
    if(o.part==='hull'){c.fillStyle='#55626f';c.beginPath();c.moveTo(X-28*s,Y);c.quadraticCurveTo(X-24*s,Y-30*s,X+4*s,Y-28*s);c.quadraticCurveTo(X+26*s,Y-24*s,X+28*s,Y);c.closePath();c.fill();
      c.fillStyle='#7d8b9a';c.beginPath();c.moveTo(X-22*s,Y-4*s);c.quadraticCurveTo(X-20*s,Y-24*s,X+2*s,Y-24*s);c.lineTo(X+2*s,Y-16*s);c.quadraticCurveTo(X-12*s,Y-16*s,X-14*s,Y-4*s);c.closePath();c.fill();
      c.strokeStyle='#38424d';c.lineWidth=1.4;for(let k=-2;k<=2;k++){c.beginPath();c.moveTo(X+k*10*s,Y);c.lineTo(X+k*9*s,Y-26*s+Math.abs(k)*5*s);c.stroke()}
      c.fillStyle='rgba(25,18,30,.45)';c.beginPath();c.ellipse(X+14*s,Y-10*s,7*s,5*s,.3,0,7);c.fill();return}
    if(o.part==='engine'){c.fillStyle='#4c5664';c.beginPath();c.roundRect(X-24*s,Y-22*s,36*s,20*s,8*s);c.fill();c.fillStyle='#6d7988';c.fillRect(X-24*s,Y-22*s,36*s,5*s);
      c.fillStyle='#343c46';c.beginPath();c.moveTo(X+12*s,Y-24*s);c.lineTo(X+26*s,Y-30*s);c.lineTo(X+26*s,Y+4*s);c.lineTo(X+12*s,Y);c.closePath();c.fill();
      c.fillStyle=`rgba(255,120,60,${.25+.2*Math.sin(tm*3+o.id)})`;c.beginPath();c.ellipse(X+25*s,Y-13*s,3*s,15*s,0,0,7);c.fill();return}
    if(o.part==='wing'){c.fillStyle='#6a7786';c.beginPath();c.moveTo(X-30*s,Y-2);c.lineTo(X+20*s,Y-14*s);c.lineTo(X+26*s,Y-4*s);c.lineTo(X-24*s,Y+4);c.closePath();c.fill();c.fillStyle='#e8eef2';c.fillRect(X+4*s,Y-10*s,12*s,2.5*s);c.fillStyle='#2f4f86';c.fillRect(X-8*s,Y-6*s,10*s,2.5*s);return}
    if(o.part==='droppod'){c.fillStyle='rgba(40,20,30,.35)';c.beginPath();c.ellipse(X,Y,24*s,8*s,0,0,7);c.fill();c.save();c.translate(X,Y-8*s);c.rotate(-.5);c.fillStyle='#7f8f9e';c.beginPath();c.moveTo(-9*s,10*s);c.lineTo(-7*s,-10*s);c.quadraticCurveTo(0,-18*s,7*s,-10*s);c.lineTo(9*s,10*s);c.closePath();c.fill();c.fillStyle='#3a2a2a';c.fillRect(-9*s,7*s,18*s,4*s);c.fillStyle=o.cargo==='sleeper'&&o.found===false?'rgba(150,255,235,'+(.4+.3*Math.sin(tm*3))+')':'#2c3f52';c.fillRect(-3*s,-8*s,6*s,6*s);c.restore();
      if(o.supply){c.fillStyle='#f2b84b';c.fillRect(X-2,Y-26*s,4,4)}return}
    if(o.part==='pod'){c.fillStyle='#8aa0b2';c.beginPath();c.ellipse(X,Y-10*s,22*s,11*s,-.15,0,7);c.fill();c.fillStyle='rgba(150,255,235,.35)';c.beginPath();c.ellipse(X-2*s,Y-13*s,14*s,6*s,-.15,0,7);c.fill();c.strokeStyle='#4b5866';c.lineWidth=1.2;c.beginPath();c.ellipse(X,Y-10*s,22*s,11*s,-.15,0,7);c.stroke();return}
    c.fillStyle='#5e6a77';c.beginPath();c.moveTo(X-14*s,Y);c.lineTo(X-8*s,Y-12*s);c.lineTo(X+6*s,Y-9*s);c.lineTo(X+2*s,Y);c.closePath();c.fill();c.fillStyle='#7f8c99';c.beginPath();c.moveTo(X+2*s,Y);c.lineTo(X+10*s,Y-8*s);c.lineTo(X+16*s,Y-2*s);c.closePath();c.fill();c.fillStyle='#424b55';c.fillRect(X-4*s,Y-5*s,6*s,5*s);return}
  case'hut':{const lv=o.lvl||0,oc=RS.INHUT.get(o.id);ell(c,X,Y,lv?28:24,8,'rgba(0,0,0,.22)');
    if(lv>=1)garden(c,X,Y,o,lv);
    if(lv===0&&o.mat==='metal'){c.fillStyle='#64717f';c.beginPath();c.moveTo(X-22,Y);c.lineTo(X-22,Y-16);c.arc(X,Y-16,22,Math.PI,0);c.lineTo(X+22,Y);c.closePath();c.fill();
      c.fillStyle='#8593a2';c.beginPath();c.moveTo(X-18,Y-16);c.arc(X,Y-16,18,Math.PI,Math.PI*1.5);c.lineTo(X,Y-28);c.arc(X,Y-16,12,Math.PI*1.5,Math.PI,true);c.closePath();c.fill();
      c.strokeStyle='#424d59';c.lineWidth=1.2;for(let k=-1;k<=1;k++){c.beginPath();c.moveTo(X+k*12,Y);c.lineTo(X+k*12,Y-16-Math.sqrt(484-144*k*k)+4);c.stroke()}
      c.fillStyle='#2c333b';c.beginPath();c.roundRect(X-6,Y-15,12,15,3);c.fill();c.fillStyle='#39424d';c.fillRect(X+12,Y-46,1.5,10);c.fillStyle=Math.sin(tm*3+o.id)>0?'#7ff7e0':'#2a6f66';c.fillRect(X+11,Y-48,3.5,3)}
    else if(lv===0){c.fillStyle='#a9743f';c.fillRect(X-18,Y-26,36,26);c.fillStyle='#8c5c30';for(let i=0;i<4;i++)c.fillRect(X-18+i*9,Y-26,2,26);c.fillStyle='#d9a441';c.beginPath();c.moveTo(X-24,Y-24);c.lineTo(X,Y-48);c.lineTo(X+24,Y-24);c.closePath();c.fill();c.fillStyle='#b98a2e';c.beginPath();c.moveTo(X,Y-48);c.lineTo(X+24,Y-24);c.lineTo(X+8,Y-24);c.closePath();c.fill();c.fillStyle='#3a2414';c.fillRect(X-5,Y-16,10,16)}
    else{const wall=lv===1?'#d8b48a':'#c46a52',line=lv===1?'#bf9a6c':'#9e4d3b',roof=lv===1?'#c9a04a':'#a8402e',roof2=lv===1?'#a98436':'#86311f';
      c.fillStyle=wall;c.fillRect(X-22,Y-28,44,28);c.fillStyle=line;for(let r=0;r<5;r++)for(let k=0;k<6;k++)c.fillRect(X-22+k*8+(r%2?4:0),Y-27+r*6,7,1);
      c.fillStyle='#7d5a3a';c.fillRect(X+10,Y-52,6,16);c.fillStyle=roof;c.beginPath();c.moveTo(X-28,Y-26);c.lineTo(X-6,Y-50);c.lineTo(X+6,Y-50);c.lineTo(X+28,Y-26);c.closePath();c.fill();
      c.fillStyle=roof2;if(lv===2){for(let r=0;r<4;r++){const yy=Y-30-r*6,w=28-r*5.5;for(let k=-w;k<w;k+=6)c.fillRect(X+k,yy,5,2)}}else{c.beginPath();c.moveTo(X+6,Y-50);c.lineTo(X+28,Y-26);c.lineTo(X+14,Y-26);c.closePath();c.fill()}
      c.fillStyle='#4a2e1a';c.beginPath();c.moveTo(X-6,Y);c.lineTo(X-6,Y-13);c.arc(X,Y-13,6,Math.PI,0);c.lineTo(X+6,Y);c.fill();
      c.fillStyle=oc?'rgba(255,214,110,.95)':'#3b4a55';c.fillRect(X-18,Y-21,8,8);c.fillRect(X+11,Y-21,8,8);c.fillStyle=lv===2?'#f4ede2':'#8a6a48';c.fillRect(X-18,Y-17.5,8,1);c.fillRect(X-14.5,Y-21,1,8);c.fillRect(X+11,Y-17.5,8,1);c.fillRect(X+14.5,Y-21,1,8);
      if(oc&&RS.SMOKE)for(let i=0;i<3;i++){const f=((tm*.35+i/3+o.id*.13)%1);c.fillStyle=`rgba(225,225,230,${.55*(1-f)})`;c.beginPath();c.arc(X+13+Math.sin(f*6+i)*4,Y-56-f*28,3+f*6,0,7);c.fill()}}
    if(oc){if(lv===0&&o.mat!=='metal'){c.fillStyle='rgba(255,214,110,.95)';c.fillRect(X+8,Y-22,7,7)}c.fillStyle='rgba(255,210,100,.25)';c.beginPath();c.arc(X,Y-14,34,0,7);c.fill();c.fillStyle='rgba(255,255,255,.9)';c.font='bold 11px sans-serif';c.fillText('z',X+14,Y-52-Math.sin(tm*2)*2);c.font='bold 14px sans-serif';c.fillText('Z',X+20,Y-62-Math.sin(tm*2+1)*2)}return}
  case'well':{ell(c,X,Y,16,6,'rgba(0,0,0,.22)');c.fillStyle='#8a9093';c.beginPath();c.ellipse(X,Y-6,13,6,0,0,7);c.fill();c.fillRect(X-13,Y-12,26,6);c.fillStyle='#a9b0b3';c.beginPath();c.ellipse(X,Y-12,13,6,0,0,7);c.fill();c.fillStyle='#24435e';c.beginPath();c.ellipse(X,Y-12,9,3.6,0,0,7);c.fill();
    c.fillStyle='#7a5530';c.fillRect(X-12,Y-34,3,22);c.fillRect(X+9,Y-34,3,22);c.fillStyle='#9b6b3a';c.beginPath();c.moveTo(X-17,Y-32);c.lineTo(X,Y-42);c.lineTo(X+17,Y-32);c.closePath();c.fill();c.fillStyle='#5a3d22';c.fillRect(X-10,Y-30,20,2);
    const sw=Math.sin(tm*1.6)*1.5;c.strokeStyle='#5a3d22';c.lineWidth=1;c.beginPath();c.moveTo(X,Y-29);c.lineTo(X+sw,Y-20);c.stroke();c.fillStyle='#8c5c30';c.fillRect(X-3+sw,Y-21,6,5);return}
  case'gate':{ell(c,X,Y,34,9,'rgba(0,0,0,.22)');for(const dx of[-20,20]){c.fillStyle='#8f969a';c.fillRect(X+dx-9,Y-46,18,46);c.fillStyle='#b4bbbe';c.fillRect(X+dx-10,Y-50,20,5);for(let k=0;k<3;k++)c.fillRect(X+dx-10+k*7,Y-55,5,5);c.fillStyle='#3b4a55';c.fillRect(X+dx-2,Y-38,4,7)}
    c.fillStyle='#9aa0a3';c.fillRect(X-11,Y-40,22,10);c.fillStyle='#4a2e1a';c.beginPath();c.moveTo(X-9,Y);c.lineTo(X-9,Y-20);c.arc(X,Y-20,9,Math.PI,0);c.lineTo(X+9,Y);c.fill();c.fillStyle='#6b4a2a';for(let k=-7;k<8;k+=4)c.fillRect(X+k,Y-26,1.5,26);
    c.fillStyle='#7a5530';c.fillRect(X+19,Y-74,2,20);c.fillStyle='#e94f8a';c.beginPath();c.moveTo(X+21,Y-74);c.lineTo(X+33,Y-70+Math.sin(tm*3)*2);c.lineTo(X+21,Y-66);c.fill();return}
  case'fire':{ell(c,X,Y,11,4,'rgba(0,0,0,.2)');c.fillStyle='#6a4a2a';c.fillRect(X-10,Y-5,20,4);c.fillStyle='#8a8f93';for(let i=0;i<6;i++){c.beginPath();c.arc(X+Math.cos(i*1.05)*11,Y-3+Math.sin(i*1.05)*3,3,0,7);c.fill()}
    if(!(o.fuel>0)){ell(c,X,Y-4,8,3,'#4a4a4a');return}const q=Math.min(1,.45+o.fuel/14),f=(1+Math.sin(tm*14+o.x)*.15)*q;ell(c,X,Y-12*q,7*f,12*f,'#ff8a1f');ell(c,X,Y-10*q,4.5*f,8*f,'#ffd24a');return}
  case'site':{const pr=o.prog;c.save();ell(c,X,Y,22,8,'rgba(0,0,0,.18)');c.strokeStyle='rgba(255,255,255,.75)';c.setLineDash([4,3]);c.strokeRect(X-19,Y-10,38,14);c.setLineDash([]);c.strokeStyle='#8a5a2b';c.lineWidth=2;for(const dx of[-18,18]){c.beginPath();c.moveTo(X+dx,Y+3);c.lineTo(X+dx,Y-16);c.stroke()}
    if(o.kind==='hut'||o.kind==='storage'){const hgt=pr*28;c.fillStyle='#a9743f';c.fillRect(X-16,Y-hgt,32,hgt);if(pr>.65){c.fillStyle='#d9a441';c.beginPath();c.moveTo(X-22,Y-24);c.lineTo(X,Y-24-(pr-.65)*60);c.lineTo(X+22,Y-24);c.closePath();c.fill()}}
    else if(o.kind==='fire'){c.fillStyle='#8a8f93';for(let i=0;i<Math.ceil(pr*6);i++){c.beginPath();c.arc(X+Math.cos(i*1.05)*11,Y-3+Math.sin(i*1.05)*3,3,0,7);c.fill()}}
    else{c.fillStyle='#8a5f3a';c.fillRect(X-16,Y-8,32*Math.max(.1,pr),10)}
    let k=0;for(const m in o.have){for(let i=0;i<Math.min(o.have[m],6);i++){c.fillStyle=m==='wood'?'#8a5a2b':m==='stone'?'#9aa3a8':'#d9c27a';c.fillRect(X-30+(k%3)*5,Y-2-Math.floor(k/3)*4,m==='wood'?8:5,3);k++}}
    c.fillStyle='rgba(0,0,0,.55)';c.fillRect(X-20,Y-40,40,5);c.fillStyle=pr>0?'#7be07b':'#e0c860';c.fillRect(X-20,Y-40,40*Math.max(pr,.04),5);
    c.font='12px sans-serif';if(G.T-o.work<40)c.fillText('🔨',X-6,Y-46+Math.sin(tm*10)*2);c.restore();return}
  case'field':{const x0=o.x*TS,y0=o.y*TS;c.fillStyle='#8a5f3a';c.fillRect(x0+1,y0+1,TS-2,TS-2);c.fillStyle='#704a2b';for(let i=0;i<4;i++)c.fillRect(x0+3,y0+5+i*7,TS-6,3);
    if(o.state==='planted'){const g=clamp((o.grow||0)/216,.15,1);c.fillStyle='#5bc257';for(let i=0;i<4;i++)for(let j=0;j<3;j++){c.fillRect(x0+6+j*9,y0+5+i*7-g*7,3,3+g*7)}}
    else if(o.state==='ripe'){c.fillStyle='#e8c040';for(let i=0;i<4;i++)for(let j=0;j<3;j++){c.fillRect(x0+6+j*9,y0-2+i*7,3,11)}}
    c.strokeStyle='#d8b078';c.lineWidth=2;c.strokeRect(x0+1,y0+1,TS-2,TS-2);
    if(RS.FENCE){c.fillStyle='#8a6232';for(let i=0;i<=4;i++){c.fillRect(x0+i*(TS/4)-1,y0-4,2,6);c.fillRect(x0+i*(TS/4)-1,y0+TS-4,2,6)}c.fillRect(x0,y0-2,TS,1.5);c.fillRect(x0,y0+TS-2,TS,1.5)}return}
  case'altar':{ell(c,X,Y,16,5,'rgba(0,0,0,.2)');c.fillStyle='#8f989d';c.fillRect(X-12,Y-12,24,12);c.fillStyle='#b9c2c6';c.fillRect(X-14,Y-15,28,4);if(o.offer){c.fillStyle='#d94f4f';c.beginPath();c.arc(X-4,Y-17,2.5,0,7);c.fill();c.fillStyle='#e0a040';c.beginPath();c.arc(X+3,Y-17,2.5,0,7);c.fill()}c.fillStyle=`rgba(255,235,150,${.25+.15*Math.sin(tm*2)})`;c.beginPath();c.arc(X,Y-22,8,0,7);c.fill();return}
  case'stones':{ell(c,X,Y,34,12,'rgba(0,0,0,.18)');for(let i=0;i<8;i++){const a=i*.785,px=X+Math.cos(a)*26,py=Y+Math.sin(a)*9;c.fillStyle=i%2?'#8b9196':'#a3aaae';c.fillRect(px-4,py-22,8,22);c.fillStyle='#c3c9cc';c.fillRect(px-4,py-22,8,3)}c.fillStyle='#8b9196';c.fillRect(X-16,Y-30,32,5);return}
  // Phase 19: ruins of Eden's first people, the rover shed and the beacon; Phase 17: the shipyard.
  case'ruin':{ell(c,X,Y,30,9,'rgba(0,0,0,.25)');const h=[30,22,38,16,26];c.fillStyle='#5b4a6e';for(let i=0;i<5;i++){const x=X-26+i*12+(o.look?3:0),hh=h[(i+(o.look||0))%5];c.fillRect(x,Y-hh,8,hh);c.fillStyle='#74628a';c.fillRect(x,Y-hh,8,3);c.fillStyle='#5b4a6e'}
    c.fillStyle='#6a5a7d';c.fillRect(X-28,Y-34,30,6);if(o.found!==false){c.fillStyle='rgba(216,107,255,'+(.25+.2*Math.sin(tm*2+o.id))+')';for(let i=0;i<3;i++)c.fillRect(X-22+i*16,Y-20+Math.sin(tm*1.5+i)*2,4,3)}return}
  case'rover':{ell(c,X,Y,28,8,'rgba(0,0,0,.22)');c.fillStyle='#4e5d6b';c.fillRect(X-26,Y-30,30,30);c.fillStyle='#6f8090';c.beginPath();c.moveTo(X-30,Y-30);c.lineTo(X-11,Y-42);c.lineTo(X+8,Y-30);c.closePath();c.fill();c.fillStyle='#22303c';c.fillRect(X-20,Y-20,18,20);
    c.fillStyle='#c9d4dc';c.fillRect(X+6,Y-14,22,9);c.fillStyle='#9fb3c2';c.fillRect(X+10,Y-20,10,6);c.fillStyle='#1d252c';for(const dx of[9,25]){c.beginPath();c.arc(X+dx,Y-3,4,0,7);c.fill()}return}
  case'beacon':{ell(c,X,Y,16,6,'rgba(0,0,0,.22)');c.strokeStyle='#8a97a3';c.lineWidth=2;c.beginPath();c.moveTo(X-10,Y);c.lineTo(X,Y-58);c.lineTo(X+10,Y);c.moveTo(X-6,Y-20);c.lineTo(X+6,Y-20);c.moveTo(X-3,Y-40);c.lineTo(X+3,Y-40);c.stroke();
    const on=Math.sin(tm*4)>0;c.fillStyle=on?'#ff6b6b':'#6b2a2a';c.beginPath();c.arc(X,Y-60,3.5,0,7);c.fill();if(on){c.strokeStyle='rgba(255,140,140,.35)';c.lineWidth=1.5;for(const r of[8,14]){c.beginPath();c.arc(X,Y-60,r+(tm*10)%6,-2.6,-.5);c.stroke()}}return}
  case'shipyard':{ell(c,X,Y,46,12,'rgba(0,0,0,.25)');c.strokeStyle='#7a6a55';c.lineWidth=2;for(const dx of[-34,34]){c.beginPath();c.moveTo(X+dx,Y);c.lineTo(X+dx,Y-70);c.stroke()}c.beginPath();c.moveTo(X-36,Y-70);c.lineTo(X+36,Y-70);c.stroke();
    c.fillStyle='#c9d2da';c.beginPath();c.moveTo(X,Y-78);c.quadraticCurveTo(X+16,Y-50,X+12,Y-8);c.lineTo(X-12,Y-8);c.quadraticCurveTo(X-16,Y-50,X,Y-78);c.fill();c.fillStyle='#8fa3b4';c.fillRect(X-12,Y-14,24,6);c.fillStyle='#5fc8e8';c.beginPath();c.arc(X,Y-52,4,0,7);c.fill();
    c.fillStyle='#8fa3b4';c.beginPath();c.moveTo(X-12,Y-20);c.lineTo(X-22,Y-4);c.lineTo(X-12,Y-8);c.fill();c.beginPath();c.moveTo(X+12,Y-20);c.lineTo(X+22,Y-4);c.lineTo(X+12,Y-8);c.fill();return}
  case'temple':{ell(c,X,Y,40,10,'rgba(0,0,0,.22)');c.fillStyle='#d8d2c2';c.fillRect(X-34,Y-6,68,6);for(let i=0;i<6;i++){c.fillStyle='#ece6d6';c.fillRect(X-30+i*11.5,Y-40,6,34)}c.fillStyle='#e4ddcb';c.fillRect(X-36,Y-46,72,6);c.fillStyle='#cfc7b2';c.beginPath();c.moveTo(X-38,Y-46);c.lineTo(X,Y-66);c.lineTo(X+38,Y-46);c.closePath();c.fill();c.fillStyle=`rgba(255,235,150,${.2+.1*Math.sin(tm*2)})`;c.beginPath();c.arc(X,Y-26,14,0,7);c.fill();return}
  case'storage':{ell(c,X,Y,22,7,'rgba(0,0,0,.22)');c.fillStyle='#b78548';c.fillRect(X-18,Y-24,36,24);c.fillStyle='#8a6232';c.fillRect(X-18,Y-24,36,5);c.fillStyle='#d4a05f';c.fillRect(X-14,Y-17,12,12);c.fillRect(X+2,Y-17,12,12);c.strokeStyle='#8a6232';c.strokeRect(X-14,Y-17,12,12);c.strokeRect(X+2,Y-17,12,12);return}
  case'market':{ell(c,X,Y,40,10,'rgba(0,0,0,.2)');c.fillStyle='#c8a46e';c.fillRect(X-36,Y-6,72,6);const md=marketDay(),aw=['#e05a47','#f2c14e','#4fa3d1'];
    for(let i=0;i<3;i++){const sx=X-30+i*22;c.fillStyle='#7a5530';c.fillRect(sx,Y-30,2,26);c.fillRect(sx+16,Y-30,2,26);c.fillStyle='#a77a45';c.fillRect(sx-1,Y-12,20,6);
      for(let j=0;j<4;j++){c.fillStyle=j%2?'#fff':aw[i];c.beginPath();c.moveTo(sx-3+j*6,Y-30);c.lineTo(sx+3+j*6,Y-30);c.lineTo(sx+3+j*6,Y-25);c.lineTo(sx-3+j*6,Y-25);c.fill()}
      c.fillStyle=['#d94f4f','#e8c040','#8a6232'][i];for(let j=0;j<3;j++){c.beginPath();c.arc(sx+4+j*5,Y-14,2.2,0,7);c.fill()}}
    if(md){c.fillStyle='#f2c14e';c.fillRect(X+33,Y-44,2,40);c.fillStyle='#e05a47';c.beginPath();c.moveTo(X+35,Y-44);c.lineTo(X+47,Y-40+Math.sin(tm*4)*2);c.lineTo(X+35,Y-36);c.fill()}return}
  case'boat':{drawBoat(c,X,Y,o.boat,tm,!!o.party);return}
  case'grave':{ell(c,X,Y-2,10,4,'#6b5a3a');c.fillStyle='#b9bfc2';c.beginPath();c.roundRect(X-5,Y-17,10,16,4);c.fill();c.fillStyle='#8c9396';c.fillRect(X-1,Y-14,2,9);c.fillRect(X-3,Y-12,6,2);return}
  }
}
export function toolLine(c,x0,y0,ang,len,col,w){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x0,y0);c.lineTo(x0+Math.cos(ang)*len,y0+Math.sin(ang)*len);c.stroke()}
export function drawTool(c,p,X,Y,s,f,bob,tm){
  const a=p.cur;if(!a||p.asleep||p.kneel)return;
  const moving=p.path.length>0,work=a.s==='work';const hx=X+f*8*s,hy=Y-15*s-bob,ph=tm*7+p.id;
  c.lineCap='round';
  const swing=(base,amp)=>(f>0?base:Math.PI-base)+Math.sin(ph)*amp*f;
  if(a.a==='hunt'&&inv(p,'spear')>0||a.a==='hunt'){const th=work?Math.max(0,Math.sin(ph*.9))*10*s:0;const ang=f>0?-.9:Math.PI+.9;toolLine(c,hx+f*th-Math.cos(ang)*8*s,hy-Math.sin(ang)*8*s,ang,26*s,'#7a4e2b',2*s);const tx=hx+f*th+Math.cos(ang)*18*s,ty=hy+Math.sin(ang)*18*s;c.fillStyle='#cfd5d8';c.beginPath();c.arc(tx,ty,2.4*s,0,7);c.fill();return}
  if(!work)return;
  if(a.a==='gather'){
    if(a.what==='wood'){const an=swing(-.4,1.0);toolLine(c,hx,hy,an,15*s,'#7a4e2b',2.2*s);const ex=hx+Math.cos(an)*15*s,ey=hy+Math.sin(an)*15*s;c.fillStyle='#b8c0c4';c.beginPath();c.arc(ex,ey,3.6*s,0,7);c.fill();return}
    if(a.what==='stone'){const an=swing(-.6,1.1);toolLine(c,hx,hy,an,14*s,'#7a4e2b',2.2*s);const ex=hx+Math.cos(an)*14*s,ey=hy+Math.sin(an)*14*s;c.strokeStyle='#9aa3a8';c.lineWidth=2.4*s;c.beginPath();c.arc(ex,ey,4*s,an-1.4,an+1.4);c.stroke();return}
    if(a.what==='fruit'||a.what==='berries'||a.what==='pink_fruit'){c.strokeStyle=p.skin;c.lineWidth=3*s;const up=Math.sin(ph)*3*s;c.beginPath();c.moveTo(X+f*6*s,Y-17*s-bob);c.lineTo(X+f*9*s,Y-34*s-bob+up);c.stroke();return}
    if(a.what==='seeds'){c.strokeStyle=p.skin;c.lineWidth=3*s;c.beginPath();c.moveTo(X+f*6*s,Y-15*s-bob);c.lineTo(X+f*10*s,Y-3*s);c.stroke();return}
  }
  if(a.a==='fish'){const an=f>0?-.95:Math.PI+.95;toolLine(c,hx,hy,an,26*s,'#8a5a2b',1.8*s);const ex=hx+Math.cos(an)*26*s,ey=hy+Math.sin(an)*26*s;const bx=ex+f*8*s,by=Y+2*s+Math.sin(tm*3+p.id)*1.5;c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=1;c.beginPath();c.moveTo(ex,ey);c.lineTo(bx,by);c.stroke();c.fillStyle='#e8453c';c.beginPath();c.arc(bx,by,2.2,0,7);c.fill();c.strokeStyle='rgba(255,255,255,.55)';c.beginPath();c.ellipse(bx,by+2,6+((tm*6)%1)*6,2.4+((tm*6)%1)*2,0,0,7);c.stroke();return}
  if(a.a==='farm'){if(a.task==='harvest'){const an=swing(-.3,1.1);toolLine(c,hx,hy,an,9*s,'#7a4e2b',2*s);const ex=hx+Math.cos(an)*9*s,ey=hy+Math.sin(an)*9*s;c.strokeStyle='#c9d0d4';c.lineWidth=2*s;c.beginPath();c.arc(ex,ey,4*s,an,an+2);c.stroke()}
    else{const an=swing(-.2,.9);toolLine(c,hx,hy,an,17*s,'#7a4e2b',2*s);const ex=hx+Math.cos(an)*17*s,ey=hy+Math.sin(an)*17*s;c.fillStyle='#8c9399';c.fillRect(ex-3*s,ey-1.5*s,6*s,3*s)}return}
  if(a.a==='build'||a.a==='craft'){const an=swing(-.5,.9);toolLine(c,hx,hy,an,11*s,'#7a4e2b',2.2*s);const ex=hx+Math.cos(an)*11*s,ey=hy+Math.sin(an)*11*s;c.fillStyle='#8c9399';c.fillRect(ex-3.5*s,ey-3*s,7*s,5*s);return}
  if(a.a==='cook'||a.a==='tend_fire'){const an=swing(-.1,.5);toolLine(c,hx,hy,an,14*s,'#7a4e2b',1.8*s);return}
  if(a.a==='drink'||a.a==='collect_water'){c.fillStyle='rgba(120,200,255,.9)';for(let i=0;i<3;i++)c.fillRect(hx+f*(2+i*3),hy+6*s+((tm*5+i)%1)*6,2,2);return}
  if(a.a==='eat'){const up=Math.abs(Math.sin(ph*.7));c.strokeStyle=p.skin;c.lineWidth=3*s;c.beginPath();c.moveTo(X+f*6*s,Y-17*s-bob);c.lineTo(X+f*(5-up*2)*s,Y-(20+up*6)*s-bob);c.stroke();return}
}
export function drawPerson(c,p,tm,sel){
  const X=p.x*TS,Y=p.y*TS,a=age(p),s=a<1?.42:a<16?.5+.5*(a/16):1,moving=p.path.length>0&&!p.asleep,bob=moving?Math.abs(Math.sin(tm*9+p.id))*2.2*s:0,f=p.face||1;
  ell(c,X,Y,9*s,3.5*s,'rgba(0,0,0,.25)');
  if(sel){c.strokeStyle='#ffe27a';c.lineWidth=2.5;c.beginPath();c.ellipse(X,Y,14*s+3,6*s+2,0,0,7);c.stroke()}
  if(p.asleep){c.fillStyle=p.tunic;c.beginPath();c.ellipse(X,Y-5*s,11*s,5*s,0,0,7);c.fill();c.fillStyle=p.skin;c.beginPath();c.arc(X-10*s*f,Y-6*s,5.5*s,0,7);c.fill();c.fillStyle=p.hair;c.beginPath();c.arc(X-10*s*f,Y-8*s,5.5*s,Math.PI,0);c.fill();
    c.fillStyle='rgba(255,255,255,.85)';c.font=`bold ${10}px sans-serif`;c.fillText('z',X+4,Y-16-Math.sin(tm*2)*2);c.fillText('Z',X+10,Y-24-Math.sin(tm*2+1)*2);return}
  const k=p.kneel?5*s:0;
  const sw=moving?Math.sin(tm*9+p.id)*4*s:0;
  c.strokeStyle='#5a3a2a';c.lineWidth=3*s;c.lineCap='round';c.beginPath();if(!k){c.moveTo(X-3*s,Y-8*s-bob);c.lineTo(X-3*s+sw,Y);c.moveTo(X+3*s,Y-8*s-bob);c.lineTo(X+3*s-sw,Y)}else{c.moveTo(X-3*s,Y-6*s);c.lineTo(X-6*s,Y);c.moveTo(X+3*s,Y-6*s);c.lineTo(X+6*s,Y)}c.stroke();
  c.fillStyle=p.tunic;c.beginPath();c.roundRect(X-7*s,Y-20*s+k-bob,14*s,14*s,5*s);c.fill();c.fillStyle='rgba(0,0,0,.12)';c.fillRect(X-7*s,Y-9*s+k-bob,14*s,2.2*s);if(p.crew){c.fillStyle='#e8eef2';c.fillRect(X-7*s,Y-16*s+k-bob,14*s,1.8*s);c.fillStyle='#ff9a3c';c.fillRect(X+2*s,Y-14*s+k-bob,3*s,2.4*s)}
  if(p.kneel){c.strokeStyle=p.skin;c.lineWidth=3*s;c.beginPath();c.moveTo(X-6*s,Y-14*s+k);c.lineTo(X-4*s,Y-24*s+k);c.moveTo(X+6*s,Y-14*s+k);c.lineTo(X+4*s,Y-24*s+k);c.stroke()}
  else{c.strokeStyle=p.skin;c.lineWidth=3*s;c.beginPath();c.moveTo(X-7*s,Y-17*s-bob);c.lineTo(X-10*s,Y-10*s-bob+sw*.5);c.moveTo(X+7*s,Y-17*s-bob);c.lineTo(X+10*s,Y-10*s-bob-sw*.5);c.stroke()}
  drawTool(c,p,X,Y,s,f,bob,tm);
  const hy=Y-26*s+k-bob;c.fillStyle=p.skin;c.beginPath();c.arc(X,hy,7.5*s,0,7);c.fill();
  c.fillStyle=p.hair;c.beginPath();c.arc(X,hy-1*s,8*s,Math.PI*1.02,Math.PI*1.98);c.fill();if(p.sex==='f'){c.beginPath();c.ellipse(X-7.2*s,hy+2*s,2.6*s,6*s,0,0,7);c.ellipse(X+7.2*s,hy+2*s,2.6*s,6*s,0,0,7);c.fill()}
  c.fillStyle='#2b1b12';c.beginPath();c.arc(X+f*2.6*s-2.4*s,hy+.5*s,1.2*s,0,7);c.arc(X+f*2.6*s+2.4*s,hy+.5*s,1.2*s,0,7);c.fill();
  c.strokeStyle='#8a3b2a';c.lineWidth=1.2*s;c.beginPath();c.arc(X+f*2.4*s,hy+3*s,2*s,.2,Math.PI-.2);c.stroke();
  if(p.curse){c.fillStyle='rgba(120,40,160,.55)';c.beginPath();c.arc(X,hy-12*s,2.5*s,0,7);c.fill()}
}
export function drawAnimal(c,a,tm){
  const X=a.x*TS,Y=a.y*TS,m=a.flee>G.T?Math.sin(tm*14)*2:0;ell(c,X,Y,8,3,'rgba(0,0,0,.2)');
  // Phase 14: the planet's animals. A six-legged grazer with a frill, and a puff that hops on its antennae's say-so.
  if(a.kind==='deer'){const st=Math.sin(tm*9+a.x)*(a.flee>G.T?2.5:.6);c.strokeStyle='#3a2a52';c.lineWidth=2;c.beginPath();for(const lx of[-7,0,7]){c.moveTo(X+lx,Y-7+m);c.lineTo(X+lx-st,Y)}c.stroke();
    c.fillStyle='#6d4fa0';c.beginPath();c.ellipse(X,Y-10+m,12,6,0,0,7);c.fill();c.fillStyle='#4fd1c0';for(let k=-1;k<=1;k++){c.beginPath();c.arc(X+k*6,Y-12+m,1.6,0,7);c.fill()}
    c.strokeStyle='#6d4fa0';c.lineWidth=3;c.beginPath();c.moveTo(X+9,Y-12+m);c.quadraticCurveTo(X+13,Y-18+m,X+12,Y-22+m);c.stroke();
    c.fillStyle='#e0559b';c.beginPath();c.moveTo(X+12,Y-22+m);c.lineTo(X+6,Y-30+m);c.lineTo(X+11,Y-27+m);c.lineTo(X+13,Y-32+m);c.lineTo(X+15,Y-27+m);c.lineTo(X+20,Y-29+m);c.closePath();c.fill();
    ell(c,X+14,Y-21+m,4.5,3.2,'#7e60b3');c.fillStyle='#d9fff7';c.fillRect(X+15,Y-22+m,1.6,1.6)}
  // Phase 16: the shellback, a slow grazer under a domed shell, and the night stalker with its glowing eyes.
  else if(a.kind==='shellback'){const st=Math.sin(tm*4+a.x)*(a.flee>G.T?2:.4);ell(c,X,Y,16,5,'rgba(0,0,0,.22)');c.strokeStyle='#2e2440';c.lineWidth=4;c.beginPath();for(const lx of[-10,-3,4,11]){c.moveTo(X+lx,Y-8+m);c.lineTo(X+lx-st,Y)}c.stroke();
    c.fillStyle='#5b3f86';c.beginPath();c.ellipse(X,Y-12+m,17,12,0,Math.PI,0);c.fill();c.fillStyle='#3e2b63';c.fillRect(X-17,Y-13+m,34,4);
    c.strokeStyle='#8f6fd0';c.lineWidth=1.5;for(const k of[-9,0,9]){c.beginPath();c.moveTo(X+k,Y-23+m);c.lineTo(X+k*1.3,Y-12+m);c.stroke()}c.fillStyle='#c9a8ff';for(const k of[-12,-4,4,12]){c.beginPath();c.arc(X+k,Y-17+m-Math.abs(k)*.2,1.5,0,7);c.fill()}
    ell(c,X+19,Y-10+m,6,4.5,'#6e5299');c.fillStyle='#ffe9a8';c.fillRect(X+21,Y-12+m,1.8,1.8);c.strokeStyle='#4a3570';c.lineWidth=3;c.beginPath();c.moveTo(X-16,Y-11+m);c.quadraticCurveTo(X-26,Y-9+m,X-27,Y-4+m);c.stroke();ell(c,X-27,Y-4+m,3,3,'#8f6fd0')}
  else if(a.kind==='stalker'){const run=a.flee>G.T?3:1,st=Math.sin(tm*10*run+a.x)*3;c.strokeStyle='#1c1426';c.lineWidth=2;c.beginPath();for(const lx of[-8,-4,6,10]){c.moveTo(X+lx,Y-11);c.lineTo(X+lx-st*(lx<0?1:-1),Y)}c.stroke();
    c.fillStyle='#2a1d3a';c.beginPath();c.moveTo(X-12,Y-12);c.quadraticCurveTo(X,Y-19,X+12,Y-13);c.lineTo(X+12,Y-9);c.quadraticCurveTo(X,Y-9,X-12,Y-9);c.closePath();c.fill();
    c.beginPath();c.moveTo(X+10,Y-13);c.lineTo(X+18,Y-17);c.lineTo(X+22,Y-14);c.lineTo(X+16,Y-10);c.closePath();c.fill();c.strokeStyle='#2a1d3a';c.lineWidth=2;c.beginPath();c.moveTo(X-12,Y-11);c.quadraticCurveTo(X-20,Y-18,X-22,Y-10);c.stroke();
    c.fillStyle='#5a2a4a';for(let k=-8;k<=8;k+=4){c.beginPath();c.moveTo(X+k,Y-16);c.lineTo(X+k+2,Y-21);c.lineTo(X+k+3,Y-16);c.fill()}
    c.fillStyle='#ff4f6a';c.shadowColor='#ff4f6a';c.shadowBlur=8;c.beginPath();c.arc(X+18,Y-15,1.6,0,7);c.arc(X+15,Y-15,1.3,0,7);c.fill();c.shadowBlur=0}
  else{ell(c,X,Y-6+m,6.5,5,'#e86cb4');ell(c,X-1,Y-8+m,3.5,2.5,'#ffb3dc');c.strokeStyle='#8a3a74';c.lineWidth=1.2;c.beginPath();c.moveTo(X+3,Y-10+m);c.quadraticCurveTo(X+4,Y-17+m,X+8,Y-19+m);c.moveTo(X+1,Y-10+m);c.quadraticCurveTo(X,Y-17+m,X+2,Y-20+m);c.stroke();
    c.fillStyle='#8ffff0';c.beginPath();c.arc(X+8,Y-19+m,1.6,0,7);c.arc(X+2,Y-20+m,1.6,0,7);c.fill()}
}
export function drawDevil(c,d,tm){
  if(d.vis<=.02)return;const X=d.x*TS,Y=d.y*TS-26+Math.sin(tm*1.8)*5,al=d.vis;
  const g=c.createRadialGradient(X,Y,2,X,Y,52);g.addColorStop(0,`rgba(150,60,220,${.4*al})`);g.addColorStop(1,'rgba(150,60,220,0)');c.fillStyle=g;c.beginPath();c.arc(X,Y,52,0,7);c.fill();
  c.fillStyle=`rgba(40,10,70,${.88*al})`;c.beginPath();c.moveTo(X-18,Y+22);for(let i=0;i<=6;i++){c.lineTo(X-18+i*6,Y+22+(i%2?10:0)+Math.sin(tm*4+i)*3)}c.lineTo(X+18,Y);c.quadraticCurveTo(X,Y-34,X-18,Y);c.closePath();c.fill();
  c.fillStyle=`rgba(90,30,140,${.5*al})`;c.beginPath();c.ellipse(X-4,Y-4,9,12,0,0,7);c.fill();
  c.fillStyle=`rgba(225,160,255,${al})`;c.shadowColor='#d58bff';c.shadowBlur=12;c.beginPath();c.ellipse(X-6,Y-3,3.6,5,.2,0,7);c.ellipse(X+6,Y-3,3.6,5,-.2,0,7);c.fill();c.shadowBlur=0;
  for(let i=0;i<5;i++){c.fillStyle=`rgba(120,50,180,${.35*al})`;c.beginPath();c.arc(X+Math.sin(tm*1.3+i*2)*20,Y+26+((tm*20+i*13)%34),3-i*.3,0,7);c.fill()}
}
export function bubble(c,x,y,text,z){
  const fs=12/z;c.font=`${fs}px system-ui,sans-serif`;const t=text.length>70?text.slice(0,68)+'…':text;const w=Math.min(c.measureText(t).width,220/z);
  const lines=[];let line='';for(const wd of t.split(' ')){const test=line?line+' '+wd:wd;if(c.measureText(test).width>w+4/z&&line){lines.push(line);line=wd}else line=test}lines.push(line);
  const bw=Math.max(...lines.map(l=>c.measureText(l).width))+12/z,bh=lines.length*fs*1.25+8/z;
  const bx=x-bw/2,by=y-bh-6/z;c.fillStyle='rgba(255,255,255,.95)';c.beginPath();c.roundRect(bx,by,bw,bh,7/z);c.fill();c.beginPath();c.moveTo(x-4/z,by+bh);c.lineTo(x,by+bh+6/z);c.lineTo(x+4/z,by+bh);c.fill();
  c.fillStyle='#222';c.textBaseline='top';lines.forEach((l,i)=>c.fillText(l,bx+6/z,by+4/z+i*fs*1.25));c.textBaseline='alphabetic';
}

// A boat on the shore or at sea (Phase 5): raft, dugout canoe, sailing boat, galley.
export function drawBoat(c,X,Y,kind,tm,ready){
  const bob=Math.sin(tm*2+X)*1.2;Y+=bob;
  ell(c,X,Y+2,20,5,'rgba(0,0,0,.18)');
  if(kind==='raft'){c.fillStyle='#9c6b3c';for(let i=0;i<5;i++)c.fillRect(X-15+i*6,Y-8,5,9);c.fillStyle='#d8b27a';c.fillRect(X-16,Y-5,32,2)}
  else if(kind==='canoe'){c.fillStyle='#7a4e2b';c.beginPath();c.moveTo(X-20,Y-8);c.quadraticCurveTo(X,Y+6,X+20,Y-8);c.lineTo(X+16,Y-5);c.lineTo(X-16,Y-5);c.closePath();c.fill();c.fillStyle='#3e2a17';c.fillRect(X-14,Y-8,28,3)}
  else{const big=kind==='galley',L=big?30:22;c.fillStyle=big?'#6b3f22':'#8a5a33';c.beginPath();c.moveTo(X-L,Y-10);c.quadraticCurveTo(X,Y+8,X+L,Y-10);c.lineTo(X-L,Y-10);c.fill();
    c.fillStyle='#4a2e18';c.fillRect(X-1.5,Y-(big?44:36),3,big?36:28);c.fillStyle='#f3ead6';c.beginPath();c.moveTo(X+2,Y-(big?42:34));c.quadraticCurveTo(X+(big?20:15),Y-(big?28:22),X+2,Y-12);c.fill();
    if(big){c.strokeStyle='#4a2e18';c.lineWidth=1.5;for(let i=-3;i<=3;i++){c.beginPath();c.moveTo(X+i*7,Y-4);c.lineTo(X+i*7-4,Y+6);c.stroke()}}}
  if(ready){c.fillStyle='#ffe36b';c.beginPath();c.arc(X,Y-(kind==='raft'?14:kind==='canoe'?14:48),2.5,0,7);c.fill()}
}
// Phase 16: a glowmite swarm, a drifting cloud of tiny glowing mites.
export function drawSwarm(c,w,tm){const X=w.x*TS,Y=w.y*TS-18;for(let i=0;i<26;i++){const a=tm*(1.5+(i%5)*.3)+i*2.4,r=6+(i*7%13),x=X+Math.cos(a)*r+Math.sin(tm*.7+i)*4,y=Y+Math.sin(a*1.3)*r*.6;c.fillStyle=i%3?'rgba(200,255,120,.9)':'rgba(120,255,230,.9)';c.fillRect(x,y,1.8,1.8)}}
