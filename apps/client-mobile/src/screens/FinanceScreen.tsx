import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { WalletHistoryScreen } from "./WalletHistoryScreen";
import {
  decideClientSubscriptionCandidate,
  getClientSubscriptionOverview,
  getClientSubscriptionPriceChanges,
  getClientMerchantSpendingSummary,
  getClientSpendingPeriodComparison,
  getClientSpendingSummary,
  getClientSubscriptionCandidates,
  getClientUnusualMerchantSpending,
  type ClientMerchantSpendingTotal,
  type ClientSpendingCategoryTotal,
  type ClientSpendingPeriodComparison,
  type ClientSubscriptionCandidate,
  type ClientSubscriptionOverview,
  type ClientSubscriptionPriceChange,
  type ClientUnusualMerchantSpending,
} from "../api/transaction-categories";
import {
  formatMinorAmount,
  formatWalletAmount,
  getWalletSnapshot,
  type WalletBalance,
} from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import { BudgetsScreen } from "./BudgetsScreen";
import { SavingsVaultsScreen } from "./SavingsVaultsScreen";
import { CreditScreen } from "./CreditScreen";
import { TontineScreen } from "./TontineScreen";
import { ClientSubscriptionsScreen } from "./ClientSubscriptionsScreen";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";

function formatBasisPoints(value: string) {
  try {
    const amount = BigInt(value);
    const whole = amount / 100n;
    const fraction = (amount % 100n).toString().padStart(2, "0");
    return `${whole.toString()},${fraction} %`;
  } catch {
    return "hausse non chiffrée";
  }
}

export type FinanceView =
  | "Aperçu"
  | "Wallet"
  | "Paiements"
  | "Budgets"
  | "Coffres"
  | "Crédit & Projets"
  | "Analyse"
  | "Abonnements"
  | "Marchés"
  | "Tontine";

const financeTheme = clientSpaceThemes.finance;
export function FinanceScreen({
  initialView = "Wallet",
  viewRequestKey,
  ...runtime
}: ClientRuntime & { initialView?: FinanceView; viewRequestKey?: number }) {
  const [view, setView] = useState<FinanceView>(initialView);
  const [walletBalance, setWalletBalance] = useState<WalletBalance | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [capabilities, setCapabilities] = useState<Record<string, ClientCapabilityDecision>>({});
  const [spendingSummary, setSpendingSummary] = useState<ClientSpendingCategoryTotal[]>([]);
  const [periodComparison, setPeriodComparison] = useState<ClientSpendingPeriodComparison[]>([]);
  const [merchantSummary, setMerchantSummary] = useState<ClientMerchantSpendingTotal[]>([]);
  const [subscriptionCandidates, setSubscriptionCandidates] = useState<
    ClientSubscriptionCandidate[]
  >([]);
  const [subscriptionOverview, setSubscriptionOverview] = useState<ClientSubscriptionOverview[]>(
    [],
  );
  const [subscriptionPriceChanges, setSubscriptionPriceChanges] = useState<
    ClientSubscriptionPriceChange[]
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
    void getClientSubscriptionOverview(session)
      .then((overview) => {
        if (!cancelled) setSubscriptionOverview(overview);
      })
      .catch(() => {
        if (!cancelled) setSubscriptionOverview([]);
      });
    void getClientSubscriptionPriceChanges(session)
      .then((changes) => {
        if (!cancelled) setSubscriptionPriceChanges(changes);
      })
      .catch(() => {
        if (!cancelled) setSubscriptionPriceChanges([]);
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
      .catch(() => {
        setBalanceVisible(true);
      });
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
      {view === "Aperçu" || view === "Tontine" ? null : (
        <View style={styles.journeyHeader}>
          <GlassActionButton
            accentColor={financeTheme.accent}
            accessibilityLabel="Retour à Finances"
            onPress={() => {
              setView("Aperçu");
            }}
          >
            <MansaIcon color={financeTheme.accent} name="chevronLeft" size={19} />
          </GlassActionButton>
          <View style={styles.journeyHeaderCopy}>
            <Text style={styles.eyebrow}>FINANCES</Text>
            <Text accessibilityRole="header" style={styles.journeyTitle}>
              {view}
            </Text>
          </View>
        </View>
      )}
      <ClientMotionFrame kind="detail" route={view}>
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
        ) : view === "Tontine" ? (
          <TontineScreen
            {...runtime}
            onBack={() => {
              setView("Aperçu");
            }}
          />
        ) : view === "Analyse" ? (
          <FinanceAnalysisScreen
            decision={capabilities.spendingAnalysis}
            merchantSummary={merchantSummary}
            periodComparison={periodComparison}
            spendingSummary={spendingSummary}
            subscriptionCandidates={subscriptionCandidates}
            subscriptionOverview={subscriptionOverview}
            subscriptionPriceChanges={subscriptionPriceChanges}
            onSubscriptionDecision={(merchantId, currencyCode, decision) => {
              const session = runtime.session;
              if (session === null || runtime.connectionState !== "online") return;
              void decideClientSubscriptionCandidate(session, merchantId, currencyCode, decision)
                .then((candidate) => {
                  setSubscriptionCandidates((current) =>
                    decision === "IGNORED"
                      ? current.filter(
                          (item) =>
                            item.merchantId !== merchantId || item.currencyCode !== currencyCode,
                        )
                      : current.map((item) =>
                          item.merchantId === merchantId && item.currencyCode === currencyCode
                            ? candidate
                            : item,
                        ),
                  );
                })
                .catch(() => undefined);
            }}
            unusualSpending={unusualSpending}
          />
        ) : view === "Abonnements" ? (
          <ClientSubscriptionsScreen {...runtime} />
        ) : view === "Marchés" ? (
          <FinanceMarketsScreen />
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
      </ClientMotionFrame>
    </View>
  );
}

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
  const spendingTotal = spendingSummary.reduce((total, item) => total + BigInt(item.amount), 0n);
  const spendingCurrency = spendingSummary[0]?.currencyCode ?? null;
  const displayAmount = (
    amount: string,
    currencyCode: string,
    exact?: WalletBalance["exactAccountingBalance"],
  ) => (balanceVisible ? formatWalletAmount(amount, currencyCode, exact) : "••••••");
  const entries: {
    description: string;
    icon: MansaIconName;
    label: FinanceView;
    section: "Mon argent" | "Planifier" | "Suivre";
    status?: string | undefined;
  }[] = [
    {
      label: "Tontine",
      section: "Planifier",
      icon: "calendar",
      description: "Parts, cotisations, calendrier et reçus de vos tontines.",
    },
    {
      label: "Wallet",
      section: "Mon argent",
      icon: "finance",
      description: "Comptes, devises, solde comptable et opérations.",
    },
    {
      label: "Paiements",
      section: "Mon argent",
      icon: "cards",
      description: "Paiements, reçus et informations associées.",
    },
    {
      label: "Budgets",
      section: "Planifier",
      icon: "activity",
      description: "Enveloppes, consommation et alertes de période.",
      status: capabilities[CLIENT_CAPABILITY_KEYS.budgets]?.clientMessage ?? undefined,
    },
    {
      label: "Coffres",
      section: "Planifier",
      icon: "services",
      description: "Épargne, objectifs, retraits et règles consenties.",
      status: capabilities[CLIENT_CAPABILITY_KEYS.savingsVaults]?.clientMessage ?? undefined,
    },
    {
      label: "Analyse",
      section: "Suivre",
      icon: "activity",
      description: "Catégories, tendances, abonnements et anomalies.",
      status: capabilities[CLIENT_CAPABILITY_KEYS.spendingAnalysis]?.clientMessage ?? undefined,
    },
    {
      label: "Abonnements",
      section: "Suivre",
      icon: "activity",
      description: "Échéances personnelles, montants et notes privées.",
    },
    {
      label: "Marchés",
      section: "Suivre",
      icon: "globe",
      description: "Marchés, crypto, bourse et devises selon les sources autorisées.",
    },
    {
      label: "Crédit & Projets",
      section: "Planifier",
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
            onPress={() => {
              onSetBalanceVisible(!balanceVisible);
            }}
          >
            <MansaIcon color={financeTheme.accent} name={balanceVisible ? "eyeOff" : "eye"} />
          </GlassActionButton>
        </View>
        {walletBalance === null ? (
          <Text style={styles.balanceUnavailable}>
            Le solde apparaît après synchronisation sécurisée.
          </Text>
        ) : (
          <>
            <Text style={styles.balanceValue}>
              {displayAmount(walletBalance.availableBalance, walletBalance.currencyCode)}
            </Text>
            <View style={styles.balanceDetails}>
              <Text style={styles.balanceDetail}>
                Comptable{" "}
                {displayAmount(
                  walletBalance.accountingBalance,
                  walletBalance.currencyCode,
                  walletBalance.exactAccountingBalance,
                )}
              </Text>
              <Text style={styles.balanceDetail}>
                Réservé {displayAmount(walletBalance.reservedBalance, walletBalance.currencyCode)}
              </Text>
            </View>
          </>
        )}
        <MotionPressable
          accessibilityLabel="Ouvrir le wallet"
          onPress={() => {
            onOpen("Wallet");
          }}
          style={styles.balanceAction}
        >
          <Text style={styles.balanceActionText}>Voir le wallet</Text>
          <MansaIcon color={financeTheme.accent} name="chevronDown" size={18} />
        </MotionPressable>
      </GlassPanel>

      <View style={styles.overviewHeading}>
        <Text accessibilityRole="header" style={styles.overviewTitle}>
          Gérer mes finances
        </Text>
        {spendingCurrency === null ? null : (
          <Text style={styles.overviewSubtitle}>
            Dépenses catégorisées : {displayAmount(spendingTotal.toString(), spendingCurrency)}
          </Text>
        )}
      </View>

      {(["Mon argent", "Planifier", "Suivre"] as const).map((section) => (
        <View key={section} style={styles.section}>
          <Text style={styles.sectionTitle}>{section}</Text>
          <View style={styles.overviewGrid}>
            {entries
              .filter((entry) => entry.section === section)
              .map((entry) => (
                <MotionPressable
                  accessibilityLabel={`Ouvrir ${entry.label}`}
                  key={entry.label}
                  onPress={() => {
                    onOpen(entry.label);
                  }}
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
                  <MansaIcon color={colors.textMuted} name="chevronDown" size={16} />
                </MotionPressable>
              ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function FinanceMarketsScreen() {
  const [selectedMarket, setSelectedMarket] = useState("Marchés");
  const markets = [
    { label: "Marchés", description: "Indices et marchés autorisés pour votre pays." },
    { label: "Crypto", description: "Actifs autorisés, risques et informations réglementaires." },
    { label: "Bourse", description: "Places, instruments et informations de marché publiées." },
    { label: "Devises", description: "Paires de devises et taux issus de sources vérifiées." },
  ] as const;
  const current = markets.find((market) => market.label === selectedMarket) ?? markets[0];
  return (
    <ScrollView contentContainerStyle={styles.analysisContent}>
      <GlassPanel accentColor={financeTheme.accent} style={styles.summary}>
        <Text accessibilityRole="header" style={styles.summaryTitle}>
          Marchés
        </Text>
        <Text style={styles.summaryText}>
          Suivez les univers financiers rendus disponibles dans votre pays, sans données simulées ni
          recommandations personnalisées non autorisées.
        </Text>
      </GlassPanel>
      <View accessibilityRole="tablist" style={styles.marketTabs}>
        {markets.map((market) => {
          const selected = market.label === selectedMarket;
          return (
            <MotionPressable
              accessibilityLabel={`Afficher ${market.label}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={market.label}
              onPress={() => {
                setSelectedMarket(market.label);
              }}
              style={[styles.marketTab, selected && styles.marketTabSelected]}
            >
              <Text style={[styles.marketTabText, selected && styles.marketTabTextSelected]}>
                {market.label}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
      <GlassPanel accentColor={financeTheme.accent} style={styles.summary}>
        <Text style={styles.summaryTitle}>{current.label}</Text>
        <Text style={styles.summaryText}>{current.description}</Text>
        <Text style={styles.marketNotice}>
          Aucune cotation, valeur de portefeuille, actif, conseil, rendement ou ordre n’est affiché
          tant qu’un fournisseur de données et les contrôles réglementaires ne sont pas activés dans
          Mansa Control.
        </Text>
      </GlassPanel>
    </ScrollView>
  );
}

function FinanceAnalysisScreen({
  decision,
  merchantSummary,
  periodComparison,
  spendingSummary,
  subscriptionCandidates,
  subscriptionOverview,
  subscriptionPriceChanges,
  onSubscriptionDecision,
  unusualSpending,
}: {
  decision: ClientCapabilityDecision | undefined;
  merchantSummary: ClientMerchantSpendingTotal[];
  periodComparison: ClientSpendingPeriodComparison[];
  spendingSummary: ClientSpendingCategoryTotal[];
  subscriptionCandidates: ClientSubscriptionCandidate[];
  subscriptionOverview: ClientSubscriptionOverview[];
  subscriptionPriceChanges: ClientSubscriptionPriceChange[];
  onSubscriptionDecision: (
    merchantId: string,
    currencyCode: string,
    decision: "CONFIRMED" | "IGNORED",
  ) => void;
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
          {subscriptionOverview.map((item) => (
            <Text key={item.currencyCode} style={styles.summaryText}>
              Confirmés · {formatMinorAmount(item.estimatedMonthlyAmount, item.currencyCode)} / mois
              · {formatMinorAmount(item.estimatedAnnualAmount, item.currencyCode)} / an ·{" "}
              {String(item.dueIn30Days)} échéance(s) sous 30 jours
            </Text>
          ))}
          {subscriptionPriceChanges.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              Hausse potentielle · {item.merchantName} ·{" "}
              {formatMinorAmount(item.currentAmount, item.currencyCode)} au lieu de{" "}
              {formatMinorAmount(item.previousAmount, item.currencyCode)}
            </Text>
          ))}
          {subscriptionCandidates.map((item) => (
            <View
              key={`${item.merchantId}-${item.currencyCode}`}
              style={styles.subscriptionCandidate}
            >
              <Text style={styles.summaryText}>
                {item.merchantName} · {formatMinorAmount(item.amount, item.currencyCode)} · prochain
                passage estimé le {new Date(item.nextExpectedAt).toLocaleDateString()}
                {" · "}
                {item.confidence === "CONFIRMED_BY_USER"
                  ? "confirmé par vous"
                  : item.confidence === "MEDIUM"
                    ? `${String(item.observations)} paiements observés`
                    : "à confirmer"}
              </Text>
              {item.decision === "CONFIRMED" ? null : (
                <View style={styles.subscriptionActions}>
                  <MotionPressable
                    onPress={() => {
                      onSubscriptionDecision(item.merchantId, item.currencyCode, "CONFIRMED");
                    }}
                    style={styles.subscriptionAction}
                  >
                    <Text style={styles.subscriptionActionText}>Confirmer</Text>
                  </MotionPressable>
                  <MotionPressable
                    onPress={() => {
                      onSubscriptionDecision(item.merchantId, item.currencyCode, "IGNORED");
                    }}
                    style={styles.subscriptionAction}
                  >
                    <Text style={styles.subscriptionActionText}>Ignorer</Text>
                  </MotionPressable>
                </View>
              )}
            </View>
          ))}
        </GlassPanel>
      )}
      {unusualSpending.length === 0 ? null : (
        <GlassPanel accentColor={colors.warning} style={styles.summary}>
          <Text style={styles.summaryTitle}>Dépenses inhabituelles détectées</Text>
          <Text style={styles.summaryText}>
            Signal informatif basé sur trois paiements précédents chez le même marchand. Ce n’est
            pas une alerte de fraude.
          </Text>
          {unusualSpending.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              {item.merchantName} · {formatMinorAmount(item.amount, item.currencyCode)} au lieu
              d’environ {formatMinorAmount(item.typicalAmount, item.currencyCode)} · hausse de{" "}
              {formatBasisPoints(item.increaseBasisPoints)}
            </Text>
          ))}
        </GlassPanel>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  journeyHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  journeyHeaderCopy: { flex: 1 },
  eyebrow: { color: colors.textMuted, fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  journeyTitle: {
    color: colors.text,
    fontSize: typography.heading,
    fontWeight: "800",
    marginTop: 2,
  },
  overviewContent: { gap: spacing.md, padding: spacing.md, paddingBottom: spacing.xl },
  balancePanel: { gap: spacing.sm, padding: spacing.lg },
  balancePanelHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  balanceLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "800", letterSpacing: 1.1 },
  balanceValue: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  balanceUnavailable: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  balanceDetails: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  balanceDetail: { color: colors.textMuted, fontSize: typography.caption },
  balanceAction: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  balanceActionText: {
    color: financeTheme.accent,
    fontSize: typography.caption,
    fontWeight: "800",
  },
  overviewHeading: { gap: 3, paddingHorizontal: spacing.xs },
  overviewTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  overviewSubtitle: { color: colors.textMuted, fontSize: typography.caption },
  overviewGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: typography.caption,
    fontWeight: "800",
    paddingHorizontal: spacing.xs,
  },
  overviewEntry: {
    alignItems: "flex-start",
    backgroundColor: "rgba(24, 38, 36, 0.72)",
    borderColor: "rgba(244, 248, 245, 0.14)",
    borderRadius: radius.lg,
    borderWidth: 1,
    flexGrow: 1,
    gap: spacing.sm,
    minHeight: 150,
    minWidth: "47%",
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
  overviewEntryCopy: { gap: 3 },
  overviewEntryTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  overviewEntryDescription: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 18,
  },
  analysisContent: { gap: spacing.md, padding: spacing.md },
  analysisState: { flex: 1, justifyContent: "center", padding: spacing.lg },
  summary: {
    gap: spacing.xs,
    margin: spacing.md,
  },
  summaryTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  summaryText: { color: colors.textMuted, fontSize: typography.caption },
  subscriptionCandidate: { gap: spacing.xs },
  subscriptionActions: { flexDirection: "row", gap: spacing.sm },
  subscriptionAction: { paddingVertical: spacing.xs },
  subscriptionActionText: {
    color: financeTheme.accent,
    fontSize: typography.caption,
    fontWeight: "700",
  },
  marketTabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  marketTab: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  marketTabSelected: { backgroundColor: financeTheme.glow, borderColor: financeTheme.accent },
  marketTabText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800" },
  marketTabTextSelected: { color: colors.text },
  marketNotice: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 19,
    marginTop: spacing.sm,
  },
});
