// Disasters (ROADMAP Phase 1, step 11): pressure that drives prayer, migration and invention.
//   drought       summer: fields grow at 40%, fruit and berries come back slowly, people thirst faster
//   harsh winter  the whole winter is 5°C colder
//   storm         any time: fires blown out, standing crops flattened
//   flood         spring: the river floods; fields near it are washed out (but the soil is richer after)
//   wildfire      during a drought: a forest burns, and huts in its way may burn with it
//   famine        when the stores are empty and people starve (recorded, so people pray about it)
// Active disasters are in G.events. Everyone remembers the start; the chronicle records it; prayers mention it.
import { emit } from './life.js';
import { warned } from './power.js';
import { rnd, ri, pick } from '../core/util.js';
import { DAY, YEAR, seasonIdx, doyOf } from '../core/time.js';
import { FOOD } from '../data/registry.js';
import { G, age, remember, chron } from '../state.js';
import { byType, delObj } from '../world/objects.js';
import { riverPt } from '../world/terrain.js';
import { foodYears } from './food.js';

export const DISASTERS = {
  drought: { name: 'drought', text: 'No rain has fallen for days. The fields are dry and the streams are thin.', prayer: ['ORA, the rain has not come. Will you send rain?', 'The fields are dying of thirst, ORA. What have we done?'] },
  harsh_winter: { name: 'harsh winter', text: 'This winter is bitterly cold, colder than anyone remembers.', prayer: ['ORA, this cold will kill us. Help us through the winter.', 'Why is this winter so hard, ORA?'] },
  storm: { name: 'storm', text: 'A great storm tore through the village.', prayer: ['The storm broke our fires and our crops, ORA. Why?', 'ORA, protect us from the wind.'] },
  flood: { name: 'flood', text: 'The river burst its banks and washed over the fields.', prayer: ['The river took our fields, ORA. What do we do now?', 'ORA, why did the water rise against us?'] },
  wildfire: { name: 'wildfire', text: 'Fire is sweeping through the forest.', prayer: ['The forest burns, ORA! Save us!', 'ORA, the fire took the trees. Was it your anger?'] },
  famine: { name: 'famine', text: 'There is no food left in the stores, and people are starving.', prayer: ['ORA, we are starving. Show us where to find food.', 'Our children are hungry, ORA. Please help us.'] },
};

// What is happening now, worked out once per moment of game time (asked for every person at every step).
let nowT = -1, nowWorld = null, nowLast = null, now = [];
export const activeEvents = () => {
  const ev = G.events || [];
  if (nowT !== G.T || nowWorld !== G || nowLast !== ev[ev.length - 1]) { nowT = G.T; nowWorld = G; nowLast = ev[ev.length - 1]; now = ev.filter(e => e.until > G.T); }
  return now;
};
export const active = kind => activeEvents().find(e => e.kind === kind);
export const droughtNow = () => !!active('drought');
export const tempMod = () => (active('harsh_winter') ? -5 : 0);

function start(kind, days, extra) {
  const e = Object.assign({ kind, start: G.T, until: G.T + days * DAY }, extra || {});
  (G.events || (G.events = [])).push(e);
  if (G.events.length > 60) G.events.splice(0, G.events.length - 60);
  const d = DISASTERS[kind];
  chron(d.text, 'd1');
  for (const p of G.people) if (age(p) >= 5) { remember(p, d.text); p.urgent = true; }
  emit('disaster', kind, e);
  return e;
}

const nearRiver = (x, y, r) => { for (let u = 0; u <= 1; u += .02) { const q = riverPt(u); if (Math.hypot(q.x - x, q.y - y) <= r) return true; } return false; };

// Once a day.
export function dailyDisasters() {
  const T = G.T, s = seasonIdx(T), firstDay = doyOf(T) % 9 === 0;
  if (firstDay && s === 0 && rnd() < .12 && !active('flood')) flood();
  if (firstDay && s === 1 && rnd() < .15 && !active('drought')) start('drought', ri(9, 14));
  if (firstDay && s === 3 && rnd() < .18 && !active('harsh_winter')) start('harsh_winter', 9);
  if (rnd() < .02 && !active('storm')) storm();
  if (droughtNow() && rnd() < .06 && !active('wildfire')) wildfire();
  if (!active('famine') && G.people.length && foodYears() < .02 && G.dead.some(d => d.cause === 'starvation' && T - d.died < 3 * DAY)) start('famine', 9);
}

function storm() {
  start('storm', 1);
  // Warned by ORA (storm warning, Phase 15), the colony covers its fires and stakes its crops.
  const w = warned(); if (w) chron('ORA warned the colony in time: fires were covered and crops staked before the storm.', 'f1');
  for (const f of byType.fire || []) if (rnd() < (w ? .15 : .6)) f.fuel = 0;
  let flat = 0; for (const f of byType.field || []) if (f.state === 'planted' && rnd() < (w ? .06 : .25)) { f.state = 'empty'; f.grow = 0; flat++; }
  if (flat) chron(`The storm flattened the crops on ${flat} field${flat > 1 ? 's' : ''}.`, 'd1');
}

function flood() {
  start('flood', 2);
  let lost = 0; const w = warned();
  if (w) chron('ORA warned the colony in time: the food was carried up from the river before the water came.', 'f1');
  for (const f of byType.field || []) if (nearRiver(f.x, f.y, 4)) { if (w && f.state === 'ripe') continue; if (f.state !== 'empty') lost++; f.state = 'empty'; f.grow = 0; f.fert = Math.min(1, (f.fert ?? 1) + .3); }
  if (!w) for (const s of byType.storage || []) if (nearRiver(s.x, s.y, 3)) for (const k in s.inv) if (FOOD.includes(k) || k === 'seeds') s.inv[k] = Math.floor(s.inv[k] * .8);   // wet grain and food rot
  if (lost) chron(`The flood washed out ${lost} field${lost > 1 ? 's' : ''}.`, 'd1');
}

function wildfire() {
  const trees = (byType.tree || []).filter(t => Math.hypot(t.x - G.shrinePos.x, t.y - G.shrinePos.y) > 6);
  if (!trees.length) return;
  const c = pick(trees), R = 5;
  start('wildfire', 1, { x: c.x, y: c.y });
  let burnt = 0, huts = 0;
  for (const t of byType.tree || []) if (Math.hypot(t.x - c.x, t.y - c.y) <= R) { t.wood = 0; t.regrow = G.T + YEAR; burnt++; }
  for (const o of (byType.fruit || []).concat(byType.bush || [])) if (Math.hypot(o.x - c.x, o.y - c.y) <= R) { o.fruit = 0; o.berries = 0; }
  for (const h of (byType.hut || []).slice()) if (Math.hypot(h.x - c.x, h.y - c.y) <= R && rnd() < (warned() ? .05 : .3)) {
    for (const p of G.people) if (p.home === h.id) { remember(p, 'The fire burned our hut down.'); p.urgent = true; }
    delObj(h); huts++;
  }
  chron(`The fire burned ${burnt} trees${huts ? ` and ${huts} hut${huts > 1 ? 's' : ''}` : ''}.`, 'd1');
}

// Lines for the prayers of people living through a disaster.
export function disasterPrayers() { const out = []; for (const e of activeEvents()) out.push(...DISASTERS[e.kind].prayer); return out; }
