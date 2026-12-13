// Knowledge a villager can hold. Actions, buildings, recipes and gathering list the knowledge they need
// in `requires`. Phase 2 grows this into the full research tree (Wild → Classical).
//
// era: 0 Wild, 1 Stone Age, 2 Neolithic, 3 Bronze Age, 4 Classical (the cap).

export const KNOWLEDGE = {
  foraging: { name: 'Foraging', era: 0, prereq: [], desc: 'Find fruit, berries and wild seeds.' },
  fire: { name: 'Fire-keeping', era: 0, prereq: [], desc: 'Build a fire pit and keep it burning.' },
  shelter: { name: 'Hut building', era: 0, prereq: [], desc: 'Build a hut of wood and stone to sleep in.' },
  fishing: { name: 'Fishing', era: 0, prereq: [], desc: 'Catch fish from the shore.' },
  hunting: { name: 'Hunting', era: 0, prereq: [], desc: 'Stalk and kill deer and rabbits.' },
  spear: { name: 'Spear making', era: 1, prereq: ['hunting'], desc: 'Bind a sharp stone to a shaft.' },
  cooking: { name: 'Cooking', era: 1, prereq: ['fire'], desc: 'Cook meat and fish over a fire.' },
  storage: { name: 'Shared storage', era: 1, prereq: ['shelter'], desc: 'Build a shed to keep food and materials for all.' },
  farming: { name: 'Farming', era: 2, prereq: ['foraging'], desc: 'Plant seeds in a field and harvest crops.' },
};

// Phase 0 keeps v2 gameplay: Adam and Eva start knowing everything above.
// From Phase 2 on they start with era-0 knowledge only and discover the rest.
export const START_KNOWLEDGE = Object.keys(KNOWLEDGE);

export function knows(p, id) { return !id || (p.know && p.know.includes(id)); }
export function knowsAll(p, ids) { return !ids || ids.every(id => knows(p, id)); }
export function learn(p, id) { if (KNOWLEDGE[id] && !p.know.includes(id)) { p.know.push(id); return true; } return false; }
// A stable key for "this person knows exactly these things", used to batch minds with identical rules.
export function knowSig(p) { return p.know.slice().sort().join(','); }
