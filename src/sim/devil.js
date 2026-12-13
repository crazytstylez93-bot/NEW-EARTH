// The dark purple shadow: roams after The Lord first speaks and whispers to the weak.
import { rnd, rr } from '../core/util.js';
import { DAY, isNight } from '../core/time.js';
import { G, age, personById, chron, remember } from '../state.js';
import { nearbyPeople } from './people.js';
import { whisperRequest } from '../ai/minds.js';

export const WHISPERS = [
  'Nobody here truly loves you. They only need you.',
  'The Voice at the shrine keeps the sweetest fruit for itself. Take the pink fruit, it is yours.',
  'Why should you work while the others rest?',
  'Look how they laugh without you.',
  'The pink fruit will make you strong. Only a fool would leave it hanging.',
  'The Voice never answers when you need it most.',
];

export function updateDevil(dt) {
  const d = G.devil, T = G.T;
  if (!G.contacted || !G.people.length) { d.vis = Math.max(0, d.vis - dt * .01); return; }
  if (!d.on && T > G.contactT + 1.5 * DAY) { d.on = true; d.nextT = T + rr(.2, 1) * DAY; }
  if (!d.on) return;
  if (d.state === 'away') {
    d.vis = Math.max(0, d.vis - dt * .012);
    if ((T >= d.nextT && isNight(T)) || T >= d.nextT + DAY) {
      const t = chooseVictim();
      if (t) { d.state = 'roam'; d.target = t.id; d.x = t.x + rr(-9, 9); d.y = t.y + rr(-9, 9); d.until = T + rr(240, 420); d.whisper = null; d.pend = false; d.asked = false; d.delivered = false; }
      else d.nextT = T + DAY;
    }
    return;
  }
  d.vis = Math.min(1, d.vis + dt * .012);
  const t = personById(d.target);
  if (!t) { d.state = 'away'; d.nextT = T + rr(.5, 1.5) * DAY; return; }
  const dist = Math.hypot(t.x - d.x, t.y - d.y);
  if (!d.asked) { d.asked = true; whisperRequest(t); }
  if (d.delivered) d.vis = Math.max(0, d.vis - dt * .02);
  const near = d.whisper ? 2.4 : 7;
  if (dist > near) { const L = dist || 1; d.x += (t.x - d.x) / L * .18 * dt; d.y += (t.y - d.y) / L * .18 * dt; }
  else { d.x += Math.sin(T * .01) * .01 * dt; d.y += Math.cos(T * .013) * .01 * dt; }
  if (d.whisper && dist <= 3) { deliverWhisper(t, d.whisper); d.whisper = null; d.delivered = true; d.until = Math.min(d.until, T + 60); }
  if (T > d.until && !d.pend && !d.whisper) { d.state = 'away'; d.nextT = T + rr(.6, 2.2) * DAY; }
}

function chooseVictim() {
  const c = G.people.filter(p => age(p) >= 8 && p.alive); if (!c.length) return null;
  const w = c.map(p => 1 + Math.max(0, 50 - p.mood) / 20 + Math.max(0, 40 - p.needs.social) / 20 + (p.curse ? 1 : 0) + (p.faith > .6 ? .5 : 0));
  let s = w.reduce((a, b) => a + b, 0) * rnd();
  for (let i = 0; i < c.length; i++) { s -= w[i]; if (s <= 0) return c[i]; }
  return c[0];
}

function deliverWhisper(t, text) {
  const d = G.devil;
  d.hist.push({ to: t.name, text }); if (d.hist.length > 6) d.hist.shift();
  remember(t, `A dark purple shadow with glowing eyes whispered to me: "${String(text).slice(0, 140)}"`);
  t.urgent = true; t.mood -= 6; t.bubble = { text: '…?', until: G.T + 40 };
  for (const q of nearbyPeople(t, 7)) { remember(q, `I saw a dark purple shadow hovering near ${t.name}.`); q.urgent = true; }
  chron(`A dark shadow whispered to ${t.name}.`, 'dv');
}
