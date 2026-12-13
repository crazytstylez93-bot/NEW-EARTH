# ---- rendering: seasons, sea, sites, fire fuel, inside huts, work animations
rep("function ell(c,x,y,rx,ry,col){","let LC=['#2f8f45','#3aa152','#58bd62'],SEAI=1,INHUT=new Map(),WORKOBJ=new Map();\nconst LEAF=[['#3fa65a','#52bf6c','#86dc92'],['#2f8f45','#3aa152','#58bd62'],['#c4692a','#d98c38','#ecb64e'],['#6f948b','#8cb0a6','#cfe2dd']];\nfunction ell(c,x,y,rx,ry,col){")
rep("ell(c,X,Y-34*s,19*s,17*s,'#2f8f45');ell(c,X-9*s,Y-25*s,12*s,11*s,'#3aa152');ell(c,X+9*s,Y-26*s,12*s,11*s,'#3aa152');ell(c,X-3,Y-40*s,11*s,8*s,'#58bd62');return}",
"const w=WORKOBJ.get(o.id),sh=w?Math.sin(tm*14)*2.2:0;X+=sh;ell(c,X,Y-34*s,19*s,17*s,LC[0]);ell(c,X-9*s,Y-25*s,12*s,11*s,LC[1]);ell(c,X+9*s,Y-26*s,12*s,11*s,LC[1]);ell(c,X-3,Y-40*s,11*s,8*s,LC[2]);if(SEAI===3){ell(c,X-3,Y-45*s,10*s,4*s,'rgba(255,255,255,.92)');ell(c,X-12*s,Y-33*s,6*s,2.5*s,'rgba(255,255,255,.85)')}\n    if(w){const ph=(tm*7)%1;c.fillStyle='#d9b27a';for(let i=0;i<3;i++){c.fillRect(X+(i-1)*9*ph+8,Y-14-ph*10+ph*ph*22+i*2,3,2)}}return}")
rep("ell(c,X,Y-30,19,16,'#4aa84f');ell(c,X-9,Y-23,11,10,'#58b85c');ell(c,X+9,Y-24,11,10,'#58b85c');ell(c,X,Y-37,10,7,'#74d072');","{const sh=WORKOBJ.get(o.id)?Math.sin(tm*12)*1.6:0;X+=sh}ell(c,X,Y-30,19,16,LC[0]);ell(c,X-9,Y-23,11,10,LC[1]);ell(c,X+9,Y-24,11,10,LC[1]);ell(c,X,Y-37,10,7,LC[2]);if(SEAI===3)ell(c,X,Y-42,9,3.5,'rgba(255,255,255,.9)');")
rep("ell(c,X-6,Y-7,9,8,'#3f9d4c');ell(c,X+6,Y-7,9,8,'#3f9d4c');ell(c,X,Y-11,10,8,'#57b660');","{const sh=WORKOBJ.get(o.id)?Math.sin(tm*12)*1.4:0;X+=sh}ell(c,X-6,Y-7,9,8,LC[0]);ell(c,X+6,Y-7,9,8,LC[0]);ell(c,X,Y-11,10,8,LC[1]);if(SEAI===3)ell(c,X,Y-15,8,3,'rgba(255,255,255,.9)');")
rep("case'rock':{ell(c,X,Y,13,5,'rgba(0,0,0,.2)');","case'rock':{ell(c,X,Y,13,5,'rgba(0,0,0,.2)');if(WORKOBJ.get(o.id)&&Math.sin(tm*8)>.6){c.fillStyle='#ffe27a';for(let i=0;i<4;i++)c.fillRect(X+Math.cos(i*1.7+tm*20)*9,Y-12+Math.sin(i*2.3+tm*20)*7,2,2)}")
# hut: window glow and sleepers
rep("c.fillStyle='#3a2414';c.fillRect(X-5,Y-16,10,16);return}","c.fillStyle='#3a2414';c.fillRect(X-5,Y-16,10,16);const oc=INHUT.get(o.id);if(oc){c.fillStyle='rgba(255,214,110,.95)';c.fillRect(X+8,Y-22,7,7);c.fillStyle='rgba(255,210,100,.25)';c.beginPath();c.arc(X,Y-14,34,0,7);c.fill();c.fillStyle='rgba(255,255,255,.9)';c.font='bold 11px sans-serif';c.fillText('z',X+14,Y-52-Math.sin(tm*2)*2);c.font='bold 14px sans-serif';c.fillText('Z',X+20,Y-62-Math.sin(tm*2+1)*2)}return}")
# fire: fuel
rep("const f=1+Math.sin(tm*14+o.x)*.15;ell(c,X,Y-12,7*f,12*f,'#ff8a1f');ell(c,X,Y-10,4.5*f,8*f,'#ffd24a');return}",
"if(!(o.fuel>0)){ell(c,X,Y-4,8,3,'#4a4a4a');return}const q=Math.min(1,.45+o.fuel/14),f=(1+Math.sin(tm*14+o.x)*.15)*q;ell(c,X,Y-12*q,7*f,12*f,'#ff8a1f');ell(c,X,Y-10*q,4.5*f,8*f,'#ffd24a');return}\n  case'site':{const pr=o.prog;c.save();ell(c,X,Y,22,8,'rgba(0,0,0,.18)');c.strokeStyle='rgba(255,255,255,.75)';c.setLineDash([4,3]);c.strokeRect(X-19,Y-10,38,14);c.setLineDash([]);c.strokeStyle='#8a5a2b';c.lineWidth=2;for(const dx of[-18,18]){c.beginPath();c.moveTo(X+dx,Y+3);c.lineTo(X+dx,Y-16);c.stroke()}\n    if(o.kind==='hut'||o.kind==='storage'){const hgt=pr*28;c.fillStyle='#a9743f';c.fillRect(X-16,Y-hgt,32,hgt);if(pr>.65){c.fillStyle='#d9a441';c.beginPath();c.moveTo(X-22,Y-24);c.lineTo(X,Y-24-(pr-.65)*60);c.lineTo(X+22,Y-24);c.closePath();c.fill()}}\n    else if(o.kind==='fire'){c.fillStyle='#8a8f93';for(let i=0;i<Math.ceil(pr*6);i++){c.beginPath();c.arc(X+Math.cos(i*1.05)*11,Y-3+Math.sin(i*1.05)*3,3,0,7);c.fill()}}\n    else{c.fillStyle='#8a5f3a';c.fillRect(X-16,Y-8,32*Math.max(.1,pr),10)}\n    let k=0;for(const m in o.have){for(let i=0;i<Math.min(o.have[m],6);i++){c.fillStyle=m==='wood'?'#8a5a2b':m==='stone'?'#9aa3a8':'#d9c27a';c.fillRect(X-30+(k%3)*5,Y-2-Math.floor(k/3)*4,m==='wood'?8:5,3);k++}}\n    c.fillStyle='rgba(0,0,0,.55)';c.fillRect(X-20,Y-40,40,5);c.fillStyle=pr>0?'#7be07b':'#e0c860';c.fillRect(X-20,Y-40,40*Math.max(pr,.04),5);\n    c.font='12px sans-serif';if(G.T-o.work<40)c.fillText('🔨',X-6,Y-46+Math.sin(tm*10)*2);c.restore();return}")
# person: hidden inside hut (handled in drawables); tools
rep("  const hy=Y-26*s+k-bob;c.fillStyle=p.skin;c.beginPath();c.arc(X,hy,7.5*s,0,7);c.fill();","  drawTool(c,p,X,Y,s,f,bob,tm);\n  const hy=Y-26*s+k-bob;c.fillStyle=p.skin;c.beginPath();c.arc(X,hy,7.5*s,0,7);c.fill();")
rep("function drawPerson(c,p,tm,sel){",r'''function toolLine(c,x0,y0,ang,len,col,w){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x0,y0);c.lineTo(x0+Math.cos(ang)*len,y0+Math.sin(ang)*len);c.stroke()}
function drawTool(c,p,X,Y,s,f,bob,tm){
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
  if(a.a==='build'||a.a==='craft_spear'){const an=swing(-.5,.9);toolLine(c,hx,hy,an,11*s,'#7a4e2b',2.2*s);const ex=hx+Math.cos(an)*11*s,ey=hy+Math.sin(an)*11*s;c.fillStyle='#8c9399';c.fillRect(ex-3.5*s,ey-3*s,7*s,5*s);return}
  if(a.a==='cook'||a.a==='tend_fire'){const an=swing(-.1,.5);toolLine(c,hx,hy,an,14*s,'#7a4e2b',1.8*s);return}
  if(a.a==='drink'||a.a==='collect_water'){c.fillStyle='rgba(120,200,255,.9)';for(let i=0;i<3;i++)c.fillRect(hx+f*(2+i*3),hy+6*s+((tm*5+i)%1)*6,2,2);return}
  if(a.a==='eat'){const up=Math.abs(Math.sin(ph*.7));c.strokeStyle=p.skin;c.lineWidth=3*s;c.beginPath();c.moveTo(X+f*6*s,Y-17*s-bob);c.lineTo(X+f*(5-up*2)*s,Y-(20+up*6)*s-bob);c.stroke();return}
}
function drawPerson(c,p,tm,sel){''')
# render: season state, sea background, overlays, particles, lights
rep("cx.setTransform(DPR,0,0,DPR,0,0);cx.fillStyle='#0b140f';cx.fillRect(0,0,CW,CH);","cx.setTransform(DPR,0,0,DPR,0,0);cx.fillStyle='#1b5f96';cx.fillRect(0,0,CW,CH);\n  {const sI=seasonIdx(G.T),pos=doyOf(G.T)%9;SEAI=seasonIdx(G.T+DAY*.6);LC=LEAF[SEAI];G._sf=clamp((pos-6.5)/2.5,0,1);G._si=sI;INHUT=new Map();WORKOBJ=new Map();for(const q of G.people){if(q.inside)INHUT.set(q.inside,1);const a=q.cur;if(a&&a.s==='work'&&a.oid&&a.a==='gather')WORKOBJ.set(a.oid,1)}}")
rep("cx.drawImage(terrCanvas,0,0);","cx.drawImage(terrCanvas,0,0);\n  {const s0=G._si,s1=(s0+1)%4,f=G._sf;cx.globalAlpha=1-f;cx.drawImage(seasonOv[s0],0,0,W*TS,H*TS);if(f>0){cx.globalAlpha=f;cx.drawImage(seasonOv[s1],0,0,W*TS,H*TS)}cx.globalAlpha=1}")
rep("if(ter[y*W+x]!==T_WATER)continue;const h=hash2(x,y);if(h>.45)continue;","const tt=ter[y*W+x];if(tt!==T_WATER&&tt!==T_SEA)continue;const h=hash2(x,y);if(h>(tt===T_SEA?.25:.45)||(tt===T_SEA&&seaDist[y*W+x]>12))continue;if(SEAI===3&&tt===T_WATER&&h>.1)continue;")
rep("for(const p of G.people){const px=p.x*TS,py=p.y*TS;if(px<vx0||px>vx1||py<vy0||py>vy1)continue;dr.push([py,1,p])}","for(const p of G.people){if(p.inside)continue;const px=p.x*TS,py=p.y*TS;if(px<vx0||px>vx1||py<vy0||py>vy1)continue;dr.push([py,1,p])}")
rep("for(const o of byType.fire||[])light(o.x+.5,o.y+.3,130,.9);","for(const o of byType.fire||[])if(o.fuel>0)light(o.x+.5,o.y+.3,130,.9);for(const o of byType.hut||[])if(INHUT.get(o.id))light(o.x+.5,o.y,60,.55);")
rep("  // night\n","  weather(cx,tm,sideW);\n  // night\n")
rep("let _nc=null;",r'''const PART=[];let lastW=0;
function weather(c,tm,sideW){
  const dt=Math.min(.05,Math.max(0,tm-lastW));lastW=tm;const si=SEAI,vw=CW-sideW;
  const want=si===3?160:si===2?26:si===0?30:0;
  while(PART.length<want&&PART.length<260)PART.push({x:rnd()*vw,y:-10-rnd()*CH*.3,vx:rr(-12,12),vy:si===3?rr(30,60):rr(18,34),r:rr(.8,1.8)+(si===3?0:1.3),ph:rnd()*6});
  while(PART.length>want)PART.pop();
  for(const q of PART){q.ph+=dt*2;q.x+=(q.vx+Math.sin(q.ph)*14)*dt;q.y+=q.vy*dt;if(q.y>CH+10||q.x<-20||q.x>vw+20){q.y=-10;q.x=rnd()*vw}
    if(si===3){c.fillStyle='rgba(255,255,255,.85)';c.beginPath();c.arc(q.x,q.y,q.r,0,7);c.fill()}
    else{c.fillStyle=si===2?(q.ph%2>1?'#d9822e':'#c4562a'):'rgba(255,170,205,.9)';c.save();c.translate(q.x,q.y);c.rotate(q.ph);c.beginPath();c.ellipse(0,0,q.r*1.6,q.r*.9,0,0,7);c.fill();c.restore()}}
}
let _nc=null;''')
