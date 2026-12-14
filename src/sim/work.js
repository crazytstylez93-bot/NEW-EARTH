// Shared by actions.js and the systems that react to finished work (learning.js, health.js).
// Kept free of imports so it can be loaded from anywhere without import cycles.

// Listeners called as f(person, action) when an action finishes without failing.
export const afterWork = [];

// "gather:fruit", "preserve:smoke", "craft:jar", "cook": what a person is visibly doing.
export const actTag = a => !a ? '' : a.a + (a.what ? ':' + a.what : a.how ? ':' + a.how : '');
