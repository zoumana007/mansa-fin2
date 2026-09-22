import { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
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
import { formatMinorAmount, getWalletSnapshot, type WalletBalance } from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import { BudgetsScreen } from "./BudgetsScreen";
import { SavingsVaultsScreen } from "./SavingsVaultsScreen";
import { CreditScreen } from "./CreditScreen";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";

export type FinanceView =
  | "Aperçu"
  | "Wallet"
  | "Paiements"
  | "Budgets"
  | "Coffres"
  | "Crédit & Projets"
  | "Analyse";

const financeTheme = clientSpaceThemes.finance;
const financeViews = [
  { icon: "finance", label: "Aperçu" },
  { icon: "finance", label: "Wallet" },
  { icon: "cards", label: "Paiements" },
  { icon: "activity", label: "Budgets" },
  { icon: "services", label: "Coffres" },
  { icon: "plus", label: "Crédit & Projets" },
  { icon: "activity", label: "Analyse" },
] as const satisfies readonly { icon: MansaIconName; label: FinanceView }[];

export function FinanceScreen({
  initialView = "Wallet",
  viewRequestKey,
  ...runtime
}: ClientRuntime & { initialView?: FinanceView; viewRequestKey?: number }) {
  const [view, setView] = useState<FinanceView>(initialView);
  const [viewPickerOpen, setViewPickerOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState<WalletBalance | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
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

  useEffect(() => {
    void loadBalanceVisibility()
      .then(setBalanceVisible)
      .catch(() => setBalanceVisible(true));
  }, []);

  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online") {
      setWalletBalance(null);
      return;
    }
    let cancelled = false;
    void getWalletSnapshot(runtime.session)
      .then((snapshot) => {
        if (!cancelled) setWalletBalance(snapshot.balance);
      })
      .catch(() => {
        if (!cancelled) setWalletBalance(null);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session]);

  return (
    <View style={styles.container}>
      <View style={styles.pageHeader}>
        <View>
          <Text style={styles.eyebrow}>FINANCES</Text>
          <Text accessibilityRole="header" style={styles.pageTitle}>
            {view}
          </Text>
        </View>
        <MotionPressable
          accessibilityHint="Ouvre les espaces Finance"
          accessibilityLabel="Choisir un espace Finance"
          onPress={() => setViewPickerOpen(true)}
          style={styles.switcherButton}
        >
          <MansaIcon color={financeTheme.accent} name="chevronDown" size={19} />
          <Text style={styles.switcherButtonText}>Espaces</Text>
        </MotionPressable>
      </View>
      <View style={styles.content}>
        {view === "Aperçu" ? (
          <FinanceOverview
            capabilities={capabilities}
            balanceVisible={balanceVisible}
            onOpen={setView}
            onSetBalanceVisible={(visible) => {
              setBalanceVisible(visible);
              void saveBalanceVisibility(visible).catch(() => {
                // The display remains private for the current session even if persistence fails.
              });
            }}
            spendingSummary={spendingSummary}
            walletBalance={walletBalance}
          />
        ) : view === "Analyse" ? (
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
      <Modal
        animationType="slide"
        onRequestClose={() => setViewPickerOpen(false)}
        presentationStyle="pageSheet"
        transparent={false}
        visible={viewPickerOpen}
      >
        <View style={styles.pickerPage}>
          <View style={styles.pickerHeader}>
            <View>
              <Text style={styles.eyebrow}>FINANCES</Text>
              <Text accessibilityRole="header" style={styles.pickerTitle}>
                Choisir un espace
              </Text>
            </View>
            <MotionPressable
              accessibilityLabel="Fermer"
              onPress={() => setViewPickerOpen(false)}
              style={styles.closeButton}
            >
              <MansaIcon color={colors.text} name="close" size={19} />
            </MotionPressable>
          </View>
          <ScrollView accessibilityRole="tablist" contentContainerStyle={styles.pickerContent}>
            {financeViews.map((item) => {
              const selected = view === item.label;
              return (
                <MotionPressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  key={item.label}
                  onPress={() => {
                    setView(item.label);
                    setViewPickerOpen(false);
                  }}
                  style={[styles.pickerOption, selected ? styles.pickerOptionSelected : null]}
                >
                  <View style={styles.pickerOptionIcon}>
                    <MansaIcon
                      color={selected ? financeTheme.accent : colors.textMuted}
                      name={item.icon}
                      size={21}
                    />
                  </View>
                  <View style={styles.pickerOptionCopy}>
                    <Text style={[styles.pickerOptionTitle, selected ? styles.selectedText : null]}>
                      {item.label}
                    </Text>
                    <Text style={styles.pickerOptionDescription}>
                      {financeViewDescriptions[item.label]}
                    </Text>
                  </View>
                  {selected ? <Text style={styles.currentLabel}>Ouvert</Text> : null}
                </MotionPressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const financeViewDescriptions: Record<FinanceView, string> = {
  Aperçu: "Vue générale de vos finances et accès aux parcours.",
  Wallet: "Solde, devises et historique de vos comptes.",
  Paiements: "Paiements et reçus liés à vos opérations.",
  Budgets: "Suivi des enveloppes et objectifs de dépense.",
  Coffres: "Épargne, objectifs et règles de contribution.",
  "Crédit & Projets": "Disponibilité du crédit et projets personnels.",
  Analyse: "Tendances, catégories et alertes de dépense.",
};

function FinanceOverview({
  capabilities,
  balanceVisible,
  onOpen,
  onSetBalanceVisible,
  spendingSummary,
  walletBalance,
}: {
  capabilities: Record<string, ClientCapabilityDecision>;
  balanceVisible: boolean;
  onOpen: (view: FinanceView) => void;
  onSetBalanceVisible: (visible: boolean) => void;
  spendingSummary: ClientSpendingCategoryTotal[];
  walletBalance: WalletBalance | null;
}) {
  const spendingTotal = spendingSummary.reduce(
    (total, item) => total + BigInt(item.amount),
    0n,
  );
  const spendingCurrency = spendingSummary[0]?.currencyCode ?? null;
  const displayAmount = (amount: string, currencyCode: string) =>
    balanceVisible ? formatMinorAmount(amount, currencyCode) : "••••••";
  const entries: {
    description: string;
    icon: MansaIconName;
    label: FinanceView;
    status?: string | undefined;
  }[] = [
    {
      label: "Wallet",
      icon: "finance",
      description: "Comptes, devises, solde comptable et opérations.",
    },
    {
      label: "Paiements",
      icon: "cards",
      description: "Paiements, reçus et informations associées.",
    },
    {
      label: "Budgets",
      icon: "activity",
      description: "Enveloppes, consommation et alertes de période.",
      status: capabilities[CLIENT_CAPABILITY_KEYS.budgets]?.clientMessage ?? undefined,
    },
    {
      label: "Coffres",
      icon: "services",
      description: "Épargne, objectifs, retraits et règles consenties.",
      status: capabilities[CLIENT_CAPABILITY_KEYS.savingsVaults]?.clientMessage ?? undefined,
    },
    {
      label: "Analyse",
      icon: "activity",
      description: "Catégories, tendances, abonnements et anomalies.",
      status: capabilities[CLIENT_CAPABILITY_KEYS.spendingAnalysis]?.clientMessage ?? undefined,
    },
    {
      label: "Crédit & Projets",
      icon: "plus",
      description: "Projets personnels et information crédit selon disponibilité réelle.",
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.overviewContent}>
      <GlassPanel accentColor={financeTheme.accent} style={styles.balancePanel}>
        <View style={styles.balancePanelHeader}>
          <Text style={styles.balanceLabel}>SOLDE DISPONIBLE</Text>
          <GlassActionButton
            accentColor={financeTheme.accent}
            accessibilityHint="Masque ou affiche les montants sur cet appareil"
            accessibilityLabel={balanceVisible ? "Masquer les montants" : "Afficher les montants"}
            onPress={() => onSetBalanceVisible(!balanceVisible)}
          >
            <MansaIcon color={financeTheme.accent} name={balanceVisible ? "eyeOff" : "eye"} />
          </GlassActionButton>
        </View>
        {walletBalance === null ? (
          <Text style={styles.balanceUnavailable}>Le solde apparaît après synchronisation sécurisée.</Text>
        ) : (
          <>
            <Text style={styles.balanceValue}>
              {displayAmount(walletBalance.availableBalance, walletBalance.currencyCode)}
            </Text>
            <View style={styles.balanceDetails}>
              <Text style={styles.balanceDetail}>
                Comptable {displayAmount(walletBalance.accountingBalance, walletBalance.currencyCode)}
              </Text>
              <Text style={styles.balanceDetail}>
                Réservé {displayAmount(walletBalance.reservedBalance, walletBalance.currencyCode)}
              </Text>
            </View>
          </>
        )}
        <MotionPressable
          accessibilityLabel="Ouvrir le wallet"
          onPress={() => onOpen("Wallet")}
          style={styles.balanceAction}
        >
          <Text style={styles.balanceActionText}>Voir le wallet</Text>
          <MansaIcon color={financeTheme.accent} name="chevronDown" size={18} />
        </MotionPressable>
      </GlassPanel>

      <View style={styles.overviewHeading}>
        <Text accessibilityRole="header" style={styles.overviewTitle}>Gérer mes finances</Text>
        {spendingCurrency === null ? null : (
          <Text style={styles.overviewSubtitle}>
            Dépenses catégorisées : {displayAmount(spendingTotal.toString(), spendingCurrency)}
          </Text>
        )}
      </View>

      <View style={styles.overviewGrid}>
        {entries.map((entry) => (
          <MotionPressable
            accessibilityLabel={`Ouvrir ${entry.label}`}
            key={entry.label}
            onPress={() => onOpen(entry.label)}
            style={styles.overviewEntry}
          >
            <View style={styles.overviewEntryIcon}>
              <MansaIcon color={financeTheme.accent} name={entry.icon} size={21} />
            </View>
            <View style={styles.overviewEntryCopy}>
              <Text style={styles.overviewEntryTitle}>{entry.label}</Text>
              <Text numberOfLines={2} style={styles.overviewEntryDescription}>
                {entry.status ?? entry.description}
              </Text>
            </View>
          </MotionPressable>
        ))}
      </View>
    </ScrollView>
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
  pageHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  eyebrow: { color: colors.textMuted, fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  pageTitle: { color: colors.text, fontSize: typography.title, fontWeight: "800", marginTop: 2 },
  switcherButton: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
  },
  switcherButtonText: { color: financeTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  selectedText: { color: financeTheme.accent, fontWeight: "800" },
  pickerPage: { backgroundColor: colors.background, flex: 1 },
  pickerHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    padding: spacing.lg,
  },
  pickerTitle: { color: colors.text, fontSize: typography.title, fontWeight: "800", marginTop: 3 },
  closeButton: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  pickerContent: { gap: spacing.sm, padding: spacing.lg, paddingTop: spacing.sm },
  pickerOption: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 80,
    padding: spacing.md,
  },
  pickerOptionSelected: { backgroundColor: financeTheme.glow, borderColor: financeTheme.accent },
  pickerOptionIcon: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  pickerOptionCopy: { flex: 1, gap: 3 },
  pickerOptionTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  pickerOptionDescription: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  currentLabel: { color: financeTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  overviewContent: { gap: spacing.md, padding: spacing.md, paddingBottom: spacing.xl },
  balancePanel: { gap: spacing.sm, padding: spacing.lg },
  balancePanelHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  balanceLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  balanceValue: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  balanceUnavailable: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  balanceDetails: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  balanceDetail: { color: colors.textMuted, fontSize: typography.caption },
  balanceAction: { alignItems: "center", flexDirection: "row", gap: spacing.xs, marginTop: spacing.xs },
  balanceActionText: { color: financeTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  overviewHeading: { gap: 3, paddingHorizontal: spacing.xs },
  overviewTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  overviewSubtitle: { color: colors.textMuted, fontSize: typography.caption },
  overviewGrid: { gap: spacing.sm },
  overviewEntry: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 78,
    padding: spacing.md,
  },
  overviewEntryIcon: {
    alignItems: "center",
    backgroundColor: financeTheme.glow,
    borderRadius: radius.pill,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  overviewEntryCopy: { flex: 1, gap: 3 },
  overviewEntryTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  overviewEntryDescription: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  analysisContent: { gap: spacing.md, padding: spacing.md },
  analysisState: { flex: 1, justifyContent: "center", padding: spacing.lg },
  summary: {
    gap: spacing.xs,
    margin: spacing.md,
  },
  summaryTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  summaryText: { color: colors.textMuted, fontSize: typography.caption },
});
