// The colony's story (Phase 14): who landed, the ship, and ORA, the ship's AI the player speaks as.
// All of it is fiction: Solvane Interstellar, the Asterion and ORA are made up for this game.
export const STORY = {
  company: 'Solvane Interstellar',
  ship: 'Asterion',
  ai: 'ORA',
  aiLong: 'ORA, the Onboard Resource Assistant',
  // What ORA was made for, and what the colonists know of it (said in the AI minds' prompts).
  aiAbout: 'ORA is the ship\'s AI, built by Solvane Interstellar, a powerful company that ran colony ships between the stars, to keep the crew and the sleepers alive on the way and to help them settle. Since the crash it speaks from a terminal in the wreck, with little power.',
};

// The five who walked out of the wreck. Trades give them a head start in a few skills and a little knowledge
// (knowledge as the colony remembers it is reworked in Phase 17).
export const CREW = [
  { name: 'Jonah', sex: 'm', age: 38, trade: 'engineer', know: ['knapping', 'rope'], skill: { build: .55, craft: .5, mason: .3 }, trust: .6 },
  { name: 'Ilse', sex: 'f', age: 35, trade: 'medic', know: ['herbalism'], skill: { heal: .6, cook: .3 }, trust: .5 },
  { name: 'Tomas', sex: 'm', age: 31, trade: 'botanist', know: ['drying'], skill: { farm: .55, forage: .45 }, trust: .4 },
  { name: 'Aiko', sex: 'f', age: 29, trade: 'pilot', know: ['counting', 'language'], skill: { fish: .35, hunt: .3 }, trust: .55 },
  { name: 'Nadia', sex: 'f', age: 26, trade: 'geologist', know: ['knapping'], skill: { mason: .55, woodcut: .35 }, trust: .35 },
];
export const CREW_COUPLES = [['Jonah', 'Ilse'], ['Tomas', 'Aiko']];
export const CREW_SUIT = '#2f4f86';            // Solvane flight suits; the stripe is drawn by the sprite

// The wreck: pieces of the ship strewn round the core, with hull metal and parts to salvage (14.4).
export const WRECK = [
  { part: 'hull', dx: 3, dy: -1, metal: 70, parts: 10 },
  { part: 'hull', dx: 4, dy: -1, metal: 70, parts: 8 },
  { part: 'engine', dx: 6, dy: 1, metal: 50, parts: 16 },
  { part: 'wing', dx: -4, dy: -2, metal: 45, parts: 4 },
  { part: 'debris', dx: -3, dy: 3, metal: 20, parts: 4 },
  { part: 'debris', dx: 7, dy: -3, metal: 20, parts: 6 },
  { part: 'pod', dx: 1, dy: -4, metal: 25, parts: 12 },
];

// What a colonist knows of ORA, by generation: the crew knew it as the ship's AI; their children heard it from
// them; after that the company and the ship fade, and ORA is a voice from the sky-ship of the first five (a myth).
export function oraKnown(p) {
  const g = (p && p.gen) || 0;
  if (p && p.crew) return `${p.name} was one of the Asterion's crew and knows exactly what ORA is: ${STORY.aiAbout}`;
  if (g <= 1) return `${p.name} was born on this planet. Their parents came down in the Asterion and told them that ORA is the ship's AI, a machine made by a company called Solvane Interstellar far away on Earth, which helps the colony from a terminal in the wreck.`;
  if (g <= 3) return `${p.name}'s grandparents' grandparents came down from the sky in a ship. ORA is the old voice in the ship's terminal: some say a machine made by people on a world called Earth, others say it is more than that.`;
  return `To ${p.name}, ORA is the voice in the old terminal from the time of the first five, who came down from the stars. What ORA really is, nobody alive remembers; the stories say many things.`;
}

// Sleepers still in the Asterion's cryo pod (Phase 15): ORA can wake one at a time with energy and ship parts.
// Cold sleep keeps them the age they were when they went to sleep.
export const SLEEPERS = [
  { name: 'Ruth', sex: 'f', age: 41, trade: 'teacher', know: ['language', 'counting'], skill: { lore: .5 } },
  { name: 'Kofi', sex: 'm', age: 28, trade: 'carpenter', know: ['rope'], skill: { build: .5, woodcut: .4 } },
  { name: 'Lena', sex: 'f', age: 30, trade: 'biologist', know: ['herbalism'], skill: { forage: .4, heal: .3 } },
  { name: 'Mateo', sex: 'm', age: 33, trade: 'farmer', know: ['drying'], skill: { farm: .5 } },
  { name: 'Yara', sex: 'f', age: 24, trade: 'navigator', know: ['counting'], skill: { fish: .4 } },
  { name: 'Sam', sex: 'm', age: 36, trade: 'mechanic', know: ['knapping'], skill: { craft: .55 } },
];
