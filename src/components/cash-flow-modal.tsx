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
import { DollarSign, AlertTriangle, ArrowDownLeft, ArrowUpRight } from "lucide-react-native";
import FlatModal from "./flat-modal";
import * as Haptics from "expo-haptics";
import { useUIStore } from "../store/ui-store";
import { useToastStore } from "../store/toast-store";
import { createCashFlow } from "../services/api/endpoints/cash-flows";
import { fetchCoreNetworks, CoreNetwork } from "../services/api/endpoints/core-networks";
import { Colors } from "../../constants/colors";
import { ModalClasses } from "../../constants/design";
import { Sizes } from "../../constants/sizes";
import { Strings } from "../../constants/string";
import { generateUUID } from "../utils/uuid";

export default function CashFlowModal() {
  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateUUID());
  const {
    isCashFlowModalOpen,
    closeCashFlowModal,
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
  const [type, setType] = useState<"INFLOW" | "OUTFLOW">("INFLOW");
  const [selectedCoreNetworkId, setSelectedCoreNetworkId] = useState("");
  const [notes, setNotes] = useState("");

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
    if (isCashFlowModalOpen) {
      idempotencyKeyRef.current = generateUUID();
      loadCoreNetworks();
    }
  }, [isCashFlowModalOpen, networkUpdateTrigger]);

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

  const resetForm = () => {
    setAmountPesos("");
    setType("INFLOW");
    setNotes("");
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

    if (type === "OUTFLOW") {
      const selectedNet = coreNetworks.find((n) => n.id === selectedCoreNetworkId);
      const amtCents = Math.round(amt * 100);
      if (selectedNet && amtCents > selectedNet.balance) {
        triggerErrorEffects();
        toastStore.show(
          `Outflow amount (₱${amt.toFixed(2)}) exceeds available balance of ${selectedNet.name} (₱${(selectedNet.balance / 100).toFixed(2)}).`,
          "error"
        );
        isSubmittingRef.current = false;
        return;
      }
    }

    setSaving(true);

    const res = await createCashFlow({
      amount: amt,
      coreNetworkId: selectedCoreNetworkId,
      type,
      notes: notes.trim() || undefined,
    }, idempotencyKeyRef.current);

    if (res.ok) {
      toastStore.show(
        `Logged ${type === "INFLOW" ? "inflow" : "outflow"} & updated network!`,
        "success"
      );
      triggerBudgetUpdate();
      triggerNetworkUpdate();
      resetForm();
      closeCashFlowModal();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show("Failed to log activity: " + res.error, "error");
    }
    setSaving(false);
    isSubmittingRef.current = false;
  };

  const handleClose = () => {
    resetForm();
    closeCashFlowModal();
  };

  const switchToNetwork = () => {
    closeCashFlowModal();
    setTimeout(() => {
      useUIStore.getState().openCoreNetworkModal();
    }, 150);
  };

  return (
    <FlatModal
      visible={isCashFlowModalOpen}
      onClose={handleClose}
      title="Log Activity"
      headerIcon={<DollarSign size={Sizes.iconMedium} color={Colors.actionPrimary} strokeWidth={Sizes.strokeMedium} />}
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
                You must create a Core Network node in your routing tree before you can log activity.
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
              
              {/* Inflow / Outflow Switcher */}
              <View>
                <Text className={`${ModalClasses.fieldLabelBase} mb-2`}>
                  Transaction Type
                </Text>
                <View className="flex-row border border-border rounded-xl p-1 bg-backgroundLight">
                  <TouchableOpacity
                    onPress={() => setType("INFLOW")}
                    className={`flex-1 flex-row items-center justify-center py-2.5 rounded-lg ${
                      type === "INFLOW" ? "bg-emerald-600" : "bg-transparent"
                    }`}
                  >
                    <ArrowDownLeft
                      size={Sizes.iconExtraSmall}
                      color={type === "INFLOW" ? Colors.background : Colors.successAlt}
                      style={{ marginRight: 6 }}
                      strokeWidth={3}
                    />
                    <Text
                      className="text-xs font-black uppercase tracking-wider"
                      style={{ color: type === "INFLOW" ? Colors.background : Colors.successAlt }}
                    >
                      Inflow
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setType("OUTFLOW")}
                    className={`flex-1 flex-row items-center justify-center py-2.5 rounded-lg ml-1 ${
                      type === "OUTFLOW" ? "bg-actionPrimary" : "bg-transparent"
                    }`}
                  >
                    <ArrowUpRight
                      size={14}
                      color={type === "OUTFLOW" ? Colors.background : Colors.actionPrimary}
                      style={{ marginRight: 6 }}
                      strokeWidth={3}
                    />
                    <Text
                      className="text-xs font-black uppercase tracking-wider"
                      style={{ color: type === "OUTFLOW" ? Colors.background : Colors.actionPrimary }}
                    >
                      Outflow
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Amount */}
              <View className={ModalClasses.formField}>
                <Text className={ModalClasses.fieldLabel}>
                  Amount (₱) *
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
                  placeholder="e.g. Payroll credit or grocery bill"
                  placeholderTextColor={Colors.textMuted}
                  className={ModalClasses.input}
                />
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
                    Log Activity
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
