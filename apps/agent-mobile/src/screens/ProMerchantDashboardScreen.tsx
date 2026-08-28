import { ActionButton, colors, radius, spacing, typography } from "@mansa/mobile-ui";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { MerchantSpace } from "../api/agent-session";

export function ProMerchantDashboardScreen({
  merchant,
  onLogout,
}: {
  merchant: MerchantSpace;
  onLogout: () => Promise<void>;
}) {
  const ready = merchant.status === "ACTIVE" && merchant.kybStatus === "APPROVED";
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        MANSA Pro
      </Text>
      <View style={styles.card}>
        <Text style={styles.label}>Espace Commerce</Text>
        <Text style={styles.value}>{merchant.tradeName}</Text>
        <Text style={ready ? styles.ready : styles.warning}>
          {ready ? "Activé" : `Accès limité — ${merchant.status} / KYB ${merchant.kybStatus}`}
        </Text>
        <Text style={styles.detail}>Devise opérationnelle : {merchant.currencyCode}</Text>
      </View>
      <Text style={styles.detail}>
        Les ventes et règlements apparaîtront ici uniquement depuis les données autoritatives du
        commerce. Aucune donnée de démonstration n’est affichée.
      </Text>
      <ActionButton
        accessibilityHint="Efface la session MANSA Pro de cet appareil"
        onPress={() => void onLogout()}
        variant="secondary"
      >
        Se déconnecter
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  value: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  ready: { color: colors.focus, fontSize: typography.body, fontWeight: "700" },
  warning: { color: colors.danger, fontSize: typography.body, fontWeight: "700" },
  detail: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
