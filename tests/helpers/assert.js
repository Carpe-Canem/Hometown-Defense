import assert from 'node:assert/strict';

// Asserts a number, or every numeric field named in `expected`, is within `tol`. NaN fails.
export function near(actual, expected, tol) {
  if (typeof expected === 'number') {
    assert.ok(Math.abs(actual - expected) <= tol, `${actual} is not within ${tol} of ${expected}`);
    return;
  }
  for (const [key, value] of Object.entries(expected)) {
    if (typeof value !== 'number') continue;
    assert.ok(Math.abs(actual[key] - value) <= tol, `${key}: ${actual[key]} is not within ${tol} of ${value}`);
  }
}
