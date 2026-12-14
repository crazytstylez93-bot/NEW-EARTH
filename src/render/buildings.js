// The colony's buildings (Phase 20): everything the colonists build is drawn as a colony on an alien world,
// made from what the Asterion left and what Eden gives: hull plates, cargo crates, mud brick, glass and current.
// Each building stays inside its ground (world/objects.js FOOT): a picture no wider than its tiles, no taller
// than the rows it rises over. Homes, stores, wells and the market look different at every level.
import { TS } from '../core/util.js';
import { marketDay } from '../sim/trade.js';

const P = { hull: '#8593a2', hullD: '#5d6b7c', hullL: '#b4c0cc', dark: '#2c333b', teal: '#7ff7e0', tealD: '#2a6f66', white: '#e8ecef', whiteD: '#c3ccd3', cargo: '#e08a3a', cargoD: '#b0642a', mud: '#c98f5e', mudD: '#a8703f', brick: '#b5654a', brickD: '#8f4a35', glass: 'rgba(170,235,250,.45)' };
function ell(c, x, y, rx, ry, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }
function box(c, x, y, w, h, r, col) { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
// A dome standing on the ground at (X, Y).
function dome(c, X, Y, rx, ry, col) { c.fillStyle = col; c.beginPath(); c.moveTo(X - rx, Y); c.ellipse(X, Y, rx, ry, 0, Math.PI, 0); c.closePath(); c.fill(); }
function light(c, x, y, on, tm, k) { c.fillStyle = on ? (Math.sin(tm * 3 + k) > -.6 ? P.teal : P.tealD) : P.tealD; c.fillRect(x, y, 3, 3); }
// A round airlock door salvaged from the ship.
function airlock(c, X, Y, w, h) { box(c, X - w / 2 - 2, Y - h - 2, w + 4, h + 2, 5, P.hull); box(c, X - w / 2, Y - h, w, h, 4, '#3b4652'); c.fillStyle = P.hullL; c.fillRect(X - 1, Y - h + 2, 2, h - 3); }
function porthole(c, x, y, r, lit) { ell(c, x, y, r + 1.5, r + 1.5, P.hullD); ell(c, x, y, r, r, lit ? 'rgba(255,214,110,.95)' : '#33475a'); if (!lit) ell(c, x - r * .3, y - r * .3, r * .35, r * .35, 'rgba(200,240,255,.5)'); }
function solar(c, x, y, w, h) { c.fillStyle = '#23426b'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y - h * .4); c.lineTo(x + w, y + h * .6); c.lineTo(x, y + h); c.closePath(); c.fill(); c.strokeStyle = '#6c9bd1'; c.lineWidth = .8; c.beginPath(); for (let i = 1; i < 3; i++) { c.moveTo(x + w * i / 3, y - h * .4 * i / 3); c.lineTo(x + w * i / 3, y + h - h * .4 * i / 3); } c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h * .1); c.stroke(); }
// A little planter of Eden's sprouts by a home (instead of the old gardens): kept inside the home's ground.
function planter(c, X, Y, o) {
  const h = (o.id * 2654435761 >>> 0) / 4294967296, gx = X + (h < .5 ? -21 : 21), cols = ['#ff6fa8', '#7ff7e0', '#b08cff', '#ffd24a'];
  box(c, gx - 6, Y - 5, 12, 5, 1.5, P.hullD);
  for (let i = 0; i < 4; i++) { c.fillStyle = '#2bb59a'; c.fillRect(gx - 4.5 + i * 3, Y - 10 + (i % 2) * 2, 1.4, 5); c.fillStyle = cols[(i + Math.floor(h * 10)) % 4]; c.beginPath(); c.arc(gx - 3.8 + i * 3, Y - 10.5 + (i % 2) * 2, 1.6, 0, 7); c.fill(); }
}

// ---- homes: shelter → mud dome → brick habitat → sealed habitat → powered habitat ----
function home(c, o, X, Y, tm, oc, smoke) {
  const lv = o.lvl || 0;
  ell(c, X, Y, lv ? 28 : 24, 7, 'rgba(0,0,0,.22)');
  if (lv === 0 && o.mat === 'metal') {   // a shelter of hull plates (Phase 14)
    c.fillStyle = '#64717f'; c.beginPath(); c.moveTo(X - 22, Y); c.lineTo(X - 22, Y - 16); c.arc(X, Y - 16, 22, Math.PI, 0); c.lineTo(X + 22, Y); c.closePath(); c.fill();
    c.fillStyle = P.hull; c.beginPath(); c.moveTo(X - 18, Y - 16); c.arc(X, Y - 16, 18, Math.PI, Math.PI * 1.5); c.lineTo(X, Y - 28); c.arc(X, Y - 16, 12, Math.PI * 1.5, Math.PI, true); c.closePath(); c.fill();
    c.strokeStyle = '#424d59'; c.lineWidth = 1.2; for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(X + k * 12, Y); c.lineTo(X + k * 12, Y - 16 - Math.sqrt(484 - 144 * k * k) + 4); c.stroke(); }
    box(c, X - 6, Y - 15, 12, 15, 3, P.dark); c.fillStyle = '#39424d'; c.fillRect(X + 12, Y - 46, 1.5, 10); c.fillStyle = Math.sin(tm * 3 + o.id) > 0 ? P.teal : P.tealD; c.fillRect(X + 11, Y - 48, 3.5, 3);
  } else if (lv === 0) {   // a landing shelter: a dome of the ship's cloth on bent ribs
    dome(c, X, Y, 23, 30, '#dfe5e8'); c.fillStyle = '#c3ccd3'; c.beginPath(); c.moveTo(X + 4, Y); c.ellipse(X, Y, 23, 30, 0, -Math.PI / 2, 0); c.lineTo(X + 4, Y - 30); c.closePath(); c.fill();
    c.strokeStyle = '#8b98a3'; c.lineWidth = 1.3; for (const k of [-.55, 0, .55]) { c.beginPath(); c.ellipse(X, Y, 23 * Math.abs(Math.cos(Math.PI / 2 - k)) + .1, 30, 0, Math.PI, 0); c.stroke(); }
    c.fillStyle = '#e94f8a'; c.fillRect(X - 23, Y - 6, 46, 2);
    box(c, X - 6, Y - 14, 12, 14, 5, '#3b4652'); porthole(c, X + 12, Y - 16, 3, oc);
  } else if (lv === 1) {   // a mud dome with a salvaged airlock
    dome(c, X, Y, 26, 34, P.mud); c.fillStyle = P.mudD; c.beginPath(); c.moveTo(X + 6, Y); c.ellipse(X, Y, 26, 34, 0, -Math.PI / 2, 0); c.lineTo(X + 6, Y - 34); c.closePath(); c.fill();
    c.fillStyle = 'rgba(90,50,25,.35)'; for (let r = 0; r < 5; r++) { const yy = Y - 5 - r * 6, w = 26 * Math.sqrt(1 - ((5 + r * 6) / 34) ** 2); for (let k = -w + 3; k < w - 3; k += 8) c.fillRect(X + k + (r % 2) * 4, yy, 6, 1); }
    c.fillStyle = '#6b7480'; c.fillRect(X + 9, Y - 42, 4, 12); ell(c, X + 11, Y - 42, 4, 2, '#8b98a3');
    airlock(c, X - 2, Y, 12, 17); porthole(c, X + 14, Y - 14, 3.5, oc);
    planter(c, X, Y, o);
  } else if (lv === 2) {   // a habitat of fired brick with a sun panel
    box(c, X - 25, Y - 30, 50, 30, 10, P.brick); c.fillStyle = P.brickD;
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) c.fillRect(X - 23 + k * 8 + (r % 2 ? 4 : 0), Y - 25 + r * 6, 6, 1);
    c.fillStyle = '#8b98a3'; c.fillRect(X - 26, Y - 32, 52, 3);
    solar(c, X - 22, Y - 46, 26, 12); c.fillStyle = '#6b7480'; c.fillRect(X - 10, Y - 36, 2, 5); c.fillRect(X + 10, Y - 44, 3, 12);
    airlock(c, X, Y, 12, 17); porthole(c, X - 15, Y - 16, 4, oc); porthole(c, X + 15, Y - 16, 4, oc);
    planter(c, X, Y, o);
  } else if (lv === 3) {   // a sealed habitat under glass
    box(c, X - 26, Y - 10, 52, 10, 3, '#9aa5ad'); c.fillStyle = '#7f8a92'; c.fillRect(X - 26, Y - 10, 52, 2);
    c.fillStyle = '#2bb59a'; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(X - 15 + i * 7.5, Y - 14, 3.5, 6 + (i % 2) * 3, 0, 0, 7); c.fill(); }
    c.fillStyle = '#ff6fa8'; c.beginPath(); c.arc(X - 8, Y - 21, 2, 0, 7); c.arc(X + 14, Y - 19, 2, 0, 7); c.fill();
    const g = c.createLinearGradient(X - 26, Y - 44, X + 26, Y - 10); g.addColorStop(0, 'rgba(210,248,255,.75)'); g.addColorStop(1, 'rgba(120,200,230,.35)');
    c.fillStyle = g; c.beginPath(); c.moveTo(X - 25, Y - 10); c.ellipse(X, Y - 10, 25, 34, 0, Math.PI, 0); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(140,160,175,.9)'; c.lineWidth = 1; for (const k of [.35, .7, 1]) { c.beginPath(); c.ellipse(X, Y - 10, 25 * k, 34, 0, Math.PI, 0); c.stroke(); }
    c.beginPath(); c.ellipse(X, Y - 10, 25, 34, 0, Math.PI * 1.15, Math.PI * 1.35); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; c.stroke();
    airlock(c, X, Y, 10, 9); if (oc) ell(c, X, Y - 24, 10, 8, 'rgba(255,214,110,.35)');
    planter(c, X, Y, o);
  } else {   // a powered habitat: lights, heat and a dish
    box(c, X - 27, Y - 30, 54, 30, 7, P.white); c.fillStyle = P.whiteD; c.fillRect(X + 8, Y - 30, 19, 30);
    c.fillStyle = '#9aa5ad'; c.fillRect(X - 27, Y - 8, 54, 3);
    c.fillStyle = Math.sin(tm * 2 + o.id) > -.8 ? P.teal : P.tealD; c.fillRect(X - 25, Y - 5, 50, 1.5);
    dome(c, X - 8, Y - 30, 12, 9, P.whiteD);
    c.strokeStyle = '#8b98a3'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X + 14, Y - 30); c.lineTo(X + 14, Y - 40); c.stroke();
    c.save(); c.translate(X + 14, Y - 44); c.rotate(-.5 + Math.sin(tm * .3 + o.id) * .2); c.fillStyle = P.whiteD; c.beginPath(); c.ellipse(0, 0, 9, 4, 0, 0, Math.PI); c.fill(); c.fillStyle = '#6b7480'; c.fillRect(-.7, -8, 1.4, 8); c.restore();
    ell(c, X + 14, Y - 52, 1.8, 1.8, Math.sin(tm * 4 + o.id) > 0 ? '#ff6b6b' : '#6b2a2a');
    airlock(c, X, Y - 4, 12, 17);
    for (const dx of [-19, 17]) { box(c, X + dx - 5, Y - 24, 10, 9, 2, P.hullD); c.fillStyle = oc ? 'rgba(255,214,110,.95)' : 'rgba(170,235,250,.85)'; c.fillRect(X + dx - 4, Y - 23, 8, 7); }
  }
  if (oc && smoke) for (let i = 0; i < 3; i++) { const f = ((tm * .35 + i / 3 + o.id * .13) % 1); c.fillStyle = `rgba(225,225,230,${.5 * (1 - f)})`; c.beginPath(); c.arc(X + 11 + Math.sin(f * 6 + i) * 3, Y - 44 - f * 12, 2 + f * 4, 0, 7); c.fill(); }
  if (oc) { c.fillStyle = 'rgba(255,210,100,.22)'; c.beginPath(); c.arc(X, Y - 14, 30, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.9)'; c.font = 'bold 11px sans-serif'; c.fillText('z', X + 14, Y - 48 - Math.sin(tm * 2) * 2); c.font = 'bold 14px sans-serif'; c.fillText('Z', X + 20, Y - 56 - Math.sin(tm * 2 + 1) * 2); }
}

// ---- stores: supply depot → silo store → cold store ----
function crate(c, x, y, w, h, col, colD) { box(c, x, y, w, h, 1.5, col); c.fillStyle = colD; c.fillRect(x, y, w, 2.5); for (let k = x + 4; k < x + w - 2; k += 5) c.fillRect(k, y + 4, 1.2, h - 6); }
function store(c, o, X, Y, tm) {
  const lv = o.lvl || 0; ell(c, X, Y, 24, 7, 'rgba(0,0,0,.22)');
  if (lv === 0) {
    crate(c, X - 21, Y - 15, 21, 15, P.cargo, P.cargoD); crate(c, X + 1, Y - 15, 20, 15, '#6f8a9a', '#4f6573'); crate(c, X - 13, Y - 29, 22, 14, P.cargo, P.cargoD);
    c.fillStyle = '#fff'; c.font = 'bold 6px sans-serif'; c.fillText('AST', X - 8, Y - 20);
    c.fillStyle = '#ffd24a'; for (let k = 0; k < 4; k++) c.fillRect(X + 3 + k * 4, Y - 4, 2, 2);
  } else if (lv === 1) {
    c.fillStyle = P.mud; c.fillRect(X - 4, Y - 40, 24, 40); ell(c, X + 8, Y - 40, 12, 5, P.mudD); dome(c, X + 8, Y - 40, 12, 9, P.mud);
    c.fillStyle = P.mudD; c.fillRect(X + 12, Y - 40, 8, 40); for (let r = 1; r < 6; r++) c.fillRect(X - 4, Y - r * 7, 24, 1);
    c.fillStyle = '#6b7480'; c.fillRect(X + 6, Y - 52, 3, 6);
    crate(c, X - 24, Y - 15, 19, 15, P.cargo, P.cargoD); box(c, X + 2, Y - 12, 10, 12, 3, '#3b4652');
  } else {
    box(c, X - 24, Y - 30, 48, 30, 6, P.white); c.fillStyle = '#cfe6f2'; c.fillRect(X - 24, Y - 30, 48, 6);
    c.strokeStyle = P.whiteD; c.lineWidth = 1; for (let k = -16; k <= 16; k += 8) { c.beginPath(); c.moveTo(X + k, Y - 24); c.lineTo(X + k, Y - 2); c.stroke(); }
    ell(c, X + 12, Y - 15, 7, 7, '#9aa5ad'); c.save(); c.translate(X + 12, Y - 15); c.rotate(tm * 6); c.fillStyle = '#5d6b7c'; for (let i = 0; i < 3; i++) { c.rotate(2.09); c.fillRect(-1, -6, 2, 6); } c.restore();
    box(c, X - 18, Y - 20, 14, 20, 2, '#3b4652'); light(c, X - 3, Y - 26, true, tm, o.id);
    for (let i = 0; i < 3; i++) { const f = ((tm * .3 + i / 3) % 1); c.fillStyle = `rgba(220,245,255,${.5 * (1 - f)})`; c.beginPath(); c.arc(X + 20 + f * 6, Y - 32 - f * 10, 2 + f * 3, 0, 7); c.fill(); }
  }
  if (o.jars) for (let i = 0; i < Math.min(3, o.jars); i++) { ell(c, X - 17 + i * 7 + (lv === 2 ? 34 : 0), Y - 3, 3, 4, '#b5654a'); }
}

// ---- water: well with a dew catcher → pump with a wind wheel → water tower ----
function water(c, o, X, Y, tm) {
  const lv = o.lvl || 0; ell(c, X, Y, 17, 6, 'rgba(0,0,0,.22)');
  ell(c, X, Y - 5, 14, 6, '#8a9093'); c.fillStyle = '#8a9093'; c.fillRect(X - 14, Y - 11, 28, 6); ell(c, X, Y - 11, 14, 6, '#a9b0b3'); ell(c, X, Y - 11, 10, 3.6, '#24435e');
  ell(c, X - 3, Y - 12, 4, 1.2, 'rgba(160,230,255,.6)');
  if (lv === 0) {
    c.strokeStyle = '#6b7480'; c.lineWidth = 2; c.beginPath(); c.moveTo(X - 12, Y - 12); c.lineTo(X - 10, Y - 46); c.moveTo(X + 12, Y - 12); c.lineTo(X + 10, Y - 46); c.stroke();
    c.fillStyle = 'rgba(207,231,238,.75)'; c.fillRect(X - 10, Y - 46, 20, 20); c.strokeStyle = 'rgba(120,150,165,.8)'; c.lineWidth = .7; c.beginPath();
    for (let k = 0; k <= 20; k += 4) { c.moveTo(X - 10 + k, Y - 46); c.lineTo(X - 10 + k, Y - 26); c.moveTo(X - 10, Y - 46 + k); c.lineTo(X + 10, Y - 46 + k); } c.stroke();
    const d = (tm * .6 + o.id) % 1; ell(c, X - 4, Y - 26 + d * 12, 1.4, 2, 'rgba(160,230,255,.9)');
  } else if (lv === 1) {
    c.strokeStyle = '#6b7480'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X - 9, Y - 10); c.lineTo(X - 2, Y - 48); c.moveTo(X + 9, Y - 10); c.lineTo(X + 2, Y - 48);
    for (let k = 0; k < 4; k++) { const y1 = Y - 14 - k * 9, w1 = 8 - k * 1.6; c.moveTo(X - w1, y1); c.lineTo(X + w1 - 1.8, y1 - 9); } c.stroke();
    c.save(); c.translate(X, Y - 50); c.rotate(tm * 2.5 + o.id); c.fillStyle = P.whiteD; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(-2, -10); c.lineTo(2, -10); c.closePath(); c.fill(); } c.restore();
    ell(c, X, Y - 50, 2.5, 2.5, '#5d6b7c'); c.fillStyle = '#8b98a3'; c.beginPath(); c.moveTo(X + 2, Y - 50); c.lineTo(X + 14, Y - 54); c.lineTo(X + 14, Y - 46); c.closePath(); c.fill();
    c.fillStyle = '#5d6b7c'; c.fillRect(X + 12, Y - 20, 3, 10); c.fillRect(X + 9, Y - 20, 8, 2);
  } else {
    c.strokeStyle = '#6b7480'; c.lineWidth = 2; c.beginPath(); for (const dx of [-11, -4, 4, 11]) { c.moveTo(X + dx, Y - 10); c.lineTo(X + dx * .8, Y - 38); } c.moveTo(X - 10, Y - 24); c.lineTo(X + 10, Y - 30); c.moveTo(X + 10, Y - 24); c.lineTo(X - 10, Y - 30); c.stroke();
    box(c, X - 16, Y - 56, 32, 18, 6, P.white); c.fillStyle = P.whiteD; c.fillRect(X + 4, Y - 56, 12, 18); ell(c, X, Y - 56, 16, 3, '#d5dde3');
    c.fillStyle = 'rgba(79,163,209,.9)'; c.fillRect(X - 12, Y - 46, 24, 2);
    light(c, X - 2, Y - 61, true, tm, o.id); c.strokeStyle = P.teal; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X + 13, Y - 38); c.lineTo(X + 13, Y - 12); c.stroke();
    box(c, X + 10, Y - 20, 7, 7, 1.5, '#3b4652'); light(c, X + 12, Y - 18, true, tm, o.id + 1);
  }
}

// ---- the market: stalls → trading hall → exchange ----
function market(c, o, X, Y, tm) {
  const lv = o.lvl || 0, md = marketDay(); ell(c, X, Y, 46, 10, 'rgba(0,0,0,.2)');
  if (lv === 0) {
    box(c, X - 42, Y - 6, 84, 6, 2, '#8b98a3'); const aw = ['#e05a47', '#f2c14e', '#4fa3d1'];
    for (let i = 0; i < 3; i++) {
      const sx = X - 38 + i * 27; c.fillStyle = '#6b7480'; c.fillRect(sx, Y - 34, 2, 30); c.fillRect(sx + 20, Y - 34, 2, 30);
      crate(c, sx - 1, Y - 16, 24, 10, i === 1 ? '#6f8a9a' : P.cargo, i === 1 ? '#4f6573' : P.cargoD);
      c.fillStyle = aw[i]; c.beginPath(); c.moveTo(sx - 4, Y - 30); c.quadraticCurveTo(sx + 11, Y - 42, sx + 26, Y - 30); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(sx + 4, Y - 31); c.quadraticCurveTo(sx + 11, Y - 39, sx + 18, Y - 31); c.closePath(); c.fill();
      c.fillStyle = ['#ff6fa8', '#e8c040', '#7ff7e0'][i]; for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(sx + 5 + j * 6, Y - 19, 2.4, 0, 7); c.fill(); }
    }
  } else if (lv === 1) {
    c.fillStyle = '#aab6c0'; c.beginPath(); c.moveTo(X - 44, Y); c.lineTo(X - 44, Y - 16); c.quadraticCurveTo(X, Y - 54, X + 44, Y - 16); c.lineTo(X + 44, Y); c.closePath(); c.fill();
    c.strokeStyle = '#8593a2'; c.lineWidth = 1; for (let k = -36; k <= 36; k += 6) { c.beginPath(); c.moveTo(X + k, Y - 16 - (1 - (k / 44) ** 2) * 19); c.lineTo(X + k, Y - 14); c.stroke(); }
    box(c, X - 28, Y - 22, 56, 22, 3, '#3b4652'); c.fillStyle = 'rgba(255,214,110,.35)'; c.fillRect(X - 26, Y - 20, 52, 10);
    crate(c, X - 26, Y - 10, 52, 10, P.cargo, P.cargoD);
    ell(c, X, Y - 38, 7, 7, '#f2c14e'); ell(c, X, Y - 38, 4.5, 4.5, '#d9a441'); c.fillStyle = '#8a6a1a'; c.fillRect(X - .8, Y - 41, 1.6, 6);
  } else {
    dome(c, X, Y - 14, 40, 34, P.white); c.fillStyle = P.whiteD; c.beginPath(); c.moveTo(X + 10, Y - 14); c.ellipse(X, Y - 14, 40, 34, 0, -Math.PI / 2, 0); c.lineTo(X + 10, Y - 48); c.closePath(); c.fill();
    box(c, X - 44, Y - 16, 88, 16, 3, '#9aa5ad');
    box(c, X - 24, Y - 40, 48, 18, 3, '#14232c');
    for (let i = 0; i < 4; i++) { const up = Math.sin(tm * 1.3 + i * 1.7 + o.id) > 0; c.fillStyle = up ? P.teal : '#ff6b8e'; c.fillRect(X - 20 + i * 11, Y - 36, 8, 1.6); c.fillRect(X - 20 + i * 11, Y - 31 + (up ? 0 : 2), 5, 1.6); }
    c.fillStyle = 'rgba(127,247,224,.25)'; c.fillRect(X - 24, Y - 40, 48, 18);
    box(c, X - 9, Y - 14, 18, 14, 3, '#3b4652'); c.fillStyle = P.teal; c.fillRect(X - 44, Y - 3, 88, 1.5);
    c.strokeStyle = '#8b98a3'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X, Y - 48); c.lineTo(X, Y - 58); c.stroke(); ell(c, X, Y - 59, 2, 2, Math.sin(tm * 4) > 0 ? '#ff6b6b' : '#6b2a2a');
  }
  if (md) { c.fillStyle = '#9aa5ad'; c.fillRect(X + 38, Y - 50, 2, 46); c.fillStyle = '#e94f8a'; c.beginPath(); c.moveTo(X + 40, Y - 50); c.lineTo(X + 52, Y - 46 + Math.sin(tm * 4) * 2); c.lineTo(X + 40, Y - 42); c.fill(); }
}

// ---- the rest ----
function firePit(c, o, X, Y, tm) {
  ell(c, X, Y, 12, 4, 'rgba(0,0,0,.2)'); box(c, X - 11, Y - 6, 22, 6, 2, '#4d5560');
  c.fillStyle = '#8593a2'; for (let i = 0; i < 6; i++) { const a = i * 1.05; c.fillRect(X + Math.cos(a) * 11 - 2.5, Y - 6 + Math.sin(a) * 3, 5, 4); }
  if (!(o.fuel > 0)) { ell(c, X, Y - 5, 8, 3, '#3a3a3a'); return; }
  const q = Math.min(1, .45 + o.fuel / 14), f = (1 + Math.sin(tm * 14 + o.x) * .15) * q; ell(c, X, Y - 13 * q, 7 * f, 12 * f, '#ff8a1f'); ell(c, X, Y - 11 * q, 4.5 * f, 8 * f, '#ffd24a');
}
function altar(c, o, X, Y, tm) {   // a relay of ORA's: a stone post with a glowing glass eye
  ell(c, X, Y, 16, 5, 'rgba(0,0,0,.2)'); box(c, X - 14, Y - 8, 28, 8, 2, '#8f989d');
  c.fillStyle = '#6a6f8a'; c.beginPath(); c.moveTo(X - 7, Y - 8); c.lineTo(X - 5, Y - 34); c.lineTo(X + 5, Y - 34); c.lineTo(X + 7, Y - 8); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(127,247,224,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X - 3, Y - 12); c.lineTo(X - 2, Y - 28); c.moveTo(X + 3, Y - 12); c.lineTo(X + 2, Y - 28); c.stroke();
  const pu = .5 + .3 * Math.sin(tm * 2); ell(c, X, Y - 39, 7, 7, `rgba(127,247,224,${pu * .4})`); ell(c, X, Y - 39, 4, 4, '#14232c'); ell(c, X, Y - 39, 2.2, 2.2, `rgba(127,247,224,${.6 + pu * .4})`);
  if (o.offer) { ell(c, X - 9, Y - 10, 2.5, 2.5, '#ff6fa8'); ell(c, X + 9, Y - 10, 2.5, 2.5, '#e0a040'); }
}
function stones(c, o, X, Y, tm) {   // signal stones: dark monoliths with glowing glyphs, round a stone that hums
  ell(c, X, Y, 40, 12, 'rgba(0,0,0,.18)');
  const ring = []; for (let i = 0; i < 8; i++) { const a = i * .785; ring.push([X + Math.cos(a) * 32, Y - 4 + Math.sin(a) * 9, i]); }
  const one = ([px, py, i]) => { c.fillStyle = i % 2 ? '#3d3452' : '#4b4166'; c.beginPath(); c.moveTo(px - 5, py); c.lineTo(px - 4, py - 22); c.lineTo(px, py - 26); c.lineTo(px + 4, py - 22); c.lineTo(px + 5, py); c.closePath(); c.fill();
    c.fillStyle = `rgba(127,247,224,${.45 + .35 * Math.sin(tm * 1.5 + i)})`; c.fillRect(px - 1, py - 18, 2, 3); c.fillRect(px - 2, py - 12, 4, 1.5); };
  ring.filter(r => r[1] < Y - 4).forEach(one);
  c.fillStyle = '#5b4f7a'; c.beginPath(); c.moveTo(X - 6, Y - 2); c.lineTo(X - 4, Y - 40); c.lineTo(X, Y - 46); c.lineTo(X + 4, Y - 40); c.lineTo(X + 6, Y - 2); c.closePath(); c.fill();
  ell(c, X, Y - 30, 3, 3, `rgba(216,107,255,${.6 + .3 * Math.sin(tm * 2)})`);
  ring.filter(r => r[1] >= Y - 4).forEach(one);
}
function temple(c, o, X, Y, tm) {   // ORA's temple: a white dome on steps, with ORA's eye and a mast
  ell(c, X, Y, 48, 11, 'rgba(0,0,0,.22)');
  box(c, X - 46, Y - 8, 92, 8, 2, '#c3ccd3'); box(c, X - 40, Y - 14, 80, 7, 2, '#d5dde3');
  dome(c, X, Y - 14, 36, 50, P.white); c.fillStyle = P.whiteD; c.beginPath(); c.moveTo(X + 12, Y - 14); c.ellipse(X, Y - 14, 36, 50, 0, -Math.PI / 2, 0); c.lineTo(X + 12, Y - 64); c.closePath(); c.fill();
  const pu = .6 + .4 * Math.sin(tm * 2); c.fillStyle = `rgba(127,247,224,${.5 + .3 * pu})`; c.fillRect(X - 35, Y - 30, 70, 3);
  ell(c, X, Y - 44, 11, 11, '#14232c'); ell(c, X, Y - 44, 7, 7, `rgba(127,247,224,${.35 + .4 * pu})`); ell(c, X, Y - 44, 3, 3, '#ffffff');
  box(c, X - 9, Y - 30, 18, 16, 3, '#3b4652'); c.fillStyle = 'rgba(255,214,110,.6)'; c.fillRect(X - 7, Y - 28, 14, 4);
  c.strokeStyle = '#8b98a3'; c.lineWidth = 2; c.beginPath(); c.moveTo(X, Y - 64); c.lineTo(X, Y - 82); c.stroke(); ell(c, X, Y - 84, 3, 3, `rgba(127,247,224,${pu})`);
  const g = c.createRadialGradient(X, Y - 44, 4, X, Y - 44, 34); g.addColorStop(0, `rgba(127,247,224,${.18 * pu})`); g.addColorStop(1, 'rgba(127,247,224,0)'); c.fillStyle = g; c.beginPath(); c.arc(X, Y - 44, 34, 0, 7); c.fill();
}
function gate(c, o, X, Y, tm) {   // the gatehouse in the colony fence: two pylons and a sliding door
  ell(c, X, Y, 40, 9, 'rgba(0,0,0,.22)');
  for (const dx of [-24, 24]) { box(c, X + dx - 9, Y - 50, 18, 50, 3, '#8593a2'); c.fillStyle = '#5d6b7c'; c.fillRect(X + dx + 2, Y - 50, 7, 50); box(c, X + dx - 10, Y - 54, 20, 6, 2, '#b4c0cc'); light(c, X + dx - 1.5, Y - 44, true, tm, dx); }
  c.fillStyle = '#5d6b7c'; c.fillRect(X - 15, Y - 46, 30, 8); c.fillStyle = '#ffd24a'; for (let k = -14; k < 14; k += 6) c.fillRect(X + k, Y - 46, 3, 8);
  const open = (Math.sin(tm * .4 + o.id) + 1) / 2 * 8; c.fillStyle = '#3b4652'; c.fillRect(X - 15, Y - 36, 15 - open, 36); c.fillRect(X + open, Y - 36, 15 - open, 36);
  c.fillStyle = 'rgba(127,247,224,.25)'; c.fillRect(X - open, Y - 36, open * 2, 36);
}
function site(c, o, X, Y, tm, G) {
  const pr = o.prog; c.save(); ell(c, X, Y, 22, 8, 'rgba(0,0,0,.18)');
  c.strokeStyle = 'rgba(127,247,224,.7)'; c.setLineDash([4, 3]); c.strokeRect(X - 19, Y - 10, 38, 14); c.setLineDash([]);
  c.strokeStyle = '#8b98a3'; c.lineWidth = 2; for (const dx of [-18, 18]) { c.beginPath(); c.moveTo(X + dx, Y + 3); c.lineTo(X + dx, Y - 22); c.stroke(); } c.beginPath(); c.moveTo(X - 18, Y - 22); c.lineTo(X + 18, Y - 22); c.stroke();
  if (o.kind === 'hut') { const h = pr * 30; c.save(); c.beginPath(); c.rect(X - 30, Y - h, 60, h); c.clip(); dome(c, X, Y, 22, 30, o.extra && o.extra.lvl ? P.mud : '#dfe5e8'); c.restore(); }
  else if (o.kind === 'storage') { const n = Math.ceil(pr * 3); if (n > 0) crate(c, X - 16, Y - 12, 15, 12, P.cargo, P.cargoD); if (n > 1) crate(c, X + 1, Y - 12, 15, 12, '#6f8a9a', '#4f6573'); if (n > 2) crate(c, X - 8, Y - 24, 16, 12, P.cargo, P.cargoD); }
  else if (o.kind === 'fire') { c.fillStyle = '#8593a2'; for (let i = 0; i < Math.ceil(pr * 6); i++) c.fillRect(X + Math.cos(i * 1.05) * 11 - 2.5, Y - 6 + Math.sin(i * 1.05) * 3, 5, 4); }
  else { c.fillStyle = '#8593a2'; c.fillRect(X - 16, Y - 8, 32 * Math.max(.1, pr), 8); }
  let k = 0; for (const m in o.have) for (let i = 0; i < Math.min(o.have[m], 6); i++) { c.fillStyle = m === 'wood' ? '#8a5a2b' : m === 'stone' ? '#9aa3a8' : m === 'metal' ? '#b4c0cc' : m === 'clay' ? '#c98f5e' : '#d9c27a'; c.fillRect(X - 30 + (k % 3) * 5, Y - 2 - Math.floor(k / 3) * 4, m === 'wood' ? 8 : 5, 3); k++; }
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(X - 20, Y - 40, 40, 5); c.fillStyle = pr > 0 ? '#7be07b' : '#e0c860'; c.fillRect(X - 20, Y - 40, 40 * Math.max(pr, .04), 5);
  c.font = '12px sans-serif'; if (G.T - o.work < 40) c.fillText('🔧', X - 6, Y - 46 + Math.sin(tm * 10) * 2); c.restore();
}
function grave(c, o, X, Y) {   // a marker of hull metal with the name scratched in
  ell(c, X, Y - 2, 10, 4, '#5a4a6a'); c.fillStyle = '#6b7480'; c.fillRect(X - 1, Y - 14, 2, 12);
  box(c, X - 6, Y - 20, 12, 9, 2, '#b4c0cc'); c.fillStyle = '#5d6b7c'; c.fillRect(X - 4, Y - 17, 8, 1); c.fillRect(X - 4, Y - 14, 6, 1);
}

// Draws a colony building; false when the object is not one of these.
export function drawBuilding(c, o, X, Y, tm, RS, G) {
  switch (o.type) {
    case 'hut': home(c, o, X, Y, tm, RS.INHUT.get(o.id), RS.SMOKE); return true;
    case 'storage': store(c, o, X, Y, tm); return true;
    case 'well': water(c, o, X, Y, tm); return true;
    case 'market': market(c, o, X, Y, tm); return true;
    case 'fire': firePit(c, o, X, Y, tm); return true;
    case 'altar': altar(c, o, X, Y, tm); return true;
    case 'stones': stones(c, o, X, Y, tm); return true;
    case 'temple': temple(c, o, X, Y, tm); return true;
    case 'gate': gate(c, o, X, Y, tm); return true;
    case 'site': site(c, o, X, Y, tm, G); return true;
    case 'grave': grave(c, o, X, Y); return true;
  }
  return false;
}
// A field: a raised bed in a frame of hull metal, with a drip line along it.
export function drawField(c, o, RS) {
  const x0 = o.x * TS, y0 = o.y * TS; c.fillStyle = '#7a5434'; c.fillRect(x0 + 2, y0 + 2, TS - 4, TS - 4); c.fillStyle = '#654428'; for (let i = 0; i < 4; i++) c.fillRect(x0 + 4, y0 + 6 + i * 7, TS - 8, 3);
  if (o.state === 'planted') { const g = Math.max(.15, Math.min(1, (o.grow || 0) / 216)); c.fillStyle = '#2bb59a'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) c.fillRect(x0 + 6 + j * 9, y0 + 5 + i * 7 - g * 7, 3, 3 + g * 7); }
  else if (o.state === 'ripe') { c.fillStyle = '#e8c040'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { c.fillRect(x0 + 6 + j * 9, y0 - 2 + i * 7, 3, 11); c.fillStyle = '#ff8fb0'; c.fillRect(x0 + 6 + j * 9, y0 - 3 + i * 7, 3, 3); c.fillStyle = '#e8c040'; } }
  c.strokeStyle = '#8593a2'; c.lineWidth = 2.5; c.strokeRect(x0 + 1.5, y0 + 1.5, TS - 3, TS - 3);
  c.fillStyle = '#4f6573'; c.fillRect(x0 + 2, y0 + 2, TS - 4, 1.5);
  if (RS.FENCE) { c.fillStyle = '#6b7480'; for (let i = 0; i <= 4; i++) { c.fillRect(x0 + i * (TS / 4) - 1, y0 - 4, 2, 6); c.fillRect(x0 + i * (TS / 4) - 1, y0 + TS - 4, 2, 6); } c.fillStyle = 'rgba(127,247,224,.5)'; c.fillRect(x0, y0 - 2, TS, 1); c.fillRect(x0, y0 + TS - 2, TS, 1); }
}
