// What exists in the world: items, buildings and recipes, all as data.
// Actions (verbs) are declared together with their handlers in sim/actions.js via defineAction().
// To add a building or recipe, add an entry here: the AI prompt, plan validation and UI pick it up.
import { CAP } from '../core/util.js';

// Food items are listed in the order people eat them (best first).
export const ITEMS = {
  cooked: { label: 'cooked food', food: 55 },
  meat: { label: 'raw meat', food: 35, raw: true },
  fish: { label: 'raw fish', food: 30, raw: true },
  crop: { label: 'crops', food: 30 },
  fruit: { label: 'fruit', food: 25 },
  berries: { label: 'berries', food: 12 },
  water: { label: 'water' },
  wood: { label: 'wood', cap: 14 },
  stone: { label: 'stone' },
  seeds: { label: 'seeds' },
  spear: { label: 'spear', tool: true, giveable: false },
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
    label: 'Hut', article: 'a hut', cost: { wood: 10, stone: 2 }, time: 360, requires: ['shelter'], capacity: 8,
    doc: 'home for one household, at most 8 people', init: () => ({ owners: [] }),
  },
  field: {
    label: 'Field', article: 'a field', cost: { wood: 4, seeds: 2 }, time: 120, requires: ['farming'],
    doc: 'plant seeds, ripens in ~9 warm days', init: () => ({ state: 'empty', plantT: 0, grow: 0 }),
  },
  storage: {
    label: 'Storage', article: 'a storage shed', cost: { wood: 8, stone: 2 }, time: 300, requires: ['storage'],
    doc: 'shared food/material store', init: () => ({ inv: {} }),
  },
};

// Things one person makes by hand. `unique`: a person carries at most one.
export const RECIPES = {
  spear: { label: 'spear', in: { wood: 2, stone: 1 }, out: { spear: 1 }, time: 40, requires: ['spear'], unique: true },
};

// Which raw materials can be gathered, and what they need (the gathering logic is in sim/actions.js).
export const GATHER_KNOW = {
  fruit: ['foraging'], berries: ['foraging'], seeds: ['foraging'], wood: [], stone: [], pink_fruit: [],
};

export const costText = c => Object.entries(c).map(([k, v]) => `${v} ${k}`).join(' + ');
