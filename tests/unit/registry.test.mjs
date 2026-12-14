// The registry must be self-consistent: every reference points at something that exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWLEDGE } from '../../src/data/knowledge.js';
import { ITEMS, BUILDINGS, RECIPES, GATHER_KNOW, FOOD, PRESERVE } from '../../src/data/registry.js';
import { ACTIONS, GATHER } from '../../src/sim/actions.js';

const allKnow = ids => ids.every(id => KNOWLEDGE[id]);

test('knowledge prerequisites exist and have no cycles', () => {
  for (const [id, k] of Object.entries(KNOWLEDGE)) {
    assert.ok(allKnow(k.prereq), `${id} has an unknown prerequisite`);
    const seen = new Set(); const walk = x => { assert.ok(!seen.has(x), `cycle at ${x}`); seen.add(x); KNOWLEDGE[x].prereq.forEach(walk); seen.delete(x); };
    walk(id);
  }
});

test('buildings, recipes and gathering need real knowledge and real items', () => {
  for (const [k, b] of Object.entries(BUILDINGS)) {
    assert.ok(allKnow(b.requires), `building ${k}`);
    for (const m in b.cost) assert.ok(ITEMS[m], `building ${k} costs unknown item ${m}`);
    assert.equal(typeof b.init, 'function');
  }
  for (const [k, r] of Object.entries(RECIPES)) {
    assert.ok(allKnow(r.requires), `recipe ${k}`);
    for (const m in { ...r.in, ...r.out }) assert.ok(ITEMS[m], `recipe ${k} uses unknown item ${m}`);
  }
  for (const [k, req] of Object.entries(GATHER_KNOW)) { assert.ok(allKnow(req), `gather ${k}`); assert.ok(k in GATHER, `no gather source for ${k}`); }
  assert.deepEqual(FOOD, ['cooked', 'meat', 'fish', 'berries', 'fruit', 'roots', 'crop', 'smoked', 'dried', 'salted']);
  // Every food spoils at some rate, and preserved food keeps far longer than raw.
  for (const k of FOOD) assert.ok(ITEMS[k].spoil > 0, `${k} has no spoil rate`);
  for (const [how, m] of Object.entries(PRESERVE)) {
    assert.ok(allKnow(m.requires), `preserve ${how}`);
    for (const k of m.from) assert.ok(ITEMS[m.to].spoil * 10 < ITEMS[k].spoil, `${how}: ${m.to} should keep much longer than ${k}`);
  }
});

test('every action has a handler, real knowledge, and a doc that matches its params', () => {
  for (const [verb, a] of Object.entries(ACTIONS)) {
    assert.equal(typeof a.run, 'function', `${verb} has no handler`);
    assert.ok(allKnow(a.requires), `${verb} requires unknown knowledge`);
    if (a.doc) {
      assert.ok(a.doc.includes(`"a":"${verb}"`), `${verb} doc names another verb`);
      for (const [, name] of a.doc.matchAll(/<(\w+)>/g)) assert.ok(a.params[name], `${verb} doc mentions <${name}> but has no such param`);
    }
  }
});
