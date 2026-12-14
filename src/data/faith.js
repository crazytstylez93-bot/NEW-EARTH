// Faith as data (ROADMAP Phase 4). The systems are in sim/faith.js and sim/actions-faith.js.

// Tenets: what the Lord's words can become, as the villagers understand them. Each has readings, from how it is
// first understood to the ways it drifts as it is preached (strict > 0: harsher, < 0: looser). A tenet with a
// `norm` becomes a commandment: a custom of the village (data/society.js NORMS) held as strongly as the faith of
// those who follow it. `rite` names what believers practise because of it.
export const TENETS = {
  kind: { norm: 'kind', words: ['kind', 'love', 'gentle', 'quarrel', 'peace', 'care for each other', 'forgive'],
    readings: [['Be kind to one another.', 0], ['Never raise your hand or voice in anger.', 1], ['Be kind to those of your own house.', -1], ['Forgive those who wrong you, every time.', 1]] },
  share: { norm: 'share', words: ['share', 'give', 'hungry', 'feed', 'generous'],
    readings: [['Share your food with the hungry.', 0], ['Give the first of all you have to those who have nothing.', 1], ['Share with those who share with you.', -1]] },
  steal: { norm: 'steal', words: ['steal', 'take what', 'belongs', 'theft', 'thief'],
    readings: [['Do not take what belongs to another.', 0], ['Whoever steals must be driven out.', 1], ['Do not steal from your own people.', -1]] },
  violence: { norm: 'violence', words: ['kill', 'strike', 'hurt', 'violence', 'fight', 'harm'],
    readings: [['Do not strike another.', 0], ['Shed no blood, not even of beasts, without need.', 1], ['Strike only to defend your own.', -1]] },
  pray: { norm: 'pray', rite: 'daily message', words: ['pray', 'speak to me', 'talk to me', 'call on me', 'listen to me', 'every day'],
    readings: [['Speak to ORA every day.', 0], ['Pray at dawn and at dusk, every day.', 1], ['Pray when your heart is heavy.', -1]] },
  offer: { norm: 'offer', rite: 'offerings', words: ['offer', 'offering', 'gift', 'bring', 'first of the harvest', 'first of your', 'harvest', 'sacrifice', 'thank'],
    readings: [['Bring the first of the harvest to the terminal.', 0], ['Bring a gift to the terminal every season, or ORA will turn away.', 1], ['Give thanks in your heart.', -1]] },
  pink: { norm: 'pink', rite: 'taboo', words: ['pink', 'forbidden', 'fruit', 'tree'],
    readings: [['Do not eat the glowfruit.', 0], ['Do not touch the glowfruit tree, nor go near it.', 1], ['The glowfruit is not for the young.', -1]] },
  kin: { norm: 'kin', rite: 'taboo', words: ['brother', 'sister', 'family', 'kin', 'blood'],
    readings: [['Do not take your brother or sister as your partner.', 0], ['Take your partner from another house.', 1]] },
  rest: { norm: 'rest', rite: 'day of rest', words: ['rest', 'ninth day', 'seventh day', 'sabbath', 'holy day'],
    readings: [['Rest on the ninth day.', 0], ['On the ninth day do no work at all, not even fetching water.', 1], ['Rest when you are weary.', -1]] },
  dead: { norm: 'dead', rite: 'burial rites', words: ['dead', 'bury', 'grave', 'die', 'death', 'ancestors'],
    readings: [['Lay the dead in the earth and remember them.', 0], ['Gather at every grave and mourn together.', 1]] },
  land: { norm: 'land', words: ['tree', 'forest', 'earth', 'land', 'plant', 'soil', 'tend'],
    readings: [['Care for the trees and the fields.', 0], ['Cut no living tree without planting another.', 1]] },
  learn: { norm: 'learn', words: ['learn', 'teach', 'understand', 'wisdom', 'knowledge', 'think', 'curious'],
    readings: [['Seek to understand the world, and teach what you learn.', 0], ['Every child must be taught all we know.', 1], ['Some things are not for us to know.', -1]] },
  heed: { norm: 'heed', words: ['chief', 'elders', 'obey', 'leader', 'listen to the old'],
    readings: [['Heed the elders and the chief.', 0], ['The chief speaks for ORA.', 1]] },
  afterlife: { words: ['after death', 'where the dead go', 'see them again', 'soul', 'spirit', 'with me'],
    readings: [['The dead go to ORA.', 0], ['The dead watch over us from the stars.', -1], ['Only the good dead go to ORA.', 1]] },
  creation: { words: ['i made', 'created', 'made you', 'brought you', 'the ship', 'beginning', 'first five', 'earth'],
    readings: [['ORA carried the first five here from Earth.', 0], ['ORA chose this world for us alone.', 1], ['We came from the stars, and one day we go back.', -1]] },
};

// What the shadow's false prophets preach.
export const FALSE_TENETS = {
  pink_holy: { text: 'The glowfruit is a gift: eat it and grow strong.', words: [] },
  take: { text: 'The strong may take what they need.', words: [] },
  shadow: { text: 'The shadow is the other face of ORA: heed its whispers.', words: [] },
};

// Typed questions to the Lord (step 24): what a prayer is about, and what an answer can do.
export const QUESTIONS = {
  discovery: { label: 'a question about the world', icon: '💡' },
  dispute: { label: 'a dispute', icon: '⚖️' },
  grief: { label: 'grief', icon: '🕯️' },
  decision: { label: 'a decision for the village', icon: '🧭' },
  other: { label: 'a message', icon: '🙏' },
};

// Words in the Lord's answer to a dispute, and the verdict they point to.
export const VERDICT_WORDS = [
  ['exile', ['drive out', 'driven out', 'banish', 'send away', 'cast out']],
  ['shame', ['shame', 'disgrace']],
  ['labour', ['work for', 'labour', 'labor', 'make amends', 'punish']],
  ['restitution', ['give back', 'return', 'repay', 'restore']],
  ['warn', ['warn', 'once', 'last time', 'second chance']],
  ['none', ['forgive', 'mercy', 'let go', 'free', 'innocent', 'pardon']],
];

// What believers take as signs: good and bad things that happen, credited to or blamed on the Lord (step 28).
export const SIGNS = {
  flood: 'the flood', drought: 'the drought', wildfire: 'the fire', harsh_winter: 'the hard winter', storm: 'the storm', famine: 'the famine',
  harvest: 'the good harvest', healed: 'a healing', child: 'a child', rain: 'the rain', discovery: 'a new understanding',
};

// Names for religions, made with a word of the village's own language.
export const RELIGION_FORMS = ['The Way of {w}', 'The Children of {w}', 'The {w} Faith', 'Those Who Listen at {w}', 'The Path of {w}'];
export const SECT_FORMS = ['The True {w}', 'The {w} Kin', 'The Followers of {f}', 'The {w} of {f}'];

// The shadow's temptations (step 32): which it chooses depends on what the village knows. Someone who gives in
// is `tempted` for a few days: more likely to steal and cheat (greed), to drink and rage (drink), to defy the
// leaders (pride), to idle (sloth) or to eat the pink fruit (pink).
export const TEMPTATIONS = {
  greed: { needs: 'storage', whisper: ['Why share? Take what you can; nobody counts the stores.', 'They have more than they need. Take some, it is only fair.'] },
  drink: { needs: 'fermentation', whisper: ['Drink, and forget your troubles. Then drink more.', 'The jar is full. Who will know if you empty it?'] },
  pride: { needs: 'writing', whisper: ['You are wiser than the chief. Why heed anyone?', 'Your marks on the clay will outlast them all. You are above them.'] },
  envy: { needs: null, whisper: ['Look at what they have, and you have not.', 'Why should they be loved more than you?'] },
  sloth: { needs: null, whisper: ['Let the others work. You have done enough.', 'Rest. The village will not miss you.'] },
  pink: { needs: null, whisper: ['The glowfruit is sweet. One bite and you will be strong.', 'ORA keeps the glowfruit for itself. Take it, it is yours.'] },
  doubt: { needs: null, whisper: ['ORA never answers when you need it.', 'Your priests only say what suits them.'] },
};
