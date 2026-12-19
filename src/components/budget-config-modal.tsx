import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { AlertTriangle, Plus, Sliders, Trash2 } from "lucide-react-native";
import FlatModal, { flatModalFieldLabelClassName, flatModalInputClassName } from "./flat-modal";
import * as Haptics from "expo-haptics";
import { useUIStore } from "../store/ui-store";
import { useToastStore } from "../store/toast-store";
import {
  getBudgetConfigs,
  createBudgetConfigApi,
  updateBudgetConfigByIdApi,
  deleteBudgetConfigApi,
} from "../services/api/endpoints/analytics";
import { Colors } from "../../constants/colors";
import { BudgetConfig } from "../types";

export default function BudgetConfigModal() {
  const { isBudgetModalOpen, closeBudgetModal, triggerBudgetUpdate } = useUIStore();
  const toastStore = useToastStore();
  const { fontScale } = useWindowDimensions();

  const isSubmittingRef = useRef(false);
  const formScrollRef = useRef<ScrollView>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [configs, setConfigs] = useState<BudgetConfig[]>([]);
  const [selectedConfigId, setSelectedConfigId] = useState<string | null>(null);

  const [configName, setConfigName] = useState("Primary Job");
  const [netSalaryInput, setNetSalaryInput] = useState("25000");
  const [needs, setNeeds] = useState("50");
  const [wants, setWants] = useState("30");
  const [savings, setSavings] = useState("10");
  const [investments, setInvestments] = useState("10");

  useEffect(() => {
    if (isBudgetModalOpen) {
      loadConfigs();
    }
  }, [isBudgetModalOpen]);

  const loadConfigs = async () => {
    setLoading(true);
    const res = await getBudgetConfigs();
    if (res.ok && res.value && res.value.length > 0) {
      const sorted = [...res.value].sort((a, b) => {
        const aIsPrimary = a.name?.toLowerCase().includes('primary') ?? false;
        const bIsPrimary = b.name?.toLowerCase().includes('primary') ?? false;
        if (aIsPrimary && !bIsPrimary) return -1;
        if (!aIsPrimary && bIsPrimary) return 1;
        return (new Date(a.createdAt || 0).getTime()) - (new Date(b.createdAt || 0).getTime());
      });
      setConfigs(sorted);
      selectConfig(sorted[0]);
    } else {
      setConfigs([]);
      startNewConfig(1);
    }
    setLoading(false);
  };

  const selectConfig = (cfg: BudgetConfig) => {
    formScrollRef.current?.scrollTo({ y: 0, animated: false });
    setSelectedConfigId(cfg.id || null);
    setConfigName(cfg.name || "Primary Job");
    setNetSalaryInput((cfg.netSalary / 100).toString());
    setNeeds((cfg.needsRate * 100).toString());
    setWants((cfg.wantsRate * 100).toString());
    setSavings((cfg.savingsRate * 100).toString());
    setInvestments((cfg.investmentsRate * 100).toString());
  };

  const startNewConfig = (count?: number) => {
    formScrollRef.current?.scrollTo({ y: 0, animated: false });
    const num = count ?? (configs.length + 1);
    setSelectedConfigId(null);
    setConfigName(`Job ${num}`);
    setNetSalaryInput("25000");
    setNeeds("50");
    setWants("30");
    setSavings("10");
    setInvestments("10");
  };

  const valNeeds = parseFloat(needs) || 0;
  const valWants = parseFloat(wants) || 0;
  const valSavings = parseFloat(savings) || 0;
  const valInvestments = parseFloat(investments) || 0;
  const salaryPesos = parseFloat(netSalaryInput) || 0;

  const total = valNeeds + valWants + valSavings + valInvestments;
  const isTotalValid = Math.abs(total - 100) < 0.01;
  const wantsExceeded = valWants > 30;

  const handleSave = async () => {
    if (isSubmittingRef.current || saving) return;
    isSubmittingRef.current = true;

    if (!configName.trim()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Budget configuration name is required.", "error");
      isSubmittingRef.current = false;
      return;
    }

    if (salaryPesos <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Monthly net salary must be positive.", "error");
      isSubmittingRef.current = false;
      return;
    }

    if (valNeeds < 0 || valWants < 0 || valSavings < 0 || valInvestments < 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Allocation rates cannot be negative.", "error");
      isSubmittingRef.current = false;
      return;
    }

    if (!isTotalValid) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Total allocation must equal exactly 100%.", "error");
      isSubmittingRef.current = false;
      return;
    }

    setSaving(true);
    const salaryCents = Math.round(salaryPesos * 100);

    let res;
    if (selectedConfigId) {
      res = await updateBudgetConfigByIdApi(selectedConfigId, {
        name: configName.trim(),
        netSalary: salaryCents,
        needsRate: valNeeds / 100,
        wantsRate: valWants / 100,
        savingsRate: valSavings / 100,
        investmentsRate: valInvestments / 100,
      });
    } else {
      res = await createBudgetConfigApi(
        configName.trim(),
        salaryCents,
        valNeeds / 100,
        valWants / 100,
        valSavings / 100,
        valInvestments / 100
      );
    }

    if (res.ok) {
      toastStore.show(
        selectedConfigId ? "Budget updated successfully!" : "New budget config added!",
        "success"
      );
      triggerBudgetUpdate();
      closeBudgetModal();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Failed to save budget config: " + res.error, "error");
    }

    setSaving(false);
    isSubmittingRef.current = false;
  };

  const handleDelete = async () => {
    if (!selectedConfigId || configs.length <= 1) return;
    setSaving(true);
    const res = await deleteBudgetConfigApi(selectedConfigId);
    if (res.ok) {
      toastStore.show("Budget configuration deleted.", "success");
      triggerBudgetUpdate();
      closeBudgetModal();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Failed to delete budget config: " + res.error, "error");
    }
    setSaving(false);
  };

  const allocationRows = [
    [
      { label: "Needs", value: needs, onChangeText: setNeeds, placeholder: "50" },
      { label: "Wants", value: wants, onChangeText: setWants, placeholder: "30" },
    ],
    [
      { label: "Savings", value: savings, onChangeText: setSavings, placeholder: "10" },
      { label: "Investments", value: investments, onChangeText: setInvestments, placeholder: "10" },
    ],
  ];
  const columnWidth = { flexBasis: Math.max(104, Math.ceil(100 * fontScale)) };
  const isEditing = selectedConfigId !== null;
  const saveLabel = isEditing ? "Save changes" : "Add budget";

  return (
    <FlatModal
      visible={isBudgetModalOpen}
      onClose={closeBudgetModal}
      title={isEditing ? "Edit Budget" : "New Budget"}
      headerIcon={<Sliders size={20} color={Colors.actionPrimary} strokeWidth={2.5} />}
      fitViewport
    >
      {loading ? (
        <View className="items-center justify-center py-10">
          <ActivityIndicator size="large" color={Colors.actionPrimary} accessibilityLabel="Loading budgets" />
        </View>
      ) : (
        <>
          <ScrollView
            ref={formScrollRef}
            style={styles.formScroll}
            contentContainerClassName="gap-3"
            keyboardShouldPersistTaps="handled"
          >
            {configs.length > 0 && (
              <View>
                <Text className={flatModalFieldLabelClassName}>Saved budgets</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  <View className="flex-row gap-2">
                    {configs.map((config) => {
                      const isSelected = selectedConfigId === config.id;
                      const name = config.name || "Primary Job";
                      return (
                        <TouchableOpacity
                          key={config.id}
                          onPress={() => selectConfig(config)}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected, disabled: saving }}
                          accessibilityLabel={name}
                          className={`max-w-[220px] rounded-full border px-3 py-1.5 ${
                            isSelected ? "border-textPrimary bg-backgroundDark" : "border-border bg-backgroundLight"
                          }`}
                        >
                          <Text
                            numberOfLines={1}
                            className={`text-xs font-bold ${isSelected ? "text-background" : "text-textPrimary"}`}
                          >
                            {name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            )}

            <View>
              <Text className={flatModalFieldLabelClassName}>Budget title</Text>
              <TextInput
                accessibilityLabel="Budget title"
                value={configName}
                onChangeText={setConfigName}
                editable={!saving}
                placeholder="e.g. Primary Job"
                placeholderTextColor={Colors.textMuted}
                className={flatModalInputClassName}
              />
            </View>

            <View>
              <Text className={flatModalFieldLabelClassName}>Monthly net salary (₱)</Text>
              <TextInput
                accessibilityLabel="Monthly net salary in pesos"
                value={netSalaryInput}
                onChangeText={setNetSalaryInput}
                editable={!saving}
                keyboardType="numeric"
                placeholder="e.g. 25000"
                placeholderTextColor={Colors.textMuted}
                className={flatModalInputClassName}
              />
            </View>

            <View className="gap-2">
              <View className="flex-row flex-wrap items-baseline justify-between gap-x-2">
                <Text accessibilityRole="header" className={flatModalFieldLabelClassName} style={styles.allocationLabel}>
                  Allocations (%)
                </Text>
                <Text className={`text-[11px] font-bold ${isTotalValid ? "text-textSecondary" : "text-actionPrimaryDark"}`}>
                  {Number(total.toFixed(2))}% allocated
                </Text>
              </View>
              {allocationRows.map((row) => (
                <View key={row[0].label} className="flex-row flex-wrap gap-3">
                  {row.map(({ label, value, onChangeText, placeholder }) => (
                    <View key={label} style={[styles.column, columnWidth]}>
                      <Text className={flatModalFieldLabelClassName}>{label}</Text>
                      <TextInput
                        accessibilityLabel={`${label} allocation in percent`}
                        value={value}
                        onChangeText={onChangeText}
                        editable={!saving}
                        keyboardType="numeric"
                        placeholder={placeholder}
                        placeholderTextColor={Colors.textMuted}
                        className={flatModalInputClassName}
                      />
                    </View>
                  ))}
                </View>
              ))}
              {!isTotalValid && (
                <Text className="text-[11px] font-bold text-actionPrimaryDark">Allocations must add up to 100%.</Text>
              )}
              {wantsExceeded && (
                <View className="flex-row items-center gap-2">
                  <AlertTriangle size={14} color={Colors.textSecondary} accessible={false} />
                  <Text className="flex-1 text-[11px] font-bold text-textSecondary">Wants exceed the suggested allocation of 30%.</Text>
                </View>
              )}
            </View>
          </ScrollView>

          <View className={isEditing ? "gap-2 pt-3" : "pt-6"}>
            {isEditing && (
              <View className="flex-row flex-wrap justify-between gap-x-2">
                <TouchableOpacity
                  onPress={() => startNewConfig()}
                  disabled={saving}
                  accessibilityRole="button"
                  className="flex-row items-center gap-1.5 px-1 py-2"
                >
                  <Plus size={14} color={Colors.textPrimary} accessible={false} />
                  <Text className="shrink text-xs font-bold text-textPrimary">New budget</Text>
                </TouchableOpacity>
                {configs.length > 1 && (
                  <TouchableOpacity
                    onPress={handleDelete}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${configName}`}
                    className="flex-row items-center gap-1.5 px-1 py-2"
                  >
                    <Trash2 size={14} color={Colors.actionPrimaryDark} accessible={false} />
                    <Text className="shrink text-xs font-bold text-actionPrimaryDark">Delete</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            <View className="flex-row flex-wrap gap-3">
              <TouchableOpacity
                onPress={closeBudgetModal}
                accessibilityRole="button"
                className="items-center justify-center rounded-2xl border border-border bg-backgroundLight py-3"
                style={[styles.column, columnWidth]}
              >
                <Text className="text-center text-xs font-black uppercase tracking-widest text-textSecondary">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSave}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={saving ? "Saving budget" : saveLabel}
                accessibilityState={{ busy: saving, disabled: saving }}
                className="items-center justify-center rounded-2xl bg-actionPrimary py-3"
                style={[styles.column, columnWidth]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={Colors.background} accessible={false} />
                ) : (
                  <Text className="text-center text-xs font-black uppercase tracking-widest text-background">
                    {saveLabel}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </FlatModal>
  );
}

const styles = StyleSheet.create({
  formScroll: { flexGrow: 0, flexShrink: 1 },
  allocationLabel: { marginBottom: 0 },
  column: { flexGrow: 1, flexShrink: 1, minWidth: 0, maxWidth: "100%" },
});
