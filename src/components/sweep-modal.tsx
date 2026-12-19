import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { RefreshCw, AlertTriangle } from "lucide-react-native";
import FlatModal from "./flat-modal";
import * as Haptics from "expo-haptics";
import { useUIStore } from "../store/ui-store";
import { useToastStore } from "../store/toast-store";
import { recordManualSweep } from "../services/api/endpoints/sweep";
import { fetchCoreNetworks, CoreNetwork } from "../services/api/endpoints/core-networks";
import { Colors } from "../../constants/colors";
import { ModalClasses } from "../../constants/design";
import { Sizes } from "../../constants/sizes";
import { Strings } from "../../constants/string";
import { generateUUID } from "../utils/uuid";

export default function SweepModal() {
  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateUUID());
  const {
    isSweepModalOpen,
    closeSweepModal,
    triggerBudgetUpdate,
    triggerNetworkUpdate,
    networkUpdateTrigger,
  } = useUIStore();

  const toastStore = useToastStore();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [coreNetworks, setCoreNetworks] = useState<CoreNetwork[]>([]);

  // Form states
  const [amountPesos, setAmountPesos] = useState("");
  const [selectedCoreNetworkId, setSelectedCoreNetworkId] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState(""); // "" means now, otherwise ISO string

  // Shake animation shared value
  const shakeOffset = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeOffset.value }],
  }));

  const triggerErrorEffects = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch (e) {}

    shakeOffset.value = withSequence(
      withTiming(-12, { duration: 60 }),
      withTiming(12, { duration: 60 }),
      withTiming(-8, { duration: 60 }),
      withTiming(8, { duration: 60 }),
      withTiming(0, { duration: 60 })
    );
  };

  useEffect(() => {
    if (isSweepModalOpen) {
      idempotencyKeyRef.current = generateUUID();
      loadCoreNetworks();
    }
  }, [isSweepModalOpen, networkUpdateTrigger]);

  const loadCoreNetworks = async () => {
    setLoading(true);
    const res = await fetchCoreNetworks();
    if (res.ok) {
      setCoreNetworks(res.value);
      if (res.value.length > 0) {
        setSelectedCoreNetworkId(res.value[0]!.id);
      }
    }
    setLoading(false);
  };

  const getPeriodOptions = () => {
    const options = [{ label: "Now (Default)", value: "" }];
    for (let i = 0; i < 6; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const label = d.toLocaleString("en-US", { month: "short", year: "numeric" }).toUpperCase();
      // Use 15th of the month at noon local time
      const dateVal = new Date(d.getFullYear(), d.getMonth(), 15, 12, 0, 0);
      options.push({
        label,
        value: dateVal.toISOString(),
      });
    }
    // De-duplicate in case of timing edges
    return options.filter((item, idx, self) => self.findIndex(t => t.label === item.label) === idx);
  };

  const resetForm = () => {
    setAmountPesos("");
    setNotes("");
    setSelectedPeriod("");
    if (coreNetworks.length > 0) {
      setSelectedCoreNetworkId(coreNetworks[0]!.id);
    } else {
      setSelectedCoreNetworkId("");
    }
  };

  const handleSave = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    if (saving) {
      isSubmittingRef.current = false;
      return;
    }
    const amt = parseFloat(amountPesos);
    if (isNaN(amt) || amt <= 0) {
      triggerErrorEffects();
      toastStore.show(Strings.validationAmountPositive, "error");
      isSubmittingRef.current = false;
      return;
    }

    if (!selectedCoreNetworkId) {
      triggerErrorEffects();
      toastStore.show(Strings.validationCoreNetworkRequired, "error");
      isSubmittingRef.current = false;
      return;
    }

    setSaving(true);

    const res = await recordManualSweep({
      amount: amt,
      coreNetworkId: selectedCoreNetworkId,
      notes: notes.trim() || undefined,
      sweptAt: selectedPeriod || undefined,
    }, idempotencyKeyRef.current);

    if (res.ok) {
      toastStore.show("Sweep logged and balances updated!", "success");
      triggerBudgetUpdate();
      triggerNetworkUpdate();
      resetForm();
      closeSweepModal();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Failed to log sweep: " + res.error, "error");
    }
    setSaving(false);
    isSubmittingRef.current = false;
  };

  const handleClose = () => {
    resetForm();
    closeSweepModal();
  };

  const switchToNetwork = () => {
    closeSweepModal();
    setTimeout(() => {
      useUIStore.getState().openCoreNetworkModal();
    }, 150);
  };

  return (
    <FlatModal
      visible={isSweepModalOpen}
      onClose={handleClose}
      title="Record Custom Sweep"
      headerIcon={<RefreshCw size={Sizes.iconMedium} color={Colors.actionPrimary} strokeWidth={Sizes.strokeMedium} />}
    >
      {loading ? (
        <View className={ModalClasses.loading}>
          <ActivityIndicator size="large" color={Colors.actionPrimary} />
        </View>
      ) : coreNetworks.length === 0 ? (
        <View className={ModalClasses.emptyState}>
          <View className={`${ModalClasses.warningPanel} mb-6`}>
            <AlertTriangle size={Sizes.iconSmall} color={Colors.warning} style={{ marginRight: 10, marginTop: 1 }} strokeWidth={2.5} />
            <View className="flex-1">
              <Text className={ModalClasses.warningTitle} style={{ color: Colors.warning }}>
                No Core Networks Found
              </Text>
              <Text className={ModalClasses.warningText}>
                You must create a Core Network node in your routing tree before you can record sweeps.
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={switchToNetwork}
            className={`w-full ${ModalClasses.actionButton}`}
            style={{ backgroundColor: Colors.actionPrimary }}
          >
            <Text className={ModalClasses.primaryActionLabel}>
              Create Network Node
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Animated.View style={animatedStyle}>
          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: Sizes.modalFormMaxHeight }}>
            <View className={ModalClasses.formFields}>
              {/* Sweep Amount */}
              <View>
                <Text className={ModalClasses.fieldLabel}>
                  Sweep Amount (₱) *
                </Text>
                <TextInput
                  value={amountPesos}
                  onChangeText={setAmountPesos}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor={Colors.textMuted}
                  className={ModalClasses.input}
                />
              </View>

              {/* Core Network Selector */}
              <View className={ModalClasses.formField}>
                <Text className={ModalClasses.fieldLabel}>
                  Select Target Routing Node (Core Network) *
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1 mb-2">
                  {coreNetworks.map((node) => {
                    const isSelected = selectedCoreNetworkId === node.id;
                    return (
                      <TouchableOpacity
                        key={node.id}
                        onPress={() => setSelectedCoreNetworkId(node.id)}
                        className={`${ModalClasses.selectionCard} ${
                          isSelected ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                        }`}
                      >
                        <Text
                          style={{ color: isSelected ? Colors.background : Colors.textPrimary }}
                          className={ModalClasses.selectionCardTitle}
                        >
                          {node.name}
                        </Text>
                        <Text
                          style={{ color: isSelected ? `${Colors.background}b0` : Colors.textSecondary }}
                          className={`${ModalClasses.selectionCardDetail} uppercase`}
                        >
                          Type: {node.type?.replace("_", " ") || "NONE"} • Balance: ₱{(node.balance / 100).toFixed(2)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Notes */}
              <View className={ModalClasses.formField}>
                <Text className={ModalClasses.fieldLabel}>
                  Notes / Context (Optional)
                </Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="e.g. Skipped subscriptions this month"
                  placeholderTextColor={Colors.textMuted}
                  className={ModalClasses.input}
                />
              </View>

              {/* Period Selection */}
              <View className={ModalClasses.formField}>
                <Text className={ModalClasses.fieldLabel}>
                  Choose Sweep Month / Period
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1">
                  {getPeriodOptions().map((opt) => {
                    const isSelected = selectedPeriod === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        onPress={() => setSelectedPeriod(opt.value)}
                        className={`border rounded-xl px-3 py-2 mr-2 ${
                          isSelected ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                        }`}
                      >
                        <Text
                          style={{ color: isSelected ? Colors.background : Colors.textPrimary }}
                          className="text-[10px] font-black tracking-wider uppercase"
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            {/* Actions */}
            <View className={ModalClasses.actionRow}>
              <TouchableOpacity
                onPress={handleClose}
                className={`flex-1 ${ModalClasses.secondaryButton}`}
              >
                <Text className={ModalClasses.secondaryActionLabel}>
                  {Strings.cancel}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSave}
                disabled={saving}
                className={`flex-1 ${ModalClasses.actionButton} ml-3`}
                style={{ backgroundColor: Colors.actionPrimary }}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={Colors.background} />
                ) : (
                  <Text className={ModalClasses.primaryActionLabel}>
                    Log Sweep
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      )}
    </FlatModal>
  );
}
