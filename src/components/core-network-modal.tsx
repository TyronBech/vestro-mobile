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
    if (isCoreNetworkModalOpen) {
      idempotencyKeyRef.current = generateUUID();
      if (editingCoreNetwork) {
        setName(editingCoreNetwork.name);
        setDescription(editingCoreNetwork.description || "");
        setPercentage(editingCoreNetwork.percentage.toString());
        setSelectedParentId(editingCoreNetwork.parentId);
        setSelectedMacroAssetId(editingCoreNetwork.macroAssetId);
        setSelectedType(editingCoreNetwork.type);
        loadFormData(editingCoreNetwork.macroAssetId);
      } else {
        loadFormData();
      }
    }
  }, [isCoreNetworkModalOpen, networkUpdateTrigger, editingCoreNetwork]);

  const loadFormData = async (defaultAssetId?: string) => {
    setLoading(true);
    const [assetsRes, networkRes] = await Promise.all([
      fetchMacroAssets(),
      fetchCoreNetworks(),
    ]);

    if (assetsRes.ok) {
      setMacroAssets(assetsRes.value);
      if (assetsRes.value.length > 0 && !defaultAssetId && !selectedMacroAssetId) {
        setSelectedMacroAssetId(assetsRes.value[0]!.id);
      } else if (defaultAssetId) {
        setSelectedMacroAssetId(defaultAssetId);
      }
    }
    if (networkRes.ok) {
      // Exclude the current node itself from selector choices when editing to prevent cyclic parenting
      const nodes = editingCoreNetwork
        ? networkRes.value.filter((n) => n.id !== editingCoreNetwork.id)
        : networkRes.value;
      setNetworkNodes(nodes);
    }
    setLoading(false);
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    setPercentage("");
    setSelectedParentId(null);
    setSelectedType(null);
    if (macroAssets.length > 0) {
      setSelectedMacroAssetId(macroAssets[0]!.id);
    } else {
      setSelectedMacroAssetId("");
    }
  };

  const handleSave = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    if (saving) {
      isSubmittingRef.current = false;
      return;
    }
    if (!selectedMacroAssetId) {
      triggerErrorEffects();
      toastStore.show("Macro Asset selection is required.", "error");
      isSubmittingRef.current = false;
      return;
    }
    if (!name.trim()) {
      triggerErrorEffects();
      toastStore.show("Name is required.", "error");
      isSubmittingRef.current = false;
      return;
    }

    const pct = parseFloat(percentage);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      triggerErrorEffects();
      toastStore.show("Percentage must be a number between 0 and 100.", "error");
      isSubmittingRef.current = false;
      return;
    }

    // Limit check: children sum must not exceed parent's absolute percentage (matching backend)
    let maxAllowed = 100;
    let allocatedSum = 0;
    if (selectedParentId) {
      const parentNode = networkNodes.find((n) => n.id === selectedParentId);
      if (!parentNode) {
        triggerErrorEffects();
        toastStore.show("Selected parent node not found.", "error");
        isSubmittingRef.current = false;
        return;
      }
      maxAllowed = parentNode.percentage; // Limit is the parent's absolute percentage
      const siblings = networkNodes.filter(
        (n) => n.parentId === selectedParentId && (!editingCoreNetwork || n.id !== editingCoreNetwork.id)
      );
      allocatedSum = siblings.reduce((sum, n) => sum + n.percentage, 0);
    } else {
      const roots = networkNodes.filter(
        (n) => n.parentId === null && (!editingCoreNetwork || n.id !== editingCoreNetwork.id)
      );
      allocatedSum = roots.reduce((sum, n) => sum + n.percentage, 0);
    }

    if (allocatedSum + pct > maxAllowed) {
      triggerErrorEffects();
      toastStore.show(
        `Allocation exceeds limit. Max remaining available is ${maxAllowed - allocatedSum}%.`,
        "error"
      );
      isSubmittingRef.current = false;
      return;
    }

    setSaving(true);
    let res;
    if (editingCoreNetwork) {
      res = await updateCoreNetwork(editingCoreNetwork.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        percentage: pct,
        type: selectedType,
      }, idempotencyKeyRef.current);
    } else {
      res = await createCoreNetwork({
        macroAssetId: selectedMacroAssetId,
        parentId: selectedParentId,
        name: name.trim(),
        description: description.trim() || undefined,
        percentage: pct,
        type: selectedType,
      }, idempotencyKeyRef.current);
    }

    if (res.ok) {
      toastStore.show("Core Network Node created successfully!", "success");
      triggerNetworkUpdate();
      resetForm();
      closeCoreNetworkModal();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      toastStore.show(res.error || "Failed to create core network node", "error");
    }
    setSaving(false);
    isSubmittingRef.current = false;
  };

  const handleClose = () => {
    resetForm();
    closeCoreNetworkModal();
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
      ) : macroAssets.length === 0 ? (
        <View className={ModalClasses.emptyState}>
          <View className={`${ModalClasses.warningPanel} mb-6`}>
            <AlertTriangle size={Sizes.iconSmall} color={Colors.warning} style={{ marginRight: 10, marginTop: 1 }} strokeWidth={2.5} />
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
                Select Bank Bucket (Macro Asset) *
              </Text>
              {editingCoreNetwork ? (
                <View className="border border-borderLight rounded-xl px-4 py-3 bg-backgroundLight/50 flex-row items-center">
                  <View
                    className="w-2.5 h-2.5 rounded-full mr-2"
                    style={{ backgroundColor: macroAssets.find((a) => a.id === selectedMacroAssetId)?.colorCode || Colors.textSecondary }}
                  />
                  <Text className="text-xs font-bold text-textPrimary uppercase">
                    {macroAssets.find((a) => a.id === selectedMacroAssetId)?.bankName || "Unknown Bank"} - {macroAssets.find((a) => a.id === selectedMacroAssetId)?.purpose || ""}
                  </Text>
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1">
                  {macroAssets.map((asset) => {
                    const isSelected = selectedMacroAssetId === asset.id;
                    return (
                      <TouchableOpacity
                        key={asset.id}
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
                          {asset.bankName} - {asset.purpose}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {/* Parent Node Selector */}
            <View className={ModalClasses.formField}>
              <Text className={ModalClasses.fieldLabel}>
                Parent Routing Node (Tree Structure)
              </Text>
              {editingCoreNetwork ? (
                <View className="border border-borderLight rounded-xl px-4 py-3 bg-backgroundLight/50">
                  <Text className="text-xs font-bold text-textPrimary uppercase">
                    {selectedParentId 
                      ? networkNodes.find((n) => n.id === selectedParentId)?.name || "Parent Node"
                      : "Root Node (None)"}
                  </Text>
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1">
                  <TouchableOpacity
                    onPress={() => setSelectedParentId(null)}
                    className={`${ModalClasses.selectionCard} ${
                      selectedParentId === null ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                    }`}
                  >
                    <Text
                      style={{ color: selectedParentId === null ? Colors.background : Colors.textPrimary }}
                      className="text-xs font-black uppercase tracking-wider"
                    >
                      Root Node (None)
                    </Text>
                    {(() => {
                      const roots = networkNodes.filter((n) => n.parentId === null);
                      const allocatedPct = roots.reduce((sum, n) => sum + n.percentage, 0);
                      const remainingPct = 100 - allocatedPct;
                      return (
                        <Text
                          style={{ color: selectedParentId === null ? `${Colors.background}b0` : Colors.textSecondary }}
                          className={ModalClasses.selectionCardDetail}
                        >
                          Allocated: {allocatedPct}% / 100% (Avail: {remainingPct}%)
                        </Text>
                      );
                    })()}
                  </TouchableOpacity>
                  {networkNodes.map((node) => {
                    const isSelected = selectedParentId === node.id;
                    const asset = macroAssets.find((a) => a.id === node.macroAssetId);
                    const bankName = asset ? asset.bankName : "Unknown Bank";
                    
                    // Calculate child allocation of this node
                    const children = networkNodes.filter((n) => n.parentId === node.id);
                    const allocatedPct = children.reduce((sum, n) => sum + n.percentage, 0);
                    const limit = node.percentage;
                    const remainingPct = limit - allocatedPct;
                    
                    return (
                      <TouchableOpacity
                        key={node.id}
                        onPress={() => setSelectedParentId(node.id)}
                        className={`${ModalClasses.selectionCard} ${
                          isSelected ? ModalClasses.selectedOption : ModalClasses.unselectedOption
                        }`}
                      >
                        <Text
                          style={{ color: isSelected ? Colors.background : Colors.textPrimary }}
                          className={ModalClasses.selectionCardTitle}
                        >
                          {bankName} • {node.name}
                        </Text>
                        <Text
                          style={{ color: isSelected ? `${Colors.background}b0` : Colors.textSecondary }}
                          className={ModalClasses.selectionCardDetail}
                        >
                          Allocated: {allocatedPct}% / {limit}% (Avail: {remainingPct}%)
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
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
