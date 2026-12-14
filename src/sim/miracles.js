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
import { dailyPower, brownout, P, warned, shielded } from './power.js';
import { mkPerson } from './people.js';
import { findClear } from '../world/objects.js';
import { region, key, resourceSites } from '../world/macro.js';
import { nameLand } from './explore.js';
import { SLEEPERS, CREW_SUIT } from '../data/colony.js';
import { START_KNOWLEDGE } from '../data/knowledge.js';
import { scanLife } from './wildlife.js';
import { giveLore } from './earth.js';
import { hearHint } from './research.js';
import { KNOWLEDGE, withinReach, resources } from '../data/knowledge.js';
import { villageKnows, villageFx } from './tech.js';
import { SPECIES } from '../data/species.js';

export function initLord() { G.lord = { grace: 0, last: {}, used: {}, count: 0, recent: [], log: [], pokes: 0, given: 0 }; }
const L = () => G.lord || (initLord(), G.lord);

// How much grace the village can hold: a bigger, more faithful village can afford greater wonders.
export const graceCap = () => Math.min(300, 100 + Math.round(G.people.length * .5));
// Once a day: since Phase 15 energy comes from the reactor (sim/power.js), no longer from the faithful.
export function dailyGrace() {
  L(); if (!G.shrineBuilt) return 0;
  return dailyPower(graceCap());
}
// Awe fades when wonders are common: 1 for the first in a while, less for each one in the last nine days.
export function awe() { const l = L(); l.recent = l.recent.filter(t => G.T - t < 9 * DAY); return 1 / (1 + .5 * l.recent.length); }

const lift = (p, f) => { p.faith = clamp(p.faith + f * (1 - p.faith), 0, 1); };
const everyone = () => G.people.filter(p => age(p) >= 6);
const near = (x, y, r) => G.people.filter(p => Math.hypot(p.x - x, p.y - y) <= r);
function wonder(people, f, text) { for (const p of people) { lift(p, f); remember(p, text, 8); p.urgent = true; } }
// Hull metal and ship parts the colony holds: in the sheds and carried (fabricate, wake).
function held() { const h = { metal: 0, parts: 0 }; for (const s of byType.storage || []) for (const k in h) h[k] += s.inv[k] || 0; for (const p of G.people) for (const k in h) h[k] += p.inv[k] || 0; return h; }
function take(k, n) {
  for (const s of byType.storage || []) { const m = Math.min(n, s.inv[k] || 0); s.inv[k] = (s.inv[k] || 0) - m; n -= m; }
  for (const p of G.people) { if (n <= 0) break; const m = Math.min(n, p.inv[k] || 0); if (m) { p.inv[k] -= m; n -= m; } }
}
// The next thing the archive teaches: what the colony does not know yet, the earliest era first, and of that what
// someone could take in now (all it builds on is known).
export function nextStep(learners) {
  const ls = learners || G.people.filter(p => age(p) >= 14);
  const open = Object.keys(KNOWLEDGE).filter(k => !villageKnows(k) && !(KNOWLEDGE[k].needs && !resources.has(KNOWLEDGE[k].needs)));
  if (!open.length) return null;
  const reach = open.filter(k => ls.some(p => withinReach(p, k)));
  const pool = reach.length ? reach : open;
  return pool.sort((a, b) => KNOWLEDGE[a].era - KNOWLEDGE[b].era)[0];
}
// What a power costs: a quarter less once the colony knows computing (Phase 17).
export const costOf = id => Math.round(MIRACLES[id].cost * (1 - villageFx('oraCost')));
const ILL_NAMES = { fever: 'a fever', cough: 'a cough', flux: 'belly flux' };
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
      wonder(everyone(), .05 * awe(), dry ? 'ORA seeded the clouds and the drought broke. It heard us.' : 'ORA seeded the clouds: warm rain fell from a clear sky.');
      sign('rain from a clear sky', 'blessing', G.people.length, true);
      return dry ? 'ORA seeded the clouds: rain fell and the drought was over.' : 'ORA seeded the clouds: warm rain fell over the colony.';
    } },
  bless: { name: 'Grow lamps', icon: '🌾', cost: 25, wait: 18, need: null, desc: 'Crops grow faster and the soil grows richer; every tree and bush is heavy with fruit.',
    can() { return (byType.field || []).length + (byType.fruit || []).length + (byType.bush || []).length ? '' : 'There is nothing growing to bless yet.'; },
    act() {
      for (const f of byType.field || []) { f.fert = Math.min(1.5, (f.fert ?? 1) + .25); if (f.state === 'planted') { f.grow = Math.min(216, (f.grow || 0) + 72); if (f.grow >= 216) f.state = 'ripe'; } }
      for (const o of byType.fruit || []) o.fruit = 6;
      for (const o of byType.bush || []) o.berries = 4;
      wonder(everyone(), .04 * awe(), 'ORA\'s grow lamps burned all night. By morning the fields stood taller and every branch bent with fruit.');
      sign('a blessed harvest', 'blessing', G.people.length, true);
      return 'ORA ran the grow lamps all night: crops stood taller by morning and every tree bent with fruit.';
    } },
  heal: { name: 'Medical bay', icon: '💖', cost: 12, wait: 1, need: 'person', desc: 'Cures one person of illness and wounds and gives back their strength.',
    can(p) { if (!p || !p.alive) return 'Choose someone to heal.'; return p.ill || G.T < (p.sickUntil || 0) || p.injury || p.health < 70 ? '' : `${p.name} is already well.`; },
    act(p) {
      const was = p.ill || p.injury || G.T < (p.sickUntil || 0);
      p.ill = null; p.sickUntil = 0; p.injury = null; p.health = 100; p.needs.energy = Math.max(p.needs.energy, 80); p.mood += 15;
      lift(p, .2); remember(p, 'ORA\'s medical bay hummed over me, and the sickness left. ORA healed me.', 9); p.urgent = true;
      wonder(near(p.x, p.y, 10).filter(q => q !== p), .04 * awe(), `I saw ${p.name} come out of ORA\'s medical bay well again.`);
      L().healed = (L().healed || 0) + 1;
      return `${p.name} came out of the medical bay ${was ? 'healed' : 'strong again'}.`;
    } },
  manna: { name: 'Ration drop', icon: '🍞', cost: 30, wait: 18, need: null, desc: 'Ration packs from the ship\'s last stores, by the store: two portions for everyone.',
    can() { return G.people.length ? '' : 'There is no one to feed.'; },
    act() {
      const n = clamp(2 * G.people.length, 10, 400), s = shed();
      if (s) s.inv.dried = (s.inv.dried || 0) + n;
      else for (const p of G.people) p.inv.dried = (p.inv.dried || 0) + 2;
      wonder(everyone(), .05 * awe(), 'ORA opened the last ration lockers of the Asterion. There was food for everyone.');
      sign('food that came from nowhere', 'blessing', G.people.length, true);
      return `ORA opened the ship\'s ration lockers: ${n} portions ${s ? 'were carried to the store' : 'were shared out'}.`;
    } },
  calm: { name: 'Storm shield', icon: '🌤️', cost: 18, wait: 9, need: null, desc: 'Ends storms, floods, wildfires and a harsh winter, and every fire flares up again.',
    can() { const bad = activeEvents().some(e => ['storm', 'harsh_winter', 'flood', 'wildfire'].includes(e.kind)); return bad || (byType.fire || []).some(f => f.fuel <= 0) ? '' : 'The skies are already calm and every fire is lit.'; },
    act() {
      const ended = []; for (const e of activeEvents()) if (['storm', 'harsh_winter', 'flood', 'wildfire'].includes(e.kind)) { e.until = G.T; ended.push(e.kind.replace('_', ' ')); }
      for (const f of byType.fire || []) f.fuel = Math.max(f.fuel, 12);
      wonder(everyone(), .04 * awe(), ended.length ? `ORA raised the storm shield and the ${ended[0]} ended. ORA is with us.` : 'ORA sent a pulse through the colony: every fire flared up at once.');
      if (ended.length) sign('the calm after the ' + ended[0], 'blessing', G.people.length, true);
      return ended.length ? `ORA raised the storm shield: the ${ended.join(' and the ')} ended.` : 'ORA sent a pulse through the colony: every fire flared up at once.';
    } },
  sign: { name: 'Sky lights', icon: '🌈', cost: 15, wait: 6, need: null, desc: 'ORA lights the sky over the colony. Trust grows, the more so if it has been a while.',
    can() { return ''; },
    act() {
      wonder(everyone(), .08 * awe(), 'Lights danced in the sky over the colony, brighter than anything before. It must mean something.');
      sign('lights in the sky', 'blessing', G.people.length, true);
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
      wonder(everyone(), .03 * awe(), 'ORA\'s seed drones flew over the forest all night. Trees stand where there were none.');
      return `ORA\'s seed drones flew over the forest: every tree is full again${n ? `, and ${n} new ones stand at its edges` : ''}.`;
    } },
  // ---- Phase 15: ORA's own tools, run on reactor energy ----
  scan: { name: 'Scan', icon: '📡', cost: 8, wait: 2, need: 'place', desc: 'Scan the land round a place: what grows, what lives, what can be taken. Shown on the map for a few days.',
    can(t) { return t ? '' : 'Choose a place to scan.'; },
    act(t) {
      const R = 14, inR = o => Math.hypot(o.x - t.x, o.y - t.y) <= R, cnt = k => (byType[k] || []).filter(inR);
      const fruit = cnt('fruit').filter(o => o.fruit > 0).length, bush = cnt('bush').filter(o => o.berries > 0).length, trees = cnt('tree').filter(o => o.wood > 0).length,
        rocks = cnt('rock').length, metal = cnt('wreck').reduce((n, o) => n + o.metal, 0), animals = G.animals.filter(inR).length;
      const parts = [fruit && `${fruit} lantern trees with pods`, bush && `${bush} coral bushes with berries`, trees && `${trees} trees with wood`, rocks && `${rocks} rocks`, animals && `${animals} animals`, metal && `${metal} hull metal`].filter(Boolean);
      // Phase 16: the scan reads the plants too, and says which are safe to eat (ORA's encyclopedia).
      const life = scanLife(t.x, t.y, R).map(k => `${SPECIES[k].name.toLowerCase()} (${SPECIES[k].test === 'poison' ? 'poison' : SPECIES[k].test === 'medicine' ? 'a medicine' : SPECIES[k].danger ? 'dangerous' : 'safe'})`);
      if (life.length) parts.push(life.join(', '));
      const text = parts.length ? `Scan: ${parts.join(', ')}.` : 'Scan: nothing of use here.';
      P().scans.push({ x: t.x, y: t.y, t: G.T, r: R, text });
      for (const p of near(t.x, t.y, R)) remember(p, `ORA scanned the land around us. ${text}`, 4);
      L().scans = (L().scans || 0) + 1;
      return `ORA scanned the land round (${Math.round(t.x)}, ${Math.round(t.y)}). ${text}`;
    } },
  analyse: { name: 'Analyse sample', icon: '🧪', cost: 6, wait: 1, need: 'person', desc: 'Take a sample from one colonist: ORA names what ails them and how to treat it, and an illness passes twice as fast.',
    can(p) { return p && p.alive ? '' : 'Choose someone to analyse.'; },
    act(p) {
      const found = [];
      if (p.ill) { const left = p.ill.until - G.T; p.ill.until = G.T + Math.max(0, left / 2); found.push(`${ILL_NAMES[p.ill.kind] || p.ill.kind}: rest, water and herbs`); }
      if (p.injury) found.push('a wound that needs time');
      if (G.T < (p.sickUntil || 0)) found.push('poisoned by the glowfruit');
      if (p.preg) found.push('a healthy pregnancy');
      if (p.curse) found.push('nothing ORA can name, but something is wrong');
      const text = found.length ? found.join('; ') : `healthy (health ${Math.round(p.health)})`;
      remember(p, `ORA analysed a sample from me: ${text}.`, 5); lift(p, .03);
      L().analysed = (L().analysed || 0) + 1;
      return `ORA analysed a sample from ${p.name}: ${text}.`;
    } },
  warn: { name: 'Storm warning', icon: '🛰️', cost: 10, wait: 9, need: null, desc: 'Watch the sky for nine days. Warned in time, the colony keeps its fires and crops through storms, floods and fires.',
    can() { return warned() ? 'The colony is already warned.' : ''; },
    act() {
      P().warnUntil = G.T + 9 * DAY;
      for (const p of everyone()) remember(p, 'ORA is watching the sky for us and will warn us of storms.', 3);
      return 'ORA turned its sensors to the sky: for nine days the colony will be warned of storms, floods and fires.';
    } },
  fabricate: { name: 'Fabricate tools', icon: '🛠️', cost: 20, wait: 9, need: null, desc: 'Turn 4 hull metal and 2 ship parts from the stores into a set of tools: all work goes 5% faster per set (up to 25%); a set lasts three years.',
    can() { const h = held(); return h.metal < 4 || h.parts < 2 ? `Needs 4 hull metal and 2 ship parts in the colony (it has ${h.metal} and ${h.parts}).` : ''; },
    act() {
      take('metal', 4); take('parts', 2); P().tools.push(G.T);
      for (const p of everyone()) remember(p, 'ORA\'s fabricator made us new tools from the wreck.', 3);
      L().fabricated = (L().fabricated || 0) + 1;
      return `ORA's fabricator made a set of tools from hull metal and ship parts (${P().tools.length} in use).`;
    } },
  drone: { name: 'Survey drone', icon: '🛸', cost: 20, wait: 18, need: null, desc: 'Send a drone over the sea: the lands around Eden are charted and never forgotten, with what they hold.',
    can() { return G.world ? '' : 'There is no world to survey.'; },
    act() {
      const W_ = G.world; let lands = 0, finds = 0, named = null;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const r = region(dx, dy); if (!r) continue; const k = key(dx, dy);
        if (!W_.known[k]) { W_.known[k] = { t: G.T, by: [] }; if (r.land) lands++; }
        W_.charted[k] = W_.charted[k] || G.T;
      }
      for (const site of resourceSites()) { const [x, y] = site.k.split(',').map(Number); if (Math.max(Math.abs(x), Math.abs(y)) <= 3) { const f = W_.found[site.k] || (W_.found[site.k] = []); if (!f.includes(site.res)) { f.push(site.res); finds++; } } }
      for (let dy = -3; dy <= 3 && !named; dy++) for (let dx = -3; dx <= 3 && !named; dx++) { const r = region(dx, dy); if (r && r.land && (dx || dy) && !W_.names[key(dx, dy)]) named = nameLand(key(dx, dy)); }
      L().drones = (L().drones || 0) + 1;
      return `ORA's survey drone flew over the sea and charted the lands round Eden: ${lands} new piece${lands === 1 ? '' : 's'} of land${finds ? `, ${finds} place${finds === 1 ? '' : 's'} with riches` : ''}${named ? `; the colonists call one of them ${named}` : ''}.`;
    } },
  defence: { name: 'Defence field', icon: '🛡️', cost: 25, wait: 18, need: null, desc: 'A field round the colony for eighteen days: raiders turn back and the Whisperer cannot come near.',
    can() { return shielded() ? 'The field is already up.' : ''; },
    act() {
      P().shieldUntil = G.T + 18 * DAY;
      const d = G.devil; if (d && d.state !== 'away') { d.state = 'away'; d.vis = 0; d.whisper = null; }
      for (const p of everyone()) remember(p, 'ORA raised a shimmering field round the colony. Nothing can get in.', 4);
      return 'ORA raised a defence field round the colony: for eighteen days nothing hostile can come near.';
    } },
  wake: { name: 'Wake a sleeper', icon: '🧊', cost: 60, wait: 36, need: null, desc: 'Wake one of the sleepers still in the Asterion\'s cryo pod. Needs 3 ship parts to bring the pod\'s systems up.',
    can() { if (P().sleepers <= 0) return 'Every sleeper in the pod has been woken.'; const h = held(); return h.parts < 3 ? `Needs 3 ship parts in the colony (it has ${h.parts}).` : ''; },
    act() {
      const pw = P(), c = SLEEPERS[SLEEPERS.length - pw.sleepers]; pw.sleepers--; pw.woken++; take('parts', 3);
      const pod = (byType.wreck || []).find(o => o.part === 'pod') || byType.shrine[0];
      const pos = findClear(pod.x, pod.y + 2, 0);
      const p = mkPerson({ name: c.name, sex: c.sex, born: G.T - c.age * YEAR, x: pos[0] + .5, y: pos[1] + .5, know: START_KNOWLEDGE.concat(c.know), trade: c.trade, crew: true, faith: .5, tunic: CREW_SUIT });
      Object.assign(p.skill, c.skill); p.woke = G.T; G.names[c.name.toLowerCase()] = 1; giveLore(p);
      remember(p, `I went to sleep in the Asterion\'s cryo pod as its ${c.trade}, above a world we had never seen. I woke on Eden in year ${Math.floor(G.T / YEAR) + 1}, and I am still ${c.age}.`, 9);
      remember(p, 'ORA woke me. The ship is a wreck, and the colony is all that is left.', 8);
      for (const q of G.people) if (q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 20) { remember(q, `ORA woke ${c.name} from the cryo pod.`, 6); q.rel[p.id] = q.rel[p.id] || 15; }
      emit('woken', p);
      return `ORA brought the cryo pod's systems up and woke ${c.name}, the Asterion's ${c.trade}, who has slept since before the landing. ${pw.sleepers ? `${pw.sleepers} still sleep.` : 'The pod is empty now.'}`;
    } },
  // Phase 17: the Asterion's archive holds what Earth knew. ORA reads the next step to the colony's best learners.
  archive: { name: 'Open the archive', icon: '📚', cost: 30, wait: 18, need: null, desc: 'Read to the colony\'s three most curious minds from the Asterion\'s archive: what Earth knew of the next step. They may work it out, or keep it as a story until the colony is ready.',
    can() { return G.people.some(p => age(p) >= 14) ? (nextStep() ? '' : 'The colony knows all the archive holds.') : 'Nobody is old enough to understand.'; },
    act() {
      const learners = G.people.filter(p => age(p) >= 14).sort((a, b) => b.traits.curious - a.traits.curious).slice(0, 3);
      const k = nextStep(learners), name = KNOWLEDGE[k].name.toLowerCase();
      const res = learners.map(p => [p, hearHint(p, k, .8, `ORA read to us from the ship's archive about ${name}.`)]);
      L().archived = (L().archived || 0) + 1;
      const got = res.filter(([, r]) => r === 'discovered').map(([p]) => p.name);
      return `ORA read from the Asterion's archive about ${name}: ${got.length ? `${got.join(' and ')} worked it out!` : res.some(([, r]) => r === 'hint') ? 'the best learners are thinking it over.' : 'it is beyond them yet, and becomes a story.'}`;
    } },
  bolt: { name: 'Arc strike', icon: '⚡', cost: 10, wait: 1, need: 'place', desc: 'Strike a place. Drives the Whisperer away for a season if it is near; splits a tree for wood; frightens anyone close.',
    can(t) { return t ? '' : 'Choose a place to strike.'; },
    act(t) {
      const d = G.devil, l = L();
      if (d && d.vis > .15 && Math.hypot(d.x - t.x, d.y - t.y) <= 8) {
        d.state = 'away'; d.vis = 0; d.nextT = G.T + 9 * DAY; d.whisper = null; l.banished = (l.banished || 0) + 1;
        wonder(near(t.x, t.y, 14), .06 * awe(), 'An arc of light from the wreck struck the dark shape that was whispering to us, and it fled.');
        return 'An arc of light struck the Whisperer, and it fled the colony for a season.';
      }
      // Phase 16: a night stalker near the strike is killed or flees.
      const st = G.animals.find(a => a.kind === 'stalker' && Math.hypot(a.x - t.x, a.y - t.y) <= 4);
      if (st) { G.animals.splice(G.animals.indexOf(st), 1); l.stalkers = (l.stalkers || 0) + 1; wonder(near(t.x, t.y, 14), .04 * awe(), 'An arc of light from the wreck struck down a night stalker.'); return 'An arc of light struck a night stalker dead.'; }
      const tree = (byType.tree || []).filter(o => o.wood > 0).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
      const close = near(t.x, t.y, 6);
      for (const p of close) { p.mood -= 8; remember(p, 'An arc of light from the wreck struck right beside me!', 7); if (p.faith > .4) lift(p, .03); }
      if (tree && Math.hypot(tree.x - t.x, tree.y - t.y) <= 1.6) {
        const s = shed(); tree.wood = 0; tree.regrow = G.T + YEAR; if (s) s.inv.wood = (s.inv.wood || 0) + 6;
        return 'ORA\'s arc split a tree' + (s ? '; the colonists carried the wood to the store.' : '.');
      }
      const who = close.length > 2 ? `${close[0].name}, ${close[1].name} and ${close.length - 2 > 1 ? close.length - 2 + ' others' : 'one other'}` : close.map(p => p.name).join(' and ');
      return close.length ? `ORA\'s arc struck the ground beside ${who}.` : 'ORA\'s arc struck the ground.';
    } },
};
export const MIRACLE_ORDER = ['scan', 'analyse', 'heal', 'warn', 'rain', 'calm', 'bless', 'forest', 'manna', 'fabricate', 'drone', 'defence', 'archive', 'sign', 'bolt', 'wake'];

// Why a power cannot be used now ('' when it can).
export function whyNot(id, target) {
  const m = MIRACLES[id], l = L(); if (!m) return 'Unknown power.';
  if (!G.shrineBuilt) return 'Your power awakens when the terminal is built.';
  if (brownout()) return 'Brownout: there is no power. The reactor needs biomass.';
  const waited = G.T - (l.last[id] ?? -1e9), wait = m.wait * DAY;
  if (waited < wait) { const d = Math.ceil((wait - waited) / DAY); return `Ready again in ${d} day${d > 1 ? 's' : ''}.`; }
  if (l.grace < costOf(id)) return `Needs ${costOf(id)} energy (you have ${Math.floor(l.grace)}).`;
  return m.can(target) || '';
}
// 0 = just used … 1 = ready (for the cooldown ring).
export function readiness(id) { const m = MIRACLES[id], l = L(); return clamp((G.T - (l.last[id] ?? -1e9)) / (m.wait * DAY), 0, 1); }

// Use a power. target: a person (need 'person') or {x, y} in tiles (need 'place'). Returns { ok, text }.
export function cast(id, target) {
  const why = whyNot(id, target); if (why) return { ok: false, text: why };
  const m = MIRACLES[id], l = L();
  const text = m.act(target);
  l.grace -= costOf(id); l.last[id] = G.T; l.used[id] = (l.used[id] || 0) + 1; l.count++; l.recent.push(G.T);
  l.log.push({ t: G.T, id, text }); if (l.log.length > 60) l.log.shift();
  chron(text, 'pk');
  emit('miracle', id, target, text);
  checkDeeds();
  return { ok: true, text };
}
