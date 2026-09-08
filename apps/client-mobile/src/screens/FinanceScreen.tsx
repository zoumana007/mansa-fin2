import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { colors, spacing, typography } from "../theme/tokens";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { WalletHistoryScreen } from "./WalletHistoryScreen";

type FinanceView = "Wallet" | "Paiements";

export function FinanceScreen(runtime: ClientRuntime) {
  const [view, setView] = useState<FinanceView>("Wallet");
  return (
    <View style={styles.container}>
      <View accessibilityRole="tablist" style={styles.switcher}>
        {(["Wallet", "Paiements"] as const).map((item) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: view === item }}
            key={item}
            onPress={() => {
              setView(item);
            }}
            style={[styles.option, view === item && styles.selected]}
          >
            <Text style={[styles.text, view === item && styles.selectedText]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.content}>
        {view === "Wallet" ? (
          <WalletHistoryScreen {...runtime} onBack={() => undefined} showBack={false} />
        ) : (
          <PaymentHistoryScreen {...runtime} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  switcher: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  option: { flex: 1, padding: spacing.sm },
  selected: { borderBottomColor: colors.primary, borderBottomWidth: 2 },
  text: { color: colors.textMuted, fontSize: typography.body, textAlign: "center" },
  selectedText: { color: colors.primary, fontWeight: "800" },
});
