// Knowledge a villager can hold. Actions, buildings, recipes and gathering list the knowledge they need
// in `requires`. Phase 2 grows this into the full research tree (Wild → Classical).
//
// era: 0 Wild, 1 Stone Age, 2 Neolithic, 3 Bronze Age, 4 Classical (the cap).
// shownBy: the verbs (or verb:param) in which someone visibly uses this knowledge; children and adults nearby
//          can learn it by watching (sim/learning.js).
// discover: a small chance, each time someone who knows the prerequisites finishes `by`, that they work it
//          out themselves. Phase 2 turns this into the research tree.

export const KNOWLEDGE = {
  foraging: { name: 'Foraging', era: 0, prereq: [], desc: 'Find fruit, berries and wild seeds.', shownBy: ['gather:fruit', 'gather:berries', 'gather:seeds'] },
  fire: { name: 'Fire-keeping', era: 0, prereq: [], desc: 'Build a fire pit and keep it burning.', shownBy: ['tend_fire'] },
  shelter: { name: 'Hut building', era: 0, prereq: [], desc: 'Build a hut of wood and stone to sleep in.', shownBy: ['build'] },
  fishing: { name: 'Fishing', era: 0, prereq: [], desc: 'Catch fish from the shore.', shownBy: ['fish'] },
  hunting: { name: 'Hunting', era: 0, prereq: [], desc: 'Stalk and kill deer and rabbits.', shownBy: ['hunt'] },
  spear: { name: 'Spear making', era: 1, prereq: ['hunting'], desc: 'Bind a sharp stone to a shaft.', shownBy: ['craft:spear'] },
  cooking: { name: 'Cooking', era: 1, prereq: ['fire'], desc: 'Cook meat and fish over a fire.', shownBy: ['cook'] },
  storage: { name: 'Shared storage', era: 1, prereq: ['shelter'], desc: 'Build a shed to keep food and materials for all.', shownBy: ['deposit', 'withdraw'] },
  farming: { name: 'Farming', era: 2, prereq: ['foraging'], desc: 'Plant seeds in a field and harvest crops.', shownBy: ['farm'] },
  // Phase 1: keeping food, healing, pots.
  herbalism: { name: 'Herbal medicine', era: 1, prereq: ['foraging'], desc: 'Know which herbs ease fever and close wounds.', shownBy: ['heal', 'gather:herbs'], discover: { by: 'gather:berries', chance: .0006 } },
  drying: { name: 'Drying food', era: 1, prereq: ['foraging'], desc: 'Dry fruit, berries, meat and fish in the sun so they keep.', shownBy: ['preserve:dry'], discover: { by: 'gather:fruit', chance: .0004 } },
  smoking: { name: 'Smoking food', era: 1, prereq: ['cooking'], desc: 'Smoke meat and fish over a fire so they keep for a season.', shownBy: ['preserve:smoke'], discover: { by: 'cook', chance: .0008 } },
  pottery: { name: 'Pottery', era: 2, prereq: ['fire'], desc: 'Shape clay into jars and fire them; food in jars keeps longer.', shownBy: ['craft:jar', 'gather:clay'], discover: { by: 'tend_fire', chance: .0004 } },
  salting: { name: 'Salting', era: 2, prereq: ['fishing', 'drying'], desc: 'Gather salt from the sea and pack fish and meat in it.', shownBy: ['preserve:salt', 'gather:salt'], discover: { by: 'fish', chance: .0004 } },
};

// Adam and Eva know the old v2 skills. Everything else is learned by watching others or discovered.
export const START_KNOWLEDGE = ['foraging', 'fire', 'shelter', 'fishing', 'hunting', 'spear', 'cooking', 'storage', 'farming'];

export function knows(p, id) { return !id || (p.know && p.know.includes(id)); }
export function knowsAll(p, ids) { return !ids || ids.every(id => knows(p, id)); }
export function learn(p, id) { if (KNOWLEDGE[id] && !p.know.includes(id)) { p.know.push(id); return true; } return false; }
// A stable key for "this person knows exactly these things", used to batch minds with identical rules.
export function knowSig(p) { return p.know.slice().sort().join(','); }
