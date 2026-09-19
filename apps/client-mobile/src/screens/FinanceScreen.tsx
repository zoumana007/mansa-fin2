import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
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

export type FinanceView =
  "Wallet" | "Paiements" | "Budgets" | "Coffres" | "Crédit & Projets" | "Analyse";

const financeTheme = clientSpaceThemes.finance;
const financeViews = [
  { glyph: "◫", label: "Wallet" },
  { glyph: "⇄", label: "Paiements" },
  { glyph: "◎", label: "Budgets" },
  { glyph: "◇", label: "Coffres" },
  { glyph: "↗", label: "Crédit & Projets" },
  { glyph: "▥", label: "Analyse" },
] as const satisfies readonly { glyph: string; label: FinanceView }[];

export function FinanceScreen({
  initialView = "Wallet",
  viewRequestKey,
  ...runtime
}: ClientRuntime & { initialView?: FinanceView; viewRequestKey?: number }) {
  const [view, setView] = useState<FinanceView>(initialView);
  const [capabilities, setCapabilities] = useState<Record<string, ClientCapabilityDecision>>({});
  const [spendingSummary, setSpendingSummary] = useState<ClientSpendingCategoryTotal[]>([]);
  const [periodComparison, setPeriodComparison] = useState<ClientSpendingPeriodComparison[]>([]);
  const [merchantSummary, setMerchantSummary] = useState<ClientMerchantSpendingTotal[]>([]);
  const [subscriptionCandidates, setSubscriptionCandidates] = useState<
    ClientSubscriptionCandidate[]
  >([]);
  const [unusualSpending, setUnusualSpending] = useState<ClientUnusualMerchantSpending[]>([]);

  useEffect(() => {
    setView(initialView);
  }, [initialView, viewRequestKey]);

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
      <ScrollView
        accessibilityRole="tablist"
        contentContainerStyle={styles.switcher}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {financeViews.map((item) => (
          <MotionPressable
            accessibilityLabel={item.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === item.label }}
            key={item.label}
            onPress={() => {
              setView(item.label);
            }}
            style={[styles.option, view === item.label ? styles.selected : null]}
          >
            <Text style={[styles.optionGlyph, view === item.label ? styles.selectedText : null]}>
              {item.glyph}
            </Text>
            <Text style={[styles.text, view === item.label ? styles.selectedText : null]}>
              {item.label}
            </Text>
          </MotionPressable>
        ))}
      </ScrollView>
      <View style={styles.content}>
        {view === "Analyse" ? (
          <FinanceAnalysisScreen
            decision={capabilities.spendingAnalysis}
            merchantSummary={merchantSummary}
            periodComparison={periodComparison}
            spendingSummary={spendingSummary}
            subscriptionCandidates={subscriptionCandidates}
            unusualSpending={unusualSpending}
          />
        ) : view === "Wallet" ? (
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
    </View>
  );
}

function FinanceAnalysisScreen({
  decision,
  merchantSummary,
  periodComparison,
  spendingSummary,
  subscriptionCandidates,
  unusualSpending,
}: {
  decision: ClientCapabilityDecision | undefined;
  merchantSummary: ClientMerchantSpendingTotal[];
  periodComparison: ClientSpendingPeriodComparison[];
  spendingSummary: ClientSpendingCategoryTotal[];
  subscriptionCandidates: ClientSubscriptionCandidate[];
  unusualSpending: ClientUnusualMerchantSpending[];
}) {
  if (decision === undefined) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.analysisState}>
        <Text style={styles.summaryText}>Chargement de l’analyse…</Text>
      </View>
    );
  }
  if (!decision.visible || !decision.allowed) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.analysisState}>
        <Text style={styles.summaryText}>
          {decision.clientMessage ?? "L’analyse financière n’est pas disponible pour votre compte."}
        </Text>
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.analysisContent}>
      <GlassPanel accentColor={financeTheme.accent} style={styles.summary}>
        <Text accessibilityRole="header" style={styles.summaryTitle}>
          Analyse financière
        </Text>
        <Text style={styles.summaryText}>
          Synthèses calculées à partir de vos opérations catégorisées.
        </Text>
      </GlassPanel>
      <GlassPanel style={styles.summary}>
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
      </GlassPanel>
      {periodComparison.length === 0 ? null : (
        <GlassPanel style={styles.summary}>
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
        </GlassPanel>
      )}
      {merchantSummary.length === 0 ? null : (
        <GlassPanel style={styles.summary}>
          <Text style={styles.summaryTitle}>Dépenses chez les marchands Mansa</Text>
          {merchantSummary.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              {item.merchantName} · {formatMinorAmount(item.amount, item.currencyCode)}
            </Text>
          ))}
        </GlassPanel>
      )}
      {subscriptionCandidates.length === 0 ? null : (
        <GlassPanel style={styles.summary}>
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
        </GlassPanel>
      )}
      {unusualSpending.length === 0 ? null : (
        <GlassPanel accentColor={colors.warning} style={styles.summary}>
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
        </GlassPanel>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  switcher: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  option: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selected: { backgroundColor: financeTheme.glow, borderColor: financeTheme.accent },
  optionGlyph: { color: colors.textMuted, fontSize: typography.body, fontWeight: "800" },
  text: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  selectedText: { color: financeTheme.accent, fontWeight: "800" },
  analysisContent: { gap: spacing.md, padding: spacing.md },
  analysisState: { flex: 1, justifyContent: "center", padding: spacing.lg },
  summary: {
    gap: spacing.xs,
    margin: spacing.md,
  },
  summaryTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  summaryText: { color: colors.textMuted, fontSize: typography.caption },
});
