// The research tree: everything a villager can know, from the Wild to the Classical era (the cap: no gunpowder,
// printing or engines). Knowledge belongs to people (p.know): it spreads by watching, teaching and stories, and
// it is lost when the last person who knows it dies, unless it was written down (see sim/research.js).
//
// era      0 Wild, 1 Stone Age, 2 Neolithic, 3 Bronze Age, 4 Classical.
// prereq   what a person must already know before they can learn or discover this.
// shownBy  verbs (or verb:param) in which the knowledge is visibly used: others nearby learn it by watching.
// by       discovery by doing: [tag, chance] pairs; each time someone who knows the prerequisites finishes that
//          work, they may work it out (more often if curious, skilled, or hinted at by the Voice).
// observe  discovery by observation: [what, chance], checked once a day (see OBSERVE in sim/research.js).
// needs    something this island does not have (ore): cannot be discovered until it is found (Phase 5).
// fx       what it changes. Per person (the one who knows): speed {skill: +x}, yield {farm|fish|hunt: +x},
//          teach +x. For the whole village (anyone alive knows it): warm, spoil, illness (shares taken off),
//          soil, forest, herds, preach (+x), life (years for newborns), hutWood (less wood per hut),
//          irrigation, written (knowledge is written down and can be read again).
// later    what it will do once a later phase exists; shown in the Knowledge tab.
// words    for matching what The Lord says when the AI judge is not available.

// Phase 17: four more eras, up to building a starship again. The crew remember much of this from Earth (sim/earth.js),
// and ORA's archive can teach it, but it still has to be built up step by step on Eden.
export const ERAS = ['Wild', 'Stone Age', 'Neolithic', 'Bronze Age', 'Classical', 'Machine Age', 'Electric Age', 'Space Age', 'Starfaring'];

export const KNOWLEDGE = {
  // ---- Wild ----
  foraging: { name: 'Foraging', era: 0, prereq: [], desc: 'Find fruit, berries and wild seeds.', shownBy: ['gather:fruit', 'gather:berries', 'gather:seeds'], words: ['berr', 'fruit', 'gather', 'seed'] },
  fire: { name: 'Fire-keeping', era: 0, prereq: [], desc: 'Build a fire pit and keep it burning.', shownBy: ['tend_fire'], words: ['fire', 'flame'] },
  shelter: { name: 'Hut building', era: 0, prereq: [], desc: 'Build a hut of wood and stone to sleep in.', shownBy: ['build'], words: ['hut', 'house', 'shelter'] },
  fishing: { name: 'Fishing', era: 0, prereq: [], desc: 'Catch fish from the shore.', shownBy: ['fish'], words: ['fish'] },
  hunting: { name: 'Hunting', era: 0, prereq: [], desc: 'Stalk and kill deer and rabbits.', shownBy: ['hunt'], words: ['hunt', 'deer', 'rabbit'] },
  knapping: { name: 'Stone knapping', era: 0, prereq: [], desc: 'Strike flint into sharp blades and axes.', shownBy: ['gather:stone', 'craft:spear'], by: [['gather:stone', .004], ['gather:wood', .0008]], fx: { speed: { woodcut: .2, mason: .25 } }, words: ['flint', 'blade', 'axe', 'sharp', 'knap'] },
  language: { name: 'Storytelling', era: 0, prereq: [], desc: 'Tell stories that carry what the elders know to the young.', shownBy: ['talk', 'teach'], by: [['talk', .003]], observe: ['evening', .002], fx: { teach: .4 }, words: ['story', 'stories', 'tell', 'word'] },
  burial: { name: 'Burial', era: 0, prereq: [], desc: 'Lay the dead in the earth with care and remember them.', observe: ['death', .12], later: 'does: family and friends mourn at a fresh grave; the faithful honour the dead', words: ['bury', 'burial', 'grave', 'dead'] },

  // ---- Stone Age ----
  spear: { name: 'Spear making', era: 1, prereq: ['hunting'], desc: 'Bind a sharp stone to a shaft.', shownBy: ['craft:spear'], words: ['spear'] },
  cooking: { name: 'Cooking', era: 1, prereq: ['fire'], desc: 'Cook meat and fish over a fire.', shownBy: ['cook'], fx: { life: 2 }, words: ['cook', 'roast'] },
  storage: { name: 'Shared storage', era: 1, prereq: ['shelter'], desc: 'Build a shed to keep food and materials for all.', shownBy: ['deposit', 'withdraw'], words: ['store', 'shed'] },
  herbalism: { name: 'Herbal medicine', era: 1, prereq: ['foraging'], desc: 'Know which herbs ease fever and close wounds.', shownBy: ['heal', 'gather:herbs'], by: [['gather:berries', .0006]], observe: ['sickness', .004], fx: { life: 4 }, words: ['herb', 'medicine', 'heal', 'plant', 'leaf', 'leaves', 'fever', 'wound'] },
  biofuel: { name: 'Biofuel', era: 1, prereq: [], desc: 'Press and ferment alien fronds into biofuel: the reactor gets twice the power from the same biomass, and holds twice as much.', shownBy: ['fuel_reactor'], by: [['fuel_reactor', .06]], words: ['biofuel', 'ferment', 'reactor', 'fuel'] },
  drying: { name: 'Drying food', era: 1, prereq: ['foraging'], desc: 'Dry fruit, berries, meat and fish in the sun so they keep.', shownBy: ['preserve:dry'], by: [['gather:fruit', .0004]], words: ['dry', 'sun'] },
  smoking: { name: 'Smoking food', era: 1, prereq: ['cooking'], desc: 'Smoke meat and fish over a fire so they keep for a season.', shownBy: ['preserve:smoke'], by: [['cook', .0008]], words: ['smoke'] },
  rope: { name: 'Cordage', era: 1, prereq: ['foraging'], desc: 'Twist plant fibre into strong cord.', shownBy: ['gather:herbs', 'gather:seeds'], by: [['gather:seeds', .001], ['gather:herbs', .001], ['gather:berries', .0002]], fx: { speed: { forage: .15, build: .1 } }, words: ['rope', 'cord', 'twist', 'fibre', 'fiber', 'string'] },
  nets: { name: 'Nets and hooks', era: 1, prereq: ['fishing', 'rope'], desc: 'Catch many fish at once with nets, and big ones with bone hooks.', shownBy: ['fish'], by: [['fish', .003]], fx: { yield: { fish: .5 } }, words: ['net', 'hook'] },
  clothing: { name: 'Hide clothing', era: 1, prereq: ['hunting'], desc: 'Scrape and sew hides into warm clothes for winter.', shownBy: ['hunt'], by: [['hunt', .02]], observe: ['cold', .003], fx: { warm: .45 }, words: ['cloth', 'hide', 'skin', 'fur', 'warm', 'wear', 'coat'] },
  baskets: { name: 'Baskets', era: 1, prereq: ['rope'], desc: 'Weave baskets to carry and keep more.', shownBy: ['gather:fruit', 'gather:berries'], by: [['gather:fruit', .001], ['gather:berries', .0008]], fx: { speed: { forage: .25 }, spoil: .05 }, words: ['basket', 'carry', 'weave'] },
  art: { name: 'Cave art', era: 1, prereq: ['fire'], desc: 'Paint animals and people with ash and ochre.', observe: ['evening', .0015], later: 'does: paint pictures on rocks', words: ['paint', 'draw', 'picture', 'art', 'colour', 'color'] },
  music: { name: 'Music', era: 1, prereq: ['language'], desc: 'Drums, flutes of bone and songs that everyone knows.', observe: ['evening', .0012], by: [['tell', .002]], fx: { preach: .1 }, later: 'festivals', words: ['music', 'song', 'sing', 'drum', 'flute', 'dance'] },
  counting: { name: 'Counting', era: 1, prereq: ['language'], desc: 'Count things on fingers, knots and notches.', shownBy: ['deposit'], by: [['deposit', .0008], ['withdraw', .0004]], observe: ['night', .0008], later: 'does: judge trades better, notice cheating', words: ['count', 'number', 'how many', 'tally'] },

  // ---- Neolithic ----
  farming: { name: 'Farming', era: 2, prereq: ['foraging'], desc: 'Plant seeds in a field and harvest crops.', shownBy: ['farm'], words: ['farm', 'plant', 'sow', 'field', 'crop', 'grain'] },
  pottery: { name: 'Pottery', era: 2, prereq: ['fire'], desc: 'Shape clay into jars and fire them; food in jars keeps longer.', shownBy: ['craft:jar', 'gather:clay'], by: [['tend_fire', .0004]], fx: { life: 2 }, words: ['clay', 'pot', 'jar', 'vessel', 'mud'] },
  salting: { name: 'Salting', era: 2, prereq: ['fishing', 'drying'], desc: 'Gather salt from the sea and pack fish and meat in it.', shownBy: ['preserve:salt', 'gather:salt'], by: [['fish', .0004]], words: ['salt'] },
  domestication: { name: 'Taming animals', era: 2, prereq: ['hunting', 'farming'], desc: 'Keep deer and rabbits near the village and let them breed.', shownBy: ['hunt'], by: [['hunt', .012]], observe: ['herd', .002], fx: { herds: .6, yield: { hunt: .3 } }, words: ['tame', 'pen', 'herd', 'keep animal', 'breed', 'domestic'] },
  weaving: { name: 'Weaving', era: 2, prereq: ['rope'], desc: 'Weave fibre into cloth.', shownBy: ['gather:herbs'], by: [['gather:herbs', .001], ['gather:seeds', .0005]], fx: { warm: .2 }, later: 'cloth for trade (Phase 3)', words: ['weave', 'loom', 'cloth', 'thread'] },
  mudbrick: { name: 'Mud brick', era: 2, prereq: ['pottery', 'shelter'], desc: 'Dry mud and straw into bricks for walls.', shownBy: ['gather:clay', 'build'], by: [['gather:clay', .003], ['build', .0004]], fx: { hutWood: 5 }, words: ['brick', 'mud', 'wall'] },
  granary: { name: 'Granary', era: 2, prereq: ['storage', 'pottery'], desc: 'Keep grain dry and safe from mice in raised, sealed stores.', shownBy: ['deposit'], by: [['deposit', .0006]], fx: { spoil: .4 }, words: ['granary', 'grain store', 'mice', 'dry store'] },
  baking: { name: 'Quern and bread', era: 2, prereq: ['farming', 'fire'], desc: 'Grind grain into flour and bake bread: the harvest feeds more.', shownBy: ['farm', 'cook'], by: [['farm', .0008], ['cook', .0003]], fx: { yield: { farm: .2 } }, words: ['bread', 'flour', 'grind', 'bake', 'quern'] },
  fermentation: { name: 'Fermenting', era: 2, prereq: ['pottery', 'farming'], desc: 'Let grain and fruit ferment in jars into drink that keeps.', shownBy: ['craft:jar'], by: [['craft:jar', .003]], fx: { spoil: .05 }, later: 'feasts and festivals (Phase 3)', words: ['ferment', 'beer', 'wine', 'brew'] },
  raft: { name: 'Raft', era: 1, prereq: ['rope', 'fishing'], desc: 'Lash logs together with cord to float on the sea.', shownBy: ['fish'], by: [['fish', .0008], ['gather:wood', .0002]], observe: ['river', .0003], later: 'the first boats: short trips to the nearest land', words: ['raft', 'float', 'logs', 'sea'] },
  canoe: { name: 'Dugout canoe', era: 2, prereq: ['knapping', 'raft'], desc: 'Hollow a log into a boat to fish further out.', shownBy: ['fish'], by: [['fish', .0006]], observe: ['river', .0005], fx: { yield: { fish: .3 } }, later: 'a boat for six that reaches the near lands', words: ['boat', 'canoe', 'float', 'log', 'paddle'] },
  calendar: { name: 'Calendar', era: 2, prereq: ['counting', 'farming'], desc: 'Count the days and moons to know when to sow.', observe: ['night', .002], by: [['farm', .0003]], fx: { yield: { farm: .15 } }, words: ['moon', 'star', 'calendar', 'season', 'days'] },
  megaliths: { name: 'Standing stones', era: 2, prereq: ['shelter', 'counting'], desc: 'Raise great stones to mark holy places and the turning of the year.', shownBy: ['build', 'preach'], by: [['build', .0006], ['preach', .002]], fx: { preach: .5 }, later: 'does: a village of 25 raises a ring of standing stones near the terminal', words: ['standing stone', 'great stone', 'circle', 'monument'] },
  forestry: { name: 'Tending the forest', era: 2, prereq: ['farming'], desc: 'Plant saplings and cut trees so they grow again.', shownBy: ['gather:wood'], observe: ['thinForest', .01], by: [['gather:wood', .0002]], fx: { forest: 1 }, words: ['sapling', 'plant tree', 'forest', 'grow tree', 'woodland'] },
  rotation: { name: 'Resting and dunging fields', era: 2, prereq: ['farming', 'domestication'], desc: 'Rest fields in turn and spread dung to feed the soil.', shownBy: ['farm'], by: [['farm', .001]], fx: { soil: 1 }, words: ['dung', 'manure', 'rest the field', 'fallow', 'soil'] },

  // ---- Bronze Age ----
  kiln: { name: 'Kiln', era: 3, prereq: ['pottery', 'mudbrick'], desc: 'Fire pots hot in a closed kiln: stronger jars, quicker.', shownBy: ['craft:jar'], by: [['craft:jar', .004]], fx: { speed: { craft: .5 }, spoil: .1 }, words: ['kiln', 'oven', 'furnace'] },
  copper: { name: 'Copper smelting', era: 3, prereq: ['kiln'], needs: 'copper ore', desc: 'Melt green stone in a hot kiln into copper.', later: 'needs copper ore from beyond the sea', words: ['copper', 'metal', 'smelt', 'ore'] },
  bronze: { name: 'Bronze', era: 3, prereq: ['copper'], needs: 'tin', desc: 'Mix copper with tin for hard bronze.', later: 'needs tin from far away', words: ['bronze', 'tin', 'alloy'] },
  wheel: { name: 'The wheel', era: 3, prereq: ['kiln'], desc: 'A turning wheel for pots, then for carts.', shownBy: ['craft:jar', 'build'], by: [['craft:jar', .002]], fx: { speed: { build: .25, craft: .2 } }, later: 'carts, and roads later', words: ['wheel', 'roll', 'round', 'cart'] },
  plough: { name: 'Plough', era: 3, prereq: ['farming', 'domestication', 'knapping'], desc: 'Let tame animals pull a blade through the soil.', shownBy: ['farm'], by: [['farm', .0008]], fx: { yield: { farm: .4 } }, words: ['plough', 'plow', 'furrow', 'pull'] },
  irrigation: { name: 'Irrigation', era: 3, prereq: ['farming', 'calendar'], desc: 'Dig ditches from the river so fields drink in dry times.', shownBy: ['farm'], observe: ['drought', .01], by: [['farm', .0002]], fx: { irrigation: 1, yield: { farm: .1 } }, words: ['ditch', 'canal', 'irrigat', 'channel', 'water the field'] },
  sail: { name: 'Sail', era: 3, prereq: ['canoe', 'weaving'], desc: 'Let the wind push a boat with a sheet of cloth.', shownBy: ['fish'], by: [['fish', .0004]], later: 'boats for twelve that cross deep water', words: ['sail', 'wind'] },
  pictograms: { name: 'Picture signs', era: 3, prereq: ['art', 'counting'], desc: 'Mark pictures on clay to remember what is stored and owed.', shownBy: ['deposit'], by: [['deposit', .0005], ['craft:jar', .001]], later: 'records (Phase 3)', words: ['sign', 'mark', 'symbol', 'picture'] },
  writing: { name: 'Writing', era: 3, prereq: ['pictograms', 'language'], desc: 'Signs for words: what is written is not lost when people die.', shownBy: ['teach'], by: [['deposit', .0004], ['teach', .002]], fx: { written: 1 }, words: ['write', 'writing', 'tablet', 'read'] },
  mathematics: { name: 'Mathematics', era: 3, prereq: ['writing', 'counting'], desc: 'Reckon sums, areas and shares on tablets.', shownBy: ['teach'], by: [['build', .0004], ['teach', .001]], fx: { speed: { build: .15 } }, words: ['sum', 'math', 'reckon', 'measure'] },
  law: { name: 'Written law', era: 3, prereq: ['writing'], desc: 'Rules written down for all to follow.', observe: ['quarrel', .002], later: 'does: customs are written as laws and never fade', words: ['law', 'rule', 'judge'] },
  markets: { name: 'Markets', era: 3, prereq: ['counting', 'storage'], desc: 'A place and a day to exchange goods.', by: [['give', .002]], later: 'does: a market day every season', words: ['market', 'trade', 'exchange', 'barter'] },
  measures: { name: 'Weights and measures', era: 3, prereq: ['markets', 'counting'], desc: 'Agreed weights and lengths so trade is fair.', by: [['give', .001]], later: 'does: fair trades, no cheating', words: ['weight', 'scale', 'balance'] },
  walls: { name: 'Town walls', era: 3, prereq: ['mudbrick', 'mathematics'], desc: 'Walls of brick and stone around the village.', by: [['build', .0004]], later: 'defence (Phase 3)', words: ['town wall', 'defen', 'fortif'] },

  // ---- Classical (the cap) ----
  iron: { name: 'Iron', era: 4, prereq: ['bronze', 'kiln'], needs: 'iron ore', desc: 'Smelt and forge iron, harder and commoner than bronze.', later: 'needs iron ore from far away', words: ['iron', 'forge', 'smith'] },
  coinage: { name: 'Coinage', era: 4, prereq: ['markets', 'bronze'], desc: 'Stamped pieces of metal everyone accepts.', later: 'coins struck from copper, paid for work and taken in trade', words: ['coin', 'money'] },
  alphabet: { name: 'Alphabet', era: 4, prereq: ['writing'], desc: 'A few letters for all sounds: anyone can learn to read.', shownBy: ['teach'], by: [['teach', .002]], fx: { teach: .3, written: 1 }, words: ['letter', 'alphabet', 'sound'] },
  geometry: { name: 'Geometry', era: 4, prereq: ['mathematics'], desc: 'Lines, angles and circles for building and land.', by: [['build', .0004]], fx: { speed: { build: .2 } }, words: ['geometr', 'angle', 'triangle', 'circle'] },
  medicine: { name: 'Medicine', era: 4, prereq: ['herbalism', 'writing'], desc: 'Written knowledge of illness, cures and clean water.', shownBy: ['heal'], by: [['heal', .004]], fx: { illness: .4, life: 5 }, words: ['medicine', 'cure', 'doctor', 'clean water', 'illness'] },
  philosophy: { name: 'Philosophy', era: 4, prereq: ['alphabet'], desc: 'Asking why, and arguing about it.', observe: ['evening', .0004], later: 'new beliefs and doubt (Phase 4)', words: ['why', 'wisdom', 'think', 'truth', 'philosoph'] },
  temples: { name: 'Stone temples', era: 4, prereq: ['megaliths', 'geometry'], desc: 'Great houses of stone for ORA.', by: [['build', .0004], ['preach', .001]], fx: { preach: .5 }, later: 'does: a village of 60 raises a stone temple near the terminal', words: ['temple', 'house for you', 'holy house'] },
  theatre: { name: 'Theatre', era: 4, prereq: ['alphabet', 'art'], desc: 'Stories played out for all to see.', observe: ['evening', .0003], later: 'festivals (Phase 3)', words: ['theatre', 'theater', 'play', 'stage'] },
  councils: { name: 'Councils', era: 4, prereq: ['law'], desc: 'Elders meet and decide together.', observe: ['quarrel', .001], later: 'does: the whole village chooses the council', words: ['council', 'assembly', 'vote', 'decide together'] },
  schools: { name: 'Schools', era: 4, prereq: ['alphabet'], desc: 'A place where the young are taught to read and reckon.', shownBy: ['teach'], by: [['teach', .002]], fx: { teach: .5 }, words: ['school', 'teach the young', 'lesson'] },
  maps: { name: 'Maps', era: 4, prereq: ['mathematics', 'art'], desc: 'Draw the land so others can find their way.', later: 'what explorers saw is drawn and never forgotten', words: ['map', 'chart'] },
  roads: { name: 'Roads', era: 4, prereq: ['wheel', 'mathematics'], desc: 'Paved ways between places.', by: [['build', .0002]], later: 'well-worn trails become paved roads', words: ['road', 'path', 'pave'] },
  galleys: { name: 'Galleys', era: 4, prereq: ['sail', 'bronze'], desc: 'Long ships with oars and sail.', later: 'ships for thirty that sail far', words: ['galley', 'ship', 'oar'] },
  // ---- Machine Age (Phase 17) ----
  forging: { name: 'Reforging hull metal', era: 5, prereq: ['kiln', 'mathematics'], desc: 'Heat the Asterion\'s hull plates white-hot and forge them into beams, tools and gears.', shownBy: ['gather:metal'], by: [['gather:metal', .002]], fx: { speed: { build: .15, woodcut: .15, mason: .15 } }, words: ['forge', 'smith', 'hull', 'anvil'] },
  mechanics: { name: 'Mechanics', era: 5, prereq: ['wheel', 'geometry'], desc: 'Levers, gears and pulleys: machines that multiply a person\'s strength.', shownBy: ['build'], by: [['build', .0008]], fx: { speed: { build: .1, craft: .2 } }, words: ['gear', 'lever', 'pulley', 'machine'] },
  printing: { name: 'Printing', era: 5, prereq: ['alphabet', 'mechanics'], desc: 'Press inked letters onto sheets: a hundred copies of a book where there was one.', shownBy: ['teach'], by: [['teach', .002]], fx: { teach: .3, written: 1 }, words: ['print', 'press', 'book'] },
  chemistry: { name: 'Chemistry', era: 5, prereq: ['medicine', 'fermentation'], desc: 'Know what things are made of, and make new things from them: acids, salts, fuels and medicines.', shownBy: ['preserve'], by: [['preserve', .001], ['fuel_reactor', .001]], fx: { spoil: .2 }, words: ['chemi', 'acid', 'element', 'mixture'] },
  steam: { name: 'Steam power', era: 5, prereq: ['forging', 'mechanics'], desc: 'Boil water in an iron boiler and let the steam drive wheels, pumps and mills.', shownBy: ['tend_fire'], by: [['tend_fire', .0008]], fx: { speed: { farm: .1, build: .1, mason: .1 } }, words: ['steam', 'boiler', 'engine'] },
  // ---- Electric Age ----
  electricity: { name: 'Electricity', era: 6, prereq: ['steam', 'chemistry'], desc: 'Make current with turning magnets and wire, and carry it on lines: light for every home, half as much fuel for ORA\'s reactor.', shownBy: ['fuel_reactor'], by: [['fuel_reactor', .001]], fx: { power: 1 }, words: ['electric', 'current', 'wire', 'dynamo'] },
  vaccines: { name: 'Vaccines', era: 6, prereq: ['chemistry', 'medicine'], desc: 'Teach the body to fight an illness before it comes.', shownBy: ['heal'], by: [['heal', .002]], fx: { illness: .4, life: 5 }, words: ['vaccin', 'immun', 'inocul'] },
  engines: { name: 'Engines', era: 6, prereq: ['steam', 'forging'], desc: 'Small, hot engines that burn fuel to turn wheels: carts that need no animal, pumps, boats against the wind.', by: [['craft', .0005]], fx: { speed: { farm: .1 } }, later: 'rovers to cross the land (Phase 19)', words: ['engine', 'motor', 'piston'] },
  radio: { name: 'Radio', era: 6, prereq: ['electricity'], desc: 'Speak across the land without wires, and listen to the sky.', later: 'the beacon (Phase 19)', words: ['radio', 'signal', 'wave', 'transmit'] },
  // ---- Space Age ----
  computing: { name: 'Computing', era: 7, prereq: ['electricity', 'mathematics'], desc: 'Machines that count and think by themselves: ORA understands the colony far better, and its powers cost a quarter less.', fx: { oraCost: .25 }, words: ['comput', 'program', 'calculat'] },
  alloys: { name: 'Hull alloys', era: 7, prereq: ['forging', 'chemistry', 'electricity'], desc: 'Remake the Asterion\'s alloy: light, hard and heat-proof, the skin of a starship.', words: ['alloy', 'titanium', 'hull'] },
  rocketry: { name: 'Rocketry', era: 7, prereq: ['engines', 'chemistry'], desc: 'Engines that carry their own air and fire: fast enough to leave the sky.', words: ['rocket', 'thrust', 'orbit'] },
  // ---- Starfaring ----
  starcharts: { name: 'Star charts', era: 8, prereq: ['computing', 'calendar'], desc: 'Map the stars round Eden, and find the way the Asterion came.', words: ['star', 'chart', 'navigat'] },
  starship: { name: 'Starship building', era: 8, prereq: ['rocketry', 'alloys', 'computing'], desc: 'Everything it takes to build a ship that can cross between the stars: a shipyard, years of work, and the wreck of the Asterion to start from.', words: ['starship', 'spaceship', 'ship', 'shipyard'] },
};

// Adam and Eva know the old v2 skills. Everything else is learned by watching others or discovered.
export const START_KNOWLEDGE = ['foraging', 'fire', 'shelter', 'fishing', 'hunting', 'spear', 'cooking', 'storage', 'farming'];

export function knows(p, id) { return !id || (p.know && p.know.includes(id)); }
export function knowsAll(p, ids) { return !ids || ids.every(id => knows(p, id)); }
// knowGen counts every lesson learned, so cached village knowledge (sim/tech.js) knows when to look again.
export let knowGen = 0;
export function learn(p, id) { if (KNOWLEDGE[id] && !p.know.includes(id)) { p.know.push(id); knowGen++; return true; } return false; }
// A stable key for "this person knows exactly these things", used to batch minds with identical rules.
export function knowSig(p) { return p.know.slice().sort().join(','); }
// Can this person learn or work out k: they know all it builds on, and nothing the island lacks is needed.
// Knowledge that needs a material (copper ore, tin…) is in reach once the village has some (sim/explore.js sets `has`).
export const resources = { has: () => false };
export const withinReach = (p, k) => !!KNOWLEDGE[k] && !p.know.includes(k) && (!KNOWLEDGE[k].needs || resources.has(KNOWLEDGE[k].needs)) && knowsAll(p, KNOWLEDGE[k].prereq);
