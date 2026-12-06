const pesoFormatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const monthFormatter = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export interface TrendAmounts {
  primaryCents: number;
  outflowCents?: number;
}

export function formatTrendCurrency(cents: number) {
  return pesoFormatter.format(cents / 100);
}

export function formatTrendPeriod({ month, period }: { month: string; period?: string }) {
  if (!period || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return month;
  return monthFormatter.format(new Date(`${period}-01T00:00:00Z`));
}

export function getTrendPeriodIndex(x: number, plotWidth: number, count: number) {
  if (plotWidth <= 0 || count <= 0) return -1;
  return Math.min(count - 1, Math.max(0, Math.floor(x / (plotWidth / count))));
}

export function getTrendSelectionIndex(periods: readonly string[], selectedPeriod?: string) {
  const selectedIndex = selectedPeriod === undefined ? -1 : periods.indexOf(selectedPeriod);
  return selectedIndex >= 0 ? selectedIndex : periods.length - 1;
}

export function getTrendLineScale(points: readonly TrendAmounts[], sections: number) {
  let highestCents = 0;
  let lowestCents = 0;
  for (const { primaryCents, outflowCents = 0 } of points) {
    highestCents = Math.max(highestCents, primaryCents, outflowCents);
    lowestCents = Math.min(lowestCents, primaryCents, outflowCents);
  }

  // Leave enough space for the selected marker above and below the extreme points.
  const paddedHigh = highestCents * 1.12;
  const paddedLow = Math.abs(lowestCents) * 1.12;
  const paddedRange = Math.max(paddedHigh, paddedLow);
  const rawStepCents = paddedRange === 0 ? 100 : Math.max(1, paddedRange / sections);
  const magnitude = 10 ** Math.floor(Math.log10(rawStepCents));
  const stepCents = Math.ceil(rawStepCents / magnitude) * magnitude;

  return {
    stepValue: stepCents / 100,
    noOfSections: lowestCents < 0 ? Math.max(1, Math.ceil(paddedHigh / stepCents)) : sections,
    noOfSectionsBelowXAxis: Math.ceil(paddedLow / stepCents),
    mostNegativeValue: lowestCents / 100,
  };
}

export function getCashflowMetricWidth(points: readonly TrendAmounts[], fontScale: number) {
  let longestAmount = 0;
  for (const { primaryCents, outflowCents = 0 } of points) {
    longestAmount = Math.max(
      longestAmount,
      formatTrendCurrency(primaryCents).length,
      formatTrendCurrency(outflowCents).length,
      formatTrendCurrency(primaryCents - outflowCents).length,
    );
  }

  // Size the columns for the entire range so they stay put while scrubbing.
  return Math.ceil(Math.max(72, longestAmount * 7.5) * fontScale);
}
