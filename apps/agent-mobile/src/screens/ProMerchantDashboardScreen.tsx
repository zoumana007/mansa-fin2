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
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { getMerchantQrSummary } from "../api/merchant-activity";
import type { MerchantQrSummary } from "../api/merchant-activity";

export function ProMerchantDashboardScreen({
  connectionState,
  onLogout,
  session,
}: AgentRuntime & {
  onLogout: () => Promise<void>;
}) {
  const merchant = session.merchant;
  const [summary, setSummary] = useState<MerchantQrSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (connectionState !== "online" || merchant === undefined) return;
    setLoading(true);
    setError(null);
    try {
      setSummary(await getMerchantQrSummary(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Résumé des encaissements indisponible.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, merchant, session]);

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
              Cumul des reçus QR confirmés — ce montant n’est ni un solde disponible ni le chiffre
              d’affaires commercial complet.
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
});
