import { useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from "react-native-svg";
import {
  loadHomeAppearance,
  pickHomePhoto,
  saveHomeAppearance,
} from "../services/home-appearance-device";
import {
  defaultHomeAppearance,
  homeAppearancePresetIds,
  homeAppearancePresets,
  type HomeAppearance,
} from "../theme/home-appearance";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { WalletHistoryScreen } from "./WalletHistoryScreen";
import { HomeAnalysisScreen } from "./HomeAnalysisScreen";
import {
  decideClientSubscriptionCandidate,
  getClientSubscriptionOverview,
  getClientSubscriptionPriceChanges,
  getClientSpendingSummary,
  getClientSubscriptionCandidates,
  type ClientSpendingCategoryTotal,
  type ClientSubscriptionCandidate,
  type ClientSubscriptionOverview,
  type ClientSubscriptionPriceChange,
} from "../api/transaction-categories";
import {
  formatMinorAmount,
  formatWalletAmount,
  getClientWalletBalance,
  getClientWalletHistory,
  type WalletBalance,
  type WalletHistoryEntry,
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
import { MarketDemo } from "./MarketDemo";
import { financeBalanceCurve } from "../utils/finance-balance-curve";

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
const financeMarketsArt =
  require("../../assets/finance-markets-globe-v1.jpg") as ImageSourcePropType;
type FinanceProps = ClientRuntime & {
  initialView?: FinanceView;
  viewRequestKey?: number;
  onNavigate?: (view: FinanceView) => void;
};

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

function FinanceJourney({
  initialView = "Wallet",
  viewRequestKey,
  onNavigate,
  ...runtime
}: FinanceProps) {
  const [view, setView] = useState<FinanceView>(initialView);
  const [walletBalance, setWalletBalance] = useState<WalletBalance | null>(null);
  const [walletHistory, setWalletHistory] = useState<WalletHistoryEntry[]>([]);
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [financeRetry, setFinanceRetry] = useState(0);
  const [capabilityUnavailable, setCapabilityUnavailable] = useState(false);
  const [summaryUnavailable, setSummaryUnavailable] = useState(false);
  const [analysisIncomplete, setAnalysisIncomplete] = useState(false);
  const [balanceUnavailable, setBalanceUnavailable] = useState(false);
  const [capabilities, setCapabilities] = useState<Record<string, ClientCapabilityDecision>>({});
  const [spendingSummary, setSpendingSummary] = useState<ClientSpendingCategoryTotal[]>([]);
  const [subscriptionCandidates, setSubscriptionCandidates] = useState<
    ClientSubscriptionCandidate[]
  >([]);
  const [subscriptionOverview, setSubscriptionOverview] = useState<ClientSubscriptionOverview[]>(
    [],
  );
  const [subscriptionPriceChanges, setSubscriptionPriceChanges] = useState<
    ClientSubscriptionPriceChange[]
  >([]);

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
      return;
    }
    let cancelled = false;
    setSummaryUnavailable(false);
    setAnalysisIncomplete(false);
    void readFinance(session, getClientSpendingSummary)
      .then((summary) => {
        if (!cancelled) {
          sumSpendingByCurrency(summary);
          setSpendingSummary(summary);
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
      panel(getClientSubscriptionCandidates, setSubscriptionCandidates);
      panel(getClientSubscriptionOverview, setSubscriptionOverview);
      panel(getClientSubscriptionPriceChanges, setSubscriptionPriceChanges);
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
      setWalletHistory([]);
      return;
    }
    let cancelled = false;
    setBalanceUnavailable(false);
    setWalletHistory([]);
    void readFinance(runtime.session, getClientWalletHistory)
      .then((history) => {
        if (!cancelled) setWalletHistory(history);
      })
      .catch(() => {
        if (!cancelled) setWalletHistory([]);
      });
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
      {view === "Aperçu" || view === "Tontine" || view === "Analyse" ? null : (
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
            key={JSON.stringify([runtime.session?.apiBaseUrl, runtime.session?.payerWalletId])}
            appearanceScope={runtime.session}
            capabilities={capabilities}
            balanceVisible={balanceVisible}
            balanceUnavailable={balanceUnavailable || !online}
            summaryUnavailable={summaryUnavailable}
            onRetry={retryFinance}
            onOpen={(next) => (next === "Analyse" && onNavigate ? onNavigate(next) : setView(next))}
            onSetBalanceVisible={(visible) => {
              setBalanceVisible(visible);
              void saveBalanceVisibility(visible).catch(() => {
                // The display remains private for the current session even if persistence fails.
              });
            }}
            spendingSummary={online && analysisEnabled ? spendingSummary : []}
            walletBalance={online ? walletBalance : null}
            walletHistory={online ? walletHistory : []}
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
            runtime={runtime}
            onBack={() => (onNavigate ? onNavigate("Aperçu") : setView("Aperçu"))}
            onManage={(view) => (onNavigate ?? setView)(view === "savings" ? "Coffres" : "Budgets")}
            decision={analysis}
            capabilityUnavailable={capabilityUnavailable || !online}
            balanceVisible={balanceVisible}
            summaryUnavailable={summaryUnavailable}
            analysisIncomplete={analysisIncomplete}
            onRetry={retryFinance}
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
  appearanceScope,
  capabilities,
  balanceVisible,
  balanceUnavailable,
  summaryUnavailable,
  onRetry,
  onOpen,
  onSetBalanceVisible,
  spendingSummary,
  walletBalance,
  walletHistory,
}: {
  appearanceScope: ClientRuntime["session"];
  capabilities: Record<string, ClientCapabilityDecision>;
  balanceVisible: boolean;
  balanceUnavailable: boolean;
  summaryUnavailable: boolean;
  onRetry: () => void;
  onOpen: (view: FinanceView) => void;
  onSetBalanceVisible: (visible: boolean) => void;
  spendingSummary: ClientSpendingCategoryTotal[];
  walletBalance: WalletBalance | null;
  walletHistory: WalletHistoryEntry[];
}) {
  const { height } = useWindowDimensions();
  const balanceHeroHeight = Math.min(290, Math.max(226, Math.round(height * 0.3)));
  const [appearance, setAppearance] = useState<HomeAppearance>(defaultHomeAppearance);
  const [editAppearance, setEditAppearance] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [savingAppearance, setSavingAppearance] = useState(false);
  useEffect(() => {
    let active = true;
    if (appearanceScope !== null)
      void loadHomeAppearance(appearanceScope, "finance")
        .then((value) => {
          if (active) setAppearance(value);
        })
        .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [appearanceScope]);
  const applyAppearance = async (choice: HomeAppearance["kind"]) => {
    if (appearanceScope === null || savingAppearance) return;
    setSavingAppearance(true);
    setAppearanceError(null);
    let photo: Awaited<ReturnType<typeof pickHomePhoto>> = null;
    try {
      if (choice === "photo") {
        photo = await pickHomePhoto();
        if (photo === null) return;
        setAppearance(await saveHomeAppearance(appearanceScope, photo.appearance, "finance"));
      } else {
        setAppearance(await saveHomeAppearance(appearanceScope, { kind: choice }, "finance"));
      }
      setEditAppearance(false);
    } catch {
      setAppearanceError(
        "Impossible d’enregistrer ce fond. Choisissez une image JPEG ou PNG de 8 Mo maximum.",
      );
    } finally {
      photo?.dispose();
      setSavingAppearance(false);
    }
  };
  const spendingTotals = sumSpendingByCurrency(spendingSummary);
  const displayAmount = (
    amount: string,
    currencyCode: string,
    exact?: WalletBalance["exactAccountingBalance"],
  ) => (balanceVisible ? formatWalletAmount(amount, currencyCode, exact) : "••••••");
  const balanceText =
    walletBalance === null
      ? ""
      : displayAmount(walletBalance.availableBalance, walletBalance.currencyCode);
  const curve =
    walletBalance && balanceVisible
      ? financeBalanceCurve(walletHistory, walletBalance.currencyCode)
      : null;
  const balanceParts = balanceVisible
    ? /^([−-]?\d[\d \u00a0\u202f]*?)(,\d+)?([ \u00a0\u202f]+[^\d]+)$/.exec(balanceText)
    : null;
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
    <View
      style={[
        styles.financeBackdrop,
        appearance.kind === "photo"
          ? null
          : { backgroundColor: homeAppearancePresets[appearance.kind].financeBackdrop },
      ]}
    >
      {appearance.kind === "photo" ? (
        <>
          <Image
            accessible={false}
            source={{ uri: appearance.uri }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.financeCoverShade]} />
        </>
      ) : null}
      <ScrollView contentContainerStyle={styles.overviewContent}>
        <View style={[styles.balancePanel, { minHeight: balanceHeroHeight }]}>
          <View style={styles.balancePanelHeader}>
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
          <View style={styles.balanceFocus}>
            <Text style={styles.balanceLabel}>
              Solde disponible{walletBalance === null ? "" : ` · ${walletBalance.currencyCode}`}
            </Text>
            {walletBalance === null ? (
              <Text style={styles.balanceUnavailable}>
                {balanceUnavailable
                  ? "Solde indisponible. Vérifiez la connexion puis réessayez."
                  : "Le solde apparaît après synchronisation sécurisée."}
              </Text>
            ) : (
              <>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.45}
                  accessibilityLabel={balanceVisible ? balanceText : "Montant masqué"}
                  style={styles.balanceValue}
                >
                  {balanceParts ? (
                    <>
                      {balanceParts[1]}
                      <Text style={styles.balanceValueSuffix}>
                        {balanceParts[2]}
                        {balanceParts[3]}
                      </Text>
                    </>
                  ) : (
                    balanceText
                  )}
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
                    Réservé{" "}
                    {displayAmount(walletBalance.reservedBalance, walletBalance.currencyCode)}
                  </Text>
                </View>
              </>
            )}
          </View>
          <View style={styles.balanceControls}>
            <MotionPressable
              accessibilityLabel="Ouvrir le wallet"
              onPress={() => {
                onOpen("Wallet");
              }}
              style={styles.balanceAccountPill}
            >
              <Text style={styles.balanceAccountLabel}>Voir le compte</Text>
              <MansaIcon color={colors.text} name="chevronRight" size={17} />
            </MotionPressable>
            {appearanceScope === null ? null : (
              <MotionPressable
                accessibilityRole="button"
                accessibilityState={{ expanded: editAppearance }}
                onPress={() => setEditAppearance((value) => !value)}
                style={styles.balanceAction}
              >
                <Text style={styles.balanceActionText}>Personnaliser le fond</Text>
                <MansaIcon name="sparkle" color={colors.text} size={16} />
              </MotionPressable>
            )}
          </View>
        </View>
        {editAppearance ? (
          <View accessibilityRole="radiogroup" style={styles.financeCoverOptions}>
            {[
              ...homeAppearancePresetIds.map((id) => ({
                id,
                label: homeAppearancePresets[id].label,
                swatch: homeAppearancePresets[id].swatch,
              })),
              { id: "photo" as const, label: "Importer une photo", swatch: null },
            ].map(({ id, label, swatch }) => (
              <MotionPressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ selected: appearance.kind === id }}
                disabled={savingAppearance}
                onPress={() => void applyAppearance(id)}
                style={[
                  styles.financeCoverChoice,
                  appearance.kind === id ? styles.financeCoverChoiceSelected : null,
                ]}
              >
                {swatch === null ? null : (
                  <View
                    accessible={false}
                    style={[styles.financeCoverSwatch, { backgroundColor: swatch }]}
                  />
                )}
                <Text
                  style={[
                    styles.financeCoverLabel,
                    appearance.kind === id ? styles.financeCoverLabelSelected : null,
                  ]}
                >
                  {label}
                  {appearance.kind === id ? " ✓" : ""}
                </Text>
              </MotionPressable>
            ))}
          </View>
        ) : null}
        {appearanceError ? (
          <Text accessibilityLiveRegion="polite" style={styles.summaryText}>
            {appearanceError}
          </Text>
        ) : null}

        <View style={styles.financeDirectory}>
          <View style={styles.trendCard}>
            <View style={styles.trendHeading}>
              <View style={styles.trendCopy}>
                <Text style={styles.eyebrow}>HISTORIQUE DU COMPTE</Text>
                <Text accessibilityRole="header" style={styles.trendTitle}>
                  Évolution du solde
                </Text>
              </View>
              <GlassActionButton
                accessibilityLabel="Voir l’historique du compte"
                accentColor={financeTheme.accent}
                onPress={() => {
                  onOpen("Wallet");
                }}
              >
                <MansaIcon name="activity" color={financeTheme.accent} size={19} />
              </GlassActionButton>
            </View>
            {curve ? (
              <>
                <Svg
                  width="100%"
                  height={112}
                  viewBox="0 0 320 108"
                  preserveAspectRatio="none"
                  accessible={false}
                >
                  <Defs>
                    <LinearGradient id="financeTrend" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0" stopColor={financeTheme.accent} stopOpacity={0.29} />
                      <Stop offset="1" stopColor={financeTheme.accent} stopOpacity={0.015} />
                    </LinearGradient>
                  </Defs>
                  {[16, 50, 84].map((y) => (
                    <Line
                      key={y}
                      x1={8}
                      x2={312}
                      y1={y}
                      y2={y}
                      stroke={colors.border}
                      strokeDasharray="3 5"
                    />
                  ))}
                  <Path d={curve.area} fill="url(#financeTrend)" />
                  <Path
                    d={curve.d}
                    stroke={financeTheme.accent}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    fill="none"
                  />
                  <Circle
                    cx={curve.endpoint.x}
                    cy={curve.endpoint.y}
                    r={4}
                    fill={financeTheme.accent}
                  />
                </Svg>
                <View style={styles.trendDates}>
                  <Text style={styles.overviewSubtitle}>
                    {new Date(curve.first).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                    })}
                  </Text>
                  <Text style={styles.overviewSubtitle}>
                    {new Date(curve.last).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                    })}
                  </Text>
                </View>
                <Text style={styles.overviewSubtitle}>
                  Solde comptable après les opérations enregistrées
                </Text>
              </>
            ) : (
              <Text style={styles.overviewSubtitle}>
                {balanceVisible
                  ? "La courbe apparaît quand plusieurs soldes historiques sont disponibles."
                  : "Courbe masquée avec vos montants."}
              </Text>
            )}
          </View>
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
                      <MansaIcon color={colors.textMuted} name="chevronRight" size={16} />
                    </MotionPressable>
                  ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function FinanceMarketsScreen() {
  const [selectedMarket, setSelectedMarket] = useState("Marchés");
  const [demo, setDemo] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const markets = [
    { label: "Marchés", description: "Indices et marchés autorisés pour votre pays." },
    { label: "Crypto", description: "Actifs autorisés, risques et informations réglementaires." },
    { label: "Bourse", description: "Places, instruments et informations de marché publiées." },
    { label: "Devises", description: "Paires de devises et taux issus de sources vérifiées." },
  ] as const;
  const current = markets.find((market) => market.label === selectedMarket) ?? markets[0];
  return (
    <ScrollView contentContainerStyle={styles.analysisContent}>
      <View style={styles.marketHero}>
        <Image
          accessible={false}
          source={financeMarketsArt}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.marketHeroShade]} />
        <Text style={styles.eyebrow}>MANSA FINANCES</Text>
        <Text accessibilityRole="header" style={styles.summaryTitle}>
          Le monde des marchés
        </Text>
        <Text style={styles.summaryText}>
          Explorez les actifs et leurs courbes dans un espace de démonstration.
        </Text>
      </View>
      <View style={styles.marketActions}>
        <MotionPressable
          accessibilityState={{ selected: demo }}
          onPress={() => {
            setDemo((value) => !value);
          }}
          style={[styles.marketTab, demo && styles.marketTabSelected]}
        >
          <Text style={styles.marketTabText}>
            {demo ? "Quitter la démo" : "Explorer en démonstration"}
          </Text>
        </MotionPressable>
        <MotionPressable
          accessibilityState={{ expanded: showMap }}
          onPress={() => {
            setShowMap((value) => !value);
          }}
          style={styles.marketTab}
        >
          <Text style={styles.marketTabText}>
            {showMap ? "Masquer la carte" : "Zones de marché"}
          </Text>
        </MotionPressable>
      </View>
      {showMap ? <FinanceWorldMap /> : null}
      {demo ? (
        <MarketDemo />
      ) : (
        <>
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
              Aucune cotation, valeur de portefeuille, actif, conseil, rendement ou ordre n’est
              affiché tant qu’un fournisseur de données et les contrôles réglementaires ne sont pas
              activés dans Mansa Control.
            </Text>
          </GlassPanel>
        </>
      )}
    </ScrollView>
  );
}

function FinanceAnalysisScreen({
  runtime,
  onBack,
  onManage,
  decision,
  capabilityUnavailable,
  balanceVisible,
  summaryUnavailable,
  analysisIncomplete,
  onRetry,
  subscriptionCandidates,
  subscriptionOverview,
  subscriptionPriceChanges,
  onSubscriptionDecision,
}: {
  runtime: ClientRuntime;
  onBack: () => void;
  onManage: (view: "savings" | "budget") => void;
  decision: ClientCapabilityDecision | undefined;
  capabilityUnavailable: boolean;
  balanceVisible: boolean;
  summaryUnavailable: boolean;
  analysisIncomplete: boolean;
  onRetry: () => void;
  subscriptionCandidates: ClientSubscriptionCandidate[];
  subscriptionOverview: ClientSubscriptionOverview[];
  subscriptionPriceChanges: ClientSubscriptionPriceChange[];
  onSubscriptionDecision: (
    merchantId: string,
    currencyCode: string,
    decision: "CONFIRMED" | "IGNORED",
  ) => void;
}) {
  const analysisStatus = (message: string, retry = false) => (
    <View accessibilityLiveRegion="polite" style={styles.analysisState}>
      <MotionPressable accessibilityRole="button" onPress={onBack} style={styles.balanceAction}>
        <MansaIcon name="chevronLeft" color={colors.text} size={19} />
        <Text style={styles.balanceActionText}>Retour à Finances</Text>
      </MotionPressable>
      <Text accessibilityRole="header" style={styles.journeyTitle}>
        Analyse
      </Text>
      <Text style={styles.summaryText}>{message}</Text>
      {retry ? (
        <ActionButton accessibilityHint="Revérifie l’accès à l’analyse" onPress={onRetry}>
          Réessayer
        </ActionButton>
      ) : null}
    </View>
  );
  if (capabilityUnavailable) {
    return analysisStatus("Analyse indisponible pour le moment.", true);
  }
  if (decision === undefined) {
    return analysisStatus("Chargement de l’analyse…");
  }
  if (!decision.visible || !decision.allowed) {
    return analysisStatus(
      decision.clientMessage ?? "L’analyse financière n’est pas disponible pour votre compte.",
    );
  }
  const displayAmount = (amount: string, currencyCode: string) =>
    balanceVisible ? formatMinorAmount(amount, currencyCode) : "••••••";
  return (
    <HomeAnalysisScreen
      {...runtime}
      scope="finance"
      onBack={onBack}
      onManageFinance={onManage}
      financeSubscriptionDetails={
        <>
          {summaryUnavailable || analysisIncomplete ? (
            <GlassPanel style={styles.summary}>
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
            </GlassPanel>
          ) : null}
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
                  Confirmés · {displayAmount(item.estimatedMonthlyAmount, item.currencyCode)} / mois
                  · {displayAmount(item.estimatedAnnualAmount, item.currencyCode)} / an ·{" "}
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
        </>
      }
    />
  );
}
const styles = StyleSheet.create({
  financeBackdrop: { flex: 1, backgroundColor: "#13181B" },
  financeCoverSwatch: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
  },
  financeCoverShade: { backgroundColor: "rgba(10,12,16,0.54)" },
  financeCoverChoice: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
  },
  financeCoverChoiceSelected: { borderColor: financeTheme.accent },
  financeCoverLabel: { color: colors.text, fontSize: typography.caption, fontWeight: "600" },
  financeCoverLabelSelected: { color: financeTheme.accent },
  financeCoverOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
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
  overviewContent: { flexGrow: 1, gap: spacing.md },
  marketActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  marketHero: {
    overflow: "hidden",
    borderRadius: radius.lg,
    minHeight: 142,
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: "35%",
    backgroundColor: colors.surface,
  },
  marketHeroShade: { backgroundColor: "rgba(5,12,14,0.42)" },
  trendCard: {
    padding: spacing.md,
    gap: spacing.xs,
    borderRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: colors.surfaceRaised,
  },
  trendHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  trendCopy: { flex: 1, gap: spacing.xs },
  trendTitle: { color: colors.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5 },
  trendDates: { flexDirection: "row", justifyContent: "space-between" },
  balancePanel: {
    position: "relative",
    paddingHorizontal: spacing.lg,
    paddingTop: 58,
    paddingBottom: spacing.sm,
  },
  financeDirectory: {
    backgroundColor: "rgba(14,17,20,0.92)",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    flexGrow: 1,
    padding: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  balancePanelHeader: {
    position: "absolute",
    right: spacing.lg,
    top: spacing.sm,
  },
  balanceFocus: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  balanceControls: { alignItems: "center", gap: spacing.xs },
  balanceAccountPill: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.pill,
  },
  balanceAccountLabel: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  balanceLabel: { color: colors.text, fontSize: 15, fontWeight: "500", textAlign: "center" },
  balanceValue: {
    color: colors.text,
    fontSize: 64,
    fontWeight: "800",
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    width: "100%",
  },
  balanceValueSuffix: { fontSize: 29, letterSpacing: -0.5 },
  balanceUnavailable: {
    color: colors.textMuted,
    fontSize: typography.body,
    lineHeight: 22,
    textAlign: "center",
  },
  balanceDetails: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.sm,
  },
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
  overviewGrid: {
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.035)",
    paddingHorizontal: spacing.sm,
  },
  section: { gap: spacing.sm },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: typography.caption,
    fontWeight: "800",
    paddingHorizontal: spacing.xs,
  },
  overviewEntry: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomColor: "rgba(244, 248, 245, 0.13)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    minHeight: 62,
    paddingVertical: spacing.sm,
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
