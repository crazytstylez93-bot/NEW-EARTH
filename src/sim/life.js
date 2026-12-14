// Life events, for the systems that react to them (clans, society, culture). Kept free of imports so any
// module can emit without import cycles. Listeners: on('birth', (kid) => …).
//   birth (kid) · death (person, cause) · left (person, why) · discovery (person, k, firstTime)
//   disaster (kind, event) · myth (person, k, said) · partners (p, q) · built (object, person)
const L = {};
export function on(kind, f) { (L[kind] || (L[kind] = [])).push(f); }
export function emit(kind, ...args) { for (const f of L[kind] || []) f(...args); }
