const pesoFormatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const monthFormatter = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });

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
