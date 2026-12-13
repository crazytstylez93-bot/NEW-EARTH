// Calendar: a day is 1440 game minutes, a year is 36 days in four seasons of 9.
import { clamp } from './util.js';

export const DAY = 1440, YD = 36, YEAR = YD * DAY;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

export const dayOf = t => Math.floor(t / DAY);
export const hourOf = t => Math.floor(t / 60) % 24;
export const doyOf = t => dayOf(t) % YD;
export const yearOf = t => Math.floor(dayOf(t) / YD) + 1;
export const seasonIdx = t => Math.floor(doyOf(t) / 9);
export const hf = t => (t / 60) % 24;

export function fmtT(t) {
  return `Y${yearOf(t)} ${SEASONS[seasonIdx(t)].slice(0, 3)} ${doyOf(t) % 9 + 1} ${String(hourOf(t)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

export const sunHalf = t => (12 + 3.6 * Math.cos(2 * Math.PI * (doyOf(t) - 13.5) / YD)) / 2;
export const sunrise = t => 12 - sunHalf(t);
export const sunset = t => 12 + sunHalf(t);
export const isNight = t => { const h = hf(t); return h < sunrise(t) - .3 || h > sunset(t) + .8; };

export function temperature(t) {
  return 11 + 13 * Math.cos(2 * Math.PI * (doyOf(t) - 13.5) / YD) - (isNight(t) ? 6 : 0) + 2 * Math.sin((hf(t) - 9) / 24 * 2 * Math.PI);
}

export function nightAmt(t) {
  const h = hf(t), sr = sunrise(t), ss = sunset(t);
  if (h >= sr + 1 && h <= ss - 1) return 0;
  if (h < sr - 1 || h > ss + 1) return 1;
  if (h < sr + 1) return clamp((sr + 1 - h) / 2, 0, 1);
  return clamp((h - (ss - 1)) / 2, 0, 1);
}
