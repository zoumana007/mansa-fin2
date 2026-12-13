import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type DimensionValue,
  type GestureResponderEvent,
} from "react-native";
import Svg, { Circle, Path, Polyline, Rect } from "react-native-svg";

import type { ClientRuntime } from "../api/client-session";
import {
  getClientHomeAnalysis,
  getClientHomeCountryPayments,
  getClientHomeSpendingCountries,
  getClientSubscriptionCandidates,
  getClientUnusualMerchantSpending,
  type ClientHomeAnalysis,
  type ClientHomeCountryPayment,
  type HomeMapDays,
  type HomeMapKind,
  type ClientHomeSpendingCountry,
  type ClientSubscriptionCandidate,
  type ClientUnusualMerchantSpending,
} from "../api/transaction-categories";
import { listClientSavingsVaults, type ClientSavingsVault } from "../api/savings";
import { listClientBudgets, getClientBudgetUsage, type ClientBudget, type ClientBudgetUsage } from "../api/budgets";
import { formatMinorAmount, formatWalletAmount, getWalletSnapshot, type WalletHistoryEntry } from "../api/wallet";
import { expenseActivityStatusLabel, listExpenseActivity, type ExpenseActivityRow } from "../api/expense-activity";
import { listExpenseShares, type ExpenseShare } from "../api/transfers";
import { summarizeOwnedShare } from "../utils/expense-share-analysis";
import { loadBalanceVisibility } from "../api/wallet-preferences";
import { ContentState } from "../components/ContentState";
import { ClientModal } from "../components/ClientModal";
import { useClientMotionSettings } from "../components/ClientMotionPreferences";
import { MansaIcon } from "../components/MansaIcon";
import { MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import { canonicalMansaClientVisualDirection } from "../theme/canonical-visual-direction";
import { radius, spacing, typography } from "../theme/tokens";
import { resolveHomeAnalysisCurrencies, selectHomeAnalysisCurrency } from "../utils/home-analysis";
import { worldCountries } from "../maps/world-countries";

const visual = canonicalMansaClientVisualDirection;
const foundation = {
  ...visual.foundations,
  canvas: "#09090B",
  surface: "#19191D",
  raisedSurface: "#232328",
  textPrimary: "#F5F5F7",
  textSecondary: "#A1A1AA",
  positive: "#69C5A3",
  danger: "#D96B72",
};
const home = { ...visual.spaces.home, accent: "#C5AE82" };

export type HomeMapReturn = {
  countryCode: string;
  expanded: boolean;
  zoom: number;
  center: { x: number; y: number };
  offset: { x: number; y: number };
  currency: string | null;
  days: HomeMapDays;
  historyPage: number;
  kind: HomeMapKind;
};
type AnalysisModule = "overview" | "spending" | "world" | "subscriptions" | "savings" | "income" | "budget" | "shared" | "transfers" | "insights" | "forecast" | "recap" | "calendar";
const homeModules: readonly AnalysisModule[] = ["overview", "spending", "income", "transfers", "shared", "world", "insights", "recap"];
const financeModules: readonly AnalysisModule[] = ["savings", "budget", "subscriptions", "calendar", "forecast"];
const analysisModules = [
  ["overview", "Vue globale"],
  ["spending", "Dépenses"],
  ["world", "International"],
  ["subscriptions", "Abonnements"],
  ["savings", "Épargne"],
  ["income", "Revenus"],
  ["transfers", "Virements"],
  ["budget", "Budgets"],
  ["shared", "Dépenses partagées"],
  ["insights", "Insights"],
  ["forecast", "Prévisions"],
  ["recap", "Récapitulatif"],
  ["calendar", "Calendrier"],
] as const;
type Props = ClientRuntime & {
  onBack: () => void;
  scope?: "home" | "finance";
  onOpenFinance?: () => void;
  onOpenHistory?: (entryId: string) => void;
  onOpenShare?: (reference: string) => void;
  onManageFinance?: (view: "savings" | "budget") => void;
  financeSubscriptionDetails?: ReactNode;
  onOpenActivity?: (entryId: string, map: HomeMapReturn) => void;
  initialMap?: HomeMapReturn | null;
};
type Load<T> = { state: "pending" } | { state: "failed" } | { state: "ready"; value: T };
const pending = { state: "pending" } as const;
const failed = { state: "failed" } as const;
const rangeDate = new Intl.DateTimeFormat("fr", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function HomeAnalysisScreen(props: Props) {
  return (
    <HomeAnalysisJourney
      key={JSON.stringify([props.scope, props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function HomeAnalysisJourney({ onBack, onOpenActivity, initialMap, scope = "home", onOpenFinance, onOpenHistory, onOpenShare, onManageFinance, financeSubscriptionDetails, ...runtime }: Props) {
  const isFinance = scope === "finance";
  const analysisScroll = useRef<ScrollView>(null);
  const [analysisModule, setAnalysisModule] = useState<AnalysisModule>(
    isFinance ? "savings" : initialMap == null ? "overview" : "world",
  );
  const selectModule = (value: AnalysisModule) => {
    setAnalysisModule(value);
    analysisScroll.current?.scrollTo({ y: 0, animated: false });
  };
  const [analysis, setAnalysis] = useState<Load<ClientHomeAnalysis>>(pending);
  const [subscriptions, setSubscriptions] = useState<Load<ClientSubscriptionCandidate[]>>(pending);
  const [unusual, setUnusual] = useState<Load<ClientUnusualMerchantSpending[]>>(pending);
  const [countryPayments, setCountryPayments] =
    useState<Load<ClientHomeSpendingCountry[]>>(pending);
  const [mapDays, setMapDays] = useState<HomeMapDays>(initialMap?.days ?? 30);
  const [mapKind, setMapKind] = useState<HomeMapKind>(initialMap?.kind ?? "spending");
  const [requestedCurrency, setRequestedCurrency] = useState<string | null>(
    initialMap?.currency ?? null,
  );
  const [reload, setReload] = useState(0);
  const [vaults, setVaults] = useState<Load<ClientSavingsVault[]>>(pending);
  const [budgets, setBudgets] = useState<Load<ClientBudget[]>>(pending);
  const [budgetUsage, setBudgetUsage] = useState<Load<ClientBudgetUsage[]>>(pending);
  const [history, setHistory] = useState<Load<WalletHistoryEntry[]>>(pending);
  const [shares, setShares] = useState<Load<ExpenseActivityRow[]>>(pending);
  const [ownedShares, setOwnedShares] = useState<Load<ExpenseShare[]>>(pending);
  const [expandedGoal, setExpandedGoal] = useState<string | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [demoDashboard, setDemoDashboard] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [categoryChart, setCategoryChart] = useState<"bars" | "ring">("ring");
  const [categoryFocus, setCategoryFocus] = useState<string | null>(null);
  const [expandedSubscription, setExpandedSubscription] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void loadBalanceVisibility().then((visible) => {
      if (active) setBalanceVisible(visible);
    });
    return () => {
      active = false;
    };
  }, []);
  const displayAmount = (amount: string, currency: string) =>
    balanceVisible ? formatMinorAmount(amount, currency) : "Montant masqué";

  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    const load = <T,>(request: Promise<T>, set: (state: Load<T>) => void) => {
      set(pending);
      void request
        .then((value) => {
          if (!cancelled) set({ state: "ready", value });
        })
        .catch(() => {
          if (!cancelled) set(failed);
        });
    };
    load(getClientHomeAnalysis(runtime.session), setAnalysis);
    if (isFinance) {
      load(listClientSavingsVaults(runtime.session), setVaults);
      load(listClientBudgets(runtime.session), setBudgets);
      load(getClientBudgetUsage(runtime.session), setBudgetUsage);
      load(getClientSubscriptionCandidates(runtime.session), setSubscriptions);
    } else {
      load(getClientUnusualMerchantSpending(runtime.session), setUnusual);
    }
    return () => {
      cancelled = true;
    };
  }, [isFinance, reload, runtime.connectionState, runtime.session]);
  useEffect(() => {
    if (demoDashboard || isFinance || (analysisModule !== "transfers" && analysisModule !== "income" && analysisModule !== "shared") || runtime.session === null || runtime.connectionState !== "online") return;
    let active = true;
    if (analysisModule === "shared") {
      setShares(pending);
      setOwnedShares(pending);
      void listExpenseShares(runtime.session).then(value => {
        if (active) setOwnedShares({ state: "ready", value });
      }, () => { if (active) setOwnedShares(failed); });
      void listExpenseActivity(runtime.session, null).then(value => {
        if (active) setShares({ state: "ready", value });
      }, () => { if (active) setShares(failed); });
    } else {
      setHistory(pending);
      void getWalletSnapshot(runtime.session).then(value => {
        if (active) setHistory({ state: "ready", value: value.history });
      }, () => { if (active) setHistory(failed); });
    }
    return () => { active = false; };
  }, [analysisModule, demoDashboard, isFinance, reload, runtime.connectionState, runtime.session]);
  useEffect(() => {
    if (isFinance || runtime.session === null || runtime.connectionState !== "online") return;
    let active = true;
    setCountryPayments(pending);
    void getClientHomeSpendingCountries(runtime.session, undefined, mapDays, mapKind).then(
      (value) => {
        if (active) setCountryPayments({ state: "ready", value });
      },
      () => {
        if (active) setCountryPayments(failed);
      },
    );
    return () => {
      active = false;
    };
  }, [isFinance, mapDays, mapKind, reload, runtime.connectionState, runtime.session]);

  const snapshot = analysis.state === "ready" ? analysis.value : null;
  const { currencies, currency } = useMemo(
    () =>
      resolveHomeAnalysisCurrencies(
        snapshot,
        requestedCurrency,
        subscriptions.state === "ready" ? subscriptions.value : [],
        unusual.state === "ready" ? unusual.value : [],
        countryPayments.state === "ready" ? countryPayments.value : [],
      ),
    [snapshot, requestedCurrency, subscriptions, unusual, countryPayments],
  );
  const insight = useMemo(
    () =>
      snapshot === null || currency === undefined
        ? null
        : selectHomeAnalysisCurrency(snapshot, currency),
    [snapshot, currency],
  );
  const comparison = insight?.comparison;
  const categories = insight?.categories ?? [];
  const selectedCategory = categories.find(
    (item) => JSON.stringify([item.category, item.currencyCode]) === categoryFocus,
  );
  const merchants = insight?.merchants ?? [];
  const visibleSubscriptions =
    subscriptions.state === "ready"
      ? subscriptions.value.filter(
          (item) => currency === undefined || item.currencyCode === currency,
        )
      : [];
  const visibleUnusual =
    unusual.state === "ready"
      ? unusual.value.filter((item) => currency === undefined || item.currencyCode === currency)
      : [];

  return (
    <ScrollView
      ref={analysisScroll}
      contentContainerStyle={styles.container}
      indicatorStyle="white"
    >
      <View style={styles.topBar}>
        <MotionPressable
          accessibilityLabel={isFinance ? "Retour à Finance" : "Retour à l’accueil"}
          onPress={onBack}
          style={styles.roundAction}
        >
          <MansaIcon color={foundation.textPrimary} name="chevronLeft" size={20} />
        </MotionPressable>
        <View style={styles.topCopy}>
          <Text style={styles.eyebrow}>{isFinance ? "FINANCES" : "MANSA / ACCUEIL"}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            Analyse
          </Text>
        </View>
        {!demoDashboard && runtime.session !== null && runtime.connectionState === "online" ? (
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Actualiser l’analyse"
            disabled={!isFinance && analysis.state === "pending"}
            onPress={() => setReload((value) => value + 1)}
            style={styles.roundAction}
          >
            <MansaIcon color={home.accent} name="refresh" size={18} />
          </MotionPressable>
        ) : null}
      </View>

      {__DEV__ && demoDashboard ? (
        <MotionPressable
          accessibilityRole="button"
          onPress={() => {
            setDemoDashboard(false);
            selectModule(isFinance ? "savings" : "overview");
          }}
          style={styles.demoModeRow}
        >
          <Text style={styles.demoModeBadge}>Mode démo</Text>
          <Text style={styles.mapPreviewLabel}>Mes données</Text>
        </MotionPressable>
      ) : null}
      <AnalysisModuleTabs
        selected={analysisModule}
        onSelect={selectModule}
        scope={scope}
      />
      {__DEV__ && demoDashboard ? (
        <DemoAnalysis module={analysisModule} onSelect={selectModule} onOpenFinance={onOpenFinance} />
      ) : runtime.session === null ? (
        <ContentState
          message="Connectez-vous pour consulter votre analyse personnelle."
          state="empty"
        />
      ) : runtime.connectionState !== "online" ? (
        <ContentState
          message="L’analyse personnelle s’actualise lorsque vous êtes connecté."
          state="empty"
        />
      ) : (
        <>
          {isFinance ? <View style={styles.spendHero}>
            <Text style={styles.heroBody}>Vos objectifs, budgets et prochaines échéances.</Text>
          </View> : null}
          {isFinance && __DEV__ ? <MotionPressable accessibilityRole="button" onPress={() => setDemoDashboard(true)} style={styles.spendAction}>
            <Text style={styles.spendActionText}>Graphiques de démo</Text>
          </MotionPressable> : null}
          {analysisModule === "overview" || analysisModule === "spending" ? (
            <View style={styles.spendHero}>
              <View pointerEvents="none" style={styles.spendHeroOrbit}>
                <Svg width={190} height={180} viewBox="0 0 190 180">
                  {[42, 62, 82].map((r) => (
                    <Circle
                      key={r}
                      cx={127}
                      cy={70}
                      r={r}
                      fill="none"
                      stroke={home.accent}
                      strokeOpacity={0.12}
                    />
                  ))}
                </Svg>
              </View>
              <Text style={styles.spendHeroLabel}>Dépenses sur la période</Text>
              <Text style={styles.spendHeroAmount}>
                {comparison === undefined
                  ? "—"
                  : displayAmount(comparison.currentAmount, comparison.currencyCode)}
              </Text>
              <Text style={styles.heroBody}>
                {snapshot === null
                  ? "30 derniers jours"
                  : `${rangeDate.format(new Date(snapshot.currentStart))} – ${rangeDate.format(new Date(snapshot.end))} · UTC`}
              </Text>
              {snapshot !== null && comparison === undefined ? (
                <Text style={styles.heroBody}>Aucun débit comptabilisé sur cette période.</Text>
              ) : null}
            </View>
          ) : null}
          {analysisModule === "overview" ? (
            <View style={styles.spendActions}>
              <MotionPressable
                accessibilityRole="button"
                onPress={() => selectModule("world")}
                style={styles.spendAction}
              >
                <MansaIcon color={home.accent} name="globe" size={18} />
                <Text style={styles.spendActionText}>Carte du monde</Text>
              </MotionPressable>
              {__DEV__ ? (
                <MotionPressable
                  accessibilityRole="button"
                  onPress={() => {
                    setDemoDashboard(true);
                    selectModule("overview");
                  }}
                  style={styles.spendAction}
                >
                  <MansaIcon color={home.accent} name="activity" size={18} />
                  <Text style={styles.spendActionText}>Graphiques de démo</Text>
                </MotionPressable>
              ) : null}
            </View>
          ) : null}

          {(!isFinance || analysisModule === "forecast") && analysis.state === "pending" ? (
            <ContentState message="Préparation de votre analyse personnelle…" state="loading" />
          ) : null}
          {(!isFinance || analysisModule === "forecast") && analysis.state === "failed" ? (
            <ContentState
              message="Les chiffres de la période ne sont pas disponibles. Vous pouvez actualiser l’analyse."
              state="error"
            />
          ) : null}
          {currencies.length < 2 ? null : (
            <View accessibilityRole="radiogroup" style={styles.currencyList}>
              {currencies.map((code) => (
                <MotionPressable
                  key={code}
                  accessibilityLabel={`Analyser en ${code}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: code === currency }}
                  onPress={() => {
                    setRequestedCurrency(code);
                  }}
                  style={[styles.currency, code === currency ? styles.currencyActive : null]}
                >
                  <Text
                    style={[
                      styles.chartLabel,
                      code === currency ? styles.currencyTextActive : null,
                    ]}
                  >
                    {code}
                  </Text>
                </MotionPressable>
              ))}
            </View>
          )}
          {snapshot === null ||
          (analysisModule !== "overview" && analysisModule !== "spending") ? null : (
            <>
              {comparison === undefined || !balanceVisible ? null : (
                <Section title="Comparaison des dépenses">
                  {(() => {
                    const delta = BigInt(comparison.differenceAmount);
                    return (
                      <View style={styles.periodRow}>
                        {
                          <View
                            style={[
                              styles.delta,
                              delta > 0n ? styles.deltaWarning : styles.deltaPositive,
                            ]}
                          >
                            <Text style={styles.deltaText}>
                              {delta === 0n
                                ? "Stable"
                                : `${delta > 0n ? "+" : "−"}${formatMinorAmount((delta < 0n ? -delta : delta).toString(), comparison.currencyCode)}`}
                            </Text>
                            <Text style={styles.deltaCaption}>
                              par rapport aux 30 jours précédents
                            </Text>
                          </View>
                        }
                      </View>
                    );
                  })()}
                  {comparison === undefined || !balanceVisible
                    ? null
                    : (() => {
                        return <PeriodComparison current={comparison.currentAmount} difference={comparison.differenceAmount} currency={comparison.currencyCode} />;
                      })()}
                </Section>
              )}

              {analysisModule === "spending" ? (
                <Section title="Où va votre argent ?">
                  {categories.length === 0 ? (
                    <EmptyInsight label="Ajoutez des catégories à vos opérations pour voir votre répartition." />
                  ) : (
                    <View style={styles.chartSurface}>
                      {balanceVisible ? (
                        <View
                          accessibilityRole="radiogroup"
                          accessibilityLabel="Présentation des catégories"
                          style={styles.currencyList}
                        >
                          {(
                            [
                              ["bars", "Barres"],
                              ["ring", "Anneau"],
                            ] as const
                          ).map(([value, label]) => (
                            <MotionPressable
                              key={value}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: categoryChart === value }}
                              onPress={() => setCategoryChart(value)}
                              style={[
                                styles.currency,
                                value === categoryChart ? styles.currencyActive : null,
                              ]}
                            >
                              <Text style={styles.mapTitle}>{label}</Text>
                            </MotionPressable>
                          ))}
                        </View>
                      ) : null}
                      {balanceVisible && categoryChart === "ring" ? (
                        <CategoryRing
                          rows={categories.map((item, index) => ({
                            key: JSON.stringify([item.category, item.currencyCode]),
                            fraction: item.shareBasisPoints / 10000,
                            color: categoryColor(index),
                          }))}
                          onSelect={(key) => setCategoryFocus(current => current === key ? null : key)}
                          selected={selectedCategory === undefined ? null : categoryFocus}
                          label={selectedCategory?.category ?? "Total sur la période"}
                          amount={
                            selectedCategory !== undefined
                              ? displayAmount(
                                  selectedCategory.amount,
                                  selectedCategory.currencyCode,
                                )
                              : comparison === undefined
                                ? "—"
                                : displayAmount(comparison.currentAmount, comparison.currencyCode)
                          }
                        />
                      ) : null}
                      <Text style={styles.mapBody}>
                        Débits comptabilisés sur 30 jours. Chaque pourcentage représente la part du
                        total dans cette devise.
                      </Text>
                      {(showAllCategories ? categories : categories.slice(0, 6)).map(
                        (item, index) => {
                          const key = JSON.stringify([item.category, item.currencyCode]);
                          const isSelected = categoryFocus === key;
                          return (
                            <MotionPressable
                              key={key}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isSelected }}
                              disabled={!balanceVisible}
                              onPress={() =>
                                setCategoryFocus((current) => (current === key ? null : key))
                              }
                              style={[
                                styles.chartRow,
                                isSelected && balanceVisible ? styles.demoCategoryActive : null,
                              ]}
                            >
                              <View style={styles.chartCopy}>
                                {balanceVisible ? (
                                  <AnalysisSymbol label={item.category} color={categoryColor(index)} />
                                ) : null}
                                <Text style={[styles.chartLabel, styles.categoryName]}>
                                  {item.category}
                                </Text>
                                <Text style={styles.chartValue}>
                                  {displayAmount(item.amount, item.currencyCode)}
                                  {balanceVisible
                                    ? ` · ${item.shareBasisPoints === 0 && item.amount !== "0" ? "< 0,01" : (item.shareBasisPoints / 100).toLocaleString("fr-FR")} %`
                                    : ""}
                                </Text>
                              </View>
                              {!balanceVisible || categoryChart !== "bars" ? null : (
                                <View
                                  accessible
                                  accessibilityLabel={`${item.category} : ${item.shareBasisPoints === 0 && item.amount !== "0" ? "moins de 0,01" : String(item.shareBasisPoints / 100)} pour cent des débits catégorisés ou non catégorisés de cette devise`}
                                  style={styles.track}
                                >
                                  <View
                                    style={[
                                      styles.fill,
                                      {
                                        width:
                                          `${String(item.shareBasisPoints / 100)}%` as DimensionValue,
                                        backgroundColor:
                                          categoryColor(index),
                                      },
                                    ]}
                                  />
                                </View>
                              )}
                            </MotionPressable>
                          );
                        },
                      )}
                      {categories.length > 6 ? (
                        <MotionPressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: showAllCategories }}
                          onPress={() => setShowAllCategories((value) => !value)}
                          style={styles.mapPreview}
                        >
                          <Text style={styles.mapPreviewLabel}>
                            {showAllCategories
                              ? "Afficher moins"
                              : `Voir les ${categories.length} catégories`}
                          </Text>
                        </MotionPressable>
                      ) : null}
                    </View>
                  )}
                </Section>
              ) : null}

              {analysisModule !== "spending" || merchants.length === 0 ? null : (
                <Section title="Commerçants principaux">
                  {merchants.length === 0 ? (
                    <EmptyInsight label="Les commerçants apparaîtront lorsque leurs opérations seront enrichies." />
                  ) : (
                    <View style={styles.listSurface}>
                      {merchants.slice(0, 4).map((item) => (
                        <View
                          key={`${item.merchantId}-${item.currencyCode}`}
                          style={styles.listRow}
                        >
                          <View style={styles.merchantMark}>
                            <MansaIcon color={home.accent} name="activity" size={16} />
                          </View>
                          <Text numberOfLines={1} style={styles.listTitle}>
                            {item.merchantName}
                          </Text>
                          <Text style={styles.listAmount}>
                            {displayAmount(item.amount, item.currencyCode)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </Section>
              )}
            </>
          )}

          {analysisModule === "overview" ? (
            <AnalysisExplorer onSelect={selectModule} onOpenFinance={onOpenFinance} />
          ) : null}
          {analysisModule === "overview" && comparison !== undefined && balanceVisible ? (
            <MotionPressable accessibilityRole="button" onPress={() => selectModule("insights")} style={styles.summaryTile}>
              <Text style={styles.heroKicker}>MANSA INSIGHTS · ›</Text>
              <Text style={styles.summaryAmount}>{BigInt(comparison.differenceAmount) <= 0n ? "Dépenses maîtrisées" : "Dépenses en hausse"}</Text>
              <Text style={styles.heroBody}>Comprendre les variations de votre activité</Text>
            </MotionPressable>
          ) : null}
          {analysisModule === "income" || analysisModule === "transfers" ? (
            <AnalysisHistory kind={analysisModule} history={history} visible={balanceVisible} onOpen={onOpenHistory} onMap={() => { setMapKind("transfers"); selectModule("world"); }} />
          ) : null}
          {analysisModule === "shared" ? <AnalysisShares shares={shares} owned={ownedShares} visible={balanceVisible} onOpen={onOpenShare} /> : null}
          {analysisModule === "savings" ? (
            <Section title="Mes objectifs">
              {onManageFinance ? <MotionPressable accessibilityRole="button" onPress={() => onManageFinance("savings")} style={styles.spendAction}>
                <MansaIcon name="finance" color={home.accent} size={17} /><Text style={styles.spendActionText}>Gérer mes coffres</Text>
              </MotionPressable> : null}
              {vaults.state === "ready" && balanceVisible ? <SavingsAllocation vaults={vaults.value} selected={expandedGoal} onSelect={setExpandedGoal} /> : null}
              {vaults.state !== "ready" ? <EmptyInsight label={vaults.state === "pending" ? "Chargement des objectifs…" : "Objectifs indisponibles."} /> : vaults.value.length === 0 ? <EmptyInsight label="Aucun coffre à analyser." /> : vaults.value.map(item => (
                <MotionPressable key={item.id} accessibilityRole="button" accessibilityState={{ expanded: expandedGoal === item.id }} onPress={() => setExpandedGoal(current => current === item.id ? null : item.id)} style={styles.goalTile}>
                  <View style={styles.goalRow}>
                    <AnalysisSymbol label={item.title} color={home.accent} vault />
                    <View style={styles.goalCopy}>
                      <Text style={styles.mapTitle}>{item.title}</Text>
                      <Text style={styles.summaryAmount}>{displayAmount(item.balance, item.wallet.currencyCode)}</Text>
                      <Text style={styles.heroBody}>{item.targetAmount === null ? "Sans objectif chiffré" : "Objectif : " + displayAmount(item.targetAmount, item.wallet.currencyCode)}</Text>
                    </View>
                    {item.targetAmount !== null && balanceVisible ? <GoalRing value={item.balance} target={item.targetAmount} /> : null}
                    <MansaIcon name={expandedGoal === item.id ? "chevronDown" : "chevronRight"} color={foundation.textSecondary} size={16} />
                  </View>
                  {balanceVisible && item.targetAmount !== null ? <GoalCompletion value={item.balance} target={item.targetAmount} /> : null}
                  {expandedGoal === item.id ? <Text style={styles.heroBody}>{item.targetDate === null ? "Sans échéance" : "Échéance : " + rangeDate.format(new Date(item.targetDate))} · {item.status === "ACTIVE" ? "Actif" : item.status === "PAUSED" ? "En pause" : "Archivé"}</Text> : null}
                </MotionPressable>
              ))}
            </Section>
          ) : null}
          {analysisModule === "budget" ? (
            <Section title="Mes budgets">
              {onManageFinance ? <MotionPressable accessibilityRole="button" onPress={() => onManageFinance("budget")} style={styles.spendAction}>
                <MansaIcon name="activity" color={home.accent} size={17} /><Text style={styles.spendActionText}>Gérer mes budgets</Text>
              </MotionPressable> : null}
              {budgets.state !== "ready" ? <EmptyInsight label={budgets.state === "pending" ? "Chargement des budgets…" : "Budgets indisponibles."} /> : budgets.value.length === 0 ? <EmptyInsight label="Aucun budget à analyser." /> : budgets.value.map(item => {
                const usage = budgetUsage.state === "ready" ? budgetUsage.value.find(value => value.budgetId === item.id) : undefined;
                return <MotionPressable key={item.id} accessibilityRole="button" accessibilityState={{ expanded: expandedGoal === item.id }} onPress={() => setExpandedGoal(current => current === item.id ? null : item.id)} style={styles.summaryTile}>
                  <View style={styles.chartCopy}><Text style={styles.mapTitle}>{item.title}</Text><Text style={styles.heroKicker}>›</Text></View>
                  <Text style={styles.summaryAmount}>{usage === undefined ? "—" : displayAmount(usage.spentAmount, item.currencyCode)}</Text>
                  {usage !== undefined && balanceVisible ? <BudgetGauge value={usage.spentAmount} target={item.limitAmount} warning={usage.exceeded} /> : null}
                  <Text style={styles.heroBody}>Limite : {displayAmount(item.limitAmount, item.currencyCode)}</Text>
                  {expandedGoal === item.id ? <Text style={styles.heroBody}>{usage === undefined ? "Utilisation indisponible" : "Reste : " + displayAmount(usage.remainingAmount, item.currencyCode)}</Text> : null}
                </MotionPressable>;
              })}
            </Section>
          ) : null}
          {analysisModule === "forecast" || analysisModule === "recap" || analysisModule === "insights" ? (
            <Section title={analysisModules.find(([key]) => key === analysisModule)?.[1] ?? "Analyse"}>
              {comparison === undefined || !balanceVisible ? <EmptyInsight label="Aucune donnée visible pour cette période." /> : (
                <View style={styles.demoOverviewHero}>
                  <Text style={styles.heroBody}>{analysisModule === "forecast" ? "Projection indicative sur 30 jours au rythme actuel" : "Dépenses sur 30 jours"}</Text>
                  <Text style={styles.spendHeroAmount}>{displayAmount(analysisModule === "forecast" ? (BigInt(comparison.averageDailyAmount) * 30n).toString() : comparison.currentAmount, comparison.currencyCode)}</Text>
                  <Insight label="Moyenne quotidienne" value={displayAmount(comparison.averageDailyAmount, comparison.currencyCode)} />
                  <Insight label="Période précédente" value={displayAmount(comparison.previousAmount, comparison.currencyCode)} />
                  {analysisModule === "forecast" ? <Text style={styles.heroBody}>Estimation linéaire, pas une prédiction ni un engagement.</Text> : null}
                </View>
              )}
              {analysisModule === "insights" ? visibleUnusual.map(item => <Insight key={item.merchantId + item.chargedAt} label={item.merchantName} value={displayAmount(item.amount, item.currencyCode)} />) : null}
            </Section>
          ) : null}
          {analysisModule === "calendar" ? (
            <Section title="Calendrier des paiements attendus">
              {balanceVisible ? <ExpectedPaymentsChart items={visibleSubscriptions} /> : null}
              {visibleSubscriptions.length === 0 ? <EmptyInsight label="Aucun paiement récurrent disponible." /> : visibleSubscriptions.slice().sort((a,b) => a.nextExpectedAt.localeCompare(b.nextExpectedAt)).map(item => <Insight key={item.merchantId + item.currencyCode} label={rangeDate.format(new Date(item.nextExpectedAt)) + " · " + item.merchantName} value={displayAmount(item.amount, item.currencyCode)} />)}
            </Section>
          ) : null}
          {analysisModule === "subscriptions" ? (
            <Section title="Paiements récurrents">
              {balanceVisible ? <ExpectedPaymentsChart items={visibleSubscriptions} /> : null}
              {subscriptions.state === "ready" && balanceVisible && visibleSubscriptions.length > 0 ? <SubscriptionSummary items={visibleSubscriptions} onCalendar={() => selectModule("calendar")} /> : null}

              {subscriptions.state === "failed" ? (
                <EmptyInsight label="Les abonnements détectés n’ont pas pu être chargés." />
              ) : null}
              {!isFinance && unusual.state === "failed" ? (
                <EmptyInsight label="Les variations de dépenses n’ont pas pu être chargées." />
              ) : null}
              {subscriptions.state === "pending" ? (
                <EmptyInsight label="Recherche des observations récentes…" />
              ) : null}
              {subscriptions.state === "ready" &&
              visibleSubscriptions.length === 0 ? (
                <EmptyInsight label="Aucun paiement récurrent détecté pour le moment." />
              ) : financeSubscriptionDetails !== undefined ? null : (
                <View style={styles.insightStack}>
                  {visibleSubscriptions.map((item) => {
                    const key = item.merchantId + item.currencyCode;
                    return <MotionPressable key={key} accessibilityRole="button" accessibilityState={{ expanded: expandedSubscription === key }} onPress={() => setExpandedSubscription(current => current === key ? null : key)} style={styles.summaryTile}>
                      <View style={styles.chartCopy}><Text style={styles.mapTitle}>{item.merchantName}</Text><Text style={styles.heroKicker}>›</Text></View>
                      <Text style={styles.summaryAmount}>{displayAmount(item.amount, item.currencyCode)}</Text>
                      <Text style={styles.heroBody}>Mensuel · Détecté</Text>
                      {expandedSubscription === key ? <Text style={styles.heroBody}>Prochaine échéance estimée : {rangeDate.format(new Date(item.nextExpectedAt))}</Text> : null}
                    </MotionPressable>;
                  })}
                </View>
              )}
              {financeSubscriptionDetails}
            </Section>
          ) : null}

          {analysisModule === "world" ? (
            <View>
              <Section title="Activité dans le monde">
                <SpendingWorldMap
                  session={runtime.session}
                  initialMap={initialMap ?? null}
                  onOpenActivity={onOpenActivity}
                  data={countryPayments}
                  days={mapDays}
                  kind={mapKind}
                  onChangeKind={(value) => {
                    if (value === mapKind) return;
                    setCountryPayments(pending);
                    setMapKind(value);
                  }}
                  onChangeDays={(value) => {
                    if (value === mapDays) return;
                    setCountryPayments(pending);
                    setMapDays(value);
                  }}
                  currency={currency}
                  balanceVisible={balanceVisible}
                />
              </Section>
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const mapNames =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["fr"], { type: "region", fallback: "none" })
    : null;
const countryShapes = new Map(
  worldCountries.flatMap(({ code, name }) => (code === null ? [] : ([[code, name]] as const))),
);
const countryName = (code: string) => mapNames?.of(code) ?? countryShapes.get(code) ?? code;
const noCountries: readonly ClientHomeSpendingCountry[] = [];
const demoCountries: readonly ClientHomeSpendingCountry[] = [
  { countryCode: "ML", currencyCode: "XOF", amount: "48200", count: 8 },
  { countryCode: "SN", currencyCode: "XOF", amount: "23500", count: 4 },
  { countryCode: "CI", currencyCode: "XOF", amount: "16750", count: 3 },
  { countryCode: "FR", currencyCode: "EUR", amount: "6450", count: 2 },
  { countryCode: "MA", currencyCode: "MAD", amount: "28400", count: 3 },
];
const demoCountryPayments: Partial<Record<string, readonly (readonly [string, string, string])[]>> =
  {
    ML: [
      ["Marché Indigo", "28 nov.", "8200"],
      ["Café Atlas", "23 nov.", "3100"],
      ["Atelier Baobab", "19 nov.", "6900"],
    ],
    SN: [
      ["Épicerie Horizon", "27 nov.", "8500"],
      ["Café Sillage", "22 nov.", "4500"],
      ["Librairie Nacre", "16 nov.", "6000"],
    ],
    CI: [
      ["Cantine Mosaïque", "25 nov.", "6250"],
      ["Marché Soleil", "20 nov.", "7500"],
      ["Café Dune", "14 nov.", "3000"],
    ],
    FR: [
      ["Maison Nuage", "26 nov.", "3900"],
      ["Épicerie Plume", "17 nov.", "2550"],
    ],
    MA: [
      ["Atelier Safran", "28 nov.", "12400"],
      ["Café Azur", "21 nov.", "8000"],
      ["Marché Sable", "15 nov.", "8000"],
    ],
  };

const demoCategories = [
  { name: "Logement", amount: 140000, color: "#CAA86B" },
  { name: "Courses", amount: 62000, color: "#82AADE" },
  { name: "Transport", amount: 38500, color: "#68BBAA" },
  { name: "Sorties", amount: 34500, color: "#B59AD3" },
  { name: "Abonnements", amount: 15000, color: "#D3947C" },
] as const;
const demoSubscriptions = [
  { name: "Studio Lune", amount: 7500 },
  { name: "Sonora Démo", amount: 4500 },
  { name: "Nuage Démo", amount: 3000 },
] as const;
const demoSavings = [
  { name: "Coussin d’urgence", saved: 85000, goal: 150000 },
  { name: "Voyage", saved: 42000, goal: 120000 },
  { name: "Projet équipement", saved: 26000, goal: 26000 },
] as const;
const demoAmount = (value: number) => formatMinorAmount(String(value), "XOF");
const demoWeekly = [0, 62000, 138500, 217000, 290000] as const;
const demoTrendDates = ["1 déc.", "8 déc.", "15 déc.", "22 déc.", "29 déc."] as const;
const categoryPalette = ["#CAA86B", "#82AADE", "#68BBAA", "#B59AD3", "#D3947C"] as const;
const categoryColor = (index: number) => categoryPalette[index % categoryPalette.length] ?? home.accent;

function AnalysisSymbol({ label, color, vault = false }: { label: string; color: string; vault?: boolean }) {
  const key = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const path = /aliment|courses|epicer|supermarche/.test(key) ? "M3 5h2l2 10h11l3-7H6m3 11h.01m8 0h.01"
    : /transport|carburant|essence|voiture/.test(key) ? "M4 16v-4l2-5h12l2 5v4H4m2 0v2m12-2v2M4 12h16"
    : /restaur|cafe|repas|sorties/.test(key) ? "M5 4v5a2 2 0 0 0 4 0V4M7 11v9m9-7h3V4c-3 2-4 5-3 9Zm3 0v7"
    : /abonnement/.test(key) ? "M4 10a8 8 0 0 1 14-4l2 2m0-4v4h-4m4 6a8 8 0 0 1-14 4l-2-2m0 4v-4h4"
    : /logement|maison|loyer/.test(key) ? "M3 11l9-7 9 7M5 10v10h14V10m-9 10v-6h4v6"
    : /achat|shopping|mode/.test(key) ? "M5 8h14l2 12H3L5 8Zm4 1V6a3 3 0 0 1 6 0v3"
    : /voyage|vacances/.test(key) ? "m3 12 18-7-7 16-3-7-8-2Zm8 2 5-5"
    : /sante|pharma/.test(key) ? "M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z"
    : "M4 5h7v7H4Zm9 0h7v7h-7ZM4 14h7v6H4Zm9 0h7v6h-7Z";
  return <View accessible={false} style={[styles.analysisSymbol, { borderColor: color + "40" }]}>
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {vault ? <><Rect x={2.5} y={5} width={19} height={14} rx={3} fill={color} fillOpacity={0.12} /><Rect x={5} y={7.5} width={14} height={9} rx={1.5} /><Circle cx={12} cy={12} r={2.5} /><Path d="M12 9.5v5m-2.5-2.5h5m-7 7v2m9-2v2" /></> : <Path d={path} fill={color} fillOpacity={0.1} />}
    </Svg>
  </View>;
}

function SubscriptionSummary({ items, onCalendar }: { items: ClientSubscriptionCandidate[]; onCalendar: () => void }) {
  const currencies = [...new Set(items.map(item => item.currencyCode))];
  return <>{currencies.map(currency => {
    const rows = items.filter(item => item.currencyCode === currency);
    const total = rows.reduce((sum, item) => sum + BigInt(item.amount), 0n);
    return <View key={currency} style={styles.summaryTile}>
      <Text style={styles.heroBody}>Coût mensuel estimé · {rows.length} paiements détectés</Text>
      <Text style={styles.spendHeroAmount}>{formatMinorAmount(total.toString(), currency)}</Text>
      <Text style={styles.heroBody}>Sur un an : {formatMinorAmount((total * 12n).toString(), currency)}</Text>
      {total > 0n ? <View style={styles.allocationTrack}>{rows.map((item, index) => <View key={item.merchantId} style={{ flex: Number(BigInt(item.amount) * 100000n / total), backgroundColor: categoryPalette[index % categoryPalette.length], borderRadius: 5 }} />)}</View> : null}
      {rows.map((item, index) => <View key={item.merchantId} style={styles.chartCopy}><View style={[styles.demoCategoryDot, { backgroundColor: categoryPalette[index % categoryPalette.length] }]} /><Text style={styles.categoryName}>{item.merchantName}</Text><Text style={styles.mapTitle}>{formatMinorAmount(item.amount, currency)}</Text></View>)}
      <MotionPressable accessibilityRole="button" onPress={onCalendar} style={styles.mapPreview}><Text style={styles.mapPreviewLabel}>Voir les prochaines échéances ›</Text></MotionPressable>
    </View>;
  })}</>;
}

function SavingsAllocation({ vaults, selected, onSelect }: { vaults: ClientSavingsVault[]; selected: string | null; onSelect: (id: string | null) => void }) {
  const active = vaults.filter(item => item.status !== "ARCHIVED");
  const currencies = [...new Set(active.map(item => item.wallet.currencyCode))];
  return <>{currencies.map(currency => {
    const rows = active.filter(item => item.wallet.currencyCode === currency);
    const total = rows.reduce((sum, item) => sum + BigInt(item.balance), 0n);
    return <View key={currency} style={styles.goalTile}>
      <Text style={styles.heroBody}>Épargne constituée · {currency}</Text>
      <Text style={styles.spendHeroAmount}>{formatMinorAmount(total.toString(), currency)}</Text>
      {total > 0n ? <View accessible={false} style={styles.savingsTrack}>{rows.map((item, index) => BigInt(item.balance) <= 0n ? null : <View key={item.id} style={{ flex: Math.max(1, Number(BigInt(item.balance) * 100000n / total)), backgroundColor: categoryColor(index), opacity: selected === null || selected === item.id ? 1 : 0.35 }} />)}</View> : null}
      {rows.map((item, index) => (
        <MotionPressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: selected === item.id }} onPress={() => onSelect(selected === item.id ? null : item.id)} style={[styles.allocationLegend, selected === item.id ? styles.demoCategoryActive : null]}>
          <View style={[styles.demoCategoryDot, { backgroundColor: categoryColor(index) }]} />
          <Text style={[styles.heroBody, styles.categoryName]}>{item.title}</Text>
          <Text style={styles.mapTitle}>{selected === item.id ? formatMinorAmount(item.balance, currency) : `${total > 0n ? (Number(BigInt(item.balance) * 1000n / total) / 10).toLocaleString("fr-FR") : "0"} %`}</Text>
        </MotionPressable>
      ))}
    </View>;
  })}</>;
}

function GoalRing({ value, target, warning = false }: { value: string; target: string; warning?: boolean }) {
  const limit = BigInt(target);
  const ratio = limit > 0n ? BigInt(value) * 100n / limit : 0n;
  const percent = Number(ratio > 100n ? 100n : ratio < 0n ? 0n : ratio);
  const circumference = 2 * Math.PI * 26;
  return <View style={styles.goalRing}>
    <Svg width={76} height={76} viewBox="0 0 64 64">
      <Circle cx={32} cy={32} r={26} fill="none" stroke={foundation.raisedSurface} strokeWidth={5} />
      {percent > 0 ? <Circle cx={32} cy={32} r={26} fill="none" stroke={warning ? foundation.danger : percent === 100 ? foundation.positive : home.accent} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${circumference * percent / 100} ${circumference}`} rotation={-90} origin="32, 32" /> : null}
    </Svg>
    <View pointerEvents="none" style={styles.goalRingCaption}><Text style={styles.mapTitle}>{ratio.toString()} %</Text></View>
  </View>;
}

function GoalCompletion({ value, target }: { value: string; target: string }) {
  const completed = BigInt(target) > 0n && BigInt(value) >= BigInt(target);
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!completed || reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const reveal = Animated.timing(progress, { toValue: 1, duration: 280, useNativeDriver: true });
    reveal.start();
    return () => reveal.stop();
  }, [completed, progress, reduced]);
  if (!completed) return null;
  return <Animated.View style={[styles.goalCompletion, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }] }]}>
    <Text style={styles.goalCompletionLabel}>✓  Objectif atteint</Text>
  </Animated.View>;
}

function BudgetGauge({ value, target, warning }: { value: string; target: string; warning: boolean }) {
  const limit = BigInt(target);
  const ratio = limit > 0n ? BigInt(value) * 100n / limit : 0n;
  const fraction = Number(ratio > 100n ? 100n : ratio < 0n ? 0n : ratio) / 100;
  const length = Math.PI * 90;
  return <View style={{ alignItems: "center" }}>
    <Svg width={220} height={116} viewBox="0 0 220 116">
      <Path d="M20 105 A90 90 0 0 1 200 105" fill="none" stroke={foundation.raisedSurface} strokeWidth={12} strokeLinecap="round" />
      {fraction > 0 ? <Path d="M20 105 A90 90 0 0 1 200 105" fill="none" stroke={warning ? foundation.danger : home.accent} strokeWidth={12} strokeLinecap="round" strokeDasharray={`${length * fraction} ${length}`} /> : null}
    </Svg>
    <View style={{ position: "absolute", bottom: 8, alignItems: "center" }}><Text style={styles.summaryAmount}>{ratio.toString()} %</Text><Text style={styles.heroBody}>du budget utilisé</Text></View>
  </View>;
}

function PeriodComparison({ current, difference, currency }: { current: string; difference: string; currency: string }) {
  const [selected, setSelected] = useState(1);
  const values = [BigInt(current) - BigInt(difference), BigInt(current)];
  const max = values.reduce((highest, value) => value > highest ? value : highest, 0n);
  const scale = max > 0n ? max : 1n;
  const labels = ["30 j précédents", "30 j actuels"];
  const motion = useClientMotionSettings();
  const select = (index: number) => {
    setSelected(index);
    if (motion?.preferences.vibration === true)
      void import("expo-haptics").then(({ selectionAsync }) => selectionAsync()).catch(() => undefined);
  };
  return (
    <View style={styles.periodChart}>
      <Text style={styles.heroBody}>{labels[selected]}</Text>
      <Text style={styles.summaryAmount}>{formatMinorAmount((values[selected] ?? 0n).toString(), currency)}</Text>
      <Text style={styles.axisTitle}>Montant des dépenses · {currency}</Text>
      <View style={styles.comparisonPlot}>
        <ChartTicks labels={[4n, 3n, 2n, 1n, 0n].map(tick => formatMinorAmount((scale * tick / 4n).toString(), currency))} />
        <View style={styles.plotBody}>
          <View pointerEvents="none" style={styles.gridLines}>
            {[0, 1, 2, 3, 4].map(tick => <View key={tick} style={styles.gridLine} />)}
          </View>
          {values.map((value, index) => (
            <MotionPressable key={index} accessibilityRole="button" accessibilityState={{ selected: selected === index }} accessibilityLabel={`${labels[index]} : ${formatMinorAmount(value.toString(), currency)}`} onPress={() => select(index)} style={styles.plotColumn}>
              <View style={[styles.plotBar, { height: `${Number((value > 0n ? value : 0n) * 10000n / scale) / 100}%`, backgroundColor: selected === index ? home.accent : "#62626B" }]} />
            </MotionPressable>
          ))}
        </View>
      </View>
      <View style={styles.plotLegend}>{labels.map((label, index) => <MotionPressable key={label} accessibilityRole="button" accessibilityState={{ selected: selected === index }} onPress={() => select(index)} style={styles.legendItem}>
        <View style={[styles.demoCategoryDot, { backgroundColor: selected === index ? home.accent : "#62626B" }]} />
        <Text style={[styles.legendLabel, selected === index ? { color: foundation.textPrimary } : null]}>{label}</Text>
      </MotionPressable>)}</View>
      <Text style={styles.axisCaption}>Périodes comparées · 30 jours chacune</Text>
    </View>
  );
}

function CategoryRing({
  rows,
  selected,
  label,
  amount,
  onSelect,
}: {
  rows: readonly { key: string; fraction: number; color: string }[];
  onSelect?: (key: string) => void;
  selected: string | null;
  label: string;
  amount: string;
}) {
  const point = (fraction: number) => {
    const angle = (fraction - 0.25) * 2 * Math.PI;
    return `${66 + 50 * Math.cos(angle)} ${66 + 50 * Math.sin(angle)}`;
  };
  let running = 0;
  return (
    <View accessible accessibilityLabel={`${label} : ${amount}`} style={styles.demoRing}>
      <Svg width={180} height={180} viewBox="0 0 132 132">
        <Circle
          cx={66}
          cy={66}
          r={50}
          fill="none"
          stroke={foundation.raisedSurface}
          strokeWidth={12}
        />
        {rows.map(({ key, fraction, color }) => {
          const length = Math.min(1 - running, fraction);
          if (length <= 0) return null;
          const start = running;
          running += length;
          // A real arc keeps the touch area on its own segment, unlike overlapping dashed circles.
          const gap = Math.min(0.006, length / 4);
          const arc = `M${point(start + gap)} A50 50 0 ${length - 2 * gap > 0.5 ? 1 : 0} 1 ${point(running - gap)}`;
          return (
            <Path
              key={key}
              d={arc}
              fill="none"
              stroke={color}
              opacity={selected === null || selected === key ? 1 : 0.25}
              strokeWidth={selected === key ? 16 : 12}
              onPress={() => onSelect?.(key)}
            />
          );
        })}
      </Svg>
      <View pointerEvents="none" style={styles.ringCaption}>
        <Text numberOfLines={1} style={styles.ringLabel}>
          {label}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ringAmount}>
          {amount}
        </Text>
      </View>
    </View>
  );
}

const explorerItems = [
  ["spending", "Dépenses", "Par catégorie", "M9 4h14l2 5v21l-4-2-5 2-5-2-4 2V9Zm2 9h10m-10 5h10m-10 5h6"],
  ["world", "Dans le monde", "Par pays", "M29 17a12 12 0 1 1-24 0 12 12 0 0 1 24 0ZM6 17h22M17 5c-8 7-8 17 0 24 8-7 8-17 0-24Z"],
  ["transfers", "Virements", "Envois et réceptions", "M5 11h23m-6-6 6 6-6 6m6 6H5m6-6-6 6 6 6"],
  ["subscriptions", "Abonnements", "Paiements récurrents", "M6 14a11 11 0 0 1 18-6l4 4m0-7v7h-7m7 8a11 11 0 0 1-18 6l-4-4m0 7v-7h7m9-5H12"],
  ["savings", "Objectifs", "Épargne", "M5 16v-3a8 8 0 0 1 8-8h8a8 8 0 0 1 8 8v14H5Zm0 0h24m-15-2h6v5h-6Z"],
  ["budget", "Budgets", "Suivi des limites", "M4 13h21a4 4 0 0 1 4 4v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V13Zm1-1 16-7 3 8m5 5h-8a3 3 0 0 0 0 6h8m-7-3h.01"],
  ["shared", "Dépenses partagées", "Vue collective", "M15 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm12 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 27v-3c0-6 10-7 14-2 4-5 14-4 14 2v3Z"],
  ["insights", "Variations", "Comparer les périodes", "m5 11 7 6 7-5 9 10m-7 0h7v-7M5 28h23"],
  ["forecast", "Prévisions", "Projection", "M6 27h22M7 22l6-6 4 3 10-12m-7 0h7v7"],
  ["calendar", "Calendrier", "Échéances", "M9 5v7m16-7v7M5 14h24M5 10c0-2 1-3 3-3h18c2 0 3 1 3 3v16c0 2-1 3-3 3H8c-2 0-3-1-3-3Zm6 10h3m5 0h3m-11 5h3"],
  ["recap", "Récapitulatif", "Bilan financier", "M9 5h12l6 6v18H7V7l2-2Zm12 0v7h6m-15 6h10m-10 5h8"],
] as const;

function AnalysisExplorer({ onSelect, onOpenFinance }: { onSelect: (module: AnalysisModule) => void; onOpenFinance?: (() => void) | undefined }) {
  return <Section title="Explorer votre activité"><View style={styles.explorerList}>
    {explorerItems.filter(([value]) => homeModules.includes(value)).map(([value, label, subtitle, path], index) => {
      const tone = categoryColor(index);
      return <MotionPressable key={value} accessibilityRole="button" onPress={() => onSelect(value)} style={styles.explorerRow}>
        <View accessible={false} style={styles.explorerIcon}>
          <Svg width={39} height={39} viewBox="0 0 34 34">
            <Circle cx={17} cy={18} r={15} fill={tone} fillOpacity={0.10} />
            <Path d={path} fill="none" stroke={tone} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
        <View style={styles.goalCopy}><Text style={styles.mapTitle}>{label}</Text><Text style={styles.heroBody}>{subtitle}</Text></View>
        <MansaIcon name="chevronRight" color={foundation.textSecondary} size={16} />
      </MotionPressable>;
    })}
  </View>
  {onOpenFinance === undefined ? null : <MotionPressable accessibilityRole="button" onPress={onOpenFinance} style={styles.financeLink}>
    <MansaIcon name="finance" color={home.accent} size={22} />
    <View style={styles.goalCopy}><Text style={styles.mapTitle}>Épargne et budgets</Text><Text style={styles.heroBody}>Retrouvez vos objectifs et échéances dans Finance</Text></View>
    <MansaIcon name="chevronRight" color={foundation.textSecondary} size={16} />
  </MotionPressable>}</Section>;
}

function AnalysisHistory({ kind, history, visible, onOpen, onMap }: {
  kind: "income" | "transfers"; history: Load<WalletHistoryEntry[]>; visible: boolean;
  onOpen: ((id: string) => void) | undefined; onMap: () => void;
}) {
  const [direction, setDirection] = useState<"all" | "DEBIT" | "CREDIT">("all");
  const [channel, setChannel] = useState<"all" | "mansa" | "external">("all");
  const rows = history.state === "ready" ? history.value.filter(item => kind === "income"
    ? item.direction === "CREDIT" && item.operation?.kind !== "TRANSFER" && !/transfer|virement/i.test(item.transaction.type)
    : item.operation?.kind === "TRANSFER" && channel !== "external" && (direction === "all" || direction === item.direction)) : [];
  return <Section title={kind === "income" ? "Entrées du compte" : "Virements du compte"}>
    <Text style={styles.heroBody}>{kind === "income" ? "Crédits hors virements identifiés. Ces entrées peuvent aussi inclure des remboursements." : "Historique des virements identifiés dans l’activité du compte."}</Text>
    {kind === "transfers" ? <>
      <View style={styles.currencyList}>{([["all", "Tous les canaux"], ["mansa", "Mansa"], ["external", "Externes"]] as const).map(([id, label]) => <MotionPressable key={id} accessibilityRole="button" accessibilityState={{ selected: channel === id }} onPress={() => setChannel(id)} style={[styles.currency, channel === id && styles.currencyActive]}><Text style={styles.mapTitle}>{label}</Text></MotionPressable>)}</View>
      <View style={styles.currencyList}>{([["all", "Tous"], ["DEBIT", "Envoyés"], ["CREDIT", "Reçus"]] as const).map(([id, label]) => <MotionPressable key={id} accessibilityRole="button" accessibilityState={{ selected: direction === id }} onPress={() => setDirection(id)} style={[styles.currency, direction === id && styles.currencyActive]}><Text style={styles.mapTitle}>{label}</Text></MotionPressable>)}</View>
      <MotionPressable accessibilityRole="button" onPress={onMap} style={styles.spendAction}><MansaIcon name="globe" color={home.accent} size={17} /><Text style={styles.spendActionText}>Virements sur la carte</Text></MotionPressable>
    </> : null}
    {kind === "transfers" && channel === "external" ? <EmptyInsight label="Aucune source de virements externes n’est raccordée à cet historique." /> : rows.length === 0 ? <EmptyInsight label={history.state === "pending" ? "Chargement de l’activité…" : history.state === "failed" ? "Activité indisponible." : "Aucune opération à afficher."} /> : <View style={styles.explorerList}>
      {rows.map(item => <MotionPressable key={item.id} accessibilityRole="button" disabled={onOpen === undefined} onPress={() => onOpen?.(item.id)} style={styles.explorerRow}>
        <MansaIcon name={kind === "income" ? "activity" : "transfer"} size={19} color={home.accent} />
        <View style={styles.goalCopy}><Text style={styles.mapTitle}>{item.label}</Text><Text style={styles.heroBody}>{rangeDate.format(new Date(item.createdAt))} · {item.direction === "CREDIT" ? "Reçu" : "Envoyé"}</Text></View>
        <Text style={styles.mapTitle}>{visible ? formatWalletAmount(item.amount, item.currencyCode, item.exactAmount) : "Montant masqué"}</Text>
      </MotionPressable>)}
    </View>}
  </Section>;
}

function AnalysisShares({ shares, owned, visible, onOpen }: { shares: Load<ExpenseActivityRow[]>; owned: Load<ExpenseShare[]>; visible: boolean; onOpen: ((reference: string) => void) | undefined }) {
  const ownedReferences = new Set(owned.state === "ready" ? owned.value.map(item => item.publicReference) : []);
  const parts = shares.state === "ready" ? shares.value.filter(item => item.perspective === "RECEIVED" || !ownedReferences.has(item.shareReference)) : [];
  return <Section title="Suivi de vos partages">
    <Text style={styles.heroBody}>Les remboursements reçus et les demandes en attente sont comptés séparément.</Text>
    {owned.state === "failed" ? <EmptyInsight label="Les totaux de vos dépenses n’ont pas pu être chargés." /> : null}
    {owned.state === "ready" ? owned.value.map(share => {
      const { total, paid, pending: awaiting } = summarizeOwnedShare(share);
      const amount = (value: string) => visible ? formatMinorAmount(value, share.currencyCode) : "Montant masqué";
      return <MotionPressable key={share.publicReference} accessibilityRole="button" disabled={onOpen === undefined} onPress={() => onOpen?.(share.publicReference)} style={styles.goalTile}>
        <Text style={styles.mapTitle}>{share.description || "Dépense partagée"}</Text>
        <Insight label="Montant total" value={amount(total)} />
        <Insight label="Remboursé" value={amount(paid)} />
        <Insight label="Demandes en attente" value={amount(awaiting)} />
      </MotionPressable>;
    }) : null}
    {parts.length === 0 ? shares.state !== "ready" || ownedReferences.size === 0 ? <EmptyInsight label={shares.state === "pending" ? "Chargement des partages…" : shares.state === "failed" ? "Partages indisponibles." : "Aucune part à afficher."} /> : null : <View style={styles.explorerList}>
      {parts.map(item => <MotionPressable key={item.id} accessibilityRole="button" disabled={onOpen === undefined} onPress={() => onOpen?.(item.shareReference)} style={styles.explorerRow}>
        <MansaIcon name="share" size={19} color={item.status === "PAID" ? foundation.positive : item.status === "DECLINED" ? foundation.danger : home.accent} />
        <View style={styles.goalCopy}><Text style={styles.mapTitle}>{item.perspective === "SENT" ? "Demande envoyée" : "Ma part"}</Text><Text style={styles.heroBody}>{expenseActivityStatusLabel(item.status)} · {rangeDate.format(new Date(item.updatedAt))}</Text></View>
        <Text style={styles.mapTitle}>{visible ? formatMinorAmount(item.amount, item.currencyCode) : "Montant masqué"}</Text>
      </MotionPressable>)}
    </View>}
  </Section>;
}

function ChartTicks({ labels, trend = false }: { labels: readonly string[]; trend?: boolean }) {
  return <View style={[styles.axisLabels, trend ? styles.trendTicks : null]}>{labels.map((label, index) => <Text key={index} style={styles.axisText}>{label}</Text>)}</View>;
}

function ExpectedPaymentsChart({ items }: { items: readonly Pick<ClientSubscriptionCandidate, "currencyCode" | "amount" | "nextExpectedAt">[] }) {
  const [picked, setPicked] = useState<{ currency: string; index: number } | null>(null);
  const day = 86_400_000;
  const start = utcToday();
  const dated = items.filter(item => Date.parse(item.nextExpectedAt) >= start && Date.parse(item.nextExpectedAt) < start + 30 * day);
  const currencies = [...new Set(dated.map(item => item.currencyCode))];
  return <>{currencies.map(currency => {
    const offsets = [0, 7, 14, 21, 29];
    const totals = offsets.map(offset => dated.reduce((sum, item) =>
      item.currencyCode === currency && Date.parse(item.nextExpectedAt) < start + (offset + 1) * day
        ? sum + BigInt(item.amount) : sum, 0n));
    const max = totals[4] ?? 0n;
    if (max <= 0n) return null;
    const selected = picked?.currency === currency ? picked.index : 4;
    const x = (index: number) => 8 + (offsets[index] ?? 0) * 284 / 29;
    const y = (index: number) => 92 - Number((totals[index] ?? 0n) * 8000n / max) / 100;
    const date = (index: number) => rangeDate.format(new Date(start + (offsets[index] ?? 0) * day));
    return <View key={currency} style={styles.goalTile}>
      <Text accessibilityRole="header" style={styles.mapTitle}>Paiements attendus · 30 jours</Text>
      <Text accessibilityLiveRegion="polite" style={styles.summaryAmount}>{formatMinorAmount((totals[selected] ?? 0n).toString(), currency)}</Text>
      <Text style={styles.heroBody}>Estimés d’après les échéances détectées · cumul au {date(selected)}</Text>
      <Text style={[styles.axisTitle, styles.trendAxisTitle]}>Montant cumulé · {currency}</Text>
      <View style={styles.trendPlot}>
        <View style={styles.demoChart}>
          <Svg width="100%" height={100} viewBox="0 0 300 100" preserveAspectRatio="none">
            {[12, 32, 52, 72, 92].map(tick => <Path key={tick} d={`M8 ${tick} H292`} stroke={foundation.border} />)}
            <Polyline points={totals.map((_, index) => `${x(index)},${y(index)}`).join(" ")} fill="none" stroke={foundation.positive} strokeWidth={2.5} />
            <Circle cx={x(selected)} cy={y(selected)} r={4} fill={foundation.positive} />
          </Svg>
        </View>
        <ChartTicks trend labels={[4n, 3n, 2n, 1n, 0n].map(tick => formatMinorAmount((max * tick / 4n).toString(), currency))} />
      </View>
      <View style={styles.trendAxisLabels}>{offsets.map((offset, index) =>
        <MotionPressable key={offset} accessibilityRole="button" accessibilityState={{ selected: index === selected }} onPress={() => setPicked({ currency, index })} style={styles.trendTickButton}>
          <Text style={[styles.axisText, index === selected ? { color: foundation.positive } : null]}>{date(index)}</Text>
        </MotionPressable>)}</View>
    </View>;
  })}</>;
}

const utcToday = () => Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

function AnalysisModuleTabs({
  selected,
  onSelect,
  scope,
}: {
  selected: AnalysisModule;
  onSelect: (module: AnalysisModule) => void;
  scope: "home" | "finance";
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerStyle={styles.moduleTabs}
      style={styles.moduleViewport}
    >
      {analysisModules
        .filter(([value]) => (scope === "finance" ? financeModules : homeModules).includes(value))
        .map(([value, label]) => (
          <MotionPressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: selected === value }}
            onPress={() => onSelect(value)}
            style={[styles.moduleTab, selected === value ? styles.moduleTabActive : null]}
          >
            <Text
              style={[styles.moduleLabel, selected === value ? styles.moduleLabelActive : null]}
            >
              {label}
            </Text>
          </MotionPressable>
        ))}
    </ScrollView>
  );
}

function DemoAnalysis({ module, onSelect, onOpenFinance }: { module: AnalysisModule; onSelect: (module: AnalysisModule) => void; onOpenFinance: (() => void) | undefined }) {
  const [paused, setPaused] = useState<readonly string[]>([]);
  const [detail, setDetail] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [demoWeek, setDemoWeek] = useState(4);
  const demoWeekRef = useRef(4);
  const chartWidth = useRef(0);
  const motion = useClientMotionSettings();
  const chooseWeek = (index: number) => {
    if (demoWeekRef.current === index) return;
    demoWeekRef.current = index;
    setDemoWeek(index);
    if (motion?.preferences.vibration === true)
      void import("expo-haptics")
        .then(({ selectionAsync }) => selectionAsync())
        .catch(() => undefined);
  };
  const scrubWeek = (event: GestureResponderEvent) => {
    if (chartWidth.current <= 0) return;
    chooseWeek(
      Math.max(0, Math.min(4, Math.round((event.nativeEvent.locationX / chartWidth.current) * 4))),
    );
  };
  const income = 425000;
  const spent = demoCategories.reduce((total, category) => total + category.amount, 0);
  const focusedCategory = demoCategories.find(({ name }) => name === selectedCategory);
  return (
    <>
      {module === "overview" ? (
        <View style={styles.overviewBalance}>
          <Text style={styles.title}>Décembre</Text>
          <Text style={styles.heroBody}>Votre bilan financier · Démo</Text>
          <Text style={styles.spendHeroAmount}>+{demoAmount(income - spent)}</Text>
          <Text style={styles.demoPositive}>Vos revenus dépassent vos dépenses.</Text>
        </View>
      ) : null}
      {module === "overview" || module === "spending" ? (
        <Section title={module === "overview" ? "Évolution des dépenses" : "Évolution du mois"}>
          <Text style={[styles.axisTitle, styles.trendAxisTitle]}>Montant cumulé · XOF</Text>
          <View style={styles.trendPlot}>
          <View
            accessible
            accessibilityLabel={`Dépenses cumulées : ${demoWeekly.map(demoAmount).join(", ")}`}
            style={styles.demoChart}
            onLayout={(event) => {
              chartWidth.current = event.nativeEvent.layout.width;
            }}
            onStartShouldSetResponder={() => true}
            onResponderGrant={scrubWeek}
            onResponderMove={scrubWeek}
          >
            <View pointerEvents="none">
              <Svg width="100%" height={100} viewBox="0 0 300 100" preserveAspectRatio="none">
                {[12, 32, 52, 72, 92].map(y => <Path key={y} d={`M8 ${y} H292`} stroke={foundation.border} strokeWidth={1} />)}
                <Path d={`M${demoWeekly.map((value, index) => `${8 + index * 71} ${92 - (value / spent) * 80}`).join(" L")} L292 100 L8 100 Z`} fill={home.accent} opacity={0.10} />
                <Path d={`M${8 + demoWeek * 71} 0 V100`} stroke={home.accent} strokeOpacity={0.35} strokeDasharray="3 4" />
                <Polyline
                  points={demoWeekly
                    .map((value, index) => `${8 + index * 71},${92 - (value / spent) * 80}`)
                    .join(" ")}
                  fill="none"
                  stroke={home.accent}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Circle
                  cx={8 + demoWeek * 71}
                  cy={92 - ((demoWeekly[demoWeek] ?? spent) / spent) * 80}
                  r={5}
                  fill={home.accent}
                  stroke={foundation.canvas}
                  strokeWidth={2}
                />
              </Svg>
            </View>
          </View>
            <ChartTicks trend labels={[spent, spent * 3 / 4, spent / 2, spent / 4, 0].map(value => value.toLocaleString("fr-FR"))} />
          </View>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Période des dépenses cumulées"
            style={styles.trendAxisLabels}
          >
            {demoWeekly.map((value, index) => (
              <MotionPressable
                key={index}
                accessibilityRole="radio"
                accessibilityState={{ selected: demoWeek === index }}
                accessibilityLabel={`${demoTrendDates[index]} : ${demoAmount(value)}`}
                onPress={() => chooseWeek(index)}
                style={styles.trendTickButton}
              >
                <Text style={[styles.axisText, demoWeek === index ? { color: home.accent } : null]}>{demoTrendDates[index]}</Text>
              </MotionPressable>
            ))}
          </View>
          <View style={styles.allocationLegend}><View style={[styles.demoCategoryDot, { backgroundColor: home.accent }]} /><Text style={styles.legendLabel}>Dépenses cumulées · XOF</Text></View>
          <Insight
            label={`Cumul au ${demoTrendDates[demoWeek]}`}
            value={demoAmount(demoWeekly[demoWeek] ?? spent)}
          />
        </Section>
      ) : null}
      {module === "overview" ? (
        <>
          <View style={styles.summaryGrid}>
            <MotionPressable accessibilityRole="button" onPress={() => onSelect("income")} style={styles.summaryTile}>
              <Text style={styles.demoPositive}>↙ Revenus</Text>
              <Text style={styles.summaryAmount}>{demoAmount(income)}</Text>
            </MotionPressable>
            <MotionPressable accessibilityRole="button" onPress={() => onSelect("spending")} style={styles.summaryTile}>
              <Text style={styles.heroBody}>↗ Dépenses</Text>
              <Text style={styles.summaryAmount}>{demoAmount(spent)}</Text>
            </MotionPressable>
          </View>
          <MotionPressable accessibilityRole="button" onPress={() => onSelect("insights")} style={styles.summaryTile}>
            <Text style={styles.heroKicker}>✧ MANSA INSIGHTS                         ›</Text>
            <Text style={styles.summaryAmount}>{demoAmount(320000 - spent)} économisés</Text>
            <Text style={styles.heroBody}>Vous avez moins dépensé que le mois précédent.</Text>
          </MotionPressable>
          <AnalysisExplorer onSelect={onSelect} onOpenFinance={onOpenFinance} />
        </>
      ) : null}
      {module === "forecast" || module === "recap" || module === "calendar" ? (
        <Section title={analysisModules.find(([key]) => key === module)?.[1] ?? "Analyse"}>
          <View style={styles.demoOverviewHero}>
            <Text style={styles.heroBody}>{module === "calendar" ? "Engagements mensuels fictifs" : module === "forecast" ? "Projection illustrative sur 30 jours" : "Bilan du mois fictif"}</Text>
            <Text style={styles.spendHeroAmount}>{demoAmount(module === "calendar" ? 15000 : module === "forecast" ? spent : income - spent)}</Text>
            {module === "calendar" ? demoSubscriptions.map(item => <Insight key={item.name} label={item.name} value={demoAmount(item.amount)} />) : <Insight label="Dépenses du mois" value={demoAmount(spent)} />}
          </View>
        </Section>
      ) : null}
      {module === "income" ? (
        <Section title="Revenus">
          <View style={styles.demoOverviewHero}><Text style={styles.heroBody}>Total des entrées · Démo</Text><Text style={styles.spendHeroAmount}>{demoAmount(income)}</Text></View>
          <Insight label="Bilan après dépenses" value={demoAmount(income - spent)} />
        </Section>
      ) : null}
      {module === "budget" ? (
        <Section title="Budgets">
          <View style={styles.demoOverviewHero}><Text style={styles.heroBody}>Dépenses du mois · Démo</Text><Text style={styles.spendHeroAmount}>{demoAmount(spent)}</Text><Text style={styles.heroBody}>Aucune limite de budget renseignée dans cet exemple.</Text></View>
          <MotionPressable accessibilityRole="button" onPress={() => onSelect("spending")} style={styles.summaryTile}><Text style={styles.mapTitle}>Voir les catégories de dépenses ›</Text></MotionPressable>
        </Section>
      ) : null}
      {module === "shared" ? (
        <Section title="Dépenses partagées">
          <View style={styles.demoOverviewHero}><Text style={styles.heroBody}>Inclus dans les dépenses · Démo</Text><Text style={styles.spendHeroAmount}>{demoAmount(36000)}</Text><Text style={styles.heroBody}>3 partages</Text></View>
        </Section>
      ) : null}
      {module === "insights" ? (
        <Section title="MANSA Insights">
          <View style={styles.demoOverviewHero}><Text style={styles.demoPositive}>9,4 % de dépenses en moins</Text><Text style={styles.spendHeroAmount}>{demoAmount(30000)}</Text><Text style={styles.heroBody}>Comparaison avec le mois précédent · Démo</Text></View>
          <MotionPressable accessibilityRole="button" onPress={() => onSelect("spending")} style={styles.summaryTile}><Text style={styles.mapTitle}>Comprendre mes dépenses ›</Text></MotionPressable>
        </Section>
      ) : null}
      {module === "spending" ? (
        <Section title="Où est parti l’argent ?">
          <CategoryRing rows={demoCategories.map(({ name, amount, color }) => ({ key: name, fraction: amount / spent, color }))} selected={selectedCategory}
            label={focusedCategory?.name ?? "Total des dépenses"} amount={demoAmount(focusedCategory?.amount ?? spent)}
            onSelect={(name) => setSelectedCategory(current => current === name ? null : name)} />
          {focusedCategory !== undefined ? (
            <View accessibilityLiveRegion="polite" style={styles.goalTile}>
              <Text style={styles.mapTitle}>{focusedCategory.name}</Text>
              <Text style={styles.heroBody}>{demoAmount(focusedCategory.amount)} · {(focusedCategory.amount / spent).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 })} des dépenses</Text>
            </View>
          ) : null}
          <Text accessibilityRole="header" style={styles.mapTitle}>Légende · par catégorie</Text>
          <Text style={styles.mapBody}>
            Touchez une part ou son libellé pour afficher son détail.
          </Text>
          {demoCategories.map(({ name, amount, color }) => (
            <MotionPressable
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedCategory === name }}
              onPress={() => setSelectedCategory((current) => (current === name ? null : name))}
              style={[
                styles.demoCategoryRow,
                selectedCategory === name ? styles.demoCategoryActive : null,
              ]}
            >
              <AnalysisSymbol label={name} color={color} />
              <Text style={styles.chartLabel}>{name}</Text>
              <Text style={styles.chartValue}>
                {demoAmount(amount)} ·{" "}
                {((amount / spent) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %
              </Text>
            </MotionPressable>
          ))}
        </Section>
      ) : null}
      {module === "transfers" ? (
        <Section title="Virements du compte">
          <Text style={styles.heroBody}>Exemples fictifs d’envois et de réceptions.</Text>
          <View style={styles.explorerList}>
            {([["Awa Diallo", "Envoyé · 8 déc.", 12500], ["Moussa Koné", "Reçu · 15 déc.", 24000], ["Compte bancaire fictif", "Externe · 22 déc.", 35000]] as const).map(([name, date, value]) =>
              <View key={name} style={styles.explorerRow}>
                <MansaIcon name="transfer" size={19} color={home.accent} />
                <View style={styles.goalCopy}><Text style={styles.mapTitle}>{name}</Text><Text style={styles.heroBody}>{date}</Text></View>
                <Text style={styles.mapTitle}>{demoAmount(value)}</Text>
              </View>
            )}
          </View>
          <MotionPressable accessibilityRole="button" onPress={() => onSelect("world")} style={styles.spendAction}>
            <MansaIcon name="globe" color={home.accent} size={17} /><Text style={styles.spendActionText}>Ouvrir la carte du monde</Text>
          </MotionPressable>
        </Section>
      ) : null}
      {module === "world" ? (
        <Section title="Dépenses dans le monde">
          <SpendingWorldMap balanceVisible data={pending} currency={undefined} forceDemo />
        </Section>
      ) : null}
      {module === "subscriptions" ? (
        <Section title="Abonnements fictifs">
          <ExpectedPaymentsChart items={demoSubscriptions.flatMap(({ name, amount }, index) => paused.includes(name) ? [] : [{
            currencyCode: "XOF", amount: String(amount), nextExpectedAt: new Date(utcToday() + (5 + index * 8) * 86_400_000).toISOString(),
          }])} />
          <View style={styles.demoOverviewHero}>
            <Text style={styles.eyebrow}>ENGAGEMENTS MENSUELS</Text>
            <Text style={styles.spendHeroAmount}>
              {demoAmount(
                demoSubscriptions
                  .filter(({ name }) => !paused.includes(name))
                  .reduce((sum, item) => sum + item.amount, 0),
              )}
            </Text>
            <Text style={styles.heroBody}>
              La suspension est simulée. Elle ne résilie aucun abonnement.
            </Text>
          </View>
          {demoSubscriptions.map(({ name, amount }) => {
            const isPaused = paused.includes(name);
            return (
              <View key={name} style={styles.mapDataRow}>
                <Text style={styles.mapBody}>
                  {name} · {demoAmount(amount)}/mois
                </Text>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={`${isPaused ? "Réactiver" : "Suspendre"} ${name} (démo)`}
                  onPress={() =>
                    setPaused((current) =>
                      current.includes(name)
                        ? current.filter((value) => value !== name)
                        : [...current, name],
                    )
                  }
                  style={styles.mapPreview}
                >
                  <Text style={styles.mapPreviewLabel}>{isPaused ? "Réactiver" : "Suspendre"}</Text>
                </MotionPressable>
              </View>
            );
          })}
        </Section>
      ) : null}
      {module === "savings" ? (
        <Section title="Objectifs d’épargne fictifs">
          <View style={styles.demoOverviewHero}>
            <Text style={styles.eyebrow}>TOTAL MIS DE CÔTÉ</Text>
            <Text style={styles.spendHeroAmount}>
              {demoAmount(demoSavings.reduce((sum, goal) => sum + goal.saved, 0))}
            </Text>
          </View>
          {demoSavings.map(({ name, saved, goal }) => (
            <MotionPressable key={name} accessibilityRole="button" accessibilityState={{ expanded: detail === name }} onPress={() => setDetail(current => current === name ? null : name)} style={styles.goalTile}>
              <View style={styles.goalRow}>
                <AnalysisSymbol label={name} color={home.accent} vault />
                <View style={styles.goalCopy}><Text style={styles.mapTitle}>{name}</Text><Text style={styles.summaryAmount}>{demoAmount(saved)}</Text><Text style={styles.heroBody}>sur {demoAmount(goal)}</Text></View>
                <GoalRing value={String(saved)} target={String(goal)} />
              </View>
              <GoalCompletion value={String(saved)} target={String(goal)} />
              {saved < goal ? <Text style={styles.mapBody}>Reste à mettre de côté : {demoAmount(goal - saved)}</Text> : null}
              {detail === name ? <Text style={styles.heroBody}>{saved < goal ? "Épargne en cours" : "Épargne complète"} · {demoAmount(saved)} mis de côté</Text> : null}
            </MotionPressable>
          ))}
        </Section>
      ) : null}
    </>
  );
}

function SpendingWorldMap({
  session,
  initialMap = null,
  onOpenActivity,
  balanceVisible,
  data,
  currency,
  days = 30,
  kind = "spending",
  onChangeKind,
  onChangeDays,
  forceDemo = false,
}: {
  session?: ClientRuntime["session"];
  initialMap?: HomeMapReturn | null;
  onOpenActivity?: ((entryId: string, map: HomeMapReturn) => void) | undefined;
  balanceVisible: boolean;
  data: Load<ClientHomeSpendingCountry[]>;
  currency: string | undefined;
  days?: HomeMapDays;
  kind?: HomeMapKind;
  onChangeKind?: (kind: HomeMapKind) => void;
  onChangeDays?: (days: HomeMapDays) => void;
  forceDemo?: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(initialMap?.countryCode ?? null);
  const [mapExpanded, setMapExpanded] = useState(initialMap?.expanded ?? false);
  const [detailCountry, setDetailCountry] = useState<string | null>(
    initialMap?.countryCode ?? null,
  );
  const [mapRevision, setMapRevision] = useState(0);
  const [mapZoom, setMapZoom] = useState(initialMap?.zoom ?? 1);
  const [mapCenter, setMapCenter] = useState(initialMap?.center ?? { x: 360, y: 180 });
  const [initialOffset, setInitialOffset] = useState(initialMap?.offset ?? { x: 0, y: 0 });
  const nativeZoom = useRef(initialMap?.zoom ?? 1);
  const nativeOffset = useRef(initialMap?.offset ?? { x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; distance: number } | null>(null);
  const { width } = useWindowDimensions();
  const mapWidth = Math.max(1, width - spacing.md * 2);
  const updateMapGesture = (event: GestureResponderEvent) => {
    const [first, second] = event.nativeEvent.touches;
    if (first === undefined) return;
    const point =
      second === undefined
        ? { x: first.pageX, y: first.pageY, distance: 0 }
        : {
            x: (first.pageX + second.pageX) / 2,
            y: (first.pageY + second.pageY) / 2,
            distance: Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY),
          };
    const previous = drag.current;
    drag.current = point;
    if (previous === null || previous.distance > 0 !== point.distance > 0) return;
    const zoom =
      point.distance > 0 && previous.distance > 0
        ? Math.min(5, Math.max(1, nativeZoom.current * (point.distance / previous.distance)))
        : nativeZoom.current;
    nativeZoom.current = zoom;
    setMapZoom(zoom);
    const scale = 720 / (mapWidth * zoom);
    setMapCenter(({ x, y }) => ({
      x: Math.max(360 / zoom, Math.min(720 - 360 / zoom, x - (point.x - previous.x) * scale)),
      y: Math.max(180 / zoom, Math.min(360 - 180 / zoom, y - (point.y - previous.y) * scale)),
    }));
  };
  const resetMap = () => {
    nativeZoom.current = 1;
    nativeOffset.current = { x: 0, y: 0 };
    setInitialOffset(nativeOffset.current);
    setMapZoom(1);
    setMapCenter({ x: 360, y: 180 });
    setMapRevision((value) => value + 1);
  };
  const adjustMapZoom = (change: number) => {
    const zoom = Math.min(5, Math.max(1, nativeZoom.current + change));
    nativeZoom.current = zoom;
    setMapZoom(zoom);
    if (Platform.OS !== "ios")
      setMapCenter(({ x, y }) => ({
        x: Math.max(360 / zoom, Math.min(720 - 360 / zoom, x)),
        y: Math.max(180 / zoom, Math.min(360 - 180 / zoom, y)),
      }));
  };
  const [preview, setPreview] = useState(false);
  const demo = __DEV__ && (forceDemo || preview);
  const entries = demo ? demoCountries : data.state === "ready" ? data.value : noCountries;
  const mapCurrency = demo ? undefined : currency;
  const groups = useMemo(() => {
    const groups = new Map<string, ClientHomeSpendingCountry[]>();
    for (const entry of entries) {
      if (mapCurrency !== undefined && entry.currencyCode !== mapCurrency) continue;
      const current = groups.get(entry.countryCode);
      if (current === undefined) groups.set(entry.countryCode, [entry]);
      else current.push(entry);
    }
    return groups;
  }, [mapCurrency, entries]);
  const selectedCode =
    selected !== null && groups.has(selected) ? selected : groups.keys().next().value;
  const selectedEntries = selectedCode === undefined ? [] : (groups.get(selectedCode) ?? []);
  const countryRows = [...groups]
    .map(([code, payments]) => ({
      code,
      count: payments.reduce((total, entry) => total + entry.count, 0),
    }))
    .sort((a, b) => b.count - a.count);
  const totalPayments = countryRows.reduce((total, row) => total + row.count, 0);
  const shareLabel = (count: number) =>
    totalPayments === 0
      ? "—"
      : (count / totalPayments).toLocaleString("fr-FR", {
          style: "percent",
          maximumFractionDigits: 1,
        });
  const chooseCountry = (code: string) => {
    setSelected(code);
    setDetailCountry(code);
  };
  const selectedCount = countryRows.find(({ code }) => code === selectedCode)?.count ?? 0;
  const operationLabel = (count: number) =>
    kind === "all" && !demo
      ? count === 1
        ? "opération"
        : "opérations"
      : kind === "transfers" && !demo
        ? count === 1
          ? "virement"
          : "virements"
        : count === 1
          ? "paiement QR"
          : "paiements QR";
  const selectedDetailOpen = selectedCode !== undefined && detailCountry === selectedCode;
  const historyScope = JSON.stringify([selectedCode, days, mapCurrency, kind]);
  const [historyPosition, setHistoryPosition] = useState(() => ({
    scope:
      initialMap === null
        ? ""
        : JSON.stringify([
            initialMap.countryCode,
            initialMap.days,
            initialMap.currency ?? undefined,
            initialMap.kind,
          ]),
    page: initialMap?.historyPage ?? 0,
  }));
  const historyPage = historyPosition.scope === historyScope ? historyPosition.page : 0;
  const [recent, setRecent] = useState<{
    scope: string;
    page: number;
    session: ClientRuntime["session"];
    result: Load<ClientHomeCountryPayment[]>;
  } | null>(null);
  useEffect(() => {
    if (demo || !selectedDetailOpen || selectedCode === undefined || session == null) return;
    let active = true;
    setRecent(null);
    void getClientHomeCountryPayments(
      session,
      selectedCode,
      undefined,
      days,
      historyPage,
      mapCurrency,
      kind,
    ).then(
      (value) => {
        if (active)
          setRecent({
            scope: historyScope,
            page: historyPage,
            session,
            result: { state: "ready", value },
          });
      },
      () => {
        if (active) setRecent({ scope: historyScope, page: historyPage, session, result: failed });
      },
    );
    return () => {
      active = false;
    };
  }, [
    days,
    demo,
    historyPage,
    historyScope,
    kind,
    mapCurrency,
    selectedCode,
    selectedDetailOpen,
    session,
  ]);
  const recentForCountry =
    recent !== null &&
    recent.scope === historyScope &&
    recent.session === session &&
    recent.page === historyPage
      ? recent.result
      : pending;
  const selectedSummary =
    selectedCode === undefined ? null : (
      <View style={styles.countryDetail}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityState={{ expanded: selectedDetailOpen }}
          onPress={() => setDetailCountry(selectedDetailOpen ? null : selectedCode)}
          style={styles.countryDetailHeader}
        >
          <View style={styles.countrySpendCopy}>
            <Text style={styles.mapTitle}>{countryName(selectedCode)}</Text>
            <Text style={styles.mapBody}>
              {selectedCount} {operationLabel(selectedCount)} · {shareLabel(selectedCount)}
            </Text>
          </View>
          <MansaIcon
            color={home.accent}
            name={selectedDetailOpen ? "chevronDown" : "chevronRight"}
            size={18}
          />
        </MotionPressable>
        {selectedDetailOpen ? (
          <>
            <Text style={styles.mapBody}>
              {demo ? "Période fictive · novembre" : `${days} derniers jours · montants hors frais`}
            </Text>
            {selectedEntries.map((entry) => (
              <View key={entry.currencyCode} style={styles.mapDataRow}>
                <Text style={styles.mapBody}>{entry.currencyCode}</Text>
                <Text style={styles.mapTitle}>
                  {balanceVisible
                    ? formatMinorAmount(entry.amount, entry.currencyCode)
                    : "Montant masqué"}
                </Text>
              </View>
            ))}
            {demo ? (
              <>
                <Text accessibilityRole="header" style={styles.mapTitle}>
                  Derniers paiements fictifs
                </Text>
                {(demoCountryPayments[selectedCode] ?? []).map(([merchant, date, amount]) => {
                  const currencyCode = selectedEntries[0]?.currencyCode;
                  return (
                    <View key={merchant} style={styles.countrySpendRow}>
                      <View style={styles.countrySpendCopy}>
                        <Text style={styles.mapTitle}>{merchant}</Text>
                        <Text style={styles.mapBody}>{date}</Text>
                      </View>
                      <Text style={styles.mapTitle}>
                        {balanceVisible && currencyCode !== undefined
                          ? formatMinorAmount(amount, currencyCode)
                          : "Montant masqué"}
                      </Text>
                    </View>
                  );
                })}
              </>
            ) : recentForCountry.state === "pending" ? (
              <Text style={styles.mapBody}>Chargement des derniers paiements…</Text>
            ) : recentForCountry.state === "failed" ? (
              <Text style={styles.mapBody}>
                Paiements indisponibles. Repliez puis rouvrez la fiche pour réessayer.
              </Text>
            ) : (
              <>
                {recentForCountry.value.length === 0 ? (
                  <Text style={styles.mapBody}>Aucun paiement sur cette page.</Text>
                ) : null}
                {recentForCountry.value.map((entry) => (
                  <MotionPressable
                    key={entry.entryId}
                    accessibilityRole="button"
                    disabled={onOpenActivity === undefined}
                    onPress={() => {
                      setMapExpanded(false);
                      onOpenActivity?.(entry.entryId, {
                        countryCode: selectedCode,
                        expanded: mapExpanded,
                        zoom: nativeZoom.current,
                        center: mapCenter,
                        offset: nativeOffset.current,
                        currency: currency ?? null,
                        days,
                        historyPage,
                        kind,
                      });
                    }}
                    style={styles.countrySpendRow}
                  >
                    <View style={styles.countrySpendCopy}>
                      <Text style={styles.mapTitle}>{entry.merchantName}</Text>
                      <Text style={styles.mapBody}>
                        {rangeDate.format(new Date(entry.effectiveAt))}
                        {entry.activityKind === undefined
                          ? ""
                          : entry.activityKind === "transfers"
                            ? " · Virement Mansa"
                            : " · Paiement QR"}
                      </Text>
                    </View>
                    <Text style={styles.mapTitle}>
                      {balanceVisible
                        ? formatMinorAmount(entry.amount, entry.currencyCode)
                        : "Montant masqué"}
                    </Text>
                    <MansaIcon name="chevronRight" size={16} color={home.accent} />
                  </MotionPressable>
                ))}
                {historyPage > 0 || selectedCount > 3 ? (
                  <View style={styles.mapDataRow}>
                    <MotionPressable
                      accessibilityRole="button"
                      disabled={historyPage === 0}
                      onPress={() =>
                        setHistoryPosition({ scope: historyScope, page: historyPage - 1 })
                      }
                      style={styles.mapPreview}
                    >
                      <Text style={styles.mapPreviewLabel}>Précédent</Text>
                    </MotionPressable>
                    <Text style={styles.mapBody}>Page {historyPage + 1}</Text>
                    <MotionPressable
                      accessibilityRole="button"
                      disabled={
                        (historyPage + 1) * 3 >= selectedCount ||
                        historyPage >= (kind === "all" ? 99 : 9999)
                      }
                      onPress={() =>
                        setHistoryPosition({ scope: historyScope, page: historyPage + 1 })
                      }
                      style={styles.mapPreview}
                    >
                      <Text style={styles.mapPreviewLabel}>Suivant</Text>
                    </MotionPressable>
                  </View>
                ) : null}
              </>
            )}
          </>
        ) : null}
      </View>
    );
  const mapPaths = (interactive: boolean) =>
    worldCountries.map((country) => {
      const code = country.code;
      const active = code !== null && groups.has(code);
      return (
        <Path
          key={country.name}
          d={country.path}
          fillRule="evenodd"
          {...(active && interactive ? { onPress: () => chooseCountry(code) } : {})}
          fill={active ? (code === selectedCode ? "#6A9DE8" : "#385477") : "#222D40"}
          stroke={active && code === selectedCode ? "#A1C7FF" : "#111B2C"}
          strokeWidth={0.8}
        />
      );
    });
  const kindSelector =
    demo || onChangeKind === undefined ? null : (
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Type d’activité sur la carte"
        style={styles.currencyList}
      >
        {(
          [
            ["all", "Tout"],
            ["spending", "Dépenses"],
            ["transfers", "Virements"],
          ] as const
        ).map(([value, label]) => (
          <MotionPressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected: kind === value }}
            onPress={() => onChangeKind(value)}
            style={[styles.currency, value === kind ? styles.currencyActive : null]}
          >
            <Text style={styles.mapTitle}>{label}</Text>
          </MotionPressable>
        ))}
      </View>
    );
  const periodSelector =
    demo || onChangeDays === undefined ? null : (
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Période de la carte"
        style={styles.currencyList}
      >
        {([7, 30, 90, 365] as const).map((value) => (
          <MotionPressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected: days === value }}
            accessibilityLabel={`${value} derniers jours`}
            onPress={() => onChangeDays(value)}
            style={[styles.currency, days === value ? styles.currencyActive : null]}
          >
            <Text style={styles.mapTitle}>{value === 365 ? "1 an" : `${value} j`}</Text>
          </MotionPressable>
        ))}
      </View>
    );

  return (
    <View style={styles.mapSurface}>
      <View style={styles.mapDataRow}>
        <Text style={styles.mapTitle}>
          {demo
            ? "DÉMO · Données fictives"
            : kind === "all"
              ? "Paiements QR et virements Mansa"
              : kind === "transfers"
                ? "Virements Mansa par pays"
                : "Paiements QR par pays"}
        </Text>
        {__DEV__ && !forceDemo ? (
          <MotionPressable
            accessibilityRole="button"
            accessibilityState={{ selected: demo }}
            onPress={() => {
              setSelected(null);
              setPreview((current) => !current);
            }}
            style={styles.mapPreview}
          >
            <Text style={styles.mapPreviewLabel}>{demo ? "Mes données" : "Voir la démo"}</Text>
          </MotionPressable>
        ) : null}
      </View>
      <Text style={styles.mapBody}>
        {demo
          ? "Cinq destinations d’exemple. Aucun de ces montants ne provient de votre compte."
          : `${days} derniers jours · ${kind === "all" ? "Pays du reçu ou du portefeuille destinataire" : kind === "transfers" ? "Pays du portefeuille destinataire" : "Pays indiqué sur le reçu"}. Montants hors frais.`}
      </Text>
      {periodSelector}
      {kindSelector}
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel="Ouvrir la carte du monde en plein écran"
        onPress={() => {
          resetMap();
          setMapExpanded(true);
        }}
        style={styles.worldCanvas}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 720 360">
            {mapPaths(false)}
          </Svg>
        </View>
      </MotionPressable>
      {mapExpanded ? (
        <ClientModal
          visible
          onRequestClose={() => setMapExpanded(false)}
          presentationStyle="fullScreen"
        >
          <View style={styles.mapModal}>
            <View style={styles.mapDataRow}>
              <Text accessibilityRole="header" style={styles.mapCountry}>
                {demo ? "Carte du monde · Démo" : "Carte du monde"}
              </Text>
              <MotionPressable
                accessibilityRole="button"
                onPress={() => setMapExpanded(false)}
                style={styles.mapPreview}
              >
                <Text style={styles.mapPreviewLabel}>Fermer</Text>
              </MotionPressable>
            </View>
            <Text style={styles.mapBody}>Pincez pour zoomer, puis glissez pour explorer.</Text>
            {periodSelector}
            {kindSelector}
            {Platform.OS === "ios" ? (
              <ScrollView
                key={mapRevision}
                style={styles.mapViewport}
                contentContainerStyle={styles.mapViewportContent}
                minimumZoomScale={1}
                maximumZoomScale={5}
                pinchGestureEnabled
                centerContent
                zoomScale={mapZoom}
                contentOffset={initialOffset}
                onScroll={(event) => {
                  nativeZoom.current = event.nativeEvent.zoomScale ?? nativeZoom.current;
                  nativeOffset.current = event.nativeEvent.contentOffset;
                }}
                scrollEventThrottle={32}
              >
                <Svg width={mapWidth} height={mapWidth / 2} viewBox="0 0 720 360">
                  {mapPaths(true)}
                </Svg>
              </ScrollView>
            ) : (
              <View
                style={[styles.mapViewport, styles.mapViewportContent]}
                onMoveShouldSetResponderCapture={() => true}
                onResponderGrant={updateMapGesture}
                onResponderMove={updateMapGesture}
                onResponderRelease={() => {
                  drag.current = null;
                }}
                onResponderTerminate={() => {
                  drag.current = null;
                }}
              >
                <Svg
                  width={mapWidth}
                  height={mapWidth / 2}
                  viewBox={`${mapCenter.x - 360 / mapZoom} ${mapCenter.y - 180 / mapZoom} ${720 / mapZoom} ${360 / mapZoom}`}
                >
                  {mapPaths(true)}
                </Svg>
              </View>
            )}
            <View style={styles.mapDataRow}>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="Réduire le zoom"
                onPress={() => adjustMapZoom(-0.5)}
                style={styles.mapPreview}
              >
                <Text style={styles.mapPreviewLabel}>−</Text>
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                onPress={resetMap}
                style={styles.mapPreview}
              >
                <Text style={styles.mapPreviewLabel}>Vue mondiale</Text>
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="Agrandir le zoom"
                onPress={() => adjustMapZoom(0.5)}
                style={styles.mapPreview}
              >
                <Text style={styles.mapPreviewLabel}>+</Text>
              </MotionPressable>
            </View>
            {selectedSummary ?? <Text style={styles.mapBody}>Aucune dépense par pays</Text>}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.mapCountryRail}
              contentContainerStyle={styles.currencyList}
            >
              {[...groups.keys()].map((code) => (
                <MotionPressable
                  key={code}
                  accessibilityRole="button"
                  accessibilityState={{ selected: code === selectedCode }}
                  onPress={() => chooseCountry(code)}
                  style={[styles.currency, code === selectedCode ? styles.currencyActive : null]}
                >
                  <Text style={styles.mapTitle}>{countryName(code)}</Text>
                </MotionPressable>
              ))}
            </ScrollView>
          </View>
        </ClientModal>
      ) : null}
      {!demo && data.state === "pending" ? (
        <EmptyInsight label="Chargement des pays indiqués sur vos reçus…" />
      ) : null}
      {!demo && data.state === "failed" ? (
        <ContentState
          message="Les données de la carte sont indisponibles. Actualisez l’analyse pour réessayer."
          state="error"
        />
      ) : null}
      {!demo && data.state === "ready" && groups.size === 0 ? (
        <EmptyInsight
          label={`Aucun ${operationLabel(1)} comptabilisé pour cette période et cette devise.`}
        />
      ) : null}
      {selectedSummary}
      {groups.size === 0 ? null : (
        <>
          <Text style={styles.mapBody}>Part du nombre de {operationLabel(2)} par pays</Text>
          <View accessibilityRole="radiogroup">
            {countryRows.map(({ code, count }) => (
              <MotionPressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ selected: code === selectedCode }}
                onPress={() => {
                  chooseCountry(code);
                }}
                style={[
                  styles.countrySpendRow,
                  code === selectedCode ? styles.countrySpendActive : null,
                ]}
              >
                <View accessible={false} style={styles.countrySpendDot} />
                <View style={styles.countrySpendCopy}>
                  <Text style={styles.mapTitle}>{countryName(code)}</Text>
                  <Text style={styles.mapBody}>
                    {count} {operationLabel(count)}
                  </Text>
                </View>
                <Text style={styles.countrySpendShare}>
                  {totalPayments === 0
                    ? "—"
                    : (count / totalPayments).toLocaleString("fr-FR", {
                        style: "percent",
                        maximumFractionDigits: 1,
                      })}
                </Text>
              </MotionPressable>
            ))}
          </View>
          {selectedCode === undefined || countryShapes.has(selectedCode) ? null : (
            <Text style={styles.mapBody}>
              Le pays est indiqué sur le reçu, mais le fond de carte ne possède pas de contour pour
              le représenter.
            </Text>
          )}
        </>
      )}
      <Text style={styles.mapBody}>Fond de carte : Natural Earth, frontières indicatives.</Text>
    </View>
  );
}

function Section({ children, title }: { children: ReactNode; title: string }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function EmptyInsight({ label }: { label: string }) {
  return <Text style={styles.empty}>{label}</Text>;
}

function Insight({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.insight}>
      <Text style={styles.insightLabel}>{label}</Text>
      <Text style={styles.insightValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  analysisSymbol: { width: 36, height: 36, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, backgroundColor: foundation.raisedSurface, alignItems: "center", justifyContent: "center" },
  goalTile: { backgroundColor: foundation.surface, borderRadius: radius.lg, borderColor: foundation.border, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  savingsTrack: { flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden", gap: 2 },
  allocationLegend: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, borderRadius: 10 },
  explorerList: { backgroundColor: foundation.surface, borderRadius: radius.lg, paddingHorizontal: 12 },
  explorerRow: { minHeight: 62, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: foundation.border },
  explorerIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  financeLink: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: foundation.border, backgroundColor: foundation.surface },
  axisTitle: { color: foundation.textSecondary, fontSize: 12, fontWeight: "600" },
  trendAxisTitle: { textAlign: "right" },
  axisCaption: { color: foundation.textSecondary, fontSize: 12, textAlign: "center" },
  trendPlot: { flexDirection: "row", alignItems: "stretch", gap: 8 },
  trendTicks: { width: 52, alignItems: "flex-end", paddingTop: 6, paddingBottom: 2 },
  trendAxisLabels: { flexDirection: "row", paddingRight: 60, justifyContent: "space-between" },
  goalCompletion: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: foundation.raisedSurface },
  goalCompletionLabel: { color: foundation.positive, fontSize: 12, fontWeight: "700" },
  trendTickButton: { minHeight: 44, minWidth: 42, justifyContent: "center", alignItems: "center" },
  goalRing: { width: 76, height: 76 },
  goalRingCaption: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  goalRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  goalCopy: { flex: 1, gap: 6 },
  allocationTrack: { flexDirection: "row", height: 30, gap: 3 },
  comparisonPlot: { height: 156, flexDirection: "row", gap: 12 },
  axisLabels: { justifyContent: "space-between", paddingVertical: 0 },
  axisText: { color: foundation.textSecondary, fontSize: 10, fontVariant: ["tabular-nums"] },
  plotBody: { flex: 1, flexDirection: "row", gap: 16 },
  gridLines: { ...StyleSheet.absoluteFill, justifyContent: "space-between" },
  gridLine: { height: StyleSheet.hairlineWidth, backgroundColor: foundation.border },
  plotColumn: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  plotBar: { width: "62%", borderTopLeftRadius: 9, borderTopRightRadius: 9 },
  plotLegend: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  legendItem: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  legendLabel: { color: foundation.textSecondary, fontSize: 13 },

  overviewBalance: { gap: 8, paddingVertical: 8 },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  summaryTile: { flexBasis: "46%", flexGrow: 1, backgroundColor: foundation.surface, borderRadius: radius.lg, padding: 16, gap: 8, minHeight: 112 },
  summaryAmount: { color: foundation.textPrimary, fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  demoOverviewHero: {
    backgroundColor: "#19191D",
    borderRadius: radius.lg,
    padding: 20,
    gap: spacing.sm,
  },
  demoPositive: { color: "#69C5A3", fontSize: 14, fontWeight: "700" },
  demoModeRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  demoModeBadge: {
    color: "#C5AE82",
    backgroundColor: "#19191D",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontSize: 12,
    fontWeight: "700",
  },
  moduleTabs: { flexDirection: "row", gap: spacing.sm },
  moduleViewport: { flexGrow: 0 },
  moduleTab: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderBottomWidth: 0,
    borderBottomColor: "transparent",
  },
  moduleTabActive: { backgroundColor: foundation.raisedSurface, borderBottomColor: "transparent" },
  moduleLabel: { color: "#A1A1AA", fontSize: 14, fontWeight: "600" },
  moduleLabelActive: { color: "#F5F5F7", fontWeight: "800" },
  spendHero: {
    overflow: "hidden",
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  spendHeroOrbit: { position: "absolute", right: 0, top: 0 },
  spendHeroLabel: { color: home.accent, fontSize: 11, letterSpacing: 1.5, fontWeight: "800" },
  spendHeroAmount: {
    color: foundation.textPrimary,
    fontSize: 38,
    fontWeight: "800",
    letterSpacing: -1.2,
    fontVariant: ["tabular-nums"],
  },
  spendActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  spendAction: {
    minHeight: 44,
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: foundation.raisedSurface,
    borderRadius: radius.pill,
  },
  spendActionText: { color: foundation.textPrimary, fontSize: 13, fontWeight: "700" },
  demoEntry: {
    backgroundColor: foundation.primaryCta,
    borderRadius: radius.md,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  demoEntryLabel: { color: foundation.primaryCtaText, fontWeight: "800" },
  demoWordmark: { color: home.accent, fontWeight: "900", letterSpacing: 4, fontSize: 13 },
  demoChart: {
    flex: 1,
    backgroundColor: foundation.canvas,
    borderRadius: radius.md,
  },
  demoRing: { alignItems: "center", justifyContent: "center" },
  ringLabel: { color: foundation.textSecondary, maxWidth: 105, fontSize: 11 },
  ringCaption: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  ringAmount: {
    color: foundation.textPrimary,
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  demoCategoryActive: { backgroundColor: foundation.raisedSurface },
  demoBreakdown: { height: 8, borderRadius: radius.pill, overflow: "hidden", flexDirection: "row" },
  container: {
    backgroundColor: foundation.canvas,
    flexGrow: 1,
    gap: spacing.xl,
    padding: 20,
    paddingBottom: spacing.xxl,
  },
  topBar: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  roundAction: {
    alignItems: "center",
    backgroundColor: foundation.raisedSurface,
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  topCopy: { flex: 1, gap: 1 },
  currencyList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  currency: {
    alignItems: "center",
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  currencyActive: { backgroundColor: home.ambientGlow, borderColor: home.accent },
  currencyTextActive: { color: home.accent },
  eyebrow: { color: foundation.textTertiary, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  title: { color: foundation.textPrimary, fontSize: 25, fontWeight: "700", letterSpacing: -0.6 },
  hero: {
    borderLeftColor: home.accent,
    borderLeftWidth: 2,
    gap: spacing.xs,
    paddingLeft: spacing.md,
  },
  heroKicker: { color: home.accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.05 },
  heroTitle: {
    color: foundation.textPrimary,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.7,
  },
  heroBody: { color: foundation.textSecondary, fontSize: 13, lineHeight: 19 },
  section: { gap: spacing.sm },
  sectionTitle: {
    color: foundation.textPrimary,
    fontSize: typography.heading,
    fontWeight: "700",
    letterSpacing: -0.35,
  },
  empty: {
    color: foundation.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    paddingVertical: spacing.sm,
  },
  periodRow: { paddingBottom: spacing.xs },
  periodChartRow: { gap: spacing.xs },
  delta: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  deltaWarning: { backgroundColor: "rgba(207, 164, 87, 0.14)" },
  deltaPositive: { backgroundColor: "rgba(66, 197, 152, 0.12)" },
  deltaText: { color: foundation.textPrimary, fontSize: 12, fontWeight: "800" },
  deltaCaption: { color: foundation.textSecondary, fontSize: 11 },
  chartSurface: {
    gap: spacing.md,
  },
  periodChart: {
    backgroundColor: foundation.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.md,
  },
  chartRow: {
    borderBottomColor: foundation.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    paddingBottom: spacing.sm,
  },
  demoCategoryRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    borderBottomColor: foundation.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.sm,
  },
  demoCategoryDot: { borderRadius: radius.pill, height: 8, width: 8 },
  chartCopy: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  chartLabel: { color: foundation.textPrimary, flex: 1, fontSize: 13, fontWeight: "600" },
  categoryName: { textTransform: "capitalize", fontSize: 14 },
  chartValue: {
    color: foundation.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  track: {
    backgroundColor: foundation.raisedSurface,
    borderRadius: radius.pill,
    height: 6,
    overflow: "hidden",
  },
  fill: { backgroundColor: home.accent, borderRadius: radius.pill, height: "100%" },
  listSurface: {
    overflow: "hidden",
  },
  listRow: {
    alignItems: "center",
    borderBottomColor: foundation.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 58,
    paddingHorizontal: spacing.xs,
  },
  merchantMark: {
    alignItems: "center",
    backgroundColor: "rgba(207, 164, 87, 0.11)",
    borderRadius: radius.pill,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  listTitle: { color: foundation.textPrimary, flex: 1, fontSize: 13, fontWeight: "600" },
  listAmount: { color: foundation.textSecondary, fontSize: 12, fontWeight: "700" },
  insightStack: { gap: spacing.sm },
  insight: {
    borderBottomColor: foundation.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 3,
    paddingVertical: spacing.sm,
  },
  insightLabel: { color: home.accent, fontSize: 11, fontWeight: "800" },
  insightValue: { color: foundation.textPrimary, fontSize: 13, fontWeight: "600" },
  mapSurface: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  worldCanvas: {
    aspectRatio: 1.8,
    backgroundColor: "#111114",
    borderRadius: radius.sm,
    overflow: "hidden",
    width: "100%",
  },
  countrySpendRow: {
    minHeight: 52,
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: foundation.border,
  },
  countrySpendActive: { backgroundColor: foundation.raisedSurface },
  countryDetail: {
    backgroundColor: foundation.raisedSurface,
    borderRadius: radius.md,
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xs,
  },
  countryDetailHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 52,
  },
  countrySpendDot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: "#E97973" },
  countrySpendCopy: { flex: 1, gap: 2 },
  countrySpendShare: {
    color: foundation.textPrimary,
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  mapModal: {
    flex: 1,
    backgroundColor: foundation.canvas,
    gap: spacing.sm,
    padding: spacing.md,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
  },
  mapViewport: { flex: 1, backgroundColor: "#111114", borderRadius: radius.md },
  mapViewportContent: { flexGrow: 1, justifyContent: "center" },
  mapCountryRail: { flexGrow: 0 },
  mapPreview: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: spacing.xs,
  },
  mapPreviewLabel: { color: home.accent, fontSize: 13, fontWeight: "700" },
  mapCountry: { color: foundation.textPrimary, fontSize: 20, fontWeight: "800" },
  mapDataRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  mapTitle: { color: foundation.textPrimary, fontSize: 14, fontWeight: "700" },
  mapBody: { color: foundation.textSecondary, fontSize: 12, lineHeight: 17 },
});
