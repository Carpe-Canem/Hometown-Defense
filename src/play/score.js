// The score of a finished game, and the best score for each place. Pure.

// Time is simulation steps, so the speed button cannot change a score.
export function scoreOf({ result, baseHealth, money, steps, wavesCleared }, config) {
  const { SCORE, STEP } = config;
  if (result !== 'won') return SCORE.perWaveLost * wavesCleared;
  const time = Math.min(SCORE.timeCap, Math.round(SCORE.perSecond * steps * STEP));
  return SCORE.win + SCORE.perHealth * baseHealth + SCORE.perDollar * money - time;
}

// `cache` is a makeCache store; one that cannot write just keeps nothing.
export function recordScore(cache, placeId, score) {
  const stored = cache.get(placeId);
  const isBest = !Number.isFinite(stored) || score > stored;
  if (isBest) cache.put(placeId, score);
  return { best: isBest ? score : stored, isBest };
}
