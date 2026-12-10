// Budget range shown to participants: median of the minimums to median of
// the maximums, in whole euros. Medians resist one extreme answer.

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Below this many answers the range is withheld: with one answer it is just
// your own, and with two you could work out the other person's budget.
export const MIN_ANSWERS = 3;

// budgets: array of [min, max] pairs, one per person who has answered.
// Returns null when nobody has answered yet, and only the count while there
// are too few answers to show the range.
export function budgetRange(budgets, total) {
  if (budgets.length === 0) return null;
  if (budgets.length < MIN_ANSWERS) return { answered: budgets.length, total };
  return {
    min: Math.round(median(budgets.map(([min]) => min))),
    max: Math.round(median(budgets.map(([, max]) => max))),
    answered: budgets.length,
    total,
  };
}

// Whole euros only: digits, no decimals, no signs, no exponent.
export function isValidAmount(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000;
}

export function isValidBudget(min, max) {
  return isValidAmount(min) && isValidAmount(max) && min <= max;
}

// The organizer's optional limits ({ min, max }, either may be null).
// The page checks the same before sending (participant.js).
export function withinLimits(min, max, limits) {
  if (!limits) return true;
  return (limits.min === null || min >= limits.min) && (limits.max === null || max <= limits.max);
}
