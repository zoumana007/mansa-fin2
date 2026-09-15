import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { colors, spacing, typography } from "../theme/tokens";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { WalletHistoryScreen } from "./WalletHistoryScreen";
import {
  getClientMerchantSpendingSummary,
  getClientSpendingPeriodComparison,
  getClientSpendingSummary,
  getClientSubscriptionCandidates,
  getClientUnusualMerchantSpending,
  type ClientMerchantSpendingTotal,
  type ClientSpendingCategoryTotal,
  type ClientSpendingPeriodComparison,
  type ClientSubscriptionCandidate,
  type ClientUnusualMerchantSpending,
} from "../api/transaction-categories";
import { formatMinorAmount } from "../api/wallet";
import { BudgetsScreen } from "./BudgetsScreen";
import { SavingsVaultsScreen } from "./SavingsVaultsScreen";
import { CreditScreen } from "./CreditScreen";

type FinanceView = "Wallet" | "Paiements" | "Budgets" | "Coffres" | "Crédit & Projets";

export function FinanceScreen(runtime: ClientRuntime) {
  const [view, setView] = useState<FinanceView>("Wallet");
  const [capabilities, setCapabilities] = useState<Record<string, ClientCapabilityDecision>>({});
  const [spendingSummary, setSpendingSummary] = useState<ClientSpendingCategoryTotal[]>([]);
  const [periodComparison, setPeriodComparison] = useState<ClientSpendingPeriodComparison[]>([]);
  const [merchantSummary, setMerchantSummary] = useState<ClientMerchantSpendingTotal[]>([]);
  const [subscriptionCandidates, setSubscriptionCandidates] = useState<
    ClientSubscriptionCandidate[]
  >([]);
  const [unusualSpending, setUnusualSpending] = useState<ClientUnusualMerchantSpending[]>([]);
  useEffect(() => {
    const session = runtime.session;
    if (session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    void getClientCapabilities(session, [
      CLIENT_CAPABILITY_KEYS.budgets,
      CLIENT_CAPABILITY_KEYS.savingsVaults,
      CLIENT_CAPABILITY_KEYS.spendingAnalysis,
    ])
      .then((entries) => {
        if (!cancelled) setCapabilities(entries);
      })
      .catch(() => {
        if (!cancelled) setCapabilities({});
      });
    void getClientSpendingSummary(session)
      .then((summary) => {
        if (!cancelled) setSpendingSummary(summary);
      })
      .catch(() => {
        if (!cancelled) setSpendingSummary([]);
      });
    void getClientSpendingPeriodComparison(session)
      .then((comparison) => {
        if (!cancelled) setPeriodComparison(comparison);
      })
      .catch(() => {
        if (!cancelled) setPeriodComparison([]);
      });
    void getClientMerchantSpendingSummary(session)
      .then((summary) => {
        if (!cancelled) setMerchantSummary(summary);
      })
      .catch(() => {
        if (!cancelled) setMerchantSummary([]);
      });
    void getClientSubscriptionCandidates(session)
      .then((candidates) => {
        if (!cancelled) setSubscriptionCandidates(candidates);
      })
      .catch(() => {
        if (!cancelled) setSubscriptionCandidates([]);
      });
    void getClientUnusualMerchantSpending(session)
      .then((items) => {
        if (!cancelled) setUnusualSpending(items);
      })
      .catch(() => {
        if (!cancelled) setUnusualSpending([]);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session]);
  return (
    <View style={styles.container}>
      <View accessibilityRole="tablist" style={styles.switcher}>
        {(["Wallet", "Paiements", "Budgets", "Coffres", "Crédit & Projets"] as const).map((item) => (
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
        ) : view === "Paiements" ? (
          <PaymentHistoryScreen {...runtime} />
        ) : view === "Budgets" ? (
          <BudgetsScreen {...runtime} />
        ) : view === "Coffres" ? (
          <SavingsVaultsScreen {...runtime} />
        ) : (
          <CreditScreen {...runtime} />
        )}
      </View>
      <View accessibilityRole="list" style={styles.capabilityRow}>
        <FinanceCapabilityCard decision={capabilities.budgets} label="Budgets" />
        <FinanceCapabilityCard decision={capabilities.savingsVaults} label="Coffres" />
        <FinanceCapabilityCard decision={capabilities.spendingAnalysis} label="Analyse" />
      </View>
      {capabilities.spendingAnalysis?.allowed !== true ? null : (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Dépenses catégorisées</Text>
          {spendingSummary.length === 0 ? (
            <Text style={styles.summaryText}>Aucune dépense catégorisée pour le moment.</Text>
          ) : (
            spendingSummary.map((item) => (
              <Text key={`${item.category}-${item.currencyCode}`} style={styles.summaryText}>
                {item.category} · {formatMinorAmount(item.amount, item.currencyCode)}
              </Text>
            ))
          )}
        </View>
      )}
      {capabilities.spendingAnalysis?.allowed !== true || periodComparison.length === 0 ? null : (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Évolution des dépenses</Text>
          {periodComparison.map((item) => (
            <View key={item.currencyCode}>
              <Text style={styles.summaryText}>
                30 derniers jours : {formatMinorAmount(item.currentAmount, item.currencyCode)} ·
                période précédente : {formatMinorAmount(item.previousAmount, item.currencyCode)} ·
                écart : {item.differenceAmount.startsWith("-") ? "−" : "+"}
                {formatMinorAmount(
                  item.differenceAmount.startsWith("-")
                    ? item.differenceAmount.slice(1)
                    : item.differenceAmount,
                  item.currencyCode,
                )}
              </Text>
              <Text style={styles.summaryText}>
                Moyenne par jour : {formatMinorAmount(item.averageDailyAmount, item.currencyCode)}{" "}
                (arrondie à l’unité mineure)
              </Text>
            </View>
          ))}
        </View>
      )}
      {capabilities.spendingAnalysis?.allowed !== true || merchantSummary.length === 0 ? null : (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Dépenses chez les marchands Mansa</Text>
          {merchantSummary.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              {item.merchantName} · {formatMinorAmount(item.amount, item.currencyCode)}
            </Text>
          ))}
        </View>
      )}
      {capabilities.spendingAnalysis?.allowed !== true ||
      subscriptionCandidates.length === 0 ? null : (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Abonnements détectés</Text>
          <Text style={styles.summaryText}>
            Estimations basées sur des paiements mensuels répétés.
          </Text>
          {subscriptionCandidates.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              {item.merchantName} · {formatMinorAmount(item.amount, item.currencyCode)} · prochain
              passage estimé le {new Date(item.nextExpectedAt).toLocaleDateString()}
            </Text>
          ))}
        </View>
      )}
      {capabilities.spendingAnalysis?.allowed !== true || unusualSpending.length === 0 ? null : (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Dépenses inhabituelles détectées</Text>
          <Text style={styles.summaryText}>
            Estimation basée sur vos trois paiements précédents chez le même marchand.
          </Text>
          {unusualSpending.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              {item.merchantName} · {formatMinorAmount(item.amount, item.currencyCode)} au lieu
              d’environ {formatMinorAmount(item.typicalAmount, item.currencyCode)}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function FinanceCapabilityCard({
  decision,
  label,
}: {
  decision: ClientCapabilityDecision | undefined;
  label: string;
}) {
  const available = decision?.allowed === true && decision.visible;
  return (
    <View
      accessibilityLabel={`${label} : ${available ? "disponible" : "indisponible"}`}
      style={styles.capabilityCard}
    >
      <Text style={styles.capabilityLabel}>{label}</Text>
      <Text style={styles.capabilityState}>{available ? "Disponible" : "Bientôt disponible"}</Text>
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
  capabilityRow: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  capabilityCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    gap: spacing.xs,
    padding: spacing.sm,
  },
  capabilityLabel: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  capabilityState: { color: colors.textMuted, fontSize: typography.caption },
  summary: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: spacing.xs,
    margin: spacing.md,
    padding: spacing.md,
  },
  summaryTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  summaryText: { color: colors.textMuted, fontSize: typography.caption },
});
