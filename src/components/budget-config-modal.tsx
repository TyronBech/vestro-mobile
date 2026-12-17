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

  const allocations = [
    { label: "Needs", value: needs, onChangeText: setNeeds, placeholder: "50" },
    { label: "Wants", value: wants, onChangeText: setWants, placeholder: "30" },
    { label: "Savings", value: savings, onChangeText: setSavings, placeholder: "10" },
    { label: "Investments", value: investments, onChangeText: setInvestments, placeholder: "10" },
  ];
  const columnWidth = { flexBasis: Math.max(104, Math.ceil(100 * fontScale)) };
  const isEditing = selectedConfigId !== null;

  return (
    <FlatModal
      visible={isBudgetModalOpen}
      onClose={closeBudgetModal}
      title={isEditing ? "Edit Budget" : "New Budget"}
      headerIcon={<Sliders size={20} color={Colors.actionPrimary} strokeWidth={2.5} />}
      fitViewport
    >
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={Colors.actionPrimary} accessibilityLabel="Loading budgets" />
        </View>
      ) : (
        <>
          <ScrollView
            ref={formScrollRef}
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
          >
            {configs.length > 0 && (
              <View>
                <Text className={flatModalFieldLabelClassName}>Saved budgets</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  <View style={styles.budgetOptions}>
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
                          style={[styles.budgetOption, isSelected && styles.selectedOption]}
                        >
                          <Text numberOfLines={1} style={[styles.optionText, isSelected && styles.selectedOptionText]}>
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

            <View style={styles.allocationSection}>
              <View style={styles.allocationHeader}>
                <Text accessibilityRole="header" style={styles.label}>Allocations (%)</Text>
                <Text style={[styles.total, !isTotalValid && styles.invalidTotal]}>
                  {Number(total.toFixed(2))}% allocated
                </Text>
              </View>
              <View style={styles.allocationFields}>
                {allocations.map(({ label, value, onChangeText, placeholder }) => (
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
              {!isTotalValid && <Text style={styles.invalidTotal}>Allocations must add up to 100%.</Text>}
              {wantsExceeded && (
                <View style={styles.warning}>
                  <AlertTriangle size={16} color={Colors.textPrimary} accessible={false} />
                  <Text style={styles.warningText}>Wants exceed the suggested allocation of 30%.</Text>
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            {isEditing && (
              <View style={styles.secondaryActions}>
                <TouchableOpacity
                  onPress={() => startNewConfig()}
                  disabled={saving}
                  accessibilityRole="button"
                  style={styles.secondaryButton}
                >
                  <Plus size={16} color={Colors.textPrimary} accessible={false} />
                  <Text style={styles.secondaryText}>New budget</Text>
                </TouchableOpacity>
                {configs.length > 1 && (
                  <TouchableOpacity
                    onPress={handleDelete}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${configName}`}
                    style={styles.secondaryButton}
                  >
                    <Trash2 size={16} color={Colors.actionPrimaryDark} accessible={false} />
                    <Text style={[styles.secondaryText, styles.deleteText]}>Delete</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={closeBudgetModal}
                accessibilityRole="button"
                style={[styles.actionButton, styles.column, columnWidth, styles.cancelButton]}
              >
                <Text style={styles.actionText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSave}
                disabled={saving}
                accessibilityRole="button"
                accessibilityState={{ busy: saving, disabled: saving }}
                style={[styles.actionButton, styles.column, columnWidth, styles.primaryButton]}
              >
                {saving && <ActivityIndicator size="small" color={Colors.white} accessible={false} />}
                <Text style={[styles.actionText, styles.primaryText]}>
                  {saving ? "Saving…" : isEditing ? "Save changes" : "Add budget"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </FlatModal>
  );
}

const styles = StyleSheet.create({
  loading: { minHeight: 112, alignItems: "center", justifyContent: "center" },
  formScroll: { flexGrow: 0, flexShrink: 1 },
  formContent: { gap: 12 },
  label: { color: Colors.textSecondary, fontSize: 10, fontWeight: "900", textTransform: "uppercase", letterSpacing: 1 },
  budgetOptions: { flexDirection: "row", gap: 8 },
  budgetOption: {
    maxWidth: 220,
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    backgroundColor: Colors.backgroundLight,
  },
  selectedOption: { backgroundColor: Colors.backgroundDark, borderColor: Colors.backgroundDark },
  optionText: { color: Colors.textPrimary, fontSize: 12, fontWeight: "700" },
  selectedOptionText: { color: Colors.white },
  allocationSection: { gap: 6 },
  allocationHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 8,
  },
  total: { color: Colors.textSecondary, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  invalidTotal: { color: Colors.actionPrimaryDark, fontSize: 13 },
  allocationFields: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  column: { flexGrow: 1, flexShrink: 1, minWidth: 0, maxWidth: "100%" },
  warning: { flexDirection: "row", alignItems: "center", gap: 8 },
  warningText: { flex: 1, color: Colors.textSecondary, fontSize: 13 },
  footer: { paddingTop: 12, gap: 4 },
  secondaryActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 8 },
  secondaryButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  secondaryText: { flexShrink: 1, color: Colors.textPrimary, fontSize: 12, fontWeight: "700" },
  deleteText: { color: Colors.actionPrimaryDark },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  actionButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  cancelButton: { borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.backgroundLight },
  primaryButton: { backgroundColor: Colors.actionPrimaryDark },
  actionText: {
    flexShrink: 1,
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  primaryText: { color: Colors.white },
});
