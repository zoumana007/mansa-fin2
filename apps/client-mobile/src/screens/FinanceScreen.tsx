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
  getClientWalletBalance,
  type WalletBalance,
} from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import { BudgetsScreen } from "./BudgetsScreen";
import { SavingsVaultsScreen } from "./SavingsVaultsScreen";
import { CreditScreen } from "./CreditScreen";
import { TontineScreen } from "./TontineScreen";
import { ClientSubscriptionsScreen } from "./ClientSubscriptionsScreen";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { sumSpendingByCurrency } from "../api/finance-overview";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import type { ClientSession } from "../api/client-session";
import { ActionButton } from "../components/ActionButton";
import { FinanceWorldMap } from "../components/FinanceWorldMap";
import { comparisonWidths, financeComparison } from "../utils/finance-comparison";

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
type FinanceProps = ClientRuntime & { initialView?: FinanceView; viewRequestKey?: number };

export function FinanceScreen(props: FinanceProps) {
  return (
    <FinanceJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function readFinance<T>(
  session: ClientSession,
  reader: (activeSession: ClientSession, fetcher: typeof fetch) => Promise<T>,
) {
  return withDocumentRequestDeadline((signal) =>
    reader(session, (input, init) =>
      fetch(input, { ...init, signal, cache: "no-store", redirect: "error" }),
    ),
  );
}

function FinanceJourney({ initialView = "Wallet", viewRequestKey, ...runtime }: FinanceProps) {
  const [view, setView] = useState<FinanceView>(initialView);
  const [walletBalance, setWalletBalance] = useState<WalletBalance | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [financeRetry, setFinanceRetry] = useState(0);
  const [capabilityUnavailable, setCapabilityUnavailable] = useState(false);
  const [summaryUnavailable, setSummaryUnavailable] = useState(false);
  const [summaryReady, setSummaryReady] = useState(false);
  const [analysisIncomplete, setAnalysisIncomplete] = useState(false);
  const [balanceUnavailable, setBalanceUnavailable] = useState(false);
  const [capabilities, setCapabilities] = useState<Record<string, ClientCapabilityDecision>>({});
  const [spendingSummary, setSpendingSummary] = useState<ClientSpendingCategoryTotal[]>([]);
  const [periodComparison, setPeriodComparison] = useState<ClientSpendingPeriodComparison[]>([]);
  const [comparisonState, setComparisonState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );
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
    setCapabilityUnavailable(false);
    void readFinance(session, (activeSession, fetcher) =>
      getClientCapabilities(
        activeSession,
        [
          CLIENT_CAPABILITY_KEYS.budgets,
          CLIENT_CAPABILITY_KEYS.savingsVaults,
          CLIENT_CAPABILITY_KEYS.spendingAnalysis,
        ],
        fetcher,
      ),
    )
      .then((entries) => {
        if (!cancelled) {
          setCapabilities(entries);
          setCapabilityUnavailable(entries[CLIENT_CAPABILITY_KEYS.spendingAnalysis] === undefined);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCapabilities({});
          setCapabilityUnavailable(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session, financeRetry]);

  const analysis = capabilities[CLIENT_CAPABILITY_KEYS.spendingAnalysis];
  const analysisEnabled = analysis?.visible === true && analysis.allowed;
  const showFinanceSummary = view === "Aperçu" || view === "Analyse";
  const showAnalysis = view === "Analyse";
  useEffect(() => {
    const session = runtime.session;
    if (
      session === null ||
      runtime.connectionState !== "online" ||
      !showFinanceSummary ||
      !analysisEnabled
    ) {
      setSpendingSummary([]);
      setSummaryReady(false);
      return;
    }
    let cancelled = false;
    setSummaryUnavailable(false);
    setSummaryReady(false);
    setAnalysisIncomplete(false);
    void readFinance(session, getClientSpendingSummary)
      .then((summary) => {
        if (!cancelled) {
          sumSpendingByCurrency(summary);
          setSpendingSummary(summary);
          setSummaryReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSpendingSummary([]);
          setSummaryUnavailable(true);
        }
      });
    function panel<T>(
      reader: (activeSession: ClientSession, fetcher: typeof fetch) => Promise<T[]>,
      publish: (value: T[]) => void,
    ) {
      if (session === null) return;
      void readFinance(session, reader)
        .then((rows) => {
          if (!cancelled) publish(rows);
        })
        .catch(() => {
          if (!cancelled) {
            publish([]);
            setAnalysisIncomplete(true);
          }
        });
    }
    if (showAnalysis) {
      setComparisonState("loading");
      setPeriodComparison([]);
      void readFinance(session, getClientSpendingPeriodComparison)
        .then(financeComparison)
        .then((rows) => {
          if (cancelled) return;
          setPeriodComparison(rows);
          setComparisonState("ready");
        })
        .catch(() => {
          if (cancelled) return;
          setComparisonState("unavailable");
          setAnalysisIncomplete(true);
        });
      panel(getClientMerchantSpendingSummary, setMerchantSummary);
      panel(getClientSubscriptionCandidates, setSubscriptionCandidates);
      panel(getClientSubscriptionOverview, setSubscriptionOverview);
      panel(getClientSubscriptionPriceChanges, setSubscriptionPriceChanges);
      panel(getClientUnusualMerchantSpending, setUnusualSpending);
    }
    return () => {
      cancelled = true;
    };
  }, [
    analysisEnabled,
    showFinanceSummary,
    showAnalysis,
    runtime.connectionState,
    runtime.session,
    financeRetry,
  ]);

  useEffect(() => {
    void loadBalanceVisibility()
      .then(setBalanceVisible)
      .catch(() => {
        setBalanceVisible(false);
      });
  }, []);

  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online" || view !== "Aperçu") {
      setWalletBalance(null);
      return;
    }
    let cancelled = false;
    setBalanceUnavailable(false);
    void readFinance(runtime.session, getClientWalletBalance)
      .then((balance) => {
        if (!cancelled) setWalletBalance(balance);
      })
      .catch(() => {
        if (!cancelled) {
          setWalletBalance(null);
          setBalanceUnavailable(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session, view, financeRetry]);

  const online = runtime.session !== null && runtime.connectionState === "online";
  const retryFinance = () => {
    setFinanceRetry((value) => value + 1);
  };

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
            balanceUnavailable={balanceUnavailable || !online}
            summaryUnavailable={summaryUnavailable}
            onRetry={retryFinance}
            onOpen={setView}
            onSetBalanceVisible={(visible) => {
              setBalanceVisible(visible);
              void saveBalanceVisibility(visible).catch(() => {
                // The display remains private for the current session even if persistence fails.
              });
            }}
            spendingSummary={online && analysisEnabled ? spendingSummary : []}
            walletBalance={online ? walletBalance : null}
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
            decision={analysis}
            capabilityUnavailable={capabilityUnavailable || !online}
            balanceVisible={balanceVisible}
            summaryReady={summaryReady}
            summaryUnavailable={summaryUnavailable}
            analysisIncomplete={analysisIncomplete}
            onRetry={retryFinance}
            merchantSummary={merchantSummary}
            periodComparison={periodComparison}
            comparisonState={comparisonState}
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
                .catch(() => {
                  setAnalysisIncomplete(true);
                });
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
  balanceUnavailable,
  summaryUnavailable,
  onRetry,
  onOpen,
  onSetBalanceVisible,
  spendingSummary,
  walletBalance,
}: {
  capabilities: Record<string, ClientCapabilityDecision>;
  balanceVisible: boolean;
  balanceUnavailable: boolean;
  summaryUnavailable: boolean;
  onRetry: () => void;
  onOpen: (view: FinanceView) => void;
  onSetBalanceVisible: (visible: boolean) => void;
  spendingSummary: ClientSpendingCategoryTotal[];
  walletBalance: WalletBalance | null;
}) {
  const spendingTotals = sumSpendingByCurrency(spendingSummary);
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
            {balanceUnavailable
              ? "Solde indisponible. Vérifiez la connexion puis réessayez."
              : "Le solde apparaît après synchronisation sécurisée."}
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
        {spendingTotals.map(({ currencyCode, amount }) => (
          <Text key={currencyCode} style={styles.overviewSubtitle}>
            Dépenses catégorisées ({currencyCode}) : {displayAmount(amount, currencyCode)}
          </Text>
        ))}
        {summaryUnavailable ? (
          <Text style={styles.overviewSubtitle}>Synthèse des dépenses indisponible.</Text>
        ) : null}
        {summaryUnavailable || balanceUnavailable ? (
          <ActionButton
            accessibilityHint="Relit les données financières sans effectuer d’opération"
            onPress={onRetry}
            variant="secondary"
          >
            Actualiser les données
          </ActionButton>
        ) : null}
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
      <FinanceWorldMap />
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
  capabilityUnavailable,
  balanceVisible,
  summaryReady,
  summaryUnavailable,
  analysisIncomplete,
  onRetry,
  merchantSummary,
  periodComparison,
  comparisonState,
  spendingSummary,
  subscriptionCandidates,
  subscriptionOverview,
  subscriptionPriceChanges,
  onSubscriptionDecision,
  unusualSpending,
}: {
  decision: ClientCapabilityDecision | undefined;
  capabilityUnavailable: boolean;
  balanceVisible: boolean;
  summaryReady: boolean;
  summaryUnavailable: boolean;
  analysisIncomplete: boolean;
  onRetry: () => void;
  merchantSummary: ClientMerchantSpendingTotal[];
  periodComparison: ClientSpendingPeriodComparison[];
  comparisonState: "loading" | "ready" | "unavailable";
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
  const [currency, setCurrency] = useState<string | null>(null);
  if (capabilityUnavailable) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.analysisState}>
        <Text style={styles.summaryText}>Analyse indisponible pour le moment.</Text>
        <ActionButton accessibilityHint="Revérifie l’accès à l’analyse" onPress={onRetry}>
          Réessayer
        </ActionButton>
      </View>
    );
  }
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
  const displayAmount = (amount: string, currencyCode: string) =>
    balanceVisible ? formatMinorAmount(amount, currencyCode) : "••••••";
  const selectedCurrency = periodComparison.some((item) => item.currencyCode === currency)
    ? currency
    : null;
  return (
    <ScrollView contentContainerStyle={styles.analysisContent}>
      <GlassPanel accentColor={financeTheme.accent} style={styles.summary}>
        <Text accessibilityRole="header" style={styles.summaryTitle}>
          Analyse financière
        </Text>
        <Text style={styles.summaryText}>
          Synthèses calculées à partir de vos opérations catégorisées.
        </Text>
        {!balanceVisible ? (
          <Text style={styles.summaryText}>Les montants sont masqués.</Text>
        ) : null}
        {summaryUnavailable || analysisIncomplete ? (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.summaryText}>
              Certaines données n’ont pas pu être chargées.
            </Text>
            <ActionButton
              accessibilityHint="Recharge les synthèses"
              onPress={onRetry}
              variant="secondary"
            >
              Actualiser l’analyse
            </ActionButton>
          </>
        ) : null}
      </GlassPanel>
      <GlassPanel style={styles.summary}>
        <Text style={styles.summaryTitle}>Dépenses catégorisées</Text>
        {summaryUnavailable ? (
          <Text style={styles.summaryText}>Données indisponibles.</Text>
        ) : !summaryReady ? (
          <Text style={styles.summaryText}>Chargement des dépenses…</Text>
        ) : spendingSummary.length === 0 ? (
          <Text style={styles.summaryText}>Aucune dépense catégorisée pour le moment.</Text>
        ) : (
          spendingSummary.map((item) => (
            <Text key={`${item.category}-${item.currencyCode}`} style={styles.summaryText}>
              {item.category} · {displayAmount(item.amount, item.currencyCode)}
            </Text>
          ))
        )}
      </GlassPanel>
      {comparisonState !== "ready" || periodComparison.length === 0 ? (
        <GlassPanel style={styles.summary}>
          <Text style={styles.summaryTitle}>Évolution des dépenses</Text>
          <Text accessibilityLiveRegion="polite" style={styles.summaryText}>
            {comparisonState === "loading"
              ? "Chargement de la comparaison…"
              : comparisonState === "unavailable"
                ? "Comparaison indisponible."
                : "Aucune donnée à comparer sur ces périodes."}
          </Text>
        </GlassPanel>
      ) : (
        <GlassPanel style={styles.summary}>
          <Text style={styles.summaryTitle}>Évolution des dépenses</Text>
          {periodComparison.length < 2 ? null : (
            <View accessibilityRole="tablist" style={styles.marketTabs}>
              {[null, ...periodComparison.map(({ currencyCode }) => currencyCode)].map((code) => (
                <MotionPressable
                  key={code ?? "all"}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: code === selectedCurrency }}
                  style={[styles.marketTab, code === selectedCurrency && styles.marketTabSelected]}
                  onPress={() => {
                    setCurrency(code);
                  }}
                >
                  <Text style={styles.marketTabText}>{code ?? "Toutes les devises"}</Text>
                </MotionPressable>
              ))}
            </View>
          )}
          {periodComparison
            .filter(
              ({ currencyCode }) => selectedCurrency === null || currencyCode === selectedCurrency,
            )
            .map((item) => (
              <View key={item.currencyCode}>
                {balanceVisible ? <FinancePeriodBars item={item} /> : null}
                <Text style={styles.summaryText}>
                  30 derniers jours : {displayAmount(item.currentAmount, item.currencyCode)} ·
                  période précédente : {displayAmount(item.previousAmount, item.currencyCode)} ·
                  écart :{" "}
                  {balanceVisible ? (item.differenceAmount.startsWith("-") ? "−" : "+") : ""}
                  {displayAmount(
                    item.differenceAmount.startsWith("-")
                      ? item.differenceAmount.slice(1)
                      : item.differenceAmount,
                    item.currencyCode,
                  )}
                </Text>
                <Text style={styles.summaryText}>
                  Moyenne par jour : {displayAmount(item.averageDailyAmount, item.currencyCode)}{" "}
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
              {item.merchantName} · {displayAmount(item.amount, item.currencyCode)}
            </Text>
          ))}
        </GlassPanel>
      )}
      {subscriptionCandidates.length === 0 &&
      subscriptionOverview.length === 0 &&
      subscriptionPriceChanges.length === 0 ? null : (
        <GlassPanel style={styles.summary}>
          <Text style={styles.summaryTitle}>Abonnements détectés</Text>
          <Text style={styles.summaryText}>
            Estimations basées sur des paiements mensuels répétés.
          </Text>
          {subscriptionOverview.map((item) => (
            <Text key={item.currencyCode} style={styles.summaryText}>
              Confirmés · {displayAmount(item.estimatedMonthlyAmount, item.currencyCode)} / mois ·{" "}
              {displayAmount(item.estimatedAnnualAmount, item.currencyCode)} / an ·{" "}
              {String(item.dueIn30Days)} échéance(s) sous 30 jours
            </Text>
          ))}
          {subscriptionPriceChanges.map((item) => (
            <Text key={`${item.merchantId}-${item.currencyCode}`} style={styles.summaryText}>
              Hausse potentielle · {item.merchantName} ·{" "}
              {displayAmount(item.currentAmount, item.currencyCode)} au lieu de{" "}
              {displayAmount(item.previousAmount, item.currencyCode)}
            </Text>
          ))}
          {subscriptionCandidates.map((item) => (
            <View
              key={`${item.merchantId}-${item.currencyCode}`}
              style={styles.subscriptionCandidate}
            >
              <Text style={styles.summaryText}>
                {item.merchantName} · {displayAmount(item.amount, item.currencyCode)} · prochain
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
              {item.merchantName} · {displayAmount(item.amount, item.currencyCode)} au lieu
              d’environ {displayAmount(item.typicalAmount, item.currencyCode)} · hausse de{" "}
              {balanceVisible ? formatBasisPoints(item.increaseBasisPoints) : "••••••"}
            </Text>
          ))}
        </GlassPanel>
      )}
    </ScrollView>
  );
}

function FinancePeriodBars({ item }: { item: ClientSpendingPeriodComparison }) {
  const [current, previous] = comparisonWidths(item.currentAmount, item.previousAmount);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.periodBars}
    >
      <View style={styles.periodTrack}>
        <View style={[styles.periodCurrent, { width: `${String(current)}%` as `${number}%` }]} />
      </View>
      <View style={styles.periodTrack}>
        <View style={[styles.periodPrevious, { width: `${String(previous)}%` as `${number}%` }]} />
      </View>
    </View>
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
  periodBars: { gap: spacing.xs, marginVertical: spacing.sm },
  periodTrack: { height: 5, borderRadius: radius.pill, backgroundColor: colors.border },
  periodCurrent: { height: 5, borderRadius: radius.pill, backgroundColor: financeTheme.accent },
  periodPrevious: { height: 5, borderRadius: radius.pill, backgroundColor: colors.textMuted },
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
