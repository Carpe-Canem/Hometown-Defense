import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreOf, recordScore } from '../src/play/score.js';
import { clock } from '../src/play/clock.js';
import { makeCache } from '../src/data/cache.js';
import { CONFIG } from '../src/config.js';
import { mem } from './helpers/storage.js';

const S = (o) => scoreOf({ result: 'won', baseHealth: 100, money: 250, steps: 36000, wavesCleared: 10, ...o }, CONFIG);

test('a win scores health, money and time; a loss scores waves and never beats a win', () => {
  assert.equal(S({}), 9050); // 5000 + 5000 + 250 - 1200
  assert.equal(S({ steps: 60 * 3600 }), 7250); // time penalty capped at 3000
  assert.equal(S({ baseHealth: 1, money: 0, steps: 60 * 3600 }), 2050);
  assert.equal(S({ result: 'lost', wavesCleared: 3 }), 600);
  assert.ok(S({ result: 'lost', wavesCleared: 9 }) < S({ baseHealth: 1, money: 0, steps: 60 * 3600 }));
});

const scores = () => makeCache(mem(), CONFIG.STORAGE_KEYS.scores, CONFIG.CACHE_MAX_SCORES);

test('the higher score is kept for each place', () => {
  const cache = scores();
  assert.deepEqual(recordScore(cache, 'a', 500), { best: 500, isBest: true });
  assert.deepEqual(recordScore(cache, 'a', 400), { best: 500, isBest: false });
  assert.deepEqual(recordScore(cache, 'a', 900), { best: 900, isBest: true });
  assert.deepEqual(recordScore(cache, 'b', 0), { best: 0, isBest: true });
});

test('a stored score of nothing is still a score', () => {
  const cache = scores();
  recordScore(cache, 'a', 0);
  assert.deepEqual(recordScore(cache, 'a', 0), { best: 0, isBest: false });
});

// Review Focus 5
test('storage that is full or forbidden still gives this game its score', () => {
  const broken = makeCache({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } }, 'k', 5);
  assert.deepEqual(recordScore(broken, 'a', 700), { best: 700, isBest: true });
});

test('game seconds as minutes and seconds', () => {
  assert.deepEqual([clock(0), clock(59.9), clock(60), clock(754)], ['0:00', '0:59', '1:00', '12:34']);
});
