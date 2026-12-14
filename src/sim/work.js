// Shared by actions.js and the systems that react to finished work (learning.js, health.js).
// Kept free of imports so it can be loaded from anywhere without import cycles.

// Listeners called as f(person, action) when an action finishes without failing.
export const afterWork = [];

// "gather:fruit", "preserve:smoke", "craft:jar", "cook": what a person is visibly doing.
export const actTag = a => !a ? '' : a.a + (a.what ? ':' + a.what : a.how ? ':' + a.how : '');

// The rule brain's extra choices, filled in by modules that load later (sim/actions-society.js), so the rule
// brain does not import them (that would make an import cycle with sim/actions.js).
export const rulePlans = { society: null, strike: null, faith: null, typedPrayer: null, sermon: null, taste: null, frontier: null };
