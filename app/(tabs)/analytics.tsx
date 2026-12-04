import React, { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, RefreshControl, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { PieChart } from "react-native-gifted-charts";
import {
  Shield,
  Home,
  Sparkles,
  TrendingUp,
  HeartHandshake,
  CreditCard,
  Target,
  Landmark,
  Zap,
  Coins,
  Save,
  RefreshCw,
  Plus,
  LucideIcon
} from "lucide-react-native";

import { Colors } from "../../constants/colors";
import { Strings } from "../../constants/string";
import { fetchAnalyticsData, updateBudgetSalary, updateBudgetConfigByIdApi } from "../../src/services/api/endpoints/analytics";
import { AnalyticsData, BudgetConfig } from "../../src/types";
import { useUIStore } from "../../src/store/ui-store";
import { useToastStore } from "../../src/store/toast-store";
import { useAuthStore } from "../../src/store/auth-store";
import { AnalyticsTrendCard } from "../../src/components/AnalyticsTrendCard";

const containerPadding = 24;
const CARD_GAP = 12;

// Icon mapping based on CoreNetworkType
const iconMap: Record<string, LucideIcon> = {
  EMERGENCY_FUND: Shield,
  RENT: Home,
  WANTS_SANDBOX: Sparkles,
  INVESTMENTS: TrendingUp,
  INSURANCE: HeartHandshake,
  CREDIT_BUFFER: CreditCard,
  PERSONAL_GOAL: Target,
  SAVINGS_VAULT: Landmark,
  CREDIT_CARD: CreditCard,
  UTILITIES: Zap,
  PAYCHECK: Coins,
};

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const cardWidth = screenWidth - 64;
  const sideInset = (screenWidth - cardWidth) / 2;
  const stackAllocation = screenWidth < 470 || fontScale > 1.2;
  const [loading, setLoading] = useState(true);
  const [savingConfigId, setSavingConfigId] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [inputSalaries, setInputSalaries] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const budgetUpdateTrigger = useUIStore((state) => state.budgetUpdateTrigger);
  const openBudgetModal = useUIStore((state) => state.openBudgetModal);
  const toastStore = useToastStore();
  const { isSessionLocked } = useAuthStore();

  const loadData = useCallback(async (showLoadingIndicator = true) => {
    if (showLoadingIndicator) setLoading(true);
    setError(null);
    const result = await fetchAnalyticsData();
    if (result.ok) {
      setData(result.value);
      const configs = (result.value.budgetConfigs && result.value.budgetConfigs.length > 0)
        ? result.value.budgetConfigs
        : (result.value.budgetConfig ? [result.value.budgetConfig] : []);
      
      const salaryMap: Record<string, string> = {};
      configs.forEach((cfg) => {
        const key = cfg.id || 'default';
        salaryMap[key] = (cfg.netSalary / 100).toString();
      });
      setInputSalaries(salaryMap);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData(false);
    } catch (err) {
      console.error("Analytics screen refresh failed:", err);
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } catch (e) {}
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  useEffect(() => {
    if (!isSessionLocked) {
      loadData();
    }
  }, [loadData, budgetUpdateTrigger, isSessionLocked]);

  const handleSaveConfigSalary = async (cfg: BudgetConfig) => {
    const key = cfg.id || 'default';
    const salaryVal = inputSalaries[key] || (cfg.netSalary / 100).toString();
    const salaryPesos = parseFloat(salaryVal);

    if (isNaN(salaryPesos) || salaryPesos <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show(Strings.validationSalary, "error");
      return;
    }

    setSavingConfigId(key);
    const salaryCents = Math.round(salaryPesos * 100);

    let result;
    if (cfg.id) {
      result = await updateBudgetConfigByIdApi(cfg.id, { netSalary: salaryCents });
    } else {
      result = await updateBudgetSalary(
        salaryCents,
        cfg.needsRate,
        cfg.wantsRate,
        cfg.savingsRate,
        cfg.investmentsRate
      );
    }

    if (result.ok) {
      toastStore.show("Salary updated successfully!", "success");
      const refreshed = await fetchAnalyticsData();
      if (refreshed.ok) {
        setData(refreshed.value);
      }
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Failed to update salary: " + result.error, "error");
    }
    setSavingConfigId(null);
  };

  const formatCurrency = (cents: number) => {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      maximumFractionDigits: 0,
    }).format(cents / 100);
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={Colors.actionPrimary} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background, justifyContent: "center", alignItems: "center", padding: 24 }}>
        <Text className="text-sm font-bold text-error mb-4">Error loading analytics data: {error}</Text>
        <TouchableOpacity 
          onPress={() => loadData()}
          className="flex-row items-center bg-backgroundDark rounded-2xl px-6 py-3"
        >
          <RefreshCw size={16} stroke={Colors.background} style={{ marginRight: 8 }} />
          <Text className="text-background font-black uppercase tracking-widest text-xs">Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const rawConfigs = (data.budgetConfigs && data.budgetConfigs.length > 0)
    ? [...data.budgetConfigs]
    : (data.budgetConfig ? [data.budgetConfig] : []);

  const budgetConfigsList: BudgetConfig[] = rawConfigs.sort((a, b) => {
    const aIsPrimary = a.name?.toLowerCase().includes('primary') ?? false;
    const bIsPrimary = b.name?.toLowerCase().includes('primary') ?? false;
    if (aIsPrimary && !bIsPrimary) return -1;
    if (!aIsPrimary && bIsPrimary) return 1;
    return (new Date(a.createdAt || 0).getTime()) - (new Date(b.createdAt || 0).getTime());
  });

  // Format Core Network Balances for PieChart
  const networkBalances = data.coreNetworkBalances.filter((n) => n.balance > 0);
  const totalBalance = networkBalances.reduce((sum, n) => sum + n.balance, 0);

  const pieData = networkBalances.map((node) => ({
    value: node.balance / 100,
    color: node.colorCode,
  }));

  const totalCarouselItems = budgetConfigsList.length + 1;
  const snapOffsets = Array.from({ length: totalCarouselItems }, (_, i) => i * (cardWidth + CARD_GAP));

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, padding: 24, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.actionPrimary}
            colors={[Colors.actionPrimary]}
          />
        }
      >
        {/* Header Title */}
        <View className="items-center mb-6 mt-2">
          <Text className="text-3xl font-black tracking-widest text-textPrimary">
            ANALYTICS
          </Text>
          <Text className="text-xs uppercase tracking-widest text-gray-400 mt-1">
            Budget & Performance
          </Text>
        </View>

        {/* 1. Slideable Budget Config Carousel with Peeking Design */}
        <View className="mb-6" style={{ marginHorizontal: -containerPadding }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToOffsets={snapOffsets}
            decelerationRate="fast"
            disableIntervalMomentum={true}
            contentContainerStyle={{ paddingHorizontal: sideInset }}
          >
            {budgetConfigsList.map((cfg, idx) => {
              const key = cfg.id || `cfg-${idx}`;
              const salaryInputVal = inputSalaries[key] ?? (cfg.netSalary / 100).toString();
              const currentSalaryPesos = parseFloat(salaryInputVal) || 0;
              const salaryCents = currentSalaryPesos * 100;

              const cNeeds = salaryCents * cfg.needsRate;
              const cWants = salaryCents * cfg.wantsRate;
              const cSavings = salaryCents * cfg.savingsRate;
              const cInvestments = salaryCents * cfg.investmentsRate;

              const isSavingThis = savingConfigId === key;

              return (
                <View
                  key={key}
                  style={{ width: cardWidth, marginRight: CARD_GAP }}
                  className="border border-borderLight rounded-2xl p-6 bg-background"
                >
                  <View className="flex-row justify-between items-center mb-3">
                    <View className="flex-row items-center">
                      <View className="px-2.5 py-1 bg-backgroundLight border border-border rounded-lg mr-2">
                        <Text className="text-[10px] font-black uppercase tracking-wider text-textPrimary">
                          {cfg.name || `JOB ${idx + 1}`}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View className="flex-row items-center border border-border rounded-xl px-4 py-2 bg-backgroundLight mb-4">
                    <Text className="text-sm font-bold text-textPrimary mr-2">₱</Text>
                    <TextInput
                      value={salaryInputVal}
                      onChangeText={(txt) => setInputSalaries((prev) => ({ ...prev, [key]: txt }))}
                      placeholder="Enter monthly net salary"
                      keyboardType="numeric"
                      placeholderTextColor={Colors.textMuted}
                      className="flex-1 text-sm font-bold text-textPrimary p-0"
                    />
                    {isSavingThis ? (
                      <ActivityIndicator size="small" color={Colors.actionPrimary} />
                    ) : (
                      <TouchableOpacity onPress={() => handleSaveConfigSalary(cfg)} style={{ padding: 4 }}>
                        <Save size={18} stroke={Colors.actionPrimary} strokeWidth={2.5} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Computed Breakdown Table */}
                  <View className="space-y-3">
                    <View className="flex-row justify-between items-center py-1.5 border-b border-borderLight">
                      <View className="flex-row items-center">
                        <View className="w-2.5 h-2.5 rounded-full bg-textPrimary mr-2" />
                        <Text className="text-xs font-bold text-textSecondary">Needs ({Math.round(cfg.needsRate * 100)}%)</Text>
                      </View>
                      <Text className="text-xs font-black text-textPrimary">{formatCurrency(cNeeds)}</Text>
                    </View>

                    <View className="flex-row justify-between items-center py-1.5 border-b border-borderLight">
                      <View className="flex-row items-center">
                        <View className="w-2.5 h-2.5 rounded-full bg-actionPrimary mr-2" />
                        <Text className="text-xs font-bold text-textSecondary">Wants ({Math.round(cfg.wantsRate * 100)}%)</Text>
                      </View>
                      <Text className="text-xs font-black text-textPrimary">{formatCurrency(cWants)}</Text>
                    </View>

                    <View className="flex-row justify-between items-center py-1.5 border-b border-borderLight">
                      <View className="flex-row items-center">
                        <View className="w-2.5 h-2.5 rounded-full bg-success mr-2" />
                        <Text className="text-xs font-bold text-textSecondary">Savings ({Math.round(cfg.savingsRate * 100)}%)</Text>
                      </View>
                      <Text className="text-xs font-black text-textPrimary">{formatCurrency(cSavings)}</Text>
                    </View>

                    <View className="flex-row justify-between items-center py-1.5">
                      <View className="flex-row items-center">
                        <View className="w-2.5 h-2.5 rounded-full bg-purple-500 mr-2" />
                        <Text className="text-xs font-bold text-textSecondary">Investments ({Math.round(cfg.investmentsRate * 100)}%)</Text>
                      </View>
                      <Text className="text-xs font-black text-textPrimary">{formatCurrency(cInvestments)}</Text>
                    </View>
                  </View>
                </View>
              );
            })}

            {/* Add Budget Card at the end of Carousel */}
            <TouchableOpacity
              onPress={() => openBudgetModal()}
              style={{ width: cardWidth }}
              className="border-2 border-dashed border-actionPrimary/40 rounded-2xl p-6 bg-actionPrimary/5 items-center justify-center min-h-[220px]"
            >
              <View className="w-12 h-12 rounded-full bg-actionPrimary/10 items-center justify-center mb-3">
                <Plus size={24} color={Colors.actionPrimary} strokeWidth={2.5} />
              </View>
              <Text className="text-sm font-black uppercase tracking-widest text-actionPrimary mb-1">
                Add Budget Config
              </Text>
              <Text className="text-xs text-textSecondary font-bold text-center">
                Configure allocations for a secondary job, freelance income, or side hustle.
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        <AnalyticsTrendCard
          kind="netWorth"
          points={data.netWorthTrend.map(({ month, period, balance }) => ({ month, period, primaryCents: balance }))}
        />
        <AnalyticsTrendCard
          kind="cashflow"
          points={data.cashFlowTrend.map(({ month, period, inflow, outflow }) => ({
            month, period, primaryCents: inflow, outflowCents: outflow,
          }))}
        />
        <AnalyticsTrendCard
          kind="sweep"
          points={(data.sweepTrend ?? []).map(({ month, period, amount }) => ({ month, period, primaryCents: amount }))}
        />

        <View className="border border-border rounded-[20px] p-4 bg-background mb-5">
          <Text accessibilityRole="header" className="text-[17px] font-bold text-textPrimary mb-3">
            Core Networks Allocation
          </Text>

          <View style={{
            flexDirection: stackAllocation ? 'column' : 'row',
            alignItems: 'center',
            gap: 16,
          }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {totalBalance === 0 ? (
                <View className="w-[144px] h-[144px] rounded-full border-[16px] border-borderLight" />
              ) : (
                <PieChart
                  data={pieData}
                  donut
                  radius={72}
                  innerRadius={54}
                  innerCircleColor={Colors.background}
                />
              )}
            </View>

            <View style={stackAllocation ? { alignSelf: 'stretch' } : { flex: 1, minWidth: 0 }}>
              <View className="flex-row flex-wrap items-center justify-between bg-backgroundLight rounded-xl px-3 py-2 mb-2 gap-2">
                <Text className="text-sm text-textSecondary">Total allocation</Text>
                <Text className="text-base font-bold text-textPrimary">{formatCurrency(totalBalance)}</Text>
              </View>
              {networkBalances.slice(0, 5).map((node) => {
                const IconComponent = iconMap[node.type] || Shield;
                return (
                  <View key={node.id} className="flex-row items-center justify-between py-2 gap-2">
                    <View className="flex-row items-center flex-1 gap-2">
                      <View
                        style={{ backgroundColor: node.colorCode }}
                        className="w-6 h-6 rounded-md items-center justify-center"
                      >
                        <IconComponent size={12} color={Colors.background} strokeWidth={2.5} />
                      </View>
                      <Text className="text-sm font-medium text-textPrimary flex-1">{node.name}</Text>
                    </View>
                    <Text className="text-sm font-semibold text-textPrimary shrink" style={{ textAlign: 'right' }}>
                      {formatCurrency(node.balance)}
                    </Text>
                  </View>
                );
              })}
              {networkBalances.length > 5 && (
                <Text className="text-xs text-textSecondary mt-1">
                  +{networkBalances.length - 5} more networks
                </Text>
              )}
              {networkBalances.length === 0 && (
                <Text className="text-sm text-textSecondary">No balances to display.</Text>
              )}
            </View>
          </View>
        </View>

        {/* 5. Two Cards Side by Side (Savings & Investments) */}
        <View className="flex-row space-x-3">
          <View className="flex-1 border border-borderLight rounded-2xl p-5 bg-backgroundDark">
            <View className="flex-row items-center mb-2">
              <Landmark size={14} stroke={Colors.background} strokeWidth={2.5} />
              <Text className="text-[9px] font-black text-background/80 uppercase tracking-widest ml-1.5">
                Total Savings
              </Text>
            </View>
            <Text className="text-base font-black text-background">
              {formatCurrency(data.totalSavings)}
            </Text>
          </View>

          <View className="flex-1 border border-borderLight rounded-2xl p-5 bg-actionPrimary" style={{ marginLeft: 8 }}>
            <View className="flex-row items-center mb-2">
              <TrendingUp size={14} stroke={Colors.background} strokeWidth={2.5} />
              <Text className="text-[9px] font-black text-background/80 uppercase tracking-widest ml-1.5">
                Investments
              </Text>
            </View>
            <Text className="text-base font-black text-background">
              {formatCurrency(data.totalInvestments)}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
