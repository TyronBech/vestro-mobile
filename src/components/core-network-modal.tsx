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
import { ChartNetwork, AlertTriangle } from "lucide-react-native";
import FlatModal from "./flat-modal";
import * as Haptics from "expo-haptics";
import { useUIStore } from "../store/ui-store";
import { useToastStore } from "../store/toast-store";
import { createCoreNetwork, updateCoreNetwork, fetchCoreNetworks, CoreNetwork, CoreNetworkType } from "../services/api/endpoints/core-networks";
import { fetchMacroAssets, MacroAsset } from "../services/api/endpoints/macro-assets";
import { Colors } from "../../constants/colors";
import { ModalClasses } from "../../constants/design";
import { Sizes } from "../../constants/sizes";
import { Strings } from "../../constants/string";
import { generateUUID } from "../utils/uuid";
import { getNetworkBranchIds, getNetworkPath, indexNetwork } from "../utils/network-roadmap";

const CORE_NETWORK_TYPES: CoreNetworkType[] = [
  "PAYCHECK",
  "EMERGENCY_FUND",
  "RENT",
  "WANTS_SANDBOX",
  "INVESTMENTS",
  "INSURANCE",
  "CREDIT_BUFFER",
  "PERSONAL_GOAL",
  "SAVINGS_VAULT",
  "CREDIT_CARD",
  "UTILITIES",
];

export default function CoreNetworkModal() {
  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateUUID());
  const {
    isCoreNetworkModalOpen,
    closeCoreNetworkModal,
    openMacroAssetModal,
    triggerNetworkUpdate,
    networkUpdateTrigger,
    editingCoreNetwork,
  } = useUIStore();
  
  const toastStore = useToastStore();

  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  const [macroAssets, setMacroAssets] = useState<MacroAsset[]>([]);
  const [networkNodes, setNetworkNodes] = useState<CoreNetwork[]>([]);

  // Form states
  const [selectedMacroAssetId, setSelectedMacroAssetId] = useState("");
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [percentage, setPercentage] = useState("");
  const [selectedType, setSelectedType] = useState<CoreNetworkType | null>(null);

  const roadmap = indexNetwork(networkNodes);
  const branchIds = editingCoreNetwork ? getNetworkBranchIds(roadmap, editingCoreNetwork.id) : null;
  const parentOptions = networkNodes.filter((node) => !branchIds?.has(node.id));
  const selectedParent = selectedParentId === null ? undefined : roadmap.nodesById.get(selectedParentId);
  const parentPath = selectedParent
    ? getNetworkPath(roadmap, [selectedParent.id]).map((node) => node.name).join(" › ")
    : "";

  const getAllocatedPercentage = (parentId: string | null) => {
    const siblings = parentId === null
      ? roadmap.sources.filter((node) => node.parentId === null)
      : roadmap.childrenByParent.get(parentId) ?? [];
    return siblings.reduce((total, node) =>
      total + (node.id === editingCoreNetwork?.id ? 0 : node.percentage), 0);
  };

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
    if (!isCoreNetworkModalOpen) return;
    idempotencyKeyRef.current = generateUUID();
    setName(editingCoreNetwork?.name ?? "");
    setDescription(editingCoreNetwork?.description ?? "");
    setPercentage(editingCoreNetwork?.percentage.toString() ?? "");
    setSelectedParentId(editingCoreNetwork?.parentId ?? null);
    setSelectedMacroAssetId(editingCoreNetwork?.macroAssetId ?? "");
    setSelectedType(editingCoreNetwork?.type ?? null);
  }, [isCoreNetworkModalOpen, editingCoreNetwork]);

  useEffect(() => {
    if (!isCoreNetworkModalOpen) return;
    let active = true;
    setLoading(true);
    setLoadFailed(false);

    const loadFormData = async () => {
      const [assetsRes, networkRes] = await Promise.all([fetchMacroAssets(), fetchCoreNetworks()]);
      if (!active) return;
      if (assetsRes.ok && networkRes.ok) {
        setMacroAssets(assetsRes.value);
        setNetworkNodes(networkRes.value);
        setSelectedMacroAssetId((current) => current || (assetsRes.value[0]?.id ?? ""));
      } else {
        setLoadFailed(true);
      }
      setLoading(false);
    };

    void loadFormData();
    return () => { active = false; };
  }, [isCoreNetworkModalOpen, networkUpdateTrigger, editingCoreNetwork, loadAttempt]);

  const showValidationError = (message: string) => {
    triggerErrorEffects();
    toastStore.show(message, "error");
  };

  const handleSave = async () => {
    if (isSubmittingRef.current || loading || loadFailed) return;
    if (!selectedMacroAssetId) {
      showValidationError("Macro Asset selection is required.");
      return;
    }
    if (!name.trim()) {
      showValidationError("Name is required.");
      return;
    }

    const pct = Number(percentage);
    if (!percentage.trim() || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      showValidationError("Percentage must be a number between 0 and 100.");
      return;
    }

    const parentChanged = selectedParentId !== editingCoreNetwork?.parentId;
    const allocationChanged = pct !== editingCoreNetwork?.percentage;
    if (parentChanged || allocationChanged) {
      if (selectedParentId !== null && (!selectedParent || branchIds?.has(selectedParentId))) {
        showValidationError(Strings.networkParentUnavailable);
        return;
      }
      const limit = selectedParent?.percentage ?? 100;
      const allocated = getAllocatedPercentage(selectedParentId);
      if (allocated + pct > limit) {
        showValidationError(Strings.networkAllocationExceedsLimit(limit - allocated));
        return;
      }
    }

    if (editingCoreNetwork && pct < editingCoreNetwork.percentage && pct < getAllocatedPercentage(editingCoreNetwork.id)) {
      showValidationError(Strings.networkAllocationBelowChildren);
      return;
    }

    const trimmedName = name.trim();
    const trimmedDescription = description.trim() || undefined;
    isSubmittingRef.current = true;
    setSaving(true);
    try {
      const res = editingCoreNetwork
        ? await updateCoreNetwork(editingCoreNetwork.id, {
            macroAssetId: selectedMacroAssetId !== editingCoreNetwork.macroAssetId ? selectedMacroAssetId : undefined,
            parentId: parentChanged ? selectedParentId : undefined,
            name: trimmedName !== editingCoreNetwork.name ? trimmedName : undefined,
            description: trimmedDescription !== editingCoreNetwork.description ? trimmedDescription : undefined,
            percentage: allocationChanged ? pct : undefined,
            type: selectedType !== editingCoreNetwork.type ? selectedType : undefined,
          }, generateUUID())
        : await createCoreNetwork({
            macroAssetId: selectedMacroAssetId,
            parentId: selectedParentId,
            name: trimmedName,
            description: trimmedDescription,
            percentage: pct,
            type: selectedType,
          }, idempotencyKeyRef.current);

      if (res.ok) {
        toastStore.show(editingCoreNetwork ? Strings.networkUpdateSuccess : "Core Network Node created successfully!", "success");
        closeCoreNetworkModal();
        triggerNetworkUpdate();
      } else {
        showValidationError(res.error || (editingCoreNetwork ? Strings.networkUpdateError : "Failed to create core network node"));
      }
    } finally {
      setSaving(false);
      isSubmittingRef.current = false;
    }
  };

  const handleClose = () => {
    if (!isSubmittingRef.current) closeCoreNetworkModal();
  };

  const switchToMacroAsset = () => {
    closeCoreNetworkModal();
    setTimeout(() => {
      openMacroAssetModal();
    }, 150);
  };

  return (
    <FlatModal
      visible={isCoreNetworkModalOpen}
      onClose={handleClose}
      title={editingCoreNetwork ? "Edit Network Node" : "Add Network Node"}
      headerIcon={<ChartNetwork size={Sizes.iconMedium} color={Colors.actionPrimary} strokeWidth={Sizes.strokeMedium} />}
    >
      {loading ? (
        <View className={ModalClasses.loading}>
          <ActivityIndicator size="large" color={Colors.actionPrimary} />
        </View>
      ) : loadFailed ? (
        <View className={ModalClasses.emptyState}>
          <Text className="text-xs font-bold text-textSecondary">{Strings.networkOptionsLoadError}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setLoadAttempt((attempt) => attempt + 1)}
            className={`${ModalClasses.secondaryButton} px-4 mt-3`}
          >
            <Text className={ModalClasses.secondaryActionLabel}>{Strings.networkRetryLoading}</Text>
          </TouchableOpacity>
        </View>
      ) : macroAssets.length === 0 ? (
        <View className={ModalClasses.emptyState}>
          <View className={`${ModalClasses.warningPanel} mb-6`}>
            <AlertTriangle size={Sizes.iconSmall} color={Colors.warning} style={{ marginRight: 10, marginTop: 1 }} strokeWidth={Sizes.strokeMedium} />
            <View className="flex-1">
              <Text className={ModalClasses.warningTitle} style={{ color: Colors.warning }}>
                No Macro Assets Found
              </Text>
              <Text className={ModalClasses.warningText}>
                Every network routing node must link to a Macro Asset (Bank Bucket). Please create a Macro Asset bucket first.
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={switchToMacroAsset}
            className={`w-full ${ModalClasses.actionButton}`}
            style={{ backgroundColor: Colors.actionPrimary }}
          >
            <Text className={ModalClasses.primaryActionLabel}>
              Create Macro Asset
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Animated.View style={animatedStyle}>
          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: Sizes.modalFormMaxHeight }}>
          <View className={ModalClasses.formFields}>
            {/* Macro Asset Selector */}
            <View>
              <Text className={ModalClasses.fieldLabel}>
                {Strings.networkPickBank}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1">
                {macroAssets.map((asset) => {
                  const isSelected = selectedMacroAssetId === asset.id;
                  const label = `${asset.bankName} - ${asset.purpose}`;
                  return (
                    <TouchableOpacity
                      key={asset.id}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => setSelectedMacroAssetId(asset.id)}
                      className={`border rounded-xl px-3 py-2 mr-2 flex-row items-center ${
                        isSelected ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                      }`}
                    >
                      <View
                        className="w-2.5 h-2.5 rounded-full mr-2"
                        style={{ backgroundColor: asset.colorCode || Colors.textSecondary }}
                      />
                      <Text
                        style={{ color: isSelected ? Colors.background : Colors.textPrimary }}
                        className="text-xs font-bold"
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Parent Node Selector */}
            <View className={ModalClasses.formField}>
              <Text className={ModalClasses.fieldLabel}>
                {Strings.networkPickParent}
              </Text>
              {parentPath ? <Text className="text-xs text-textSecondary mb-1">{parentPath}</Text> : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1">
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={Strings.networkRootOption}
                  accessibilityState={{ selected: selectedParentId === null }}
                  onPress={() => setSelectedParentId(null)}
                  className={`${ModalClasses.selectionCard} ${
                    selectedParentId === null ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                  }`}
                >
                  <Text
                    style={{ color: selectedParentId === null ? Colors.background : Colors.textPrimary }}
                    className={`${ModalClasses.selectionCardTitle} uppercase tracking-wider`}
                  >
                    {Strings.networkRootOption}
                  </Text>
                  <Text
                    style={{ color: selectedParentId === null ? `${Colors.background}b0` : Colors.textSecondary }}
                    className={ModalClasses.selectionCardDetail}
                  >
                    {Strings.networkAllocationSummary(getAllocatedPercentage(null), 100)}
                  </Text>
                </TouchableOpacity>
                {parentOptions.map((node) => {
                  const isSelected = selectedParentId === node.id;
                  const bankName = macroAssets.find((asset) => asset.id === node.macroAssetId)?.bankName ?? Strings.networkUnknownBank;
                  const label = `${bankName} • ${node.name}`;

                  return (
                    <TouchableOpacity
                      key={node.id}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => setSelectedParentId(node.id)}
                      className={`${ModalClasses.selectionCard} ${
                        isSelected ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                      }`}
                    >
                      <Text
                        style={{ color: isSelected ? Colors.background : Colors.textPrimary }}
                        className={ModalClasses.selectionCardTitle}
                      >
                        {label}
                      </Text>
                      <Text
                        style={{ color: isSelected ? `${Colors.background}b0` : Colors.textSecondary }}
                        className={ModalClasses.selectionCardDetail}
                      >
                        {Strings.networkAllocationSummary(getAllocatedPercentage(node.id), node.percentage)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Node Name */}
            <View className={ModalClasses.formField}>
              <Text className={ModalClasses.fieldLabel}>
                Node Name *
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Salary Router, Emergency Split"
                placeholderTextColor={Colors.textMuted}
                className={ModalClasses.input}
              />
            </View>

            {/* Description */}
            <View className={ModalClasses.formField}>
              <Text className={ModalClasses.fieldLabel}>
                Description (Optional)
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Distributes monthly pay"
                placeholderTextColor={Colors.textMuted}
                className={ModalClasses.input}
              />
            </View>

            {/* Percentage Allocation */}
            <View className={ModalClasses.formField}>
              <Text className={ModalClasses.fieldLabel}>
                Allocation Percentage (0 - 100%) *
              </Text>
              <TextInput
                value={percentage}
                onChangeText={setPercentage}
                keyboardType="numeric"
                placeholder="e.g. 50"
                placeholderTextColor={Colors.textMuted}
                className={ModalClasses.input}
              />
            </View>

            {/* Node Type Pill Selection */}
            <View className={ModalClasses.formField}>
              <Text className={ModalClasses.fieldLabel}>
                Core Network Node Type
              </Text>
              <View className="flex-row flex-wrap mt-1">
                {CORE_NETWORK_TYPES.map((type) => {
                  const isSelected = selectedType === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setSelectedType(type)}
                      className={`${ModalClasses.selectionPill} mr-2 mb-2 ${
                        isSelected ? "border-textPrimary bg-actionPrimary" : ModalClasses.unselectedOption
                      }`}
                    >
                      <Text
                        style={{ color: isSelected ? Colors.background : Colors.textPrimary }}
                        className="text-[10px] font-black tracking-wider uppercase"
                      >
                        {type.replace("_", " ")}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Save Button */}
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
              accessibilityRole="button"
              accessibilityLabel={editingCoreNetwork ? "Update Node" : "Create Node"}
              disabled={saving}
              className={`flex-1 ${ModalClasses.actionButton} ml-3`}
              style={{ backgroundColor: Colors.actionPrimary }}
            >
              {saving ? (
                <ActivityIndicator size="small" color={Colors.background} />
              ) : (
                <Text className={ModalClasses.primaryActionLabel}>
                  {editingCoreNetwork ? "Update Node" : "Create Node"}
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
