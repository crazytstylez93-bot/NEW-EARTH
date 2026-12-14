// The reactor (ROADMAP Phase 15, step 75): ORA runs on a bioreactor in the wreck. Colonists cut biomass (fronds
// from the alien grass) and feed it in; every day the reactor burns some of its fuel and charges ORA's cells with
// energy, which pays for ORA's powers. The terminal and the lights use a little every day. When the fuel and the
// cells are both empty, there is a brownout: the terminal goes dark, the powers stop and the lights go out, until
// the reactor is fed again. Energy is still kept in G.lord.grace (its old name, Phase 10).
//
// G.power = { fuel, fed, made, used, brown, brownouts, lights, sleepers, woken, warnUntil, shieldUntil, tools: [T…],
//             scans: [{x, y, t, text}], lit }
import { clamp } from '../core/util.js';
import { DAY, YEAR, isNight } from '../core/time.js';
import { G, chron, remember } from '../state.js';
import { byType } from '../world/objects.js';
import { villageKnows, villageFx } from './tech.js';
import { SLEEPERS } from '../data/colony.js';

// Fuel the reactor burns a day at most: a bigger colony runs it harder (more hands, more lines to the homes).
export const burnRate = () => 3 + Math.floor(G.people.length / 15);
export const PER_FUEL = 1.5;        // energy made from one unit of fuel
export const TRICKLE = 1;           // the hull's solar skin: a little energy every day, fed or not
export const TERMINAL_COST = 1;     // the terminal, every day
export const LIGHT_COST = .2;       // a lit home, every night
export const LIGHT_R = 24;          // homes this near the core get electric light
export const BACK_ON = 10;          // energy needed to come back from a brownout

export function initPower() {
  G.power = { fuel: 40, fed: 0, made: 0, used: 0, brown: false, brownouts: 0, lights: true, sleepers: SLEEPERS.length, woken: 0, warnUntil: 0, shieldUntil: 0, tools: [], scans: [], lit: 0 };
}
export const P = () => G.power || (initPower(), G.power);
export const fuelCap = () => villageKnows('biofuel') ? 240 : 120;
// What one unit of biomass gives: pressed and fermented into biofuel it is worth twice as much.
export const fuelPer = () => villageKnows('biofuel') ? 2 : 1;
export const brownout = () => !!(G.power && G.power.brown);
// Electricity (Phase 17): lines carry light twice as far from the wreck, and the reactor makes twice the energy.
export const electric = () => villageFx('power') > 0;
export const lightR = () => electric() ? LIGHT_R * 2 : LIGHT_R;
export const energyPer = () => electric() ? PER_FUEL * 2 : PER_FUEL;

// Homes that get electric light: near the core, while the power is on and the lights are switched on.
export function litHomes() {
  const s = G.shrinePos; if (!s || brownout() || !P().lights) return [];
  const r = lightR(); return (byType.hut || []).filter(h => Math.hypot(h.x - s.x, h.y - s.y) <= r);
}

// Feeding the reactor (the fuel_reactor action): returns the fuel taken in.
export function feed(p, biomass) {
  const pw = P(), room = Math.max(0, fuelCap() - pw.fuel), per = fuelPer();
  const n = Math.min(biomass, Math.ceil(room / per)); if (n <= 0) return 0;
  pw.fuel = Math.min(fuelCap(), pw.fuel + n * per); pw.fed += n * per;
  if (!G.firsts.reactor) { G.firsts.reactor = 1; chron(`${p.name} feeds the first load of biomass into the Asterion's reactor. ORA's cells begin to charge.`, 'f1'); }
  if (pw.brown && (G.lord.grace >= BACK_ON || pw.fuel >= BACK_ON)) backOn();
  return n;
}

function backOn() {
  const pw = P(); pw.brown = false;
  chron('The reactor hums again. ORA\'s terminal lights up.', 'f1');
  for (const p of G.people) remember(p, 'ORA\'s terminal came back on. The colony has power again.', 5);
}

// Once a day: burn fuel into energy, pay for the terminal and the lights; brownouts.
export function dailyPower(cap) {
  const pw = P(), l = G.lord;
  const burn = Math.min(pw.fuel, burnRate()); pw.fuel -= burn;
  const made = burn * energyPer() + TRICKLE;
  const lit = litHomes().length; pw.lit = lit;
  const use = TERMINAL_COST + (lit ? lit * LIGHT_COST : 0);
  const before = l.grace;
  l.grace = clamp(l.grace + made - use, 0, Math.max(cap, l.grace));
  pw.made += made; pw.used += use; l.given += Math.max(0, l.grace - before);
  if (!pw.brown && l.grace <= 0 && pw.fuel <= 0) {
    pw.brown = true; pw.brownouts++;
    chron('Brownout: the reactor has run dry. ORA\'s terminal goes dark and the lights go out.', 'd1');
    for (const p of G.people) { remember(p, 'The power failed. ORA went silent and the lights went out.', 6); p.urgent = true; }
    if (G.convo) G.convo = null;
  } else if (pw.brown && (l.grace >= BACK_ON || pw.fuel >= BACK_ON)) backOn();
  if (lit && !G.firsts.lights && !pw.brown) { G.firsts.lights = 1; chron('Electric light shines from the shelters near the wreck for the first time since the landing.', 'f1'); }
  // Tools wear out; scans fade from the map.
  pw.tools = pw.tools.filter(t => G.T - t < 3 * YEAR);
  pw.scans = pw.scans.filter(s => G.T - s.t < 4 * DAY);
  return l.grace - before;
}

// Work goes faster with fabricated tools: 5% for each set in use, at most 25%.
export const toolBonus = () => G.power ? Math.min(.25, .05 * G.power.tools.length) : 0;
export const warned = () => !!(G.power && G.T < G.power.warnUntil);
export const shielded = () => !!(G.power && G.T < G.power.shieldUntil);
export const lightsNow = () => isNight(G.T) && litHomes().length > 0;
