import { useState } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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
  expectedBalanceCents: number | null;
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
  expectedBalanceCents,
  focused,
  detached,
  onOpen,
  onEdit,
  onDelete,
}: NetworkNodeCardProps) {
  const bankName = asset?.bankName || "Bank unavailable";
  const figures = [
    { label: "of original inflow", value: `${node.percentage}%`, valueStyle: styles.allocationValue },
    { label: "Balance", value: pesoFormat.format(node.balance / 100) },
    {
      label: "Expected balance",
      value: expectedBalanceCents === null ? "—" : pesoFormat.format(expectedBalanceCents / 100),
    },
  ];
  const details = (
    <>
      <View style={styles.identity}>
        <BankLogoTile key={asset?.iconUrl ?? ""} asset={asset} />
        <Text accessibilityLabel={`${node.name}, ${bankName}`} style={styles.title}>{node.name}</Text>
        {onOpen && <ChevronRight size={20} color={Colors.textSecondary} accessible={false} />}
      </View>
      {(node.type || node.description || detached) && (
        <View style={styles.metadata}>
          {node.type ? <Text style={styles.type}>{node.type.replace(/_/g, " ")}</Text> : null}
          {node.description ? <Text style={styles.secondary}>{node.description}</Text> : null}
          {detached ? <Text style={styles.secondary}>Parent unavailable</Text> : null}
        </View>
      )}
      <View style={styles.figures}>
        {figures.map(({ label, value, valueStyle }) => (
          <View key={label} style={styles.figure}>
            <Text
              accessibilityLabel={value === "—" ? "Unavailable" : undefined}
              style={[styles.figureValue, valueStyle]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {value}
            </Text>
            <Text style={styles.figureLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </>
  );

  return (
    <View style={[styles.card, focused && styles.focusedCard]}>
      {onOpen ? (
        <TouchableOpacity
          activeOpacity={0.72}
          accessibilityRole="button"
          accessibilityHint="Opens this route"
          onPress={onOpen}
          style={styles.body}
        >
          {details}
        </TouchableOpacity>
      ) : (
        <View style={styles.body}>{details}</View>
      )}
      <View style={styles.actions}>
        <TouchableOpacity
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${node.name}`}
          onPress={() => onEdit(node)}
          style={styles.actionButton}
        >
          <Text style={styles.actionText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${node.name}`}
          onPress={() => onDelete(node.id)}
          style={styles.actionButton}
        >
          <Text style={[styles.actionText, styles.deleteText]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  focusedCard: { borderColor: Colors.actionPrimaryDark },
  body: {
    padding: 16,
    gap: 12,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoTile: {
    width: 64,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.backgroundLight,
    borderColor: Colors.borderLight,
    borderWidth: 1,
    borderRadius: 10,
  },
  darkLogoTile: { backgroundColor: Colors.backgroundDark, borderColor: Colors.backgroundDark },
  logo: { width: 52, height: 24 },
  title: { flex: 1, minWidth: 0, color: Colors.textPrimary, fontSize: 18, fontWeight: "800" },
  metadata: { gap: 4 },
  type: { color: Colors.textSecondary, fontSize: 12, fontWeight: "700", letterSpacing: 0.5 },
  secondary: { color: Colors.textSecondary, fontSize: 13 },
  figures: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: Colors.backgroundLight,
  },
  figure: { flex: 1, minWidth: 0, justifyContent: "space-between", gap: 2 },
  figureLabel: { color: Colors.textSecondary, fontSize: 11 },
  figureValue: { color: Colors.textPrimary, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  allocationValue: { color: Colors.actionPrimaryDark },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 4,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  actionButton: { minWidth: 64, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  actionText: { color: Colors.textPrimary, fontSize: 14, fontWeight: "700" },
  deleteText: { color: Colors.actionPrimaryDark },
});
