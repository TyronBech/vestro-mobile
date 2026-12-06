import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { BarChart, CurveType, LineChart } from 'react-native-gifted-charts';
import { Colors } from '../../constants/colors';
import {
  formatTrendCurrency,
  formatTrendPeriod,
  getCashflowMetricWidth,
  getTrendLineScale,
  getTrendPeriodIndex,
  getTrendSelectionIndex,
  type TrendAmounts,
} from '../utils/analytics-trends';

const charts = {
  netWorth: { title: 'Net Worth Growth', metric: 'Net worth', color: Colors.analyticsLine },
  cashflow: { title: 'Cashflow Trend', metric: 'Inflow', color: Colors.success },
  sweep: { title: 'Monthly Sweep', metric: 'Total swept', color: Colors.actionPrimaryDark },
} as const;

const axisLabelWidth = 51;
const compactAxisFormatter = new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 });
const decimalAxisFormatter = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 });
const chartAxes = {
  height: 152,
  noOfSections: 3,
  rulesType: 'solid' as const,
  rulesColor: Colors.borderLight,
  xAxisColor: Colors.border,
  yAxisThickness: 0,
  yAxisLabelWidth: axisLabelWidth,
  yAxisTextStyle: { color: Colors.textSecondary, fontSize: 11 },
  showFractionalValues: true,
  roundToDigits: 2,
  formatYLabel: (label: string) => {
    const amount = Number(label);
    const absolute = Math.abs(amount);
    const formatter = absolute >= 1000 ? compactAxisFormatter : decimalAxisFormatter;
    return `${amount < 0 ? '-' : ''}₱${formatter.format(absolute)}`;
  },
  disableScroll: true,
};

interface TrendPoint extends TrendAmounts {
  month: string;
  period?: string;
}

interface AnalyticsTrendCardProps {
  kind: keyof typeof charts;
  points: readonly TrendPoint[];
}

export function AnalyticsTrendCard({ kind, points }: AnalyticsTrendCardProps) {
  const { title, metric, color } = charts[kind];
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [selectedPeriod, setSelectedPeriod] = useState<string>();
  const periodKeys = useMemo(() => points.map((point) => point.period ?? point.month), [points]);
  const selectedIndex = getTrendSelectionIndex(periodKeys, selectedPeriod);
  const selectedPoint = points[selectedIndex];
  const plotWidth = Math.max(0, width - axisLabelWidth);
  const monthWidth = plotWidth / Math.max(points.length, 1);
  const barWidth = Math.min(26, monthWidth * 0.58);
  const isCashflow = kind === 'cashflow';
  const isSweep = kind === 'sweep';
  const lineScale = useMemo(() => getTrendLineScale(points, chartAxes.noOfSections), [points]);
  const cashflowMetricWidth = useMemo(
    () => isCashflow ? getCashflowMetricWidth(points, fontScale) : undefined,
    [isCashflow, points, fontScale],
  );
  const lineHeight = chartAxes.height * lineScale.noOfSections / (lineScale.noOfSections + lineScale.noOfSectionsBelowXAxis);

  const selectIndex = useCallback((index: number) => {
    if (index >= 0 && index < periodKeys.length) setSelectedPeriod(periodKeys[index]);
  }, [periodKeys]);

  const gesture = useMemo(() => {
    let lastIndex = -1;
    const selectAtX = (x: number) => {
      const index = getTrendPeriodIndex(x, plotWidth, periodKeys.length);
      if (index !== lastIndex) {
        lastIndex = index;
        selectIndex(index);
      }
    };

    const tap = Gesture.Tap().maxDistance(10).runOnJS(true).onEnd(({ x }, success) => {
      if (success) {
        lastIndex = -1;
        selectAtX(x);
      }
    });
    const scrub = Gesture.Pan().maxPointers(1)
      .activeOffsetX([-8, 8]).failOffsetY([-10, 10]).runOnJS(true)
      .onStart(({ x }) => {
        lastIndex = -1;
        selectAtX(x);
      })
      .onUpdate(({ x }) => selectAtX(x))
      .onEnd(({ x }, success) => {
        if (success) selectAtX(x);
      });

    return Gesture.Race(tap, scrub);
  }, [plotWidth, periodKeys.length, selectIndex]);

  if (!selectedPoint) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.empty}>{isSweep ? 'No sweep history available.' : 'No monthly data available.'}</Text>
      </View>
    );
  }

  const selectedDate = formatTrendPeriod(selectedPoint);
  const outflow = selectedPoint.outflowCents ?? 0;
  const details: { label: string; cents: number; color: string }[] = [{ label: metric, cents: selectedPoint.primaryCents, color }];
  if (isCashflow) {
    details.push(
      { label: 'Outflow', cents: outflow, color: Colors.actionPrimaryDark },
      { label: 'Net cashflow', cents: selectedPoint.primaryCents - outflow, color: Colors.textPrimary },
    );
  }
  const multipleMonths = points.length > 1;
  const noSweeps = isSweep && points.every((point) => point.primaryCents === 0);
  const primaryData = points.map((point, index) => ({
    value: point.primaryCents / 100,
    dataPointRadius: index === selectedIndex ? 5 : 2.5,
    frontColor: index === selectedIndex ? color : Colors.actionPrimaryLight,
  }));
  const outflowData = isCashflow ? points.map((point, index) => ({
    value: (point.outflowCents ?? 0) / 100,
    dataPointRadius: index === selectedIndex ? 5 : 2.5,
  })) : undefined;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityRole={multipleMonths ? 'adjustable' : 'text'}
        accessibilityLabel={`${title}, selected month`}
        accessibilityValue={{ text: [selectedDate, ...details.map(({ label, cents }) => `${label} ${formatTrendCurrency(cents)}`)].join(', ') }}
        accessibilityHint={multipleMonths ? 'Adjust to hear another month.' : undefined}
        accessibilityActions={multipleMonths ? [
          { name: 'increment', label: 'Next month' },
          { name: 'decrement', label: 'Previous month' },
        ] : undefined}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'increment') selectIndex(selectedIndex + 1);
          if (actionName === 'decrement') selectIndex(selectedIndex - 1);
        }}
        style={styles.details}
      >
        <Text style={styles.period}>{selectedDate}</Text>
        <View style={styles.metrics}>
          {details.map(({ label, cents, color: metricColor }, index) => (
            <View key={label} style={[styles.metric, isCashflow && { flexBasis: cashflowMetricWidth, flexGrow: 1 }]}>
              <View style={styles.metricLabel}>
                {isCashflow && index < 2 && (
                  <View style={styles.legendMark}>
                    <View style={[styles.legendSegment, { backgroundColor: metricColor }]} />
                    {index === 1 && <View style={[styles.legendSegment, { backgroundColor: metricColor }]} />}
                  </View>
                )}
                <Text style={[styles.secondary, styles.metricLabelText]}>{label}</Text>
              </View>
              <Text
                style={isCashflow ? styles.cashflowAmount : styles.amount}
                numberOfLines={isCashflow ? 1 : undefined}
                adjustsFontSizeToFit={isCashflow}
              >
                {formatTrendCurrency(cents)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {plotWidth > 0 && (
          <>
            <View pointerEvents="none">
              {isSweep ? (
                <BarChart
                  {...chartAxes}
                  data={primaryData}
                  width={plotWidth}
                  barWidth={barWidth}
                  spacing={monthWidth - barWidth}
                  initialSpacing={(monthWidth - barWidth) / 2}
                  endSpacing={(monthWidth - barWidth) / 2}
                  barBorderTopLeftRadius={4}
                  barBorderTopRightRadius={4}
                />
              ) : (
                <LineChart
                  {...chartAxes}
                  {...lineScale}
                  height={lineHeight}
                  data={primaryData}
                  data2={outflowData}
                  width={plotWidth}
                  xAxisLength={plotWidth}
                  rulesLength={plotWidth}
                  spacing={monthWidth}
                  initialSpacing={monthWidth / 2}
                  endSpacing={monthWidth / 2}
                  color1={color}
                  color2={Colors.actionPrimaryDark}
                  dataPointsColor1={color}
                  dataPointsColor2={Colors.actionPrimaryDark}
                  dataPointsRadius={5}
                  strokeDashArray2={[6, 4]}
                  thickness={2.5}
                  curved
                  curveType={CurveType.QUADRATIC}
                  areaChart={!isCashflow}
                  startFillColor={color}
                  endFillColor={color}
                  startOpacity={0.16}
                  endOpacity={0.02}
                />
              )}
            </View>
            <GestureDetector gesture={gesture}>
              <View collapsable={false} style={styles.plotTarget}>
                <View pointerEvents="none" style={[styles.guide, { left: (selectedIndex + 0.5) * monthWidth - 0.5 }]} />
              </View>
            </GestureDetector>
            <View pointerEvents="none" style={styles.axisLabels}>
              {points.map(({ month }, index) => (
                <Text
                  key={`${periodKeys[index]}-${index}`}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  style={[styles.axisLabel, index === selectedIndex && styles.activeAxisLabel]}
                >
                  {month}
                </Text>
              ))}
            </View>
          </>
        )}
      </View>
      {noSweeps && <Text style={styles.secondary}>No sweeps recorded in this range.</Text>}
      {multipleMonths && <Text style={styles.secondary}>Tap or slide across the chart to explore by month.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1, borderColor: Colors.border, borderRadius: 20,
    backgroundColor: Colors.background, padding: 16, gap: 12, marginBottom: 20,
  },
  title: { color: Colors.textPrimary, fontSize: 17, fontWeight: '700' },
  details: { backgroundColor: Colors.backgroundLight, borderRadius: 12, padding: 12, gap: 6, minHeight: 72 },
  period: { color: Colors.textPrimary, fontSize: 13, fontWeight: '700' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { gap: 2, flexBasis: '100%', minWidth: 0, maxWidth: '100%' },
  metricLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricLabelText: { flexShrink: 1 },
  legendMark: { width: 14, flexDirection: 'row', gap: 3 },
  legendSegment: { flex: 1, height: 2, borderRadius: 1 },
  amount: { color: Colors.textPrimary, fontSize: 23, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cashflowAmount: { color: Colors.textPrimary, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  secondary: { color: Colors.textSecondary, fontSize: 12 },
  plotTarget: { position: 'absolute', left: axisLabelWidth, right: 0, top: 0, bottom: 0 },
  guide: {
    position: 'absolute', top: 5, bottom: 23, width: 1,
    backgroundColor: Colors.textIconMuted, opacity: 0.55,
  },
  axisLabels: { flexDirection: 'row', marginLeft: axisLabelWidth, marginTop: 2 },
  axisLabel: { flex: 1, minWidth: 0, textAlign: 'center', color: Colors.textSecondary, fontSize: 12 },
  activeAxisLabel: { color: Colors.textPrimary, fontWeight: '700' },
  empty: { paddingVertical: 24, textAlign: 'center', color: Colors.textSecondary, fontSize: 14 },
});
