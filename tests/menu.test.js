import test from 'node:test';
import assert from 'node:assert/strict';
import { menuFor } from '../src/play/menu.js';
import { CONFIG } from '../src/config.js';

test('an empty position offers the three defenses', () => {
  const m = menuFor(null, 180, CONFIG);
  assert.equal(m.kind, 'build');
  assert.deepEqual(m.options.map((o) => [o.type, o.name, o.cost, o.can]),
    [['rifle', 'Rifleman', 100, true], ['mg', 'Machine gun', 250, false], ['molotov', 'Molotov', 175, true]]);
  assert.deepEqual(m.options.map((o) => o.note),
    ['Long range. Slow, hits hard.', 'Medium range. Rapid fire.', 'Short range. Sets the street on fire.']);
});

// Review Focus 1
test('a defense offers an upgrade it may not yet afford, and a sale', () => {
  const m = menuFor({ type: 'rifle', level: 1, spent: 100 }, 99, CONFIG);
  assert.deepEqual({ ...m }, { kind: 'defense', type: 'rifle', name: 'Rifleman', level: 1, maxLevel: 3, range: 90, upgrade: { cost: 100, can: false }, sell: 60 });
  assert.equal(menuFor({ type: 'rifle', level: 3, spent: 400 }, 9999, CONFIG).upgrade, null);
});
