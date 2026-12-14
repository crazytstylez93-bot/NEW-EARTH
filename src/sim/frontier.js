// Beyond the landing zone (ROADMAP Phase 19).
// - Drop pods: the Asterion shed three pods in the descent; they lie far out on the land (wreck objects with
//   part 'droppod' and found: false). Whoever comes near one finds it; ORA's survey drone, a rover trip or the
//   beacon find the rest. One still holds a living sleeper, one the flight recorder (which shows where the ruins
//   are), one extra supplies. Once found, their metal and parts are salvaged like the wreck's.
// - Ruins (type 'ruin'): stone shapes older than any tree; someone lived on Eden before. A curious colonist goes to
//   study them (the action `study`, up to three times each): they come back with an idea of the next step, and with
//   a little of the Hum.
// - The rover (BUILDINGS.rover, with engines): colonists move half again as fast far from the wreck, and now and
//   then a rover trip finds a pod or ruin.
// - The beacon (BUILDINGS.beacon, with radio): calls into the sky. The pods' weak signals answer at once; years
//   later something answers from beyond the sky, and a supply pod comes down near the colony.
//   G.frontier = { answered: T, answerAt: T, studies: n, rover: T, beacon: T }
import { W, H, K, rnd, rr, ri, pick } from '../core/util.js';
import { DAY, YEAR } from '../core/time.js';
import { G, age, remember, chron } from '../state.js';
import { ter, walk, T_GRASS } from '../world/terrain.js';
import { byType, addObj, objById, findClear, keepsWaysOpen } from '../world/objects.js';
import { free } from '../world/terrain.js';
import { setPathTo, moveAlong } from '../world/path.js';
import { mkPerson } from './people.js';
import { defineAction, fail } from './actions.js';
import { rulePlans } from './work.js';
import { emit, on } from './life.js';
import { giveLore } from './earth.js';
import { hum } from './factions.js';
import { hearHint } from './research.js';
import { nextStep } from './miracles.js';
import { CREW_SUIT } from '../data/colony.js';
import { START_KNOWLEDGE, KNOWLEDGE } from '../data/knowledge.js';

export const POD_SLEEPERS = [
  { name: 'Oskar', sex: 'm', age: 34, trade: 'mechanic', know: ['rope', 'knapping'], skill: { build: .45, craft: .45 } },
  { name: 'Selin', sex: 'f', age: 28, trade: 'navigator', know: ['counting'], skill: { fish: .35, forage: .3 } },
];
const CARGO = ['sleeper', 'recorder', 'supplies'];
const STUDIES = 3, FAR = 38 * K / 2;
export const FR = () => G.frontier || (G.frontier = { studies: 0 });

function farSpot(minD) {
  const sh = G.shrinePos || { x: W / 2, y: H / 2 };
  for (let k = 0; k < 400; k++) {
    const x = ri(10, W - 11), y = ri(10, H - 11);
    if (Math.hypot(x - sh.x, y - sh.y) < minD) continue;
    if (!walk(x, y) || ter[y * W + x] !== T_GRASS || !free(x, y) || !keepsWaysOpen(x, y)) continue;
    if ((byType.ruin || []).concat(pods()).some(o => Math.hypot(o.x - x, o.y - y) < 20)) continue;
    return [x, y];
  }
  return null;
}
export const pods = () => (byType.wreck || []).filter(o => o.part === 'droppod');
export const ruins = () => byType.ruin || [];
export const found = o => o.found !== false;
// The pods and ruins of a new landing (and of an older save, once).
export function genFrontier() {
  FR();
  const cargo = CARGO.slice().sort(() => rnd() - .5);
  for (const c of cargo) {
    const s = farSpot(FAR); if (!s) continue;
    addObj('wreck', s[0], s[1], { part: 'droppod', metal: c === 'supplies' ? 30 : 15, m0: c === 'supplies' ? 30 : 15, parts: c === 'supplies' ? 12 : 6, found: false, cargo: c });
  }
  for (let i = 0; i < 2; i++) { const s = farSpot(FAR * 1.1); if (s) addObj('ruin', s[0], s[1], { found: false, studied: 0, look: i }); }
}

const where = o => { const sh = G.shrinePos || o, d = Math.round(Math.hypot(o.x - sh.x, o.y - sh.y)), dir = (Math.abs(o.x - sh.x) > Math.abs(o.y - sh.y)) ? (o.x > sh.x ? 'east' : 'west') : (o.y > sh.y ? 'south' : 'north'); return `${d} paces ${dir} of the wreck`; };

// Finding a pod or ruin: by someone walking near (p), or by the drone, a rover or the beacon (how).
export function discover(o, p, how) {
  if (found(o)) return false;
  o.found = G.T;
  const who = p ? p.name : how;
  if (o.type === 'ruin') {
    chron(`${who} found ruins ${where(o)}: worn stone shapes older than any tree. Someone lived on Eden before the Asterion came.`, 'f1');
    if (p) remember(p, 'I found ruins: stone shapes, older than the trees around them. Someone lived here before us. The air hums there.', 7);
    if (!G.firsts.ruin) G.firsts.ruin = G.T;
    emit('frontier', 'ruin', o);
    return true;
  }
  chron(`${who} found one of the Asterion's drop pods ${where(o)}, half buried in the red earth.`, 'f1');
  if (p) remember(p, 'I found a drop pod of the Asterion, far out on the land. It fell with the ship and nobody knew where.', 7);
  if (!G.firsts.droppod) G.firsts.droppod = G.T;
  openPod(o, p);
  emit('frontier', 'pod', o);
  return true;
}
function openPod(o, p) {
  if (o.cargo === 'sleeper') {
    const used = new Set(G.people.map(q => q.name).concat((G.dead || []).map(q => q.name)));
    const c = POD_SLEEPERS.find(s => !used.has(s.name)) || POD_SLEEPERS[0];
    const pos = findClear(o.x, o.y + 2, 0);
    const q = mkPerson({ name: c.name, sex: c.sex, born: G.T - c.age * YEAR, x: pos[0] + .5, y: pos[1] + .5, know: START_KNOWLEDGE.concat(c.know), trade: c.trade, crew: true, faith: .5, tunic: CREW_SUIT });
    Object.assign(q.skill, c.skill); q.woke = G.T; giveLore(q); G.names[c.name.toLowerCase()] = 1;
    remember(q, `I went to sleep in a drop pod of the Asterion as its ${c.trade}. I woke on Eden in year ${Math.floor(G.T / YEAR) + 1}, far from anyone, and I am still ${c.age}.`, 9);
    chron(`The pod's sleeper still lived: ${c.name}, the Asterion's ${c.trade}, wakes on Eden ${Math.floor(G.T / YEAR)} years after the landing.`, 'b1');
    if (p) { remember(p, `I opened the pod and ${c.name} woke inside, alive.`, 8); p.rel[q.id] = 30; q.rel[p.id] = 30; }
    G.firsts.podSleeper = G.T; o.cargo = 'empty';
    emit('woken', q);
  } else if (o.cargo === 'recorder') {
    chron(`The pod held the Asterion's flight recorder. ORA reads it: before the crash, the ship's sensors saw lights on the land below, where the ruins stand.`, 'f1');
    for (const r of ruins()) discover(r, null, 'The flight recorder');
    if (p) { const k = nextStep([p]); if (k) hearHint(p, k, .6, `The flight recorder of the Asterion spoke of ${KNOWLEDGE[k].name.toLowerCase()}.`); }
    G.firsts.recorder = G.T; o.cargo = 'empty';
  }
}

// Every three hours: those out on the land find what is near them.
function lookAround() {
  const hidden = pods().concat(ruins()).filter(o => !found(o)); if (!hidden.length) return;
  for (const p of G.people) {
    if (p.inside || age(p) < 8) continue;
    const o = hidden.find(q => Math.abs(q.x - p.x) < 8 && Math.abs(q.y - p.y) < 8);
    if (o) discover(o, p);
  }
}

// ORA's drone and the beacon find everything.
on('miracle', id => { if (id === 'drone') for (const o of pods().concat(ruins())) discover(o, null, 'ORA\'s survey drone'); });
on('built', o => {
  if (o.type === 'rover' && !FR().rover) { FR().rover = G.T; chron('The colony\'s first rover rolls out of its shed: the far parts of the land are a day nearer.', 'f1'); }
  if (o.type === 'beacon' && !FR().beacon) {
    FR().beacon = G.T; FR().answerAt = G.T + rr(5, 12) * YEAR;
    chron('The beacon calls into the sky, over and over. Faint signals answer from the land: the Asterion\'s lost pods.', 'f1');
    for (const q of pods().concat(ruins())) discover(q, null, 'The beacon');
    emit('frontier', 'beacon', o);
  }
});

export function hourlyFrontier() { if (Math.floor(G.T / 60) % 3 === 0) lookAround(); }
export function dailyFrontier() {
  const F = FR();
  // A rover trip now and then finds what nobody has walked to.
  if ((byType.rover || []).length && rnd() < .05) {
    const o = pods().concat(ruins()).filter(q => !found(q))[0];
    const d = G.people.filter(p => age(p) >= 16 && p.know.includes('engines'));
    if (o && d.length) discover(o, null, `${pick(d).name}, out in the rover,`);
  }
  // Years after the beacon: an answer from beyond the sky, and a supply pod.
  if (F.beacon && !F.answered && G.T >= F.answerAt && G.shrinePos) {
    F.answered = G.T;
    const s = findClear(G.shrinePos.x - 10, G.shrinePos.y + 8, 0);
    addObj('wreck', s[0], s[1], { part: 'droppod', metal: 40, m0: 40, parts: 20, found: G.T, cargo: 'empty', supply: 1 });
    chron('Something answers the beacon from beyond the sky: a signal in Solvane\'s old code, then a supply pod that falls burning and lands near the colony. Somebody out there knows Eden is alive.', 'pk');
    for (const p of G.people) remember(p, 'The sky answered the beacon. A pod fell from it with metal and ship parts, and a message in ORA\'s old tongue.', 7);
    emit('frontier', 'answer');
  }
}

/* ---------- studying the ruins ---------- */
defineAction('study', {
  params: {},
  doc: '{"a":"study"}   (walk to the ruins of the people who lived on Eden before, and study them: you may come back with an idea, and with the Hum)',
  label: () => 'Studying the ruins',
  run(p, a, dt) {
    if (!a.s) {
      const r = ruins().filter(o => found(o) && o.studied < STUDIES).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
      if (!r) return fail(p, a, 'knew of no ruins left to study');
      if (!setPathTo(p, r.x, r.y, true)) return fail(p, a, 'could not reach the ruins');
      a.oid = r.id; a.s = 'go'; a.t = 0;
    }
    if (a.s === 'go') { if (p.path.length && !moveAlong(p, dt)) return false; a.s = 'work'; }
    const r = objById.get(a.oid); if (!r) return fail(p, a, 'the ruins were gone');
    a.t += dt; if (a.t < 120) return false;
    studied(p, r);
    return true;
  },
});
export function studied(p, r) {
  r.studied = (r.studied || 0) + 1; FR().studies = (FR().studies || 0) + 1;
  hum(p, .1, 'since I studied the ruins');
  const k = nextStep([p]);
  const res = k ? hearHint(p, k, .5, `The ruins of Eden's first people showed me something like ${KNOWLEDGE[k].name.toLowerCase()}.`) : 'none';
  remember(p, `I studied the ruins. The stones are carved with shapes that almost make sense${k ? `, as if they knew of ${KNOWLEDGE[k].name.toLowerCase()}` : ''}.`, 5);
  chron(`${p.name} studied the ruins${k ? ` and came back thinking of ${KNOWLEDGE[k].name.toLowerCase()}` : ''}.`, '');
  if (!G.firsts.studied) G.firsts.studied = G.T;
  emit('frontier', 'study', r, res);
}
rulePlans.frontier = p => {
  if (age(p) < 16 || rnd() >= .0005 * (.4 + p.traits.curious)) return null;
  return ruins().some(o => found(o) && o.studied < STUDIES) ? [{ a: 'study' }] : null;
};
