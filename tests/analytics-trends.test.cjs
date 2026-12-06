const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const filename = path.resolve(__dirname, '../src/utils/analytics-trends.ts');
const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const compiled = { exports: {} };
new Function('exports', outputText)(compiled.exports);
const {
  formatTrendCurrency,
  formatTrendPeriod,
  getCashflowMetricWidth,
  getTrendLineScale,
  getTrendPeriodIndex,
  getTrendSelectionIndex,
} = compiled.exports;

test('selects the whole month column and clamps a scrub to the first or last month', () => {
  assert.deepEqual(
    [-5, 0, 39, 40, 120, 239, 240, 260].map((x) => getTrendPeriodIndex(x, 240, 6)),
    [0, 0, 0, 1, 3, 5, 5, 5],
  );
  assert.equal(getTrendPeriodIndex(120, 120, 1), 0);
  assert.equal(getTrendPeriodIndex(0, 0, 6), -1);
  assert.equal(getTrendPeriodIndex(0, 240, 0), -1);
});

test('defaults to the latest period and keeps a selected month when points shift', () => {
  const periods = ['2025-12', '2026-01', '2026-02'];
  assert.equal(getTrendSelectionIndex(periods, undefined), 2);
  assert.equal(getTrendSelectionIndex(periods, '2026-01'), 1);
  assert.equal(getTrendSelectionIndex(periods.slice(1), '2026-01'), 0);
  assert.equal(getTrendSelectionIndex(periods, '2025-11'), 2);
  assert.equal(getTrendSelectionIndex([], undefined), -1);
});

test('formats full month and year, legacy month labels, and exact peso amounts', () => {
  assert.equal(formatTrendPeriod({ month: 'Dec', period: '2025-12' }), 'December 2025');
  assert.equal(formatTrendPeriod({ month: 'Jan' }), 'Jan');
  assert.equal(formatTrendPeriod({ month: 'Jan', period: '2026-13' }), 'Jan');
  assert.equal(formatTrendCurrency(123456), '₱1,234.56');
  assert.equal(formatTrendCurrency(0), '₱0.00');
  assert.equal(formatTrendCurrency(-105), '-₱1.05');
});

test('keeps the highest outflow inside the shared axis even when there is no inflow', () => {
  for (const inflow of [0, 3300000]) {
    const { stepValue, noOfSections } = getTrendLineScale([
      { primaryCents: inflow, outflowCents: 2200000 },
      { primaryCents: inflow, outflowCents: 4300000 },
      { primaryCents: 0, outflowCents: 0 },
    ], 3);
    const axisTop = stepValue * noOfSections;
    assert.ok(axisTop >= 43000 * 1.1);
    assert.ok(axisTop < 2 * 43000);
  }
});

test('leaves space below the lowest balance and gives zero and cent-sized series usable ticks', () => {
  const negative = getTrendLineScale([{ primaryCents: -254000 }, { primaryCents: 40000 }], 3);
  assert.ok(negative.stepValue * negative.noOfSectionsBelowXAxis >= 2540 * 1.1);
  assert.ok(negative.stepValue * negative.noOfSections > 400);
  assert.ok(negative.mostNegativeValue < 0);

  const empty = getTrendLineScale([{ primaryCents: 0 }], 3);
  assert.ok(empty.stepValue > 0);
  assert.equal(empty.noOfSectionsBelowXAxis, 0);

  const cents = getTrendLineScale([{ primaryCents: 1 }], 3);
  assert.equal(cents.stepValue, 0.01);
});

test('reserves cashflow column space for exact values across the date range and larger text', () => {
  const regular = [{ primaryCents: 20000, outflowCents: 50000 }];
  const withLargeMonth = [...regular, { primaryCents: 0, outflowCents: 123456789000 }];
  const normalWidth = getCashflowMetricWidth(regular, 1);
  assert.ok(3 * normalWidth + 16 <= 252);
  const largeWidth = getCashflowMetricWidth(withLargeMonth, 1);
  assert.ok(3 * largeWidth + 16 > 252);
  assert.ok(getCashflowMetricWidth(regular, 1.7) > normalWidth);
});
