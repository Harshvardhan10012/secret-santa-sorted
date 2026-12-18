import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawPairs } from '../src/draw.mjs';

const ids = (n) => Array.from({ length: n }, (_, i) => `p${i}`);

function assertValid(people, pairs, exclusions = []) {
  assert.ok(pairs, 'expected a draw');
  assert.deepEqual(Object.keys(pairs).sort(), [...people].sort(), 'everyone gives');
  assert.deepEqual(Object.values(pairs).sort(), [...people].sort(), 'everyone receives exactly once');
  for (const [g, r] of Object.entries(pairs)) {
    assert.notEqual(g, r, 'nobody draws themselves');
    for (const [a, b] of exclusions) assert.ok(!(g === a && r === b) && !(g === b && r === a), `${g} must not draw ${r}`);
  }
}

test('everyone gives and receives once, never to themselves', () => {
  for (let n = 2; n <= 40; n++) {
    for (let k = 0; k < 20; k++) assertValid(ids(n), drawPairs(ids(n)));
  }
});

test('respects exclusions in both directions', () => {
  const people = ids(6);
  const ex = [['p0', 'p1'], ['p2', 'p3'], ['p4', 'p5']];
  for (let k = 0; k < 200; k++) assertValid(people, drawPairs(people, ex), ex);
});

test('returns null when no fair draw exists', () => {
  assert.equal(drawPairs(['a', 'b', 'c'], [['a', 'b'], ['a', 'c']]), null);
  assert.equal(drawPairs(['a']), null);
});

test('heavy but solvable constraints still work', () => {
  const people = ids(10);
  // p0 can only give to / receive from p9
  const ex = people.slice(1, 9).map((p) => ['p0', p]);
  for (let k = 0; k < 50; k++) assertValid(people, drawPairs(people, ex), ex);
});

test('draw is random, not always the same', () => {
  const seen = new Set();
  for (let k = 0; k < 50; k++) seen.add(JSON.stringify(drawPairs(ids(6))));
  assert.ok(seen.size > 5);
});
