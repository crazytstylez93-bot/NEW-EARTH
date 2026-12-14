// Skill experience (ROADMAP Phase 1, step 8). Every activity has a skill from 0 (never done it) to 1 (master).
// Doing the activity raises it, quickly at first and slowly near mastery; children playing at it learn a little.
// Skilled people work faster (actions get more work time per minute, see runAct) and get better results where
// an action says so (hunting, farming, healing).
import { personFx } from './tech.js';
import { toolBonus } from './power.js';

export const SKILLS = {
  forage: 'foraging', woodcut: 'woodcutting', mason: 'stone work', farm: 'farming', fish: 'fishing', hunt: 'hunting',
  build: 'building', cook: 'cooking', craft: 'crafting', preserve: 'keeping food', heal: 'healing', lore: 'faith and lore',
};

// Which skill an action trains. Returns '' for actions that train none.
export function skillFor(a) {
  if (!a) return '';
  switch (a.a) {
    case 'gather': return a.what === 'wood' ? 'woodcut' : a.what === 'stone' || a.what === 'clay' ? 'mason' : a.what === 'herbs' ? 'heal' : 'forage';
    case 'fish': return 'fish';
    case 'hunt': return 'hunt';
    case 'build': return 'build';
    case 'farm': return 'farm';
    case 'cook': return 'cook';
    case 'craft': return 'craft';
    case 'preserve': return 'preserve';
    case 'heal': return 'heal';
    case 'pray': case 'preach': case 'teach': case 'experiment': return 'lore';
    case 'play': return a.role || '';
  }
  return '';
}

export const skill = (p, s) => (p.skill && p.skill[s]) || 0;

// Raise a skill; `amt` is the gain for a beginner. Curious people learn a little faster.
export function practice(p, s, amt = .03) {
  if (!s || !SKILLS[s]) return;
  if (!p.skill) p.skill = {};
  const cur = p.skill[s] || 0, rate = .8 + .4 * ((p.traits && p.traits.curious) || .5);
  p.skill[s] = Math.min(1, cur + amt * rate * (1 - cur));
}

// Work-time multiplier: a master works 60% faster than a beginner.
export const workSpeed = (p, s) => (1 + .6 * skill(p, s)) * (1 + personFx(p, 'speed', s)) * (1 + toolBonus());   // skill, known tools, ORA's fabricated tools

// The skills someone is best at, for the UI and the AI prompt.
export function topSkills(p, n = 3) {
  return Object.entries(p.skill || {}).filter(([k, v]) => SKILLS[k] && v >= .05).sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([k, v]) => ({ key: k, name: SKILLS[k], level: v, word: v >= .7 ? 'master' : v >= .4 ? 'skilled' : 'learning' }));
}

// Ensure every skill key exists (new people and old saves).
export function fillSkills(p) { p.skill = p.skill || {}; for (const k in SKILLS) if (typeof p.skill[k] !== 'number') p.skill[k] = 0; return p; }
