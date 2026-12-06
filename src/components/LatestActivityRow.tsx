import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '../../constants/colors';
import { Sizes } from '../../constants/sizes';
import type { CashFlow } from '../services/api/endpoints/cash-flows';

interface Props {
  flow: CashFlow;
  amount: string;
  date?: string;
  showDivider: boolean;
}

export function LatestActivityRow({ flow, amount, date, showDivider }: Props) {
  const isInflow = flow.type === 'INFLOW';
  const Icon = isInflow ? ArrowDownLeft : ArrowUpRight;

  return (
    <View className={`flex-row items-center gap-3 ${showDivider ? 'border-t border-gray-100 pt-4 mt-4' : ''}`}>
      <View className={`w-10 h-10 rounded-xl items-center justify-center ${isInflow ? 'bg-emerald-50' : 'bg-red-50'}`}>
        <Icon
          size={Sizes.iconSmall}
          stroke={isInflow ? Colors.successAlt : Colors.actionPrimary}
          strokeWidth={Sizes.strokeMedium}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.details}>
          <Text className="text-textPrimary font-semibold text-sm" numberOfLines={1}>
            {flow.notes || (isInflow ? 'Inflow' : 'Outflow')}
          </Text>
          <View className="flex-row flex-wrap items-center gap-x-1 mt-0.5">
            <Text className="text-gray-400 text-[10px] uppercase tracking-wider" numberOfLines={1} style={styles.metadata}>
              {flow.coreNetwork?.name || 'Vestro Network'}
            </Text>
            {date && (
              <Text className="text-gray-400 text-[9px] uppercase tracking-wider" numberOfLines={1} style={styles.metadata}>
                {`• ${date}`}
              </Text>
            )}
          </View>
        </View>

        <Text
          className={`text-sm font-bold ${isInflow ? 'text-emerald-600' : 'text-actionPrimary'}`}
          style={styles.amount}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {`${isInflow ? '+' : '-'}${amount}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 4,
  },
  details: { flexBasis: '40%', flexGrow: 1, minWidth: 0 },
  metadata: { maxWidth: '100%' },
  amount: {
    flexShrink: 0,
    maxWidth: '100%',
    marginStart: 'auto',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
