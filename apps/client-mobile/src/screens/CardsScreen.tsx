import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";

import { getCardsRuntime, type CardsRuntime, type ClientCardSummary, type ClientCardProduct } from "../api/cards";
import type { ClientRuntime } from "../api/client-session";
import { colors, spacing, typography } from "../theme/tokens";

function CardSummary({ card }: { card: ClientCardSummary }) {
  return (
    <GlassPanel style={styles.cardPanel}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle}>{card.displayName}</Text>
        <Text style={styles.badge}>{card.state}</Text>
      </View>
      <Text style={styles.masked}>•••• {card.last4}</Text>
      <Text style={styles.meta}>{card.networkName} · {card.cardType}</Text>
      <Text style={styles.meta}>Source : {card.fundingWalletId}</Text>
      <Text style={styles.caption}>Les données sensibles ne sont jamais affichées sans authentification forte et support explicite de l’émetteur.</Text>
    </GlassPanel>
  );
}

function ProductCard({ product }: { product: ClientCardProduct }) {
  return (
    <GlassPanel style={styles.productPanel}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle}>{product.name}</Text>
        <Text style={styles.badge}>{product.status}</Text>
      </View>
      <Text style={styles.meta}>{product.cardType} · {product.currencyCode}</Text>
      <Text style={styles.meta}>Émetteur : {product.issuerName}</Text>
      <Text style={styles.meta}>Réseau : {product.networkName}</Text>
      {product.minimumKycLevel ? <Text style={styles.caption}>KYC minimum : {product.minimumKycLevel}</Text> : null}
    </GlassPanel>
  );
}

export function CardsScreen(runtime: ClientRuntime & { onBack: () => void }) {
  const [data, setData] = useState<CardsRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getCardsRuntime(runtime)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Le portefeuille Cartes est indisponible.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.accessToken, runtime.apiBaseUrl, reloadKey]);

  const cards = useMemo(() => data?.cards ?? [], [data]);
  const products = useMemo(() => data?.products ?? [], [data]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Pressable accessibilityRole="button" onPress={runtime.onBack} style={styles.backButton}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>Cartes Mansa</Text>
          <Text style={styles.subtitle}>Portefeuille de cartes physiques et virtuelles</Text>
        </View>
      </View>

      {loading ? (
        <>
          <View style={styles.skeletonLarge} />
          <View style={styles.skeletonSmall} />
        </>
      ) : error ? (
        <GlassPanel>
          <Text style={styles.cardTitle}>Impossible de charger les cartes</Text>
          <Text style={styles.caption}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => setReloadKey((value) => value + 1)} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Réessayer</Text>
          </Pressable>
        </GlassPanel>
      ) : data?.state === "UNAVAILABLE" ? (
        <GlassPanel>
          <Text style={styles.cardTitle}>Cartes indisponibles</Text>
          <Text style={styles.caption}>{data.message}</Text>
        </GlassPanel>
      ) : data?.state === "EMPTY" ? (
        <>
          <GlassPanel>
            <Text style={styles.cardTitle}>Aucune carte active</Text>
            <Text style={styles.caption}>{data.message}</Text>
            <Text style={styles.caption}>Aucune carte, aucun numéro et aucun avantage n’est simulé tant qu’un émetteur vérifié n’est pas connecté.</Text>
          </GlassPanel>
          <GlassPanel>
            <Text style={styles.sectionTitle}>Ce que le portefeuille prendra en charge</Text>
            <Text style={styles.caption}>Cartes physiques et virtuelles, activation, gel/dégel, limites, perte/vol, remplacement et données sensibles uniquement via les mécanismes sécurisés de l’émetteur.</Text>
          </GlassPanel>
        </>
      ) : (
        <>
          <Text style={styles.sectionTitle}>Mes cartes</Text>
          {cards.map((card) => <CardSummary card={card} key={card.cardId} />)}
          <Text style={styles.sectionTitle}>Produits disponibles</Text>
          {products.map((product) => <ProductCard key={`${product.productId}:${product.version}`} product={product} />)}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl },
  headerRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  headerTextWrap: { flex: 1 },
  backButton: { alignItems: "center", backgroundColor: colors.surfaceGlass, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  backText: { color: colors.text, fontSize: 30, lineHeight: 32 },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.caption, marginTop: 2 },
  sectionTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800", marginTop: spacing.sm },
  cardPanel: { gap: spacing.xs },
  productPanel: { gap: spacing.xs },
  rowBetween: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  cardTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  badge: { color: colors.primary, fontSize: typography.caption, fontWeight: "800" },
  masked: { color: colors.text, fontSize: 24, fontWeight: "800", letterSpacing: 2, marginVertical: spacing.xs },
  meta: { color: colors.textMuted, fontSize: typography.caption },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  primaryButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, marginTop: spacing.sm, minHeight: 48, justifyContent: "center", paddingHorizontal: spacing.md },
  primaryButtonText: { color: colors.background, fontWeight: "800" },
  skeletonLarge: { backgroundColor: colors.surfaceGlass, borderRadius: 24, height: 180 },
  skeletonSmall: { backgroundColor: colors.surfaceGlass, borderRadius: 20, height: 110 },
});
