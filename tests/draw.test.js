import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, isValidDraw } from '../netlify/functions/lib/draw.js';

// Seeded generator so the tests are deterministic (mulberry32).
function seededRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (n) => Math.floor(next() * n);
}

test('nobody gives to themselves and couples are respected', () => {
  const couples = [[0, 1], [2, 3], [4, 5]];
  for (let seed = 1; seed <= 300; seed++) {
    const result = draw(8, couples, { random: seededRandom(seed) });
    assert.ok(result.ok);
    assert.ok(isValidDraw(8, couples, result.receivers));
    result.receivers.forEach((receiver, giver) => assert.notEqual(receiver, giver));
    for (const [a, b] of couples) {
      assert.notEqual(result.receivers[a], b);
      assert.notEqual(result.receivers[b], a);
    }
  }
});

test('everyone gives once and receives once', () => {
  const result = draw(12, [[0, 1]], { random: seededRandom(7) });
  assert.deepEqual([...result.receivers].sort((a, b) => a - b), [...Array(12).keys()]);
});

test('every valid draw is about equally likely', () => {
  // 4 people, no couples: 9 possible draws, 9000 runs → about 1000 each.
  const counts = new Map();
  const random = seededRandom(42);
  for (let i = 0; i < 9000; i++) {
    const key = draw(4, [], { random }).receivers.join('');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  assert.equal(counts.size, 9);
  for (const count of counts.values()) assert.ok(count > 850 && count < 1150, `count ${count}`);
});

test('the fallback for very tight couples still gives a valid draw', () => {
  const couples = [[0, 1], [0, 2], [3, 4]];
  for (let seed = 1; seed <= 50; seed++) {
    const result = draw(6, couples, { random: seededRandom(seed), maxTries: 0 });
    assert.ok(isValidDraw(6, couples, result.receivers));
  }
});

test('a person excluded from everyone is named', () => {
  const result = draw(3, [[0, 1], [0, 2]]);
  assert.equal(result.ok, false);
  assert.ok(result.stuck.includes(0));
});

test('impossible draws name people with fewer options than people', () => {
  // 0, 1 and 2 exclude each other: all three can only give to 3.
  const couples = [[0, 1], [0, 2], [1, 2]];
  const result = draw(4, couples);
  assert.equal(result.ok, false);
  assert.ok(result.stuck.length > result.options.length);
  // Everything the stuck people could give to is in the reported options.
  for (const giver of result.stuck) {
    for (let receiver = 0; receiver < 4; receiver++) {
      const excluded = receiver === giver
        || couples.some(([a, b]) => (a === giver && b === receiver) || (b === giver && a === receiver));
      if (!excluded) assert.ok(result.options.includes(receiver));
    }
  }
});

test('two people who are a couple cannot draw', () => {
  assert.equal(draw(2, [[0, 1]]).ok, false);
});

test('the check rejects invalid results', () => {
  assert.ok(isValidDraw(3, [], [1, 2, 0]));
  assert.ok(!isValidDraw(3, [], [0, 2, 1]), 'self-gift');
  assert.ok(!isValidDraw(3, [], [1, 1, 0]), 'someone receives twice');
  assert.ok(!isValidDraw(3, [], [1, 2]), 'someone missing');
  assert.ok(!isValidDraw(4, [[0, 1]], [1, 0, 3, 2]), 'couple paired');
  assert.ok(!isValidDraw(4, [[0, 1]], [2, 0, 3, 1]), 'couple paired the other way');
});
