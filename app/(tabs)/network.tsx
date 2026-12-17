import { Fragment, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowDown, ArrowLeft, ArrowRight, ChevronRight, Plus } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { Colors } from "../../constants/colors";
import { NetworkNodeCard } from "../../src/components/network-node-card";
import { getBudgetConfig } from "../../src/services/api/endpoints/analytics";
import { deleteCoreNetwork, fetchCoreNetworks } from "../../src/services/api/endpoints/core-networks";
import { fetchMacroAssets } from "../../src/services/api/endpoints/macro-assets";
import { useAuthStore } from "../../src/store/auth-store";
import { useToastStore } from "../../src/store/toast-store";
import { useUIStore } from "../../src/store/ui-store";
import type { CoreNetwork, MacroAsset } from "../../src/types";
import { getNetworkPath, indexNetwork } from "../../src/utils/network-roadmap";

function NetworkBreadcrumb({
  path,
  canPickSource,
  onNavigate,
}: {
  path: CoreNetwork[];
  canPickSource: boolean;
  onNavigate: (path: CoreNetwork[]) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const parent = path[path.length - 2];

  return (
    <View style={styles.navigation}>
      {(parent || canPickSource) && (
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={parent ? `Back to ${parent.name}` : "Back to all sources"}
          onPress={() => onNavigate(path.slice(0, -1))}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color={Colors.textPrimary} accessible={false} />
        </TouchableOpacity>
      )}
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={styles.breadcrumb}
      >
        {path.map((node, index) => (
          <Fragment key={node.id}>
            {index > 0 && <ChevronRight size={14} color={Colors.textSecondary} accessible={false} />}
            {index === path.length - 1 ? (
              <Text style={[styles.crumbText, styles.currentCrumb]} numberOfLines={1}>
                {node.name}
              </Text>
            ) : (
              <TouchableOpacity
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Go to ${node.name}`}
                onPress={() => onNavigate(path.slice(0, index + 1))}
                style={styles.crumbButton}
              >
                <Text style={styles.crumbText} numberOfLines={1}>{node.name}</Text>
              </TouchableOpacity>
            )}
          </Fragment>
        ))}
      </ScrollView>
    </View>
  );
}

export default function NetworkScreen() {
  const insets = useSafeAreaInsets();
  const { openCoreNetworkModal, networkUpdateTrigger, budgetUpdateTrigger } = useUIStore();
  const toastStore = useToastStore();
  const { isSessionLocked } = useAuthStore();
  const scrollRef = useRef<ScrollView>(null);
  const loadVersion = useRef(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [roadmap, setRoadmap] = useState(() => indexNetwork([]));
  const [selection, setSelection] = useState<string[]>([]);
  const [assetsMap, setAssetsMap] = useState<Map<string, MacroAsset>>(() => new Map());
  const [netSalaryCents, setNetSalaryCents] = useState<number | null>(null);

  const path = getNetworkPath(roadmap, selection);
  const focusedNode = path[path.length - 1];
  const recipients = focusedNode ? roadmap.childrenByParent.get(focusedNode.id) ?? [] : [];
  const canPickSource = roadmap.sources.length > 1 || roadmap.sources[0]?.parentId != null;

  const loadData = async (mode: "initial" | "refresh" | "silent" = "initial") => {
    const version = ++loadVersion.current;
    if (mode === "initial") setLoading(true);
    if (mode === "refresh") setRefreshing(true);

    try {
      const [assetsRes, networkRes, budgetRes] = await Promise.all([
        fetchMacroAssets(),
        fetchCoreNetworks(),
        getBudgetConfig(),
      ]);
      if (version !== loadVersion.current) return;

      setNetSalaryCents(budgetRes.ok ? budgetRes.value?.netSalary ?? null : null);

      if (assetsRes.ok) {
        setAssetsMap(new Map(assetsRes.value.map((asset) => [asset.id, asset])));
      } else {
        toastStore.show("Failed to load bank buckets.", "error");
      }

      if (networkRes.ok) {
        const updatedRoadmap = indexNetwork(networkRes.value);
        setRoadmap(updatedRoadmap);
        setSelection((previous) =>
          previous.some((id) => updatedRoadmap.nodesById.has(id))
            ? getNetworkPath(updatedRoadmap, previous).map((node) => node.id)
            : [],
        );
      } else {
        toastStore.show("Failed to load routing network.", "error");
      }
    } catch {
      if (version !== loadVersion.current) return;
      toastStore.show("Failed to load routing network.", "error");
      if (mode === "refresh") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      }
    } finally {
      if (version === loadVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    if (isSessionLocked) return;
    loadData();
    return () => { loadVersion.current += 1; };
  }, [networkUpdateTrigger, budgetUpdateTrigger, isSessionLocked]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [focusedNode?.id]);

  const navigate = (nextPath: CoreNetwork[]) => {
    setSelection(nextPath.map((node) => node.id));
  };

  const handleDeleteNode = async (id: string) => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    const res = await deleteCoreNetwork(id);
    if (res.ok) {
      toastStore.show("Node deleted successfully.", "success");
      await loadData("silent");
    } else {
      toastStore.show(res.error || "Failed to delete node.", "error");
    }
  };

  const renderCard = (node: CoreNetwork, active = false) => (
    <NetworkNodeCard
      key={node.id}
      node={node}
      asset={assetsMap.get(node.macroAssetId)}
      expectedBalanceCents={netSalaryCents === null ? null : Math.round((netSalaryCents * node.percentage) / 100)}
      focused={active}
      detached={node.parentId !== null && !roadmap.nodesById.has(node.parentId)}
      onOpen={active ? undefined : () => navigate([...path, node])}
      onEdit={openCoreNetworkModal}
      onDelete={handleDeleteNode}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData("refresh")}
            tintColor={Colors.actionPrimary}
            colors={[Colors.actionPrimary]}
          />
        }
      >
        <View className="flex-row justify-center items-center mb-8 mt-4">
          <View>
            <Text className="text-3xl font-black text-center tracking-widest text-textPrimary">
              NETWORK
            </Text>
            <Text className="text-xs uppercase tracking-widest text-center text-gray-400 mt-1">
              Routing & Allocations
            </Text>
          </View>
        </View>

        {loading ? (
          <View className="flex-1 items-center justify-center py-20">
            <ActivityIndicator size="large" color={Colors.actionPrimary} />
          </View>
        ) : roadmap.nodesById.size === 0 ? (
          <View className="flex-1 justify-center py-6">
            <TouchableOpacity
              onPress={() => openCoreNetworkModal()}
              activeOpacity={0.8}
              accessibilityRole="button"
              style={styles.emptyNodeCard}
              className="border-2 border-dashed border-border rounded-2xl p-6 bg-backgroundLight/50 items-center justify-center"
            >
              <View className="w-12 h-12 rounded-full bg-backgroundDark/5 items-center justify-center mb-4">
                <Plus size={24} stroke={Colors.textPrimary} strokeWidth={3} />
              </View>
              <Text className="text-sm font-black text-textPrimary uppercase tracking-wider text-center">
                Configure Core Network
              </Text>
              <Text className="text-xs font-bold text-textSecondary text-center leading-relaxed mt-2 max-w-[280px]">
                Route your cash inflows into the bank buckets you use for bills, savings, and everyday spending.
              </Text>
              <View className="flex-row items-center mt-6 bg-actionPrimary rounded-xl px-4 py-2 border border-borderLight">
                <Text className="text-[10px] font-black text-background uppercase tracking-widest mr-2">
                  Create First Node
                </Text>
                <ArrowRight size={12} stroke={Colors.background} strokeWidth={3} />
              </View>
            </TouchableOpacity>
          </View>
        ) : focusedNode ? (
          <View style={styles.roadmap}>
            <NetworkBreadcrumb path={path} canPickSource={canPickSource} onNavigate={navigate} />
            {renderCard(focusedNode, true)}
            {recipients.length > 0 ? (
              <>
                <View style={styles.handoff}>
                  <ArrowDown size={18} color={Colors.actionPrimaryDark} accessible={false} />
                  <Text accessibilityRole="header" style={styles.sectionTitle}>Routes to</Text>
                </View>
                <View style={styles.cards}>
                  {recipients.map((node) => renderCard(node))}
                </View>
              </>
            ) : (
              <Text style={styles.endOfRoute}>End of route</Text>
            )}
          </View>
        ) : (
          <View style={styles.cards}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Choose a source</Text>
            {roadmap.sources.map((node) => renderCard(node))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  roadmap: { gap: 12 },
  cards: { gap: 12 },
  navigation: { flexDirection: "row", alignItems: "center", gap: 4 },
  backButton: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
  },
  breadcrumb: { alignItems: "center", gap: 4 },
  crumbButton: { minWidth: 44, minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  crumbText: { maxWidth: 180, color: Colors.textSecondary, fontSize: 13, fontWeight: "600" },
  currentCrumb: { color: Colors.textPrimary, fontWeight: "800", paddingHorizontal: 8 },
  handoff: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 16, marginTop: 4 },
  sectionTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: "800" },
  endOfRoute: { color: Colors.textSecondary, fontSize: 13, marginTop: 4, marginLeft: 16 },
  emptyNodeCard: { minHeight: 280 },
});
