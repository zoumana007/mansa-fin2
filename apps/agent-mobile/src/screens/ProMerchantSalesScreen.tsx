import { colors, spacing, typography } from "@mansa/mobile-ui";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { ProMerchantOrdersScreen } from "./ProMerchantOrdersScreen";
import { ProMerchantQrScreen } from "./ProMerchantQrScreen";

export function ProMerchantSalesScreen(runtime: AgentRuntime) {
  const [view, setView] = useState<"ORDERS" | "QR">("ORDERS");
  return (
    <View style={styles.container}>
      <View style={styles.selector}>
        <SalesViewButton
          active={view === "ORDERS"}
          label="Commandes"
          onPress={() => {
            setView("ORDERS");
          }}
        />
        <SalesViewButton
          active={view === "QR"}
          label="Encaisser par QR"
          onPress={() => {
            setView("QR");
          }}
        />
      </View>
      <View style={styles.content}>
        {view === "ORDERS" ? (
          <ProMerchantOrdersScreen {...runtime} />
        ) : (
          <ProMerchantQrScreen {...runtime} />
        )}
      </View>
    </View>
  );
}

function SalesViewButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.button, active && styles.activeButton]}
    >
      <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  selector: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  button: { borderBottomColor: colors.border, borderBottomWidth: 2, padding: spacing.sm },
  activeButton: { borderBottomColor: colors.primary },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  activeLabel: { color: colors.primary },
});
