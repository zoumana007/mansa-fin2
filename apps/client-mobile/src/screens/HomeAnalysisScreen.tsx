import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View, type DimensionValue } from "react-native";

import type { ClientRuntime } from "../api/client-session";
import {
  getClientHomeAnalysis,
  getClientSubscriptionCandidates,
  getClientUnusualMerchantSpending,
  type ClientHomeAnalysis,
  type ClientSubscriptionCandidate,
  type ClientUnusualMerchantSpending,
} from "../api/transaction-categories";
import { formatMinorAmount } from "../api/wallet";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { MotionPressable } from "@mansa/mobile-ui";
import { canonicalMansaClientVisualDirection } from "../theme/canonical-visual-direction";
import { radius, spacing, typography } from "../theme/tokens";
import { listHomeAnalysisCurrencies, selectHomeAnalysisCurrency } from "../utils/home-analysis";

const visual = canonicalMansaClientVisualDirection;
const foundation = visual.foundations;
const home = visual.spaces.home;

type Props = ClientRuntime & { onBack: () => void };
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
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function HomeAnalysisJourney({ onBack, ...runtime }: Props) {
  const [analysis, setAnalysis] = useState<Load<ClientHomeAnalysis>>(pending);
  const [subscriptions, setSubscriptions] = useState<Load<ClientSubscriptionCandidate[]>>(pending);
  const [unusual, setUnusual] = useState<Load<ClientUnusualMerchantSpending[]>>(pending);
  const [requestedCurrency, setRequestedCurrency] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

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
    load(getClientSubscriptionCandidates(runtime.session), setSubscriptions);
    load(getClientUnusualMerchantSpending(runtime.session), setUnusual);
    return () => {
      cancelled = true;
    };
  }, [reload, runtime.connectionState, runtime.session]);

  const snapshot = analysis.state === "ready" ? analysis.value : null;
  const periodCurrencies = useMemo(
    () => (snapshot === null ? [] : listHomeAnalysisCurrencies(snapshot)),
    [snapshot],
  );
  const currencies = useMemo(() => {
    if (snapshot === null) return [];
    const choices = new Set(periodCurrencies);
    if (subscriptions.state === "ready") {
      for (const signal of subscriptions.value) choices.add(signal.currencyCode);
    }
    if (unusual.state === "ready") {
      for (const signal of unusual.value) choices.add(signal.currencyCode);
    }
    return [...choices].sort();
  }, [snapshot, periodCurrencies, subscriptions, unusual]);
  const currency =
    requestedCurrency !== null && currencies.includes(requestedCurrency)
      ? requestedCurrency
      : (periodCurrencies[0] ?? currencies[0]);
  const insight = useMemo(
    () =>
      snapshot === null || currency === undefined
        ? null
        : selectHomeAnalysisCurrency(snapshot, currency),
    [snapshot, currency],
  );
  const comparison = insight?.comparison;
  const categories = insight?.categories ?? [];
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
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.topBar}>
        <MotionPressable
          accessibilityLabel="Retour à l’accueil"
          onPress={onBack}
          style={styles.roundAction}
        >
          <MansaIcon color={foundation.textPrimary} name="chevronLeft" size={20} />
        </MotionPressable>
        <View style={styles.topCopy}>
          <Text style={styles.eyebrow}>ACCUEIL</Text>
          <Text accessibilityRole="header" style={styles.title}>
            Analyse
          </Text>
        </View>
      </View>

      {runtime.session === null ? (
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
          <MotionPressable
            accessibilityLabel="Actualiser l’analyse"
            disabled={
              analysis.state === "pending" ||
              subscriptions.state === "pending" ||
              unusual.state === "pending"
            }
            onPress={() => {
              setReload((n) => n + 1);
            }}
            style={styles.refresh}
          >
            <MansaIcon color={home.accent} name="activity" size={17} />
            <Text style={styles.chartLabel}>Actualiser</Text>
          </MotionPressable>

          <View style={styles.hero}>
            <Text style={styles.heroKicker}>VOTRE RYTHME FINANCIER</Text>
            <Text style={styles.heroTitle}>Comprendre avant de décider.</Text>
            <Text style={styles.heroBody}>
              Consultez vos débits comptabilisés par devise, sans conversion ni cumul entre devises.
            </Text>
          </View>

          {analysis.state === "pending" ? (
            <ContentState message="Préparation de votre analyse personnelle…" state="loading" />
          ) : null}
          {analysis.state === "failed" ? (
            <ContentState
              message="Les chiffres de la période ne sont pas disponibles. Vous pouvez actualiser l’analyse."
              state="error"
            />
          ) : null}
          {snapshot === null ? null : (
            <>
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
              <Section title="30 derniers jours">
                <Text style={styles.periodLabel}>
                  {rangeDate.format(new Date(snapshot.currentStart))} –{" "}
                  {rangeDate.format(new Date(snapshot.end))} · UTC
                </Text>
                {comparison === undefined ? (
                  <EmptyInsight label="Aucun débit comptabilisé pour la période analysée." />
                ) : (
                  (() => {
                    const delta = BigInt(comparison.differenceAmount);
                    return (
                      <View style={styles.periodRow}>
                        <View style={styles.periodMain}>
                          <Text style={styles.periodAmount}>
                            {formatMinorAmount(comparison.currentAmount, comparison.currencyCode)}
                          </Text>
                          <Text style={styles.periodLabel}>débits comptabilisés</Text>
                        </View>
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
                          <Text style={styles.deltaCaption}>vs les 30 jours précédents</Text>
                        </View>
                      </View>
                    );
                  })()
                )}
              </Section>

              <Section title="Répartition des dépenses">
                {categories.length === 0 ? (
                  <EmptyInsight label="Ajoutez des catégories à vos opérations pour voir votre répartition." />
                ) : (
                  <View style={styles.chartSurface}>
                    {categories.slice(0, 6).map((item) => (
                      <View key={`${item.category}-${item.currencyCode}`} style={styles.chartRow}>
                        <View style={styles.chartCopy}>
                          <Text numberOfLines={1} style={styles.chartLabel}>
                            {item.category}
                          </Text>
                          <Text style={styles.chartValue}>
                            {formatMinorAmount(item.amount, item.currencyCode)}
                          </Text>
                        </View>
                        <View
                          accessible
                          accessibilityLabel={`${item.category} : ${item.shareBasisPoints === 0 && item.amount !== "0" ? "moins de 0,01" : String(item.shareBasisPoints / 100)} pour cent des débits catégorisés ou non catégorisés de cette devise`}
                          style={styles.track}
                        >
                          <View
                            style={[
                              styles.fill,
                              {
                                width: `${String(item.shareBasisPoints / 100)}%` as DimensionValue,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </Section>

              <Section title="Commerçants principaux">
                {merchants.length === 0 ? (
                  <EmptyInsight label="Les commerçants apparaîtront lorsque leurs opérations seront enrichies." />
                ) : (
                  <View style={styles.listSurface}>
                    {merchants.slice(0, 4).map((item) => (
                      <View key={`${item.merchantId}-${item.currencyCode}`} style={styles.listRow}>
                        <View style={styles.merchantMark}>
                          <MansaIcon color={home.accent} name="activity" size={16} />
                        </View>
                        <Text numberOfLines={1} style={styles.listTitle}>
                          {item.merchantName}
                        </Text>
                        <Text style={styles.listAmount}>
                          {formatMinorAmount(item.amount, item.currencyCode)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </Section>
            </>
          )}

          <Section title="À surveiller">
            {subscriptions.state === "failed" ? (
              <EmptyInsight label="Les abonnements détectés n’ont pas pu être chargés." />
            ) : null}
            {unusual.state === "failed" ? (
              <EmptyInsight label="Les variations de dépenses n’ont pas pu être chargées." />
            ) : null}
            {subscriptions.state === "pending" || unusual.state === "pending" ? (
              <EmptyInsight label="Recherche des observations récentes…" />
            ) : null}
            {subscriptions.state === "ready" &&
            unusual.state === "ready" &&
            visibleSubscriptions.length === 0 &&
            visibleUnusual.length === 0 ? (
              <EmptyInsight label="Les abonnements et variations inhabituelles apparaîtront lorsque le moteur les identifiera avec un niveau de confiance suffisant." />
            ) : (
              <View style={styles.insightStack}>
                {visibleSubscriptions.slice(0, 2).map((item) => (
                  <Insight
                    key={`subscription-${item.merchantId}-${item.currencyCode}`}
                    label="Abonnement détecté"
                    value={`${item.merchantName} · ${formatMinorAmount(item.amount, item.currencyCode)}`}
                  />
                ))}
                {visibleUnusual.slice(0, 2).map((item) => (
                  <Insight
                    key={`unusual-${item.merchantId}-${item.currencyCode}-${item.chargedAt}`}
                    label="Variation à examiner"
                    value={`${item.merchantName} · ${formatMinorAmount(item.amount, item.currencyCode)}`}
                  />
                ))}
              </View>
            )}
          </Section>

          <Section title="Dépenses dans le monde">
            <View style={styles.mapSurface}>
              <MansaIcon color={home.accent} name="globe" size={28} />
              <View style={styles.mapCopy}>
                <Text style={styles.mapTitle}>Carte de vos dépenses</Text>
                <Text style={styles.mapBody}>
                  Les pays et lieux s’afficheront uniquement à partir des opérations dont la
                  localisation est vérifiée.
                </Text>
              </View>
            </View>
          </Section>
        </>
      )}
    </ScrollView>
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
  container: {
    backgroundColor: foundation.canvas,
    flexGrow: 1,
    gap: spacing.xl,
    padding: spacing.md,
    paddingBottom: spacing.xxl,
  },
  topBar: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  roundAction: {
    alignItems: "center",
    backgroundColor: foundation.raisedSurface,
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  topCopy: { gap: 1 },
  refresh: {
    alignSelf: "flex-start",
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
  },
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
  periodRow: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  periodMain: { gap: 2 },
  periodAmount: {
    color: foundation.textPrimary,
    fontSize: 23,
    fontWeight: "700",
    letterSpacing: -0.55,
  },
  periodLabel: { color: foundation.textSecondary, fontSize: 12 },
  delta: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  deltaWarning: { backgroundColor: "rgba(207, 164, 87, 0.14)" },
  deltaPositive: { backgroundColor: "rgba(66, 197, 152, 0.12)" },
  deltaText: { color: foundation.textPrimary, fontSize: 12, fontWeight: "800" },
  deltaCaption: { color: foundation.textTertiary, fontSize: 10, marginTop: 1 },
  chartSurface: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  chartRow: { gap: spacing.xs },
  chartCopy: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  chartLabel: { color: foundation.textPrimary, flex: 1, fontSize: 13, fontWeight: "600" },
  chartValue: { color: foundation.textSecondary, fontSize: 12, fontWeight: "700" },
  track: {
    backgroundColor: foundation.raisedSurface,
    borderRadius: radius.pill,
    height: 6,
    overflow: "hidden",
  },
  fill: { backgroundColor: home.accent, borderRadius: radius.pill, height: "100%" },
  listSurface: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  listRow: {
    alignItems: "center",
    borderBottomColor: foundation.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 58,
    paddingHorizontal: spacing.md,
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
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 3,
    padding: spacing.md,
  },
  insightLabel: { color: home.accent, fontSize: 11, fontWeight: "800" },
  insightValue: { color: foundation.textPrimary, fontSize: 13, fontWeight: "600" },
  mapSurface: {
    alignItems: "center",
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 106,
    padding: spacing.md,
  },
  mapCopy: { flex: 1, gap: 3 },
  mapTitle: { color: foundation.textPrimary, fontSize: 14, fontWeight: "700" },
  mapBody: { color: foundation.textSecondary, fontSize: 12, lineHeight: 17 },
});
