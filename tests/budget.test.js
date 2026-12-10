import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetRange, isValidBudget, withinLimits } from '../netlify/functions/lib/budget.js';

test('odd count uses the middle values', () => {
  const range = budgetRange([[10, 30], [20, 40], [50, 100]], 5);
  assert.deepEqual(range, { min: 20, max: 40, answered: 3, total: 5 });
});

test('even count averages the two middle values, shown in whole euros', () => {
  const range = budgetRange([[10, 20], [15, 25], [20, 40], [30, 50]], 4);
  assert.equal(range.min, 18); // (15 + 20) / 2 = 17.5, rounded
  assert.equal(range.max, 33); // (25 + 40) / 2 = 32.5, rounded
  assert.ok(Number.isInteger(range.min) && Number.isInteger(range.max));
});

test('one extreme answer does not move the range much', () => {
  const range = budgetRange([[20, 30], [20, 30], [500, 1000]], 3);
  assert.deepEqual([range.min, range.max], [20, 30]);
});

test('fewer than three answers give only the count, never the amounts', () => {
  assert.deepEqual(budgetRange([[10, 20]], 6), { answered: 1, total: 6 });
  assert.deepEqual(budgetRange([[10, 20], [30, 40]], 6), { answered: 2, total: 6 });
});

test('no answers yet gives no range', () => {
  assert.equal(budgetRange([], 6), null);
});

test('the range is never inverted', () => {
  const range = budgetRange([[0, 5], [40, 45], [41, 100]], 3);
  assert.ok(range.min <= range.max);
});

test('budgets must be whole, non-negative and ordered', () => {
  assert.ok(isValidBudget(10, 20));
  assert.ok(isValidBudget(0, 0));
  assert.ok(!isValidBudget(10.5, 20));
  assert.ok(!isValidBudget(-5, 20));
  assert.ok(!isValidBudget(30, 20));
  assert.ok(!isValidBudget('10', 20));
  assert.ok(!isValidBudget(NaN, 20));
});

test('price limits: either side is optional, and both ends of a budget must fit', () => {
  assert.ok(withinLimits(10, 1000, null));
  assert.ok(withinLimits(5, 100, { min: 5, max: 100 }));
  assert.ok(!withinLimits(10, 1000, { min: 5, max: 100 }));
  assert.ok(!withinLimits(1, 20, { min: 5, max: 100 }));
  assert.ok(withinLimits(1, 20, { min: null, max: 100 }));
  assert.ok(withinLimits(10, 1000, { min: 5, max: null }));
});
