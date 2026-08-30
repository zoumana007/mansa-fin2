import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { getMerchantQrSummary } from "../api/merchant-activity";
import type { MerchantQrSummary, MerchantQrSummaryPeriod } from "../api/merchant-activity";

const periods: { label: string; value: MerchantQrSummaryPeriod }[] = [
  { label: "7 jours", value: "P7D" },
  { label: "30 jours", value: "P30D" },
  { label: "Cumul", value: "ALL" },
];

export function ProMerchantDashboardScreen({
  connectionState,
  onLogout,
  session,
}: AgentRuntime & {
  onLogout: () => Promise<void>;
}) {
  const merchant = session.merchant;
  const [summary, setSummary] = useState<MerchantQrSummary | null>(null);
  const [period, setPeriod] = useState<MerchantQrSummaryPeriod>("P30D");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (connectionState !== "online" || merchant === undefined) return;
    setLoading(true);
    setError(null);
    try {
      setSummary(await getMerchantQrSummary(session, period));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Résumé des encaissements indisponible.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, merchant, period, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (merchant === undefined)
    return <ContentState message="Aucun espace Commerce autorisé." state="error" />;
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
      <View style={styles.card}>
        <Text style={styles.label}>Encaissements QR confirmés</Text>
        <View style={styles.periods}>
          {periods.map((item) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: period === item.value }}
              key={item.value}
              onPress={() => {
                setPeriod(item.value);
                setSummary(null);
              }}
              style={[styles.period, period === item.value && styles.selectedPeriod]}
            >
              <Text style={[styles.periodText, period === item.value && styles.selectedPeriodText]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
        {connectionState !== "online" ? (
          <Text style={styles.detail}>Connexion requise pour charger les agrégats financiers.</Text>
        ) : summary === null ? (
          <ContentState
            message={loading ? "Chargement du résumé…" : "Résumé indisponible."}
            state={loading ? "loading" : "empty"}
          />
        ) : (
          <>
            <Text style={styles.value}>
              {formatMinorAmount(summary.confirmedAmount, summary.currencyCode)}
            </Text>
            <Text style={styles.detail}>
              {summary.confirmedReceiptCount} encaissement
              {summary.confirmedReceiptCount > 1 ? "s" : ""} confirmé
              {summary.confirmedReceiptCount > 1 ? "s" : ""}
            </Text>
            <Text style={styles.disclaimer}>
              Reçus QR confirmés sur la période sélectionnée — ce montant n’est ni un solde
              disponible ni le chiffre d’affaires commercial complet.
            </Text>
          </>
        )}
      </View>
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton
        accessibilityHint="Recharge le résumé des encaissements depuis le serveur"
        disabled={loading || connectionState !== "online"}
        onPress={() => void load()}
        variant="secondary"
      >
        {loading ? "Actualisation…" : "Actualiser le résumé"}
      </ActionButton>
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
  disclaimer: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  periods: { flexDirection: "row", gap: spacing.sm },
  period: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedPeriod: { backgroundColor: colors.primary, borderColor: colors.primary },
  periodText: { color: colors.textMuted, fontSize: typography.caption },
  selectedPeriodText: { color: colors.primaryText, fontWeight: "800" },
});
