// The Lord's powers (ROADMAP Phase 10, step 55). Miracles are paid for with grace, which the faithful give without
// knowing it: every day each believer adds a little (more for deeper faith), once the shrine stands. Each power has a
// price and a wait before it can be used again. What people make of a miracle depends on how often they see one:
// the first rainbow is a wonder, the tenth is weather.
//
// G.lord = { grace, cap, last: {id: T}, used: {id: n}, count, recent: [T…], log: [{t, id, text}], pokes, given }
// Everything here is plain simulation (no DOM): the UI calls cast(), the test harness can too.
import { ri, clamp } from '../core/util.js';
import { DAY, YEAR } from '../core/time.js';
import { G, age, personById, remember, chron } from '../state.js';
import { byType, addObj, keepsWaysOpen } from '../world/objects.js';
import { free } from '../world/terrain.js';
import { activeEvents } from './disasters.js';
import { treeCap } from './ecology.js';
import { sign } from './faith.js';
import { emit } from './life.js';
import { checkDeeds } from './deeds.js';

export function initLord() { G.lord = { grace: 0, last: {}, used: {}, count: 0, recent: [], log: [], pokes: 0, given: 0 }; }
const L = () => G.lord || (initLord(), G.lord);

// How much grace the village can hold: a bigger, more faithful village can afford greater wonders.
export const graceCap = () => Math.min(300, 100 + Math.round(G.people.length * .5));
// Once a day: the faithful give grace (nothing before the shrine is built).
export function dailyGrace() {
  const l = L(); if (!G.shrineBuilt) return 0;
  let g = 1; for (const p of G.people) if (age(p) >= 10) g += p.faith * .25;
  const before = l.grace; l.grace = Math.max(l.grace, Math.min(graceCap(), l.grace + g)); l.given += l.grace - before;
  return l.grace - before;
}
// Awe fades when wonders are common: 1 for the first in a while, less for each one in the last nine days.
export function awe() { const l = L(); l.recent = l.recent.filter(t => G.T - t < 9 * DAY); return 1 / (1 + .5 * l.recent.length); }

const lift = (p, f) => { p.faith = clamp(p.faith + f * (1 - p.faith), 0, 1); };
const everyone = () => G.people.filter(p => age(p) >= 6);
const near = (x, y, r) => G.people.filter(p => Math.hypot(p.x - x, p.y - y) <= r);
function wonder(people, f, text) { for (const p of people) { lift(p, f); remember(p, text, 8); p.urgent = true; } }
const shed = () => { const s = G.shrinePos || { x: 40, y: 40 }; return (byType.storage || []).slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]; };

// need: null (the whole island), 'person' (a villager), 'place' ({x, y} in tiles).
// can(t) returns why not (a sentence), or '' when it can be done. act(t) returns the chronicle line.
export const MIRACLES = {
  rain: { name: 'Cloud seeding', icon: '🌧️', cost: 20, wait: 9, need: null, desc: 'ORA seeds the clouds: rain from a clear sky. Ends a drought; fields drink and bushes fill.',
    can() { return ''; },
    act() {
      const dry = activeEvents().find(e => e.kind === 'drought'); if (dry) dry.until = G.T;
      for (const f of byType.field || []) if (f.state === 'planted') f.grow = Math.min(216, (f.grow || 0) + 24);
      for (const o of byType.bush || []) o.berries = Math.min(4, o.berries + 2);
      for (const o of byType.fruit || []) o.fruit = Math.min(6, o.fruit + 2);
      if (dry) L().endedDrought = (L().endedDrought || 0) + 1;
      wonder(everyone(), .05 * awe(), dry ? 'The drought broke when rain fell from a clear sky. ORA heard us.' : 'Rain fell from a clear sky, warm as a blessing.');
      sign('rain from a clear sky', 'blessing', G.people.length, true);
      return dry ? 'Rain fell from a clear sky and the drought was over.' : 'Warm rain fell from a clear sky over the colony.';
    } },
  bless: { name: 'Grow lamps', icon: '🌾', cost: 25, wait: 18, need: null, desc: 'Crops grow faster and the soil grows richer; every tree and bush is heavy with fruit.',
    can() { return (byType.field || []).length + (byType.fruit || []).length + (byType.bush || []).length ? '' : 'There is nothing growing to bless yet.'; },
    act() {
      for (const f of byType.field || []) { f.fert = Math.min(1.5, (f.fert ?? 1) + .25); if (f.state === 'planted') { f.grow = Math.min(216, (f.grow || 0) + 72); if (f.grow >= 216) f.state = 'ripe'; } }
      for (const o of byType.fruit || []) o.fruit = 6;
      for (const o of byType.bush || []) o.berries = 4;
      wonder(everyone(), .04 * awe(), 'Overnight the fields stood taller and every branch bent with fruit. Someone is looking after us.');
      sign('a blessed harvest', 'blessing', G.people.length, true);
      return 'The fields were blessed: crops stood taller overnight and every tree bent with fruit.';
    } },
  heal: { name: 'Medical bay', icon: '💖', cost: 12, wait: 1, need: 'person', desc: 'Cures one person of illness and wounds and gives back their strength.',
    can(p) { if (!p || !p.alive) return 'Choose someone to heal.'; return p.ill || G.T < (p.sickUntil || 0) || p.injury || p.health < 70 ? '' : `${p.name} is already well.`; },
    act(p) {
      const was = p.ill || p.injury || G.T < (p.sickUntil || 0);
      p.ill = null; p.sickUntil = 0; p.injury = null; p.health = 100; p.needs.energy = Math.max(p.needs.energy, 80); p.mood += 15;
      lift(p, .2); remember(p, 'A warmth went through me and the sickness left. ORA healed me.', 9); p.urgent = true;
      wonder(near(p.x, p.y, 10).filter(q => q !== p), .04 * awe(), `I saw ${p.name} healed in a moment, as if by an unseen hand.`);
      L().healed = (L().healed || 0) + 1;
      return `${p.name} was ${was ? 'healed in a moment' : 'made strong again'}, as if by an unseen hand.`;
    } },
  manna: { name: 'Ration drop', icon: '🍞', cost: 30, wait: 18, need: null, desc: 'Ration packs from the ship\'s last stores, by the store: two portions for everyone.',
    can() { return G.people.length ? '' : 'There is no one to feed.'; },
    act() {
      const n = clamp(2 * G.people.length, 10, 400), s = shed();
      if (s) s.inv.dried = (s.inv.dried || 0) + n;
      else for (const p of G.people) p.inv.dried = (p.inv.dried || 0) + 2;
      wonder(everyone(), .05 * awe(), 'Baskets of food stood by the store in the morning. Nobody had put them there.');
      sign('food that came from nowhere', 'blessing', G.people.length, true);
      return `Baskets of food appeared ${s ? 'by the store' : 'beside every sleeper'} in the night: ${n} portions, and nobody had put them there.`;
    } },
  calm: { name: 'Storm shield', icon: '🌤️', cost: 18, wait: 9, need: null, desc: 'Ends storms, floods, wildfires and a harsh winter, and every fire flares up again.',
    can() { const bad = activeEvents().some(e => ['storm', 'harsh_winter', 'flood', 'wildfire'].includes(e.kind)); return bad || (byType.fire || []).some(f => f.fuel <= 0) ? '' : 'The skies are already calm and every fire is lit.'; },
    act() {
      const ended = []; for (const e of activeEvents()) if (['storm', 'harsh_winter', 'flood', 'wildfire'].includes(e.kind)) { e.until = G.T; ended.push(e.kind.replace('_', ' ')); }
      for (const f of byType.fire || []) f.fuel = Math.max(f.fuel, 12);
      wonder(everyone(), .04 * awe(), ended.length ? `The ${ended[0]} ended all at once, and the sun came out. ORA is with us.` : 'Every fire in the village flared up at once, warm and bright.');
      if (ended.length) sign('the calm after the ' + ended[0], 'blessing', G.people.length, true);
      return ended.length ? `The ${ended.join(' and the ')} ended all at once, and the sun came through.` : 'Every fire in the village flared up at once.';
    } },
  sign: { name: 'Sky lights', icon: '🌈', cost: 15, wait: 6, need: null, desc: 'ORA lights the sky over the colony. Trust grows, the more so if it has been a while.',
    can() { return ''; },
    act() {
      wonder(everyone(), .08 * awe(), 'Lights danced in the sky over the colony, brighter than anything before. It must mean something.');
      sign('a great rainbow', 'blessing', G.people.length, true);
      return 'ORA lit the sky from end to end with dancing lights.';
    } },
  forest: { name: 'Seed drones', icon: '🌳', cost: 25, wait: 18, need: null, desc: 'Every tree is full of wood again, old cuts heal, and new trees spring up at the forest edges.',
    can() { const t = byType.tree || []; return t.some(o => o.wood < 4 || o.cuts) || t.length < treeCap() ? '' : 'The forest is already full.'; },
    act() {
      const trees = (byType.tree || []).slice(); let n = 0;
      for (const t of trees) { t.wood = 4; t.regrow = 0; t.cuts = 0; }
      for (let k = 0; k < 60 && n < 12 && (byType.tree || []).length < treeCap() && trees.length; k++) {
        const t = trees[ri(0, trees.length - 1)], x = t.x + ri(-2, 2), y = t.y + ri(-2, 2);
        if (free(x, y) && Math.hypot(x - G.shrinePos.x, y - G.shrinePos.y) > 6 && !(byType.field || []).some(f => Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1) && keepsWaysOpen(x, y)) { addObj('tree', x, y, { wood: 2, regrow: 0, cuts: 0 }); n++; }
      }
      wonder(everyone(), .03 * awe(), 'The forest grew in a single night. Trees stand where there were none.');
      return `The forest grew in a single night: every tree is full again${n ? `, and ${n} new ones stand at its edges` : ''}.`;
    } },
  bolt: { name: 'Arc strike', icon: '⚡', cost: 10, wait: 1, need: 'place', desc: 'Strike a place. Drives the Whisperer away for a season if it is near; splits a tree for wood; frightens anyone close.',
    can(t) { return t ? '' : 'Choose a place to strike.'; },
    act(t) {
      const d = G.devil, l = L();
      if (d && d.vis > .15 && Math.hypot(d.x - t.x, d.y - t.y) <= 8) {
        d.state = 'away'; d.vis = 0; d.nextT = G.T + 9 * DAY; d.whisper = null; l.banished = (l.banished || 0) + 1;
        wonder(near(t.x, t.y, 14), .06 * awe(), 'Lightning struck the dark shape that was whispering to us, and it fled.');
        return 'An arc of light struck the Whisperer, and it fled the colony for a season.';
      }
      const tree = (byType.tree || []).filter(o => o.wood > 0).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
      const close = near(t.x, t.y, 6);
      for (const p of close) { p.mood -= 8; remember(p, 'Lightning struck right beside me from a clear sky!', 7); if (p.faith > .4) lift(p, .03); }
      if (tree && Math.hypot(tree.x - t.x, tree.y - t.y) <= 1.6) {
        const s = shed(); tree.wood = 0; tree.regrow = G.T + YEAR; if (s) s.inv.wood = (s.inv.wood || 0) + 6;
        return 'Lightning split a tree from a clear sky' + (s ? '; the villagers carried the wood to the store.' : '.');
      }
      const who = close.length > 2 ? `${close[0].name}, ${close[1].name} and ${close.length - 2 > 1 ? close.length - 2 + ' others' : 'one other'}` : close.map(p => p.name).join(' and ');
      return close.length ? `Lightning struck from a clear sky beside ${who}.` : 'Lightning struck from a clear sky.';
    } },
};
export const MIRACLE_ORDER = ['rain', 'bless', 'heal', 'manna', 'calm', 'sign', 'forest', 'bolt'];

// Why a power cannot be used now ('' when it can).
export function whyNot(id, target) {
  const m = MIRACLES[id], l = L(); if (!m) return 'Unknown power.';
  if (!G.shrineBuilt) return 'Your power awakens when the terminal is built.';
  const waited = G.T - (l.last[id] ?? -1e9), wait = m.wait * DAY;
  if (waited < wait) { const d = Math.ceil((wait - waited) / DAY); return `Ready again in ${d} day${d > 1 ? 's' : ''}.`; }
  if (l.grace < m.cost) return `Needs ${m.cost} energy (you have ${Math.floor(l.grace)}).`;
  return m.can(target) || '';
}
// 0 = just used … 1 = ready (for the cooldown ring).
export function readiness(id) { const m = MIRACLES[id], l = L(); return clamp((G.T - (l.last[id] ?? -1e9)) / (m.wait * DAY), 0, 1); }

// Use a power. target: a person (need 'person') or {x, y} in tiles (need 'place'). Returns { ok, text }.
export function cast(id, target) {
  const why = whyNot(id, target); if (why) return { ok: false, text: why };
  const m = MIRACLES[id], l = L();
  const text = m.act(target);
  l.grace -= m.cost; l.last[id] = G.T; l.used[id] = (l.used[id] || 0) + 1; l.count++; l.recent.push(G.T);
  l.log.push({ t: G.T, id, text }); if (l.log.length > 60) l.log.shift();
  chron(text, 'pk');
  emit('miracle', id, target, text);
  checkDeeds();
  return { ok: true, text };
}
