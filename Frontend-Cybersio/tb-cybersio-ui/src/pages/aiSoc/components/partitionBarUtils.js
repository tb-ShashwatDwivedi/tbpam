/** @param {number[]} counts */
export function getBarDenominator(counts, barScale = 'total') {
  const values = counts.map((n) => Number(n) || 0);
  const total = values.reduce((sum, n) => sum + n, 0);
  const max = Math.max(...values, 1);
  if (barScale === 'percent') return 100;
  return barScale === 'max' ? max : Math.max(total, 1);
}

/** @param {number} count @param {number[]} counts */
export function getBarWidthPercent(count, counts, barScale = 'total') {
  const denominator = getBarDenominator(counts, barScale);
  return `${((Number(count) || 0) / denominator) * 100}%`;
}
