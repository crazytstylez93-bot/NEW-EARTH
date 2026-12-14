// The Book of Deeds (ROADMAP Phase 10, step 56): milestones of the village and of its Lord, each with a title, a
// line of text and a gift of grace. Checked once a day (and after each miracle). G.deeds = { id: T earned }.
import { YEAR } from '../core/time.js';
import { G, age, personById } from '../state.js';
import { byType } from '../world/objects.js';
import { eraIndex } from './research.js';
import { liveReligions, followers } from './faith.js';
import { feuds } from './clans.js';
import { squareRadius } from './growth.js';
import { emit } from './life.js';
const camps = () => Object.values((G.world && G.world.camps) || {});

const n = t => (byType[t] || []).length;
const L = () => G.lord || {};
const years = () => G.T / YEAR;
const known = () => { const s = new Set(); for (const p of G.people) for (const k of p.know) s.add(k); return s.size; };
const answered = () => (G.inbox || []).filter(m => m.answered).length;
const survived = kind => (G.events || []).some(e => e.kind === kind && e.until <= G.T) && G.people.length > 0;

// group: where it shows in the book. grace: what it gives when earned.
export const DEEDS = [
  { id: 'shrine', group: 'Beginnings', icon: '🖥', title: 'Still Running', text: 'ORA came through the crash.', grace: 10, test: () => G.shrineBuilt },
  { id: 'talk', group: 'Beginnings', icon: '📣', title: 'Is This Thing On?', text: 'You spoke to someone at the terminal for the first time.', grace: 5, test: () => G.contacted },
  { id: 'baby', group: 'Beginnings', icon: '👶', title: 'Be Fruitful', text: 'The first child was born.', grace: 10, test: () => G.stats.births >= 1 },
  { id: 'hut', group: 'Beginnings', icon: '🛖', title: 'Home Sweet Hut', text: 'The first hut stands.', grace: 5, test: () => n('hut') > 0 },
  { id: 'harvest', group: 'Beginnings', icon: '🌽', title: 'Green Thumbs', text: 'The first crop was brought in.', grace: 5, test: () => !!G.firsts.harvest },
  { id: 'pop10', group: 'People', icon: '👪', title: 'A Crowd', text: 'Ten people live in the colony.', grace: 10, test: () => G.people.length >= 10 },
  { id: 'pop25', group: 'People', icon: '🏘️', title: 'Village People', text: 'Twenty-five people.', grace: 15, test: () => G.people.length >= 25 },
  { id: 'pop50', group: 'People', icon: '🎪', title: 'Standing Room Only', text: 'Fifty people.', grace: 20, test: () => G.people.length >= 50 },
  { id: 'pop100', group: 'People', icon: '💯', title: 'Centurion', text: 'A hundred people.', grace: 30, test: () => G.people.length >= 100 },
  { id: 'pop250', group: 'People', icon: '🏙️', title: 'Big Island Energy', text: 'Two hundred and fifty people.', grace: 40, test: () => G.people.length >= 250 },
  { id: 'pop500', group: 'People', icon: '🌆', title: 'Metropolis (Island Edition)', text: 'Five hundred people.', grace: 60, test: () => G.people.length >= 500 },
  { id: 'grand', group: 'People', icon: '👵', title: 'Grandparents!', text: 'Someone lived to see a grandchild.', grace: 10, test: () => G.people.some(p => p.kids.some(k => { const c = personById(k); return c && c.kids.length; })) },
  { id: 'old', group: 'People', icon: '🧓', title: 'Old as Dirt', text: 'Someone reached the age of 80.', grace: 15, test: () => G.people.some(p => age(p) >= 80) },
  { id: 'k10', group: 'Knowledge', icon: '🧠', title: 'Smarty Pants', text: 'The village knows ten things.', grace: 10, test: () => known() >= 10 },
  { id: 'k25', group: 'Knowledge', icon: '📚', title: 'Know-It-Alls', text: 'The village knows twenty-five things.', grace: 20, test: () => known() >= 25 },
  { id: 'neo', group: 'Knowledge', icon: '🪨', title: 'Stone Cold Farmers', text: 'The village entered the Neolithic.', grace: 20, test: () => eraIndex().e >= 2 },
  { id: 'bronze', group: 'Knowledge', icon: '🥉', title: 'Shiny New Age', text: 'The village entered the Bronze Age.', grace: 30, test: () => eraIndex().e >= 3 },
  { id: 'classic', group: 'Knowledge', icon: '🏛️', title: 'Classical Music', text: 'The village entered the Classical age.', grace: 50, test: () => eraIndex().e >= 4 },
  { id: 'written', group: 'Knowledge', icon: '🪧', title: 'Written in Stone', text: 'Knowledge was written down for the first time.', grace: 15, test: () => !!G.firsts.writtenDown },
  { id: 'faith1', group: 'Faith', icon: '🕯️', title: 'Believe It or Not', text: 'A faith was founded in your name.', grace: 15, test: () => (G.faith ? G.faith.religions.length : 0) >= 1 },
  { id: 'fans', group: 'Faith', icon: '🙌', title: 'Fan Club', text: 'One faith has twenty followers.', grace: 20, test: () => liveReligions().some(r => followers(r.id).length >= 20) },
  { id: 'schism', group: 'Faith', icon: '⚔️', title: 'Schism Happens', text: 'Two faiths at once. They disagree about you.', grace: 10, test: () => liveReligions().length >= 2 },
  { id: 'prayers', group: 'Faith', icon: '📬', title: 'Customer Service', text: 'You answered ten messages.', grace: 15, test: () => answered() >= 10 },
  { id: 'pilgrim', group: 'Faith', icon: '🚶', title: 'Pilgrim\'s Progress', text: 'Someone walked to a holy place to pray.', grace: 10, test: () => (G.faith ? G.faith.pilgrims : 0) > 0 },
  { id: 'chief', group: 'Society', icon: '👑', title: 'Take Me to Your Leader', text: 'The village chose a chief.', grace: 10, test: () => (G.society ? G.society.stage : 0) >= 1 },
  { id: 'council', group: 'Society', icon: '🪑', title: 'Committee Meeting', text: 'A council of houses rules together.', grace: 15, test: () => (G.society ? G.society.stage : 0) >= 2 },
  { id: 'law', group: 'Society', icon: '⚖️', title: 'Law and Order', text: 'A wrongdoer was judged.', grace: 10, test: () => !!(G.society && G.society.cases.some(c => c.proven && c.verdict)) },
  { id: 'party', group: 'Society', icon: '🎉', title: 'Party Animals', text: 'The village held a festival.', grace: 10, test: () => !!(G.culture && G.culture.festivals.some(f => f.held > 0)) },
  { id: 'feud', group: 'Society', icon: '😤', title: 'Family Feud', text: 'Two houses fell out badly. Drama!', grace: 5, test: () => feuds().length > 0 },
  { id: 'voyage', group: 'The world', icon: '⛵', title: 'Raft Life', text: 'Someone sailed beyond the sea.', grace: 15, test: () => !!G.firsts.voyage },
  { id: 'colony', group: 'The world', icon: '🏝️', title: 'New Neighbours', text: 'A settlement was founded beyond the sea.', grace: 25, test: () => !!(G.world && G.world.settlements.length) },
  { id: 'trade', group: 'The world', icon: '🤝', title: 'Trade Winds', text: 'The first trade was made.', grace: 15, test: () => !!(G.firsts.trade || G.firsts.colonyTrade || G.firsts.market) },
  { id: 'coin', group: 'The world', icon: '🪙', title: 'Show Me the Money', text: 'The first coins were struck.', grace: 20, test: () => !!G.firsts.coin },
  { id: 'road', group: 'The world', icon: '🛤️', title: 'Road Trip', text: 'The first road was paved.', grace: 10, test: () => !!G.firsts.road },
  // The village grows (Phase 13).
  { id: 'cottage', group: 'The village', icon: '🏠', title: 'Moving Up', text: 'A family moved into a mud-brick cottage.', grace: 15, test: () => (byType.hut || []).some(h => h.lvl >= 1) },
  { id: 'tiled', group: 'The village', icon: '🏘️', title: 'Roof over Our Heads', text: 'A family moved into a house with a tiled roof.', grace: 20, test: () => (byType.hut || []).some(h => h.lvl >= 2) },
  { id: 'well', group: 'The village', icon: '🪣', title: 'Well, Well, Well', text: 'A well was dug among the houses.', grace: 15, test: () => (byType.well || []).length > 0 },
  { id: 'square', group: 'The village', icon: '⛲', title: 'Meet Me in the Square', text: 'The village has a square around the terminal.', grace: 10, test: () => squareRadius() > 0 },
  { id: 'walls', group: 'The village', icon: '🏰', title: 'Good Fences', text: 'The village was walled, with a gatehouse.', grace: 25, test: () => (byType.gate || []).length > 0 },
  { id: 'allbrick', group: 'The village', icon: '🧱', title: 'No More Mud Huts', text: 'Every family lives in a cottage or better (ten homes at least).', grace: 25, test: () => { const h = byType.hut || []; return h.length >= 10 && h.every(o => o.lvl >= 1); } },
  // Trade between the lands (Phase 12).
  { id: 'reactor', group: 'Power', icon: '⚛️', title: 'Feed Me', text: 'Biomass went into the reactor for the first time.', grace: 5, test: () => !!G.firsts.reactor },
  { id: 'lights', group: 'Power', icon: '💡', title: 'Let There Be Light', text: 'Electric light shone in the homes near the wreck.', grace: 5, test: () => !!G.firsts.lights },
  { id: 'biofuel', group: 'Power', icon: '🧫', title: 'Brewing Power', text: 'The colony learned to make biofuel.', grace: 10, test: () => !!(G.tech && G.tech.biofuel && G.tech.biofuel.t) },
  { id: 'tools', group: 'Power', icon: '🛠️', title: 'Made in the Wreck', text: 'ORA fabricated a set of tools.', grace: 5, test: () => (L().fabricated || 0) >= 1 },
  { id: 'wake', group: 'Power', icon: '🧊', title: 'Rise and Shine', text: 'You woke a sleeper from the cryo pod.', grace: 10, test: () => !!(G.power && G.power.woken) },
  { id: 'chart', group: 'Power', icon: '🛸', title: 'Eye in the Sky', text: 'A survey drone charted the lands round Eden.', grace: 10, test: () => (L().drones || 0) >= 1 },
  { id: 'nobrown', group: 'Power', icon: '🔋', title: 'Keep the Lights On', text: 'Ten years without a brownout.', grace: 15, test: () => !!(G.power && !G.power.brownouts && G.T >= 10 * YEAR) },
  { id: 'camp', group: 'Trade', icon: '🪓', title: 'Over the Water for Wood', text: 'A work crew brought goods home from a camp in the near lands.', grace: 15, test: () => camps().some(c => c.trips > 0) },
  { id: 'outpost', group: 'Trade', icon: '🏕️', title: 'Home Away from Home', text: 'A work camp grew into an outpost.', grace: 20, test: () => camps().some(c => c.level >= 3) },
  { id: 'shipment', group: 'Trade', icon: '📦', title: 'Special Delivery', text: 'Traders brought a colony\'s goods home.', grace: 15, test: () => !!(G.market && G.market.imports.colony && Object.values(G.market.imports.colony).some(n => n > 0)) },
  { id: 'imports', group: 'Trade', icon: '🚢', title: 'Import Business', text: 'A thousand goods came home from beyond the sea.', grace: 30, test: () => !!(G.market && G.market.total >= 1000) },
  { id: 'market', group: 'Trade', icon: '🏪', title: 'Market Day', text: 'A marketplace was built.', grace: 20, test: () => (byType.market || []).length > 0 },
  { id: 'miracle', group: 'ORA', icon: '✨', title: 'Abracadabra', text: 'You worked your first intervention.', grace: 5, test: () => (L().count || 0) >= 1 },
  { id: 'miracle10', group: 'ORA', icon: '🪄', title: 'Intervention Worker', text: 'Ten interventions.', grace: 15, test: () => (L().count || 0) >= 10 },
  { id: 'rainmaker', group: 'ORA', icon: '☔', title: 'Make It Rain', text: 'Your rain ended a drought.', grace: 10, test: () => (L().endedDrought || 0) >= 1 },
  { id: 'begone', group: 'ORA', icon: '⚡', title: 'Begone!', text: 'Your lightning drove the shadow away.', grace: 15, test: () => (L().banished || 0) >= 1 },
  { id: 'doctor', group: 'ORA', icon: '🩺', title: 'Doctor Who?', text: 'You healed five people.', grace: 10, test: () => (L().healed || 0) >= 5 },
  { id: 'poke', group: 'ORA', icon: '👉', title: 'Poke Master', text: 'You poked villagers 25 times. They have questions.', grace: 5, test: () => (L().pokes || 0) >= 25 },
  { id: 'skip', group: 'ORA', icon: '⏩', title: 'Are We There Yet?', text: 'You skipped fifty years in one go.', grace: 5, test: () => !!L().bigSkip },
  { id: 'y50', group: 'Endurance', icon: '🎂', title: 'Half a Century', text: 'The village has lasted fifty years.', grace: 20, test: () => years() >= 50 && G.people.length > 0 },
  { id: 'y100', group: 'Endurance', icon: '🏆', title: 'Centennial', text: 'A hundred years.', grace: 40, test: () => years() >= 100 && G.people.length > 0 },
  { id: 'y200', group: 'Endurance', icon: '🗿', title: 'Built to Last', text: 'Two hundred years.', grace: 60, test: () => years() >= 200 && G.people.length > 0 },
  { id: 'famine', group: 'Endurance', icon: '🥣', title: 'Hard Times', text: 'The village came through a famine.', grace: 15, test: () => survived('famine') },
  { id: 'storm', group: 'Endurance', icon: '🌪️', title: 'Weathered It', text: 'The village came through a storm, a flood or a harsh winter.', grace: 5, test: () => survived('storm') || survived('flood') || survived('harsh_winter') },
];
export const DEED = Object.fromEntries(DEEDS.map(d => [d.id, d]));

// Check every deed not yet earned; returns the ones earned now. The Lord gets their grace. silent: a world from an
// older save marks what it has already done, without grace or banners (once, when it is first loaded).
export function checkDeeds(silent) {
  const got = G.deeds || (G.deeds = {}), now = [];
  for (const d of DEEDS) {
    if (got[d.id]) continue;
    let ok = false; try { ok = !!d.test(); } catch { ok = false; }
    if (!ok) continue;
    got[d.id] = G.T; now.push(d);
    if (silent) continue;
    if (G.lord) G.lord.grace = Math.min(300, G.lord.grace + d.grace);
    emit('deed', d);
  }
  return now;
}
export const deedCount = () => Object.keys(G.deeds || {}).length;
