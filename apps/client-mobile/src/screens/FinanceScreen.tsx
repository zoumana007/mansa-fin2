import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapability, type ClientCapabilityDecision } from "../api/capabilities";
import { colors, spacing, typography } from "../theme/tokens";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { WalletHistoryScreen } from "./WalletHistoryScreen";

type FinanceView = "Wallet" | "Paiements";

export function FinanceScreen(runtime: ClientRuntime) {
  const [view, setView] = useState<FinanceView>("Wallet");
  const [capabilities, setCapabilities] = useState<Record<string, ClientCapabilityDecision>>({});
  useEffect(() => {
    const session = runtime.session;
    if (session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    void Promise.all(["budgets", "savingsVaults", "spendingAnalysis"].map(async (key) => [key, await getClientCapability(session, key)] as const))
      .then((entries) => { if (!cancelled) setCapabilities(Object.fromEntries(entries)); })
      .catch(() => { if (!cancelled) setCapabilities({}); });
    return () => { cancelled = true; };
  }, [runtime.connectionState, runtime.session]);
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
      <View accessibilityRole="list" style={styles.capabilityRow}>
        <FinanceCapabilityCard decision={capabilities.budgets} label="Budgets" />
        <FinanceCapabilityCard decision={capabilities.savingsVaults} label="Coffres" />
        <FinanceCapabilityCard decision={capabilities.spendingAnalysis} label="Analyse" />
      </View>
    </View>
  );
}

function FinanceCapabilityCard({ decision, label }: { decision: ClientCapabilityDecision | undefined; label: string }) {
  const available = decision?.allowed === true && decision.visible;
  return <View accessibilityLabel={`${label} : ${available ? "disponible" : "indisponible"}`} style={styles.capabilityCard}>
    <Text style={styles.capabilityLabel}>{label}</Text>
    <Text style={styles.capabilityState}>{available ? "Disponible" : "Bientôt disponible"}</Text>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  switcher: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  option: { flex: 1, padding: spacing.sm },
  selected: { borderBottomColor: colors.primary, borderBottomWidth: 2 },
  text: { color: colors.textMuted, fontSize: typography.body, textAlign: "center" },
  selectedText: { color: colors.primary, fontWeight: "800" },
  capabilityRow: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  capabilityCard: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: 16, borderWidth: 1, flex: 1, gap: spacing.xs, padding: spacing.sm },
  capabilityLabel: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  capabilityState: { color: colors.textMuted, fontSize: typography.caption },
});
