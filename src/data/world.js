// The wider world as data (ROADMAP Phase 5): kinds of land, what can be found there, boats and what they can do.
// The world itself is made from the seed in world/macro.js; what happens out there is in sim/explore.js.

// One region is a stretch of land or sea about the size of Eden's island (it takes a day or more to cross).
// cost: days to cross on foot (sea: by boat); food: how well a settlement there feeds itself (Eden is 1);
// danger: chance per day of a mishap for a party passing through.
export const BIOMES = {
  deep: { label: 'open sea', color: '#1d4f86', sea: true, deep: true, cost: 1, food: 0, danger: .02 },
  sea: { label: 'shallow sea', color: '#2f78b4', sea: true, cost: .8, food: 0, danger: .006 },
  coast: { label: 'coast', color: '#d8c98e', cost: 1, food: .9, danger: .002, gives: ['salt', 'fish'] },
  grass: { label: 'grassland', color: '#8cc46a', cost: 1, food: 1, danger: .002, gives: ['crop'] },
  forest: { label: 'forest', color: '#3f8f4e', cost: 1.5, food: .8, danger: .004, gives: ['timber', 'furs'] },
  hills: { label: 'hills', color: '#a6a06a', cost: 2, food: .6, danger: .005, gives: ['stone'] },
  mountains: { label: 'mountains', color: '#8b8680', cost: 4, food: .2, danger: .012, gives: ['stone'] },
  marsh: { label: 'marsh', color: '#6f9a7c', cost: 2.5, food: .5, danger: .008, gives: ['herbs'] },
  steppe: { label: 'dry steppe', color: '#c9b36a', cost: 1.2, food: .45, danger: .006, gives: ['furs'] },
  desert: { label: 'desert', color: '#e4cf8d', cost: 3, food: .1, danger: .02, gives: ['salt'] },
  tundra: { label: 'cold tundra', color: '#c7d3d6', cost: 2.5, food: .25, danger: .015, gives: ['furs'] },
};

// What explorers can find. `far`: the nearest one is placed at least this many regions from Eden (ores are far
// away: the island has none). `in`: the kinds of land it lies in. Ores unlock knowledge that `needs` them.
export const RESOURCES = {
  copper_ore: { label: 'copper ore', item: 'copper_ore', far: 4, in: ['hills', 'mountains'], unlocks: 'copper ore', value: 6 },
  tin: { label: 'tin', item: 'tin', far: 7, in: ['hills', 'mountains'], unlocks: 'tin', value: 8 },
  iron_ore: { label: 'iron ore', item: 'iron_ore', far: 9, in: ['hills', 'mountains', 'marsh'], unlocks: 'iron ore', value: 5 },
  gold: { label: 'gold', item: 'gold', far: 10, in: ['mountains', 'hills'], value: 30 },
  obsidian: { label: 'obsidian', item: 'obsidian', far: 3, in: ['mountains', 'hills'], value: 4 },
  amber: { label: 'amber', item: 'amber', far: 5, in: ['coast', 'forest'], value: 10 },
};

// Boats (step 37): each needs its knowledge. reach: how many sea regions in a row it can cross; crew: people it
// carries; speed: sea regions a day; risk: chance of being lost per day on open (deep) sea, a fifth of that on
// shallow sea. `deep`: whether it may cross open sea at all. cargo: how many goods it brings home (Phase 12).
export const BOATS = {
  raft: { label: 'raft', know: 'raft', reach: 1, crew: 4, speed: .5, risk: .05, deep: false, cost: { wood: 8 }, cargo: 60 },
  canoe: { label: 'dugout canoe', know: 'canoe', reach: 2, crew: 6, speed: .8, risk: .03, deep: false, cost: { wood: 10, stone: 1 }, cargo: 100 },
  sail: { label: 'sailing boat', know: 'sail', reach: 5, crew: 12, speed: 1.5, risk: .015, deep: true, cost: { wood: 16 }, cargo: 250 },
  galley: { label: 'galley', know: 'galleys', reach: 12, crew: 30, speed: 2, risk: .006, deep: true, cost: { wood: 30, stone: 2 }, cargo: 600 },
};
export const BOAT_ORDER = ['raft', 'canoe', 'sail', 'galley'];

// What goes out on a voyage and why.
export const PARTY_KINDS = {
  explore: { label: 'explorers', min: 2, verb: 'set out to explore' },
  colony: { label: 'settlers', min: 6, verb: 'set out to found a new home' },
  trade: { label: 'traders', min: 2, verb: 'set out to trade' },
  ore: { label: 'miners', min: 3, verb: 'set out to fetch ore' },
  camp: { label: 'work crew', min: 2, verb: 'set out to work' },
};

// Work camps in the near lands (Phase 12, step 61): what a crew can get from a kind of land, per worker per day,
// and the knowledge it takes. Colonies live off the same: a forest colony has timber to spare, a hill colony stone.
export const CAMPS = {
  wood: { label: 'timber camp', icon: '🪓', biomes: ['forest'], rate: 5, verb: 'cut timber' },
  stone: { label: 'quarry', icon: '⛏️', biomes: ['hills', 'mountains'], rate: 3, verb: 'broke stone' },
  salt: { label: 'salt pans', icon: '🧂', biomes: ['coast', 'desert'], rate: 1.2, verb: 'boiled salt', know: 'salting' },
  dried: { label: 'fishing camp', icon: '🐟', biomes: ['coast'], rate: 2.5, verb: 'caught and dried fish', know: 'drying' },
  crop: { label: 'wild grain', icon: '🌾', biomes: ['grass'], rate: 3, verb: 'gathered wild grain', know: 'farming' },
  herbs: { label: 'herb gardens', icon: '🌿', biomes: ['marsh'], rate: 1, verb: 'gathered herbs', know: 'herbalism' },
  furs: { label: 'trapping camp', icon: '🦊', biomes: ['steppe', 'tundra', 'forest'], rate: .4, verb: 'trapped for furs', know: 'hunting' },
};
// Which price a camp good goes by (data in sim/market.js).
export const CAMP_PRICE = { wood: 'wood', stone: 'stone', salt: 'salt', dried: 'food', crop: 'food', herbs: 'herbs', furs: 'furs' };
export const CAMP_DAYS = 6;      // how long a crew works there before the boat goes home

// Names of the lands, made with the village's own words (sim/culture.js word()).
export const LAND_FORMS = ['{w} Isle', 'the {w} Shore', 'the {w} Hills', 'the {w} Wood', '{w} Bay', 'the {w} Plain', 'the {w} Peaks', 'the {w} Fen'];
export const SETTLEMENT_FORMS = ['New {w}', '{w}', '{w} Landing', '{w}hold', 'Far {w}'];
