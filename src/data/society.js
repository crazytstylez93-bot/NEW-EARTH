// Society as data (ROADMAP Phase 3): norms, punishments, village projects, festivals and story shapes.
// The systems that use them live in sim/society.js, sim/clans.js, sim/trade.js and sim/culture.js.

// Norms: customs the village comes to hold. Each starts as a custom after the first case of its kind, grows
// stronger every time it is upheld and fades when nobody upholds it. Once the village knows written law, its
// norms are written down and no longer fade. Phase 4 adds the Lord's commandments as norms of their own.
export const NORMS = {
  steal: { text: 'Do not take what belongs to another.', offence: 'theft' },
  violence: { text: 'Do not strike another in anger.', offence: 'violence' },
  cheat: { text: 'Trade fairly: give what you promised.', offence: 'cheating' },
  share: { text: 'In hard times, share food with those who have none.', offence: null },
  heed: { text: 'Heed the elders and the chief.', offence: null },
  dead: { text: 'Lay the dead in the earth and remember them.', offence: null },
  // Commandments (Phase 4): they come from the Lord's words as a religion understands them (data/faith.js).
  kind: { text: 'Be kind to one another.', offence: null },
  pray: { text: 'Speak to the Voice every day.', offence: null },
  offer: { text: 'Bring gifts to the shrine.', offence: null },
  pink: { text: 'Do not eat the pink fruit.', offence: 'sacrilege' },
  kin: { text: 'Do not take close kin as a partner.', offence: null },
  rest: { text: 'Rest on the ninth day.', offence: null },
  land: { text: 'Care for the trees and the fields.', offence: null },
  learn: { text: 'Seek to understand the world, and teach.', offence: null },
};

// Punishments, from light to heavy. The deciders pick one by the offence, how often the offender did it before,
// how strong the norm is, and how kind or harsh they are.
export const PUNISH = {
  none: { label: 'set free', rep: 0 },
  warn: { label: 'warned before all', rep: -4 },
  restitution: { label: 'made to give back twice what was taken', rep: -6 },
  labour: { label: 'made to work for the village for three days', rep: -8 },
  shame: { label: 'shamed before the village', rep: -18 },
  exile: { label: 'driven out of the village', rep: -40 },
};
export const PUNISH_ORDER = ['none', 'warn', 'restitution', 'labour', 'shame', 'exile'];

// Village projects: what the leaders ask everyone to put first for a while. The planner (sim/planner.js) and
// the rule brain follow them; AI minds are told.
export const PROJECTS = {
  food: { label: 'more food', text: 'More hands to the fields, the shore and the hunt.', jobs: { farmer: 1.4, fisher: 1.3, hunter: 1.3, forager: 1.2 } },
  winter: { label: 'ready for winter', text: 'Dry, smoke and salt food and stack wood before the cold.', jobs: { keeper: 1.6, woodcutter: 1.4 } },
  housing: { label: 'homes for all', text: 'Finish the huts so every family has a roof.', jobs: { builder: 1.6 } },
  forest: { label: 'spare the forest', text: 'Cut less, and let the trees grow back.', jobs: { woodcutter: .6 } },
  faith: { label: 'honour the Voice', text: 'Pray, keep the shrine and tell of the Voice.', jobs: { priest: 2 }, pray: 2 },
  learning: { label: 'teach the young', text: 'Teach what we know and try new ways.', teach: 3, experiment: 2 },
  crafts: { label: 'crafts and trade', text: 'Make jars and tools and trade what we have to spare.', jobs: { crafter: 1.6 }, barter: 3 },
  feast: { label: 'a feast', text: 'Hold a feast together, to mend quarrels and give thanks.', feast: true },
  explore: { label: 'beyond the sea', text: 'Build boats and send people out to find new land, ore and trade.', jobs: { builder: 1.3, woodcutter: 1.2 }, explore: 3 },
};

// Festivals: their kinds, when they fall and what reasons the village gives for them.
export const FESTIVALS = {
  harvest: { season: 2, day: 6, what: 'harvest festival', why: 'to give thanks for the harvest' },
  midwinter: { season: 3, day: 4, what: 'midwinter fire', why: 'to call back the sun in the darkest days' },
  sowing: { season: 0, day: 2, what: 'sowing feast', why: 'to bless the seed in the ground' },
  remembrance: { season: 1, day: 7, what: 'day of the ancestors', why: 'to remember the dead' },
};

// Stories: the shape of each kind of story, as it is first told (drift 0) and as it grows with each retelling.
// {who} {place} {n} {thing} are filled from the event; drift swaps in grander words.
export const STORY_KINDS = {
  founding: { title: 'How it began', base: '{who} woke in {place} and remembered nothing before.', grand: ['the first two', 'the first mother and father', 'the Two who were made by the Voice'] },
  death: { title: 'The first death', base: '{who} was the first to die, and was laid in the earth.', grand: ['the first who died', 'the one who went first into the dark'] },
  flood: { title: 'The flood', base: 'The water rose over {place} and took {n} days of food.', grand: ['the great flood', 'the water that covered the world'] },
  drought: { title: 'The dry years', base: 'No rain fell for many days and the fields cracked.', grand: ['the years without rain', 'when the sky forgot to weep'] },
  fire: { title: 'The burning', base: 'A fire ran through the trees near {place}.', grand: ['the great fire', 'when the forest burned to the sky'] },
  winter: { title: 'The long winter', base: 'A cruel winter came and {n} died of cold.', grand: ['the white death', 'the winter that would not end'] },
  famine: { title: 'The hunger', base: 'Food ran out and {n} starved.', grand: ['the great hunger', 'when the earth gave nothing'] },
  discovery: { title: 'The gift of {thing}', base: '{who} found out how to make {thing}.', grand: ['a wise ancestor', 'one taught by the Voice'] },
  chief: { title: 'The first chief', base: 'The elders chose {who} to lead the village.', grand: ['the first chief', 'the great chief of old'] },
  exile: { title: 'The one driven out', base: '{who} broke the custom again and again and was driven out.', grand: ['the wicked one', 'the one cursed by all'] },
  voyage: { title: 'The voyage to {thing}', base: '{who} crossed the water for {n} days and came to {thing}.', grand: ['the first sailor', 'the one who crossed the great water'] },
  colony: { title: 'The founding of {thing}', base: '{who} led {n} people over the water to found {thing}.', grand: ['the founder of the far people', 'the mother and father of {thing}'] },
  voice: { title: 'A word of the Voice', base: '{who} heard the Voice speak of {thing}.', grand: ['a seer of old', 'the one who spoke with the Voice'] },
};
