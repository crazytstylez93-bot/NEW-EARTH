// The living things of Eden (ROADMAP Phase 16): what the colony can meet, eat, hunt or be hurt by. Each one gets
// an entry in the colony's encyclopedia (sim/wildlife.js, G.codex) the first time somebody sees it, and the
// entry grows as people hunt it, taste it, are bitten by it or watch ORA scan it.
//   kind      grazer, predator, swarm, tree, plant
//   animal    the kind in G.animals; obj: the object type (and sp: the plant in a 'plant' object)
//   test      for plants nobody has eaten: what tasting it does (food, poison, medicine)
//   safe      known at the landing (ORA's survey in the first days)
export const SPECIES = {
  frillback: { name: 'Frillback', kind: 'grazer', icon: '🦌', animal: 'deer', desc: 'A six-legged grazer with a magenta frill. Shy; the herds follow the seasons, north in summer and south in winter.', food: 'about 4 meat' },
  puffhop: { name: 'Puffhop', kind: 'grazer', icon: '🐇', animal: 'rabbit', desc: 'A round pink puff that hops on its two feelers. Quick, small, everywhere.', food: 'about 2 meat' },
  shellback: { name: 'Shellback', kind: 'grazer', icon: '🐢', animal: 'shellback', desc: 'A slow grazer under a domed violet shell, as big as three people. Hard to bring down, and its tail can break a leg.', food: 'about 10 meat' },
  stalker: { name: 'Night stalker', kind: 'predator', icon: '🐺', animal: 'stalker', danger: true, desc: 'A lean, long-legged hunter with glowing eyes. It hunts grazers, and at night it takes anyone alone in the dark. Fire and light keep it away.' },
  glowmite: { name: 'Glowmite swarm', kind: 'swarm', icon: '✨', danger: true, desc: 'Clouds of tiny glowing mites that rise from the water on warm evenings. They eat stored fruit and bite. Smoke drives them off.' },
  spire: { name: 'Spire trees', kind: 'tree', icon: '🌲', obj: 'tree', desc: 'Spires with crimson blades, weepers with teal crowns and fan trees with a glowing heart: the wood of Eden.' },
  lantern: { name: 'Lantern tree', kind: 'plant', icon: '🏮', obj: 'fruit', safe: true, desc: 'Teal fronds with amber pods that glow at night. The pods are sweet and safe.' },
  coral: { name: 'Coral bush', kind: 'plant', icon: '🪸', obj: 'bush', safe: true, desc: 'Magenta branches with cyan berries. The berries are safe to eat.' },
  glowfruit: { name: 'Glowfruit', kind: 'plant', icon: '🍑', obj: 'pinktree', desc: 'A pale tree whose crown glows from inside. Its fruit is sweet, and makes you giddy, then sick.' },
  sweetroot: { name: 'Sweetroot', kind: 'plant', icon: '🥕', obj: 'plant', sp: 'sweetroot', test: 'food', desc: 'Orange-veined leaves over a fat root.', learnt: 'The root is sweet and filling, and keeps for weeks.' },
  ashpod: { name: 'Ashpod', kind: 'plant', icon: '🫛', obj: 'plant', sp: 'ashpod', test: 'poison', desc: 'Grey-green pods on a low stem; they look like the lantern pods.', learnt: 'Poison: whoever eats it is sick for days.' },
  bloodcap: { name: 'Bloodcap', kind: 'plant', icon: '🍄', obj: 'plant', sp: 'bloodcap', test: 'medicine', desc: 'A red fungus in the shade of trees.', learnt: 'Bitter, but it eases pain and helps wounds and fevers heal: a medicine.' },
  snarevine: { name: 'Snarevine', kind: 'plant', icon: '🌿', obj: 'plant', sp: 'snarevine', danger: true, desc: 'Creeping vines with hooked barbs.', learnt: 'It catches the legs of those who walk through it and cuts them. Watch your step.' },
};
export const PLANTS = Object.keys(SPECIES).filter(k => SPECIES[k].obj === 'plant');
export const ANIMAL_SPECIES = Object.fromEntries(Object.entries(SPECIES).filter(([, s]) => s.animal).map(([k, s]) => [s.animal, k]));
// How many of each plant the land holds at the start (times K², the land's size against the old island).
export const PLANT_COUNT = { sweetroot: 16, ashpod: 10, bloodcap: 8, snarevine: 6 };
