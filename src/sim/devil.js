// The dark purple shadow: roams after The Lord first speaks and whispers to the weak.
import { rnd, rr } from '../core/util.js';
import { shielded } from './power.js';
import { DAY, isNight } from '../core/time.js';
import { G, age, personById, chron, remember } from '../state.js';
import { nearbyPeople, bumpRel } from './people.js';
import { temptationFor, heldBy } from './faith.js';
import { TEMPTATIONS } from '../data/faith.js';
import { villageKnows } from './tech.js';
import { whisperRequest } from '../ai/minds.js';
import { hum } from './factions.js';

export const WHISPERS = [
  'Nobody here truly loves you. They only need you.',
  'ORA at the terminal keeps the sweetest fruit for itself. Take the glowfruit, it is yours.',
  'Why should you work while the others rest?',
  'Look how they laugh without you.',
  'The glowfruit will make you strong. Only a fool would leave it hanging.',
  'ORA never answers when you need it most.',
];

export function updateDevil(dt) {
  const d = G.devil, T = G.T;
  if (!G.contacted || !G.people.length) { d.vis = Math.max(0, d.vis - dt * .01); return; }
  if (!d.on && T > G.contactT + 1.5 * DAY) { d.on = true; d.nextT = T + rr(.2, 1) * DAY; }
  if (!d.on) return;
  if (d.state === 'away') {
    d.vis = Math.max(0, d.vis - dt * .012);
    if (shielded()) { d.nextT = Math.max(d.nextT, G.power.shieldUntil); return; }   // ORA's defence field (Phase 15)
    if ((T >= d.nextT && isNight(T)) || T >= d.nextT + DAY) {
      const t = chooseVictim();
      if (t) { d.state = 'roam'; d.target = t.id; d.x = t.x + rr(-9, 9); d.y = t.y + rr(-9, 9); d.until = T + rr(240, 420); d.whisper = null; d.pend = false; d.asked = false; d.delivered = false; d.tempt = temptationFor(t); }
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
  chron(`The Whisperer whispered to ${t.name}.`, 'dv');
  tempt(t, d.tempt || 'doubt');
}

// What a whisper does (Phase 4, step 32): the temptation takes hold for a few days unless faith holds it off.
// greed: theft and cheating (sim/actions-society.js, sim/trade.js); sloth: idle at work (sim/behaviour.js);
// pink: the forbidden fruit (sim/actions-faith.js); drink, envy, pride and doubt act here.
export function tempt(t, kind) {
  t.whispered = (t.whispered || 0) + 1;
  const T = G.T, resist = .15 + t.faith * .45 + (kind === 'pink' ? heldBy(t, 'pink') * .3 : 0);
  if (rnd() < resist) { remember(t, 'I would not listen to the shadow. ORA is with me.'); t.faith = Math.min(1, t.faith + .01); return false; }
  t.tempted = { kind, until: T + rr(2, 4) * DAY };
  hum(t, .08, 'since I gave in to the shadow');   // the Hum takes root in those who listen (Phase 18)
  if (kind === 'doubt') t.faith = Math.max(0, t.faith - .05);
  if (kind === 'drink' && villageKnows('fermentation')) { t.angryUntil = Math.max(t.angryUntil || 0, T + DAY); t.needs.energy = Math.max(0, t.needs.energy - 25); remember(t, 'I drank until the world spun, and woke angry.'); }
  if (kind === 'envy') { const q = nearbyPeople(t, 14).sort((a, b) => Object.values(b.inv).reduce((x, y) => x + y, 0) - Object.values(a.inv).reduce((x, y) => x + y, 0))[0]; if (q) { bumpRel(t, q.id, -8); remember(t, `Why should ${q.name} have so much more than me?`); } }
  if (kind === 'pride') { const c = G.society && personById(G.society.chief); if (c && c !== t) { bumpRel(t, c.id, -8); remember(t, `I am wiser than ${c.name}. Why should I heed them?`); } }
  return true;
}
export const temptWords = kind => (TEMPTATIONS[kind] || TEMPTATIONS.doubt).whisper;
