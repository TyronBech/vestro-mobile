import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Landmark } from "lucide-react-native";
import { Colors } from "../../constants/colors";
import type { CoreNetwork, MacroAsset } from "../types";
import { usesDarkNetworkLogoTile } from "../utils/network-roadmap";

function BankLogoTile({ asset }: { asset?: MacroAsset }) {
  const [failed, setFailed] = useState(false);
  const dark = usesDarkNetworkLogoTile(asset?.bankName);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.logoTile, dark && styles.darkLogoTile]}
    >
      {asset?.iconUrl && !failed ? (
        <Image
          source={{ uri: asset.iconUrl }}
          resizeMode="contain"
          style={styles.logo}
          accessible={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <Landmark size={19} color={dark ? Colors.white : Colors.textSecondary} />
      )}
    </View>
  );
}

type NetworkNodeCardProps = {
  node: CoreNetwork;
  asset?: MacroAsset;
  focused?: boolean;
  detached?: boolean;
  onOpen?: () => void;
  onEdit: (node: CoreNetwork) => void;
  onDelete: (id: string) => void;
};

const pesoFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

export function NetworkNodeCard({
  node,
  asset,
  focused,
  detached,
  onOpen,
  onEdit,
  onDelete,
}: NetworkNodeCardProps) {
  const bankName = asset?.bankName;
  const details = (
    <View style={styles.details}>
      <View style={styles.identity}>
        <BankLogoTile key={asset?.iconUrl ?? ""} asset={asset} />
        <Text style={styles.bankName}>{bankName || "Bank unavailable"}</Text>
      </View>
      <Text style={styles.title}>{node.name}</Text>
      {node.description ? <Text style={styles.secondary}>{node.description}</Text> : null}
      {node.type ? <Text style={styles.secondary}>{node.type.replace(/_/g, " ")}</Text> : null}
      {detached ? <Text style={styles.secondary}>Parent unavailable</Text> : null}
      <View style={styles.figures}>
        <Text style={styles.allocation}>{node.percentage}% of original inflow</Text>
        <Text style={styles.secondary}>Balance {pesoFormat.format(node.balance / 100)}</Text>
      </View>
    </View>
  );

  return (
    <View style={[styles.card, focused && styles.focusedCard]}>
      {onOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens this bank’s route"
          onPress={onOpen}
          style={({ pressed }) => [styles.body, pressed && styles.pressed]}
        >
          {details}
          <ChevronRight size={20} color={Colors.textSecondary} accessible={false} />
        </Pressable>
      ) : (
        <View style={styles.body}>{details}</View>
      )}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${node.name}`}
          onPress={() => onEdit(node)}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>Edit</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${node.name}`}
          onPress={() => onDelete(node.id)}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
        >
          <Text style={[styles.actionText, styles.deleteText]}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.backgroundLight,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  focusedCard: {
    backgroundColor: Colors.white,
    borderColor: Colors.actionPrimaryDark,
  },
  body: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 16,
    minHeight: 44,
  },
  details: { flex: 1, minWidth: 0, gap: 4 },
  identity: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 4 },
  logoTile: {
    width: 88,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.white,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 8,
  },
  darkLogoTile: { backgroundColor: Colors.backgroundDark, borderColor: Colors.backgroundDark },
  logo: { width: 72, height: 22 },
  bankName: { color: Colors.textSecondary, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  title: { color: Colors.textPrimary, fontSize: 18, fontWeight: "800" },
  secondary: { color: Colors.textSecondary, fontSize: 13, flexShrink: 1 },
  figures: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginTop: 6 },
  allocation: { color: Colors.actionPrimaryDark, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 4,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  actionButton: { minWidth: 44, minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  actionText: { color: Colors.textSecondary, fontSize: 13, fontWeight: "700" },
  deleteText: { color: Colors.actionPrimaryDark },
  pressed: { backgroundColor: Colors.borderLight },
});
