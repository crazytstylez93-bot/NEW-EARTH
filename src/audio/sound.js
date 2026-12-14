// Sound (ROADMAP Phase 11), all made in the browser with the Web Audio API: no sound files.
//   ambience  birds by day (fewer in winter), crickets on warm nights, wind (stronger in winter and storms),
//             a soft river, rain when it rains
//   music     a slow, gentle tune on a pentatonic scale; each season has its own key, pace and instruments
//   effects   a chime for a birth, a low note for a death, two bells for a couple, a bright ding for an idea,
//             knocks and a "ta-da" for a building, a sound for each miracle, a fanfare for a deed, a boing for a
//             poke, soft clicks for the buttons
// Sound starts on the first click or key (browsers allow nothing before that). The settings belong to whoever is
// playing, not to the world, so they are kept in this browser (localStorage), not in the save.
import { G, ui } from '../state.js';
import { seasonIdx, nightAmt } from '../core/time.js';
import { activeEvents } from '../sim/disasters.js';
import { on } from '../sim/life.js';

const KEY = 'eden.sound', HAS_DOM = typeof window !== 'undefined';
export const SOUND_DEFAULTS = { on: true, vol: .7, music: .5, amb: .6, sfx: .8 };
export const snd = (() => { let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode or Node */ } return Object.assign({}, SOUND_DEFAULTS, s || {}); })();
export function saveSound() { try { localStorage.setItem(KEY, JSON.stringify(snd)); } catch { /* private mode */ } apply(); }

let A = null, out, busMusic, busAmb, busSfx, noiseBuf, verb;
const quiet = () => !A || !snd.on || !!ui.skip;

// Start (or resume) on a gesture. Safe to call often.
export function wake() {
  if (!snd.on || !HAS_DOM) return;
  try {
    if (!A) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      A = new C();
      out = A.createGain(); out.connect(A.destination);
      const comp = A.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(out);
      busMusic = A.createGain(); busAmb = A.createGain(); busSfx = A.createGain();
      verb = A.createConvolver(); verb.buffer = impulse(2.4); const vg = A.createGain(); vg.gain.value = .35; verb.connect(vg); vg.connect(comp);
      for (const b of [busMusic, busAmb, busSfx]) b.connect(comp);
      busMusic.connect(verb); busSfx.connect(verb);
      noiseBuf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      startAmbience(); apply();
    }
    if (A.state === 'suspended') A.resume();
  } catch { A = null; }
}
function apply() {
  if (!A) return; const t = A.currentTime, on = snd.on ? 1 : 0;
  out.gain.setTargetAtTime(on * snd.vol, t, .1); busMusic.gain.setTargetAtTime(snd.music * .55, t, .2); busAmb.gain.setTargetAtTime(snd.amb, t, .2); busSfx.gain.setTargetAtTime(snd.sfx, t, .05);
  if (!snd.on && A.state === 'running') A.suspend(); else if (snd.on && A.state === 'suspended') A.resume();
}
export function toggleSound() { snd.on = !snd.on; if (snd.on) wake(); saveSound(); return snd.on; }
function impulse(sec) { const n = Math.floor(A.sampleRate * sec), b = A.createBuffer(2, n, A.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); } return b; }
if (HAS_DOM) for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wake, { capture: true, passive: true });

// ---- building blocks ----
const hz = m => 440 * Math.pow(2, (m - 69) / 12);   // MIDI note → frequency
function tone(freq, { at = 0, dur = .3, type = 'sine', vol = .3, bus = busSfx, attack = .005, glide = 0, vib = 0, filter = 0 } = {}) {
  if (!A) return; const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t + dur);
  if (vib) { const l = A.createOscillator(), lg = A.createGain(); l.frequency.value = 6; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + .05); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  let node = o; if (filter) { const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .05);
}
function noise({ at = 0, dur = .3, vol = .3, bus = busSfx, type = 'lowpass', freq = 1200, q = .7, sweep = 0, attack = .005 } = {}) {
  if (!A) return; const t = A.currentTime + at, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * sweep), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + .05);
}
const bell = (m, at = 0, vol = .18, dur = 1.4) => { tone(hz(m), { at, dur, vol, type: 'sine' }); tone(hz(m) * 2.76, { at, dur: dur * .4, vol: vol * .25, type: 'sine' }); tone(hz(m) * 5.4, { at, dur: dur * .2, vol: vol * .1 }); };
const pluck = (m, at = 0, vol = .14, bus = busMusic, dur = 1.2) => { tone(hz(m), { at, dur, vol, type: 'triangle', bus, filter: 2400 }); tone(hz(m + 12), { at, dur: dur * .5, vol: vol * .2, type: 'sine', bus }); };

// ---- effects ----
export const SFX = {
  click: () => tone(1500, { dur: .05, vol: .05, type: 'triangle' }),
  tab: () => { tone(660, { dur: .08, vol: .06 }); tone(990, { at: .04, dur: .1, vol: .05 }); },
  nope: () => { tone(330, { dur: .12, vol: .08, type: 'square', filter: 900 }); tone(247, { at: .11, dur: .2, vol: .08, type: 'square', filter: 900 }); },
  aim: () => tone(880, { dur: .3, vol: .05, glide: 1.5, vib: 12 }),
  book: () => { noise({ dur: .25, vol: .12, freq: 2500, type: 'bandpass', q: .6, sweep: .5 }); tone(hz(76), { at: .1, dur: .5, vol: .05 }); },
  prayer: () => { bell(84, 0, .08, 1.6); bell(91, .12, .06, 1.4); },
  birth: () => [72, 76, 79, 84].forEach((m, i) => bell(m, i * .12, .14)),
  death: () => { tone(hz(57), { dur: 2.2, vol: .12, attack: .2, filter: 900 }); tone(hz(60), { at: .5, dur: 2, vol: .09, attack: .2, filter: 900 }); },
  partners: () => { bell(79, 0, .12); bell(84, .18, .12); tone(2400, { at: .3, dur: .4, vol: .03, glide: 1.6 }); },
  discovery: () => { bell(88, 0, .16, 1.6); for (let i = 0; i < 6; i++) tone(hz(84 + i * 2), { at: .08 + i * .045, dur: .25, vol: .04 }); },
  built: () => { for (let i = 0; i < 3; i++) noise({ at: i * .16, dur: .09, vol: .35, freq: 380, q: 4 }); tone(hz(72), { at: .55, dur: .25, vol: .1, type: 'square', filter: 1800 }); tone(hz(79), { at: .72, dur: .5, vol: .1, type: 'square', filter: 1800 }); },
  deed: () => [[67, 0], [72, .14], [76, .28], [79, .42]].forEach(([m, at]) => { tone(hz(m), { at, dur: at > .4 ? .9 : .22, vol: .1, type: 'sawtooth', filter: 2200, attack: .02 }); tone(hz(m - 12), { at, dur: at > .4 ? .9 : .22, vol: .06, type: 'square', filter: 900 }); }),
  poke: (child) => tone(child ? 900 : 520, { dur: .45, vol: .14, glide: .45, vib: 30 }),
  disaster: () => { noise({ dur: 2.2, vol: .25, freq: 160, attack: .3, sweep: .5 }); tone(55, { dur: 2, vol: .12, attack: .3 }); },
  // Phase 16: the living things of Eden.
  // Phase 18: a faction founded (bright for the Keepers, low for the Free), the Hum, ORA becoming a myth.
  faction: k => k === 'keepers' ? [72, 79, 84].forEach((m, i) => tone(hz(m), { at: i * .12, dur: .8, vol: .05, type: 'square' })) : [55, 62, 67].forEach((m, i) => tone(hz(m), { at: i * .15, dur: 1.4, vol: .07, attack: .2, vib: 5 })),
  hum: () => { tone(hz(43), { dur: 3, vol: .1, attack: 1, vib: 2 }); tone(hz(50), { dur: 3, vol: .06, attack: 1.2, vib: 3 }); },
  myth: () => [60, 67, 72, 76, 79].forEach((m, i) => bell(m + 12, i * .25, .07, 2.4)),
  // Phase 19: something found far out on the land; a signal from the sky.
  found: () => { [76, 83, 88].forEach((m, i) => bell(m, i * .1, .08, 1.2)); noise({ dur: .5, vol: .08, freq: 900, type: 'bandpass' }); },
  signal: () => { for (let i = 0; i < 6; i++) tone(hz(i % 2 ? 93 : 88), { at: i * .16, dur: .1, vol: .05, type: 'square' }); tone(hz(48), { at: 1, dur: 2, vol: .06, attack: .5, vib: 2 }); },
  stalker: () => { noise({ dur: .9, vol: .35, freq: 380, type: 'bandpass', q: 4, sweep: .5, attack: .05 }); tone(hz(40), { dur: .8, vol: .2, type: 'sawtooth', glide: .6, filter: 600 }); },
  howl: () => tone(hz(70), { dur: 2.2, vol: .05, attack: .5, glide: 1.25, vib: 9, type: 'triangle' }),
  taste: good => good ? [76, 81].forEach((m, i) => pluck(m, i * .09, .08, busSfx, 1)) : tone(hz(52), { dur: .6, vol: .12, glide: .7, type: 'square', filter: 900 }),
  codex: () => [84, 88, 91].forEach((m, i) => tone(hz(m), { at: i * .07, dur: .18, vol: .04, type: 'triangle' })),
  miracle: {
    rain: () => noise({ dur: 3, vol: .25, freq: 3000, type: 'highpass', attack: 1.2 }),
    bless: () => { for (let i = 0; i < 10; i++) tone(hz(88 + (i % 5) * 2), { at: i * .07, dur: .5, vol: .04 }); bell(76, .2, .1, 2); },
    heal: () => { [72, 76, 79, 83].forEach(m => tone(hz(m), { dur: 2.2, vol: .05, attack: .4, vib: 4 })); bell(91, .5, .08); },
    manna: () => { noise({ dur: .2, vol: .25, freq: 300 }); bell(84, .15, .12); bell(88, .3, .1); },
    calm: () => [60, 67, 72, 76].forEach((m, i) => tone(hz(m), { at: i * .15, dur: 2.5, vol: .06, attack: .6, type: 'triangle' })),
    sign: () => [72, 74, 76, 79, 81, 84, 86, 88, 91].forEach((m, i) => pluck(m, i * .06, .08, busSfx, 1.6)),
    forest: () => { noise({ dur: 1.4, vol: .18, freq: 2500, type: 'bandpass', q: .8, attack: .3 }); bell(79, .4, .1); },
    bolt: () => { noise({ dur: .25, vol: .7, freq: 6000, type: 'highpass' }); noise({ at: .05, dur: 2.6, vol: .55, freq: 220, sweep: .3, attack: .05 }); tone(42, { at: .05, dur: 2, vol: .3 }); },
    // Phase 15: the ship's own machines: square beeps, sweeps and hums.
    scan: () => { [84, 84, 91].forEach((m, i) => tone(hz(m), { at: i * .18, dur: .12, vol: .05, type: 'square' })); tone(hz(60), { dur: 1.2, vol: .04, attack: .2, vib: 6 }); },
    analyse: () => [79, 83, 86, 91].forEach((m, i) => tone(hz(m), { at: i * .09, dur: .1, vol: .04, type: 'square' })),
    warn: () => [0, .5, 1].forEach(at => { tone(hz(81), { at, dur: .25, vol: .06, type: 'square' }); tone(hz(76), { at: at + .25, dur: .25, vol: .06, type: 'square' }); }),
    fabricate: () => { for (let i = 0; i < 6; i++) noise({ at: i * .14, dur: .08, vol: .2, freq: 1800, type: 'bandpass', q: 3 }); bell(79, 1, .08); },
    drone: () => { tone(hz(55), { dur: 2.5, vol: .06, attack: .5, vib: 12, type: 'sawtooth' }); noise({ dur: 2.5, vol: .08, freq: 900, type: 'bandpass', attack: .6 }); },
    defence: () => { tone(hz(48), { dur: 3, vol: .1, attack: .8, vib: 3 }); tone(hz(55), { dur: 3, vol: .06, attack: 1 }); bell(84, .6, .06, 2); },
    archive: () => { [60, 64, 67].forEach((m, i) => tone(hz(m), { at: i * .12, dur: 1.6, vol: .05, attack: .3, type: 'triangle' })); for (let i = 0; i < 5; i++) noise({ at: .3 + i * .1, dur: .06, vol: .12, freq: 2400, type: 'bandpass', q: 4 }); },
    wake: () => { noise({ dur: 1.5, vol: .2, freq: 4000, type: 'highpass', attack: .1 }); [67, 71, 74, 79].forEach((m, i) => tone(hz(m), { at: .8 + i * .2, dur: 1.4, vol: .05, attack: .2 })); },
  },
};
// The same sound at most every GAP ms, so a busy village at ×16 does not turn into noise.
const GAP = { found: 1500, signal: 3000, faction: 2000, hum: 4000, myth: 3000, howl: 4000, stalker: 600, taste: 300, codex: 900, birth: 700, death: 900, partners: 900, discovery: 900, built: 800, click: 40, tab: 80, prayer: 1500, deed: 600, disaster: 3000, poke: 120, nope: 200, aim: 150, book: 300 };
const lastPlayed = {};
export function play(name, ...a) {
  if (quiet()) return false;
  const now = Date.now(), g = GAP[name] ?? 300; if (now - (lastPlayed[name] || 0) < g) return false; lastPlayed[name] = now;
  try { const f = name.split('.').reduce((o, k) => o && o[k], SFX); if (f) f(...a); } catch { /* never let sound stop the game */ }
  return true;
}

on('birth', () => play('birth'));
on('woken', () => play('birth'));
on('stalker', (p, killed) => play('stalker'));
on('tasted', (p, k, how) => play('taste', how !== 'poison'));
on('codex', () => play('codex'));
on('frontier', kind => play(kind === 'answer' || kind === 'beacon' ? 'signal' : kind === 'study' ? 'hum' : 'found'));
on('faction', k => play('faction', k));
on('attuned', () => play('hum'));
on('oramyth', () => play('myth'));
on('howl', () => play('howl'));
on('death', () => play('death'));
on('partners', () => play('partners'));
on('discovery', (p, k, first) => { if (first) play('discovery'); });
on('built', () => play('built'));
on('disaster', () => play('disaster'));
let rainUntil = 0;
on('miracle', id => { if (id === 'rain') rainUntil = (HAS_DOM ? performance.now() : 0) + 9000; play('miracle.' + id); });
on('deed', () => setTimeout(() => play('deed'), 150));

// ---- ambience: a few voices, each faded to what the world is like right now (called a few times a second) ----
let amb = null;
// What the ambience should be like: a plain function of the world's state, so it can be tested without sound.
export function mixFor({ season = 0, night = 0, storm = false, hardWinter = false, wildfire = false, raining = false, near = 1 } = {}) {
  return {
    wind: .03 + (season === 3 ? .07 : 0) + (hardWinter ? .05 : 0) + (storm ? .18 : 0),
    river: (season === 3 ? .012 : .028) * near,
    rain: raining || storm ? .12 : 0,
    fire: wildfire ? .08 : 0,
    birds: night < .35 && !storm ? [1.6, 1.1, .6, .25][season] : 0,     // how often birds sing (0 = never)
    crickets: night > .5 && (season === 1 || season === 2),
    music: SEAS[season],
  };
}
function loopNoise(type, freq, q) { const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(busAmb); s.start(); return { g, f }; }
function startAmbience() {
  amb = { wind: loopNoise('lowpass', 500, .5), river: loopNoise('bandpass', 900, .4), rain: loopNoise('highpass', 2500, .3), fire: loopNoise('bandpass', 700, 1.5), nextBird: 0, nextCricket: 0, nextCrackle: 0, nextNote: 0, step: 0, lfo: 0 };
}
export function tickSound(now, camZ) {
  if (!A || !amb || !G || !snd.on) return;
  const t = A.currentTime, ev = activeEvents(), has = k => ev.some(e => e.kind === k);
  const m = mixFor({ season: seasonIdx(G.T), night: G.set.night ? nightAmt(G.T) : 0, storm: has('storm'), hardWinter: has('harsh_winter'), wildfire: has('wildfire'), raining: now < rainUntil, near: Math.min(1, Math.max(.3, (camZ || 1) / 1.6)) });
  amb.lfo += .02;
  amb.wind.g.gain.setTargetAtTime(m.wind * (1 + .4 * Math.sin(amb.lfo)), t, .8); amb.wind.f.frequency.setTargetAtTime(380 + 300 * Math.sin(amb.lfo * .7) + (m.wind > .15 ? 400 : 0), t, 1);
  amb.river.g.gain.setTargetAtTime(m.river, t, 1);
  amb.rain.g.gain.setTargetAtTime(m.rain, t, 1.2);
  amb.fire.g.gain.setTargetAtTime(m.fire, t, 1);
  if (ui.paused || ui.skip) return;
  if (m.fire && now > amb.nextCrackle) { amb.nextCrackle = now + 60 + Math.random() * 260; noise({ dur: .04, vol: .12, freq: 1800 + Math.random() * 2000, type: 'bandpass', q: 3, bus: busAmb }); }
  // birds: by day, many in spring, some in summer and autumn, few in winter
  if (m.birds && now > amb.nextBird) {
    amb.nextBird = now + (600 + Math.random() * 2600) / m.birds;
    const base = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4), v = .025 * Math.min(1, Math.max(.3, (camZ || 1) / 1.6));
    for (let i = 0; i < n; i++) tone(base * (1 + .15 * Math.sin(i * 1.7)), { at: i * .09, dur: .08 + Math.random() * .05, vol: v, glide: Math.random() < .5 ? 1.25 : .8, bus: busAmb });
  }
  if (m.crickets && now > amb.nextCricket) {
    amb.nextCricket = now + 350 + Math.random() * 900;
    for (let i = 0; i < 3; i++) tone(4300 + Math.random() * 200, { at: i * .05, dur: .03, vol: .012, bus: busAmb });
  }
  music(now, seasonIdx(G.T), G.set.night ? nightAmt(G.T) : 0);
}

// ---- music: a pentatonic tune that wanders slowly; the season sets key, pace and sound ----
const SEAS = [
  { root: 67, scale: [0, 2, 4, 7, 9], beat: .52, wave: 'triangle' },   // spring: G major pentatonic, lively
  { root: 65, scale: [0, 2, 4, 7, 9], beat: .6, wave: 'triangle' },    // summer: F, warm and slower
  { root: 62, scale: [0, 3, 5, 7, 10], beat: .66, wave: 'sine' },      // autumn: D minor pentatonic
  { root: 64, scale: [0, 3, 5, 7, 10], beat: .82, wave: 'sine' },      // winter: E minor, sparse
];
let deg = 0;
function music(now, s, night) {
  if (now < amb.nextNote || snd.music <= 0) return;
  const S = SEAS[s], beat = S.beat * (night > .5 ? 1.35 : 1) * 1000;
  amb.nextNote = now + beat; amb.step++;
  const bar = amb.step % 16;
  if (bar === 0) { const ch = [0, 5, 3, 4][Math.floor(amb.step / 16) % 4], r = S.root - 24 + S.scale[ch % S.scale.length]; for (const iv of [0, 7, 12]) tone(hz(r + iv), { dur: beat / 1000 * 15, vol: .028, attack: 1.2, type: 'sine', bus: busMusic }); }
  const rest = s === 3 ? .55 : night > .5 ? .5 : .35;
  if (Math.random() < rest) return;
  deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
  const m = S.root + S.scale[deg % 5] + 12 * Math.floor(deg / 5) - 12;
  if (S.wave === 'triangle') pluck(m, 0, .07, busMusic, beat / 1000 * 2.4); else tone(hz(m), { dur: beat / 1000 * 3, vol: .06, attack: .05, type: 'sine', bus: busMusic });
  if (bar === 8 && Math.random() < .4) bell(m + 12, beat / 2000, .03, 2);
}
export const soundState = () => ({ ready: !!A, state: A ? A.state : 'none', on: snd.on });
