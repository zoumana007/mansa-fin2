import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View, type DimensionValue } from "react-native";

import type { ClientRuntime } from "../api/client-session";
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
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { MotionPressable } from "@mansa/mobile-ui";
import { canonicalMansaClientVisualDirection } from "../theme/canonical-visual-direction";
import { radius, spacing, typography } from "../theme/tokens";

const visual = canonicalMansaClientVisualDirection;
const foundation = visual.foundations;
const home = visual.spaces.home;

function minorToBigInt(value: string) {
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

function spendRatio(value: string, maximum: bigint) {
  if (maximum <= 0n) return 0;
  return Math.max(4, Math.min(100, Number((minorToBigInt(value) * 100n) / maximum)));
}

export function HomeAnalysisScreen({ onBack, ...runtime }: ClientRuntime & { onBack: () => void }) {
  const [categories, setCategories] = useState<ClientSpendingCategoryTotal[]>([]);
  const [comparison, setComparison] = useState<ClientSpendingPeriodComparison[]>([]);
  const [merchants, setMerchants] = useState<ClientMerchantSpendingTotal[]>([]);
  const [subscriptions, setSubscriptions] = useState<ClientSubscriptionCandidate[]>([]);
  const [unusual, setUnusual] = useState<ClientUnusualMerchantSpending[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online") {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void Promise.all([
      getClientSpendingSummary(runtime.session),
      getClientSpendingPeriodComparison(runtime.session),
      getClientMerchantSpendingSummary(runtime.session),
      getClientSubscriptionCandidates(runtime.session),
      getClientUnusualMerchantSpending(runtime.session),
    ])
      .then(([nextCategories, nextComparison, nextMerchants, nextSubscriptions, nextUnusual]) => {
        if (cancelled) return;
        setCategories(nextCategories);
        setComparison(nextComparison);
        setMerchants(nextMerchants);
        setSubscriptions(nextSubscriptions);
        setUnusual(nextUnusual);
      })
      .catch(() => {
        if (!cancelled) setError("L’analyse personnelle ne peut pas être chargée pour le moment.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session]);

  const categoryMaximum = useMemo(
    () => categories.reduce((maximum, item) => (minorToBigInt(item.amount) > maximum ? minorToBigInt(item.amount) : maximum), 0n),
    [categories],
  );

  if (runtime.session === null)
    return <ContentState message="Connectez-vous pour consulter votre analyse personnelle." state="empty" />;
  if (runtime.connectionState !== "online")
    return <ContentState message="L’analyse personnelle s’actualise lorsque vous êtes connecté." state="empty" />;
  if (loading) return <ContentState message="Préparation de votre analyse personnelle…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.topBar}>
        <MotionPressable accessibilityLabel="Retour à l’accueil" onPress={onBack} style={styles.roundAction}>
          <MansaIcon color={foundation.textPrimary} name="chevronLeft" size={20} />
        </MotionPressable>
        <View style={styles.topCopy}>
          <Text style={styles.eyebrow}>ACCUEIL</Text>
          <Text accessibilityRole="header" style={styles.title}>Analyse</Text>
        </View>
      </View>

      {error === null ? null : <ContentState message={error} state="error" />}

      <View style={styles.hero}>
        <Text style={styles.heroKicker}>VOTRE RYTHME FINANCIER</Text>
        <Text style={styles.heroTitle}>Comprendre avant de décider.</Text>
        <Text style={styles.heroBody}>
          Les montants affichés proviennent uniquement de vos opérations comptabilisées.
        </Text>
      </View>

      <Section title="Ce mois-ci">
        {comparison.length === 0 ? (
          <EmptyInsight label="Vos comparaisons apparaîtront après vos premières dépenses catégorisées." />
        ) : (
          comparison.map((item) => {
            const current = minorToBigInt(item.currentAmount);
            const previous = minorToBigInt(item.previousAmount);
            const delta = current - previous;
            return (
              <View key={item.currencyCode} style={styles.periodRow}>
                <View style={styles.periodMain}>
                  <Text style={styles.periodAmount}>{formatMinorAmount(item.currentAmount, item.currencyCode)}</Text>
                  <Text style={styles.periodLabel}>dépensés sur la période</Text>
                </View>
                <View style={[styles.delta, delta > 0n ? styles.deltaWarning : styles.deltaPositive]}>
                  <Text style={styles.deltaText}>
                    {delta === 0n ? "Stable" : `${delta > 0n ? "+" : "−"}${formatMinorAmount((delta < 0n ? -delta : delta).toString(), item.currencyCode)}`}
                  </Text>
                  <Text style={styles.deltaCaption}>vs période précédente</Text>
                </View>
                {previous === 0n ? null : <Text style={styles.average}>Moyenne quotidienne {formatMinorAmount(item.averageDailyAmount, item.currencyCode)}</Text>}
              </View>
            );
          })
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
                  <Text numberOfLines={1} style={styles.chartLabel}>{item.category}</Text>
                  <Text style={styles.chartValue}>{formatMinorAmount(item.amount, item.currencyCode)}</Text>
                </View>
                <View accessibilityLabel={`${item.category} ${String(spendRatio(item.amount, categoryMaximum))} pour cent`} style={styles.track}>
                  <View style={[styles.fill, { width: `${String(spendRatio(item.amount, categoryMaximum))}%` as DimensionValue }]} />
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
              <View key={item.merchantId} style={styles.listRow}>
                <View style={styles.merchantMark}><MansaIcon color={home.accent} name="activity" size={16} /></View>
                <Text numberOfLines={1} style={styles.listTitle}>{item.merchantName}</Text>
                <Text style={styles.listAmount}>{formatMinorAmount(item.amount, item.currencyCode)}</Text>
              </View>
            ))}
          </View>
        )}
      </Section>

      <Section title="À surveiller">
        {subscriptions.length === 0 && unusual.length === 0 ? (
          <EmptyInsight label="Les abonnements et variations inhabituelles apparaîtront lorsque le moteur les identifiera avec un niveau de confiance suffisant." />
        ) : (
          <View style={styles.insightStack}>
            {subscriptions.slice(0, 2).map((item) => (
              <Insight key={`subscription-${item.merchantId}`} label="Abonnement détecté" value={`${item.merchantName} · ${formatMinorAmount(item.amount, item.currencyCode)}`} />
            ))}
            {unusual.slice(0, 2).map((item) => (
              <Insight key={`unusual-${item.merchantId}-${item.chargedAt}`} label="Variation à examiner" value={`${item.merchantName} · ${formatMinorAmount(item.amount, item.currencyCode)}`} />
            ))}
          </View>
        )}
      </Section>

      <Section title="Dépenses dans le monde">
        <View style={styles.mapSurface}>
          <MansaIcon color={home.accent} name="globe" size={28} />
          <View style={styles.mapCopy}>
            <Text style={styles.mapTitle}>Carte de vos dépenses</Text>
            <Text style={styles.mapBody}>Les pays et lieux s’afficheront uniquement à partir des opérations dont la localisation est vérifiée.</Text>
          </View>
        </View>
      </Section>
    </ScrollView>
  );
}

function Section({ children, title }: { children: ReactNode; title: string }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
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
  container: { backgroundColor: foundation.canvas, flexGrow: 1, gap: spacing.xl, padding: spacing.md, paddingBottom: spacing.xxl },
  topBar: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  roundAction: { alignItems: "center", backgroundColor: foundation.raisedSurface, borderColor: foundation.border, borderRadius: radius.pill, borderWidth: 1, height: 42, justifyContent: "center", width: 42 },
  topCopy: { gap: 1 },
  eyebrow: { color: foundation.textTertiary, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  title: { color: foundation.textPrimary, fontSize: 25, fontWeight: "700", letterSpacing: -0.6 },
  hero: { borderLeftColor: home.accent, borderLeftWidth: 2, gap: spacing.xs, paddingLeft: spacing.md },
  heroKicker: { color: home.accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.05 },
  heroTitle: { color: foundation.textPrimary, fontSize: 24, fontWeight: "700", letterSpacing: -0.7 },
  heroBody: { color: foundation.textSecondary, fontSize: 13, lineHeight: 19 },
  section: { gap: spacing.sm },
  sectionTitle: { color: foundation.textPrimary, fontSize: typography.heading, fontWeight: "700", letterSpacing: -0.35 },
  empty: { color: foundation.textSecondary, fontSize: 13, lineHeight: 19, paddingVertical: spacing.sm },
  periodRow: { backgroundColor: foundation.surface, borderColor: foundation.border, borderRadius: radius.md, borderWidth: 1, gap: spacing.sm, padding: spacing.md },
  periodMain: { gap: 2 },
  periodAmount: { color: foundation.textPrimary, fontSize: 23, fontWeight: "700", letterSpacing: -0.55 },
  periodLabel: { color: foundation.textSecondary, fontSize: 12 },
  delta: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 5 },
  deltaWarning: { backgroundColor: "rgba(207, 164, 87, 0.14)" },
  deltaPositive: { backgroundColor: "rgba(66, 197, 152, 0.12)" },
  deltaText: { color: foundation.textPrimary, fontSize: 12, fontWeight: "800" },
  deltaCaption: { color: foundation.textTertiary, fontSize: 10, marginTop: 1 },
  average: { color: foundation.textSecondary, fontSize: 12 },
  chartSurface: { backgroundColor: foundation.surface, borderColor: foundation.border, borderRadius: radius.md, borderWidth: 1, gap: spacing.md, padding: spacing.md },
  chartRow: { gap: spacing.xs },
  chartCopy: { alignItems: "baseline", flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" },
  chartLabel: { color: foundation.textPrimary, flex: 1, fontSize: 13, fontWeight: "600" },
  chartValue: { color: foundation.textSecondary, fontSize: 12, fontWeight: "700" },
  track: { backgroundColor: foundation.raisedSurface, borderRadius: radius.pill, height: 6, overflow: "hidden" },
  fill: { backgroundColor: home.accent, borderRadius: radius.pill, height: "100%" },
  listSurface: { backgroundColor: foundation.surface, borderColor: foundation.border, borderRadius: radius.md, borderWidth: 1, overflow: "hidden" },
  listRow: { alignItems: "center", borderBottomColor: foundation.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: spacing.sm, minHeight: 58, paddingHorizontal: spacing.md },
  merchantMark: { alignItems: "center", backgroundColor: "rgba(207, 164, 87, 0.11)", borderRadius: radius.pill, height: 30, justifyContent: "center", width: 30 },
  listTitle: { color: foundation.textPrimary, flex: 1, fontSize: 13, fontWeight: "600" },
  listAmount: { color: foundation.textSecondary, fontSize: 12, fontWeight: "700" },
  insightStack: { gap: spacing.sm },
  insight: { backgroundColor: foundation.surface, borderColor: foundation.border, borderRadius: radius.md, borderWidth: 1, gap: 3, padding: spacing.md },
  insightLabel: { color: home.accent, fontSize: 11, fontWeight: "800" },
  insightValue: { color: foundation.textPrimary, fontSize: 13, fontWeight: "600" },
  mapSurface: { alignItems: "center", backgroundColor: foundation.surface, borderColor: foundation.border, borderRadius: radius.md, borderWidth: 1, flexDirection: "row", gap: spacing.md, minHeight: 106, padding: spacing.md },
  mapCopy: { flex: 1, gap: 3 },
  mapTitle: { color: foundation.textPrimary, fontSize: 14, fontWeight: "700" },
  mapBody: { color: foundation.textSecondary, fontSize: 12, lineHeight: 17 },
});
