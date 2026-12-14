// What exists in the world: items, buildings and recipes, all as data.
// Actions (verbs) are declared together with their handlers in sim/actions.js via defineAction().
// To add a building or recipe, add an entry here: the AI prompt, plan validation and UI pick it up.
import { CAP } from '../core/util.js';

// Food items are listed in the order people eat them: what spoils first is eaten first.
// spoil: share lost per day in a warm season (half that in winter; jars in a shed protect it, see sim/spoil.js).
// keep: the preserved form and the knowledge it takes (sim/actions-more.js, preserve).
export const ITEMS = {
  cooked: { label: 'cooked food', food: 55, spoil: .08 },
  meat: { label: 'raw meat', food: 35, raw: true, spoil: .15 },
  fish: { label: 'raw fish', food: 30, raw: true, spoil: .18 },
  berries: { label: 'berries', food: 12, spoil: .08 },
  fruit: { label: 'fruit', food: 25, spoil: .05 },
  roots: { label: 'sweetroot', food: 22, spoil: .01 },   // Phase 16: once somebody has tasted it
  crop: { label: 'crops', food: 30, spoil: .006 },
  smoked: { label: 'smoked meat and fish', food: 40, spoil: .006 },
  dried: { label: 'dried food', food: 22, spoil: .004 },
  salted: { label: 'salted fish and meat', food: 32, spoil: .002 },
  water: { label: 'water' },
  wood: { label: 'wood', cap: 14 },
  stone: { label: 'stone' },
  seeds: { label: 'seeds' },
  herbs: { label: 'healing herbs' },
  clay: { label: 'clay' },
  salt: { label: 'sea salt' },
  jar: { label: 'clay jar' },
  spear: { label: 'spear', tool: true, giveable: false },
  // From beyond the sea (Phase 5)
  copper_ore: { label: 'copper ore' },
  tin: { label: 'tin' },
  iron_ore: { label: 'iron ore' },
  gold: { label: 'gold' },
  obsidian: { label: 'obsidian' },
  amber: { label: 'amber' },
  furs: { label: 'furs' },
  coin: { label: 'coins', cap: 40 },
  // From the wreck of the Asterion (Phase 14): hull metal for shelters; parts are kept for the machines of Phase 15.
  metal: { label: 'hull metal' },
  parts: { label: 'ship parts' },
  // Fuel for the reactor (Phase 15): fronds cut from the alien grass.
  biomass: { label: 'biomass', cap: 16 },
};
// How food is preserved: which raw foods, the result, the knowledge, and what else it needs.
export const PRESERVE = {
  dry: { label: 'Drying', from: ['fruit', 'berries', 'meat', 'fish'], to: 'dried', requires: ['drying'], time: 30, batch: 4, noWinter: true },
  smoke: { label: 'Smoking', from: ['meat', 'fish'], to: 'smoked', requires: ['smoking'], time: 25, batch: 3, fire: true },
  salt: { label: 'Salting', from: ['fish', 'meat'], to: 'salted', requires: ['salting'], time: 20, batch: 3, uses: { salt: 1 } },
};

export const FOOD = Object.keys(ITEMS).filter(k => ITEMS[k].food);   // eating order
export const FV = Object.fromEntries(FOOD.map(k => [k, ITEMS[k].food]));
export const GIVEABLE = Object.keys(ITEMS).filter(k => ITEMS[k].giveable !== false);
export const itemCap = k => (ITEMS[k] && ITEMS[k].cap) || CAP;

// Buildings come up through construction sites. `init` gives the finished object its starting fields.
export const BUILDINGS = {
  fire: {
    label: 'Fire pit', article: 'a fire pit', cost: { wood: 3, stone: 1 }, time: 60, requires: ['fire'],
    doc: 'cooks meat/fish, gives light', init: () => ({ fuel: 24 }),
  },
  hut: {
    label: 'Shelter', article: 'a shelter', cost: { wood: 10, stone: 2 }, time: 360, requires: ['shelter'], capacity: 8,
    doc: 'home for one household, at most 8 people; rebuilt better as the colony learns', init: () => ({ owners: [] }),
  },
  field: {
    label: 'Field', article: 'a field', cost: { wood: 4, seeds: 2 }, time: 120, requires: ['farming'],
    doc: 'plant seeds, ripens in ~9 warm days', init: () => ({ state: 'empty', plantT: 0, grow: 0 }),
  },
  storage: {
    label: 'Supply depot', article: 'a supply depot', cost: { wood: 8, stone: 2 }, time: 300, requires: ['storage'],
    doc: 'shared food/material store', init: () => ({ inv: {} }),
  },
  // Holy places (Phase 4). The village's faith decides where and when (sim/actions-faith.js holyBuildings).
  altar: {
    label: 'Altar', article: 'an altar', cost: { stone: 4, wood: 1 }, time: 90, requires: ['shelter'], holy: true,
    doc: 'a small holy place away from the terminal; messages said there reach ORA', init: () => ({ offer: 0 }),
  },
  stones: {
    label: 'Standing stones', article: 'a ring of standing stones', cost: { stone: 14 }, time: 420, requires: ['megaliths'], holy: true,
    doc: 'great stones that mark the turning of the year; preaching there moves hearts', init: () => ({}),
  },
  boat: {
    label: 'Boat', article: 'a boat', cost: { wood: 8 }, time: 240, requires: ['raft'],
    doc: 'a boat on the beach, for voyages beyond the sea (the village decides who goes)', init: () => ({ boat: 'raft' }),
  },
  // Trade (Phase 12): stalls where goods change hands; market days are held here, and prices are called out.
  market: {
    label: 'Marketplace', article: 'a marketplace', cost: { wood: 12, stone: 6 }, time: 480, requires: ['markets'],
    doc: 'stalls where goods change hands; market days are held here and prices are called out', init: () => ({}),
  },
  // The village grows (Phase 13): a well among the houses, and a gatehouse when the village is walled.
  well: {
    label: 'Well', article: 'a well', cost: { stone: 8, wood: 2 }, time: 360, requires: ['mudbrick'],
    doc: 'water in the middle of the village: nobody has to walk to the river to drink', init: () => ({}),
  },
  gate: {
    label: 'Gatehouse', article: 'a gatehouse and walls', cost: { stone: 30, wood: 10 }, time: 1200, requires: ['walls'],
    doc: 'walls of brick and stone around the village, with a gate: raiders think twice', init: () => ({}),
  },
  // Phase 17: the end of the long road. A shipyard by the wreck, where a new starship is built from the Asterion.
  shipyard: {
    label: 'Shipyard', article: 'a shipyard with a new starship', cost: { metal: 120, parts: 20, stone: 60, wood: 60 }, time: 24000, requires: ['starship'],
    doc: 'a new starship, built from the wreck of the Asterion: years of work for the whole colony', init: () => ({ launched: 0 }),
  },
  // Phase 19: beyond the landing zone. A rover in its shed, and a beacon that calls into the sky.
  rover: {
    label: 'Rover shed', article: 'a rover and its shed', cost: { metal: 30, parts: 6, wood: 10 }, time: 3000, requires: ['engines'],
    doc: 'a rover with a motor: the far parts of the land are nearer, and its trips find what lies out there', init: () => ({}),
  },
  beacon: {
    label: 'Beacon', article: 'a radio beacon', cost: { metal: 40, parts: 12, stone: 20 }, time: 4000, requires: ['radio'],
    doc: 'a mast that calls into the sky: the lost pods answer, and maybe someone beyond', init: () => ({}),
  },
  temple: {
    label: 'Temple', article: 'a stone temple', cost: { stone: 30, wood: 10 }, time: 900, requires: ['temples'], holy: true,
    doc: 'a great house of stone for ORA', init: () => ({ offer: 0 }),
  },
};

// What a home becomes as the village learns (Phase 13; a colony's homes since Phase 20). Level 0 is the shelter it
// was built as. A family's home is rebuilt beside the old one, they move in and the old one is pulled down. Still
// 1–8 people: only better. sleep: how much faster they rest at home; ill: how much less often they fall ill by
// themselves. No level costs metal: the wreck's metal is kept for the machines and the starship.
export const HOME_LEVELS = [
  { label: 'shelter', article: 'a landing shelter', sleep: 1, ill: 1 },
  { label: 'mud dome', article: 'a dome of mud brick with a salvaged airlock door', know: 'mudbrick', cost: { clay: 6, wood: 4, stone: 2 }, sleep: 1.15, ill: .8 },
  { label: 'brick habitat', article: 'a habitat of fired brick with a sun panel on the roof', know: 'kiln', cost: { clay: 10, wood: 4, stone: 6 }, sleep: 1.3, ill: .6 },
  { label: 'sealed habitat', article: 'a sealed habitat under a dome of clear glass', know: 'chemistry', cost: { clay: 10, stone: 8, wood: 4 }, sleep: 1.4, ill: .5 },
  { label: 'powered habitat', article: 'a powered habitat with lights, heat and a dish on the roof', know: 'electricity', cost: { clay: 8, stone: 10, wood: 4 }, sleep: 1.5, ill: .45 },
];
// Other buildings that are rebuilt better as the village learns (Phase 20), the same way as homes: the new one
// goes up beside the old one, what was kept in it is carried over, and the old one comes down.
// spoil: how much of the food a store keeps would otherwise spoil; spots: drinking places round a well (4 or 8),
// serves: how many people one well is enough for; exact: how much better a market calls out prices.
export const LEVELS = {
  hut: HOME_LEVELS,
  storage: [
    { label: 'supply depot', article: 'a supply depot of cargo crates', spoil: 1 },
    { label: 'silo store', article: 'a silo store of fired clay', know: 'granary', cost: { clay: 8, wood: 6, stone: 4 }, spoil: .85 },
    { label: 'cold store', article: 'a cold store, kept cool by the current', know: 'electricity', cost: { stone: 10, clay: 6, wood: 6 }, spoil: .6 },
  ],
  well: [
    { label: 'well', article: 'a well with a dew catcher', spots: 4, serves: 40 },
    { label: 'pump', article: 'a pump with a wind wheel', know: 'mechanics', cost: { stone: 6, wood: 6 }, spots: 8, serves: 50 },
    { label: 'water tower', article: 'a water tower with an electric pump', know: 'electricity', cost: { stone: 12, clay: 6, wood: 4 }, spots: 8, serves: 70 },
  ],
  market: [
    { label: 'market stalls', article: 'market stalls under awnings', exact: 1 },
    { label: 'trading hall', article: 'a trading hall with a coin counter', know: 'coinage', cost: { stone: 10, wood: 10, clay: 4 }, exact: .7 },
    { label: 'exchange', article: 'an exchange with a price board that ORA keeps', know: 'computing', cost: { stone: 12, clay: 8, wood: 6 }, exact: .4 },
  ],
};
export const levelOf = o => { const L = LEVELS[o && o.type]; return L ? L[Math.min(L.length - 1, o.lvl || 0)] : null; };

// Things one person makes by hand. `unique`: a person carries at most one.
export const RECIPES = {
  spear: { label: 'spear', in: { wood: 2, stone: 1 }, out: { spear: 1 }, time: 40, requires: ['spear'], unique: true },
  jar: { label: 'clay jar', in: { clay: 2, wood: 1 }, out: { jar: 1 }, time: 50, requires: ['pottery'] },
};

// Which raw materials can be gathered, and what they need (the gathering logic is in sim/actions.js).
export const GATHER_KNOW = {
  fruit: ['foraging'], berries: ['foraging'], seeds: ['foraging'], wood: [], stone: [], pink_fruit: [], metal: [], biomass: [], roots: ['foraging'], bloodcap: [], parts: ['mechanics'],
  herbs: ['herbalism'], clay: ['pottery'], salt: ['salting'],
};

export const costText = c => Object.entries(c).map(([k, v]) => `${v} ${k}`).join(' + ');
