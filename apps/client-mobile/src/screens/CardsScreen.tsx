import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import {
  getCardsRuntime,
  type CardsRuntime,
  type ClientCardSummary,
  type ClientCardProduct,
} from "../api/cards";
import type { ClientRuntime } from "../api/client-session";
import { getWalletContext, type ClientWalletContext } from "../api/wallet";
import { clientSpaceThemes, colors, spacing, typography } from "../theme/tokens";
import { MansaIcon } from "../components/MansaIcon";

const cardsTheme = clientSpaceThemes.home;

function CardSummary({ card }: { card: ClientCardSummary }) {
  return (
    <GlassPanel accentColor={cardsTheme.accent} style={styles.cardPanel}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle}>{card.displayName}</Text>
        <Text style={styles.badge}>{card.state}</Text>
      </View>
      <Text style={styles.masked}>•••• {card.last4}</Text>
      <Text style={styles.meta}>
        {card.networkName} · {card.cardType}
      </Text>
      <Text style={styles.meta}>Portefeuille lié : {card.fundingWalletId}</Text>
      <Text style={styles.caption}>
        Les données sensibles ne sont jamais affichées sans authentification forte et support
        explicite de l’émetteur.
      </Text>
    </GlassPanel>
  );
}

function ProductCard({ product }: { product: ClientCardProduct }) {
  return (
    <GlassPanel accentColor={cardsTheme.accent} style={styles.productPanel}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle}>{product.name}</Text>
        <Text style={styles.badge}>{product.status}</Text>
      </View>
      <Text style={styles.meta}>
        {product.cardType} · {product.currencyCode}
      </Text>
      <Text style={styles.meta}>Émetteur : {product.issuerName}</Text>
      <Text style={styles.meta}>Réseau : {product.networkName}</Text>
      {product.minimumKycLevel ? (
        <Text style={styles.caption}>KYC minimum : {product.minimumKycLevel}</Text>
      ) : null}
    </GlassPanel>
  );
}

function WalletPanel({ wallet }: { wallet: ClientWalletContext }) {
  return (
    <GlassPanel accentColor={cardsTheme.accent} style={styles.walletPanel}>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Portefeuille de financement</Text>
        <Text style={styles.badge}>{wallet.status}</Text>
      </View>
      <Text style={styles.walletReference}>{wallet.publicReference}</Text>
      <Text style={styles.meta}>
        {wallet.currencyCode} · {wallet.countryCode}
      </Text>
      <Text style={styles.caption}>
        Les futures cartes seront reliées à un portefeuille de financement réel et explicite. Aucun
        numéro de carte n’est dérivé du wallet.
      </Text>
    </GlassPanel>
  );
}

export function CardsScreen(runtime: ClientRuntime & { onBack: () => void }) {
  const [data, setData] = useState<CardsRuntime | null>(null);
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setWallet(null);
    if (runtime.session === null || runtime.connectionState !== "online") {
      setLoading(false);
      setError("Connectez-vous au réseau pour consulter vos cartes.");
      return;
    }
    void Promise.all([getCardsRuntime(runtime.session), getWalletContext(runtime.session)])
      .then(([cardsRuntime, walletContext]) => {
        if (cancelled) return;
        setData(cardsRuntime);
        setWallet(walletContext);
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(
            cause instanceof Error ? cause.message : "Le portefeuille Cartes est indisponible.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.session, runtime.connectionState, reloadKey]);

  const cards = useMemo(() => data?.cards ?? [], [data]);
  const products = useMemo(() => data?.products ?? [], [data]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <MotionPressable
          accessibilityLabel="Retour"
          accessibilityHint="Revient à l’espace précédent"
          onPress={runtime.onBack}
          style={styles.backButton}
        >
          <MansaIcon color={colors.text} name="chevronLeft" size={22} />
        </MotionPressable>
        <View style={styles.headerTextWrap}>
          <Text accessibilityRole="header" style={styles.title}>
            Cartes & portefeuille
          </Text>
          <Text style={styles.subtitle}>
            Financement réel, cartes uniquement via un émetteur autorisé
          </Text>
        </View>
      </View>

      {loading ? (
        <>
          <View accessibilityLabel="Chargement du portefeuille" style={styles.skeletonSmall} />
          <View accessibilityLabel="Chargement des cartes" style={styles.skeletonLarge} />
        </>
      ) : error ? (
        <GlassPanel accentColor={cardsTheme.accent}>
          <Text style={styles.cardTitle}>Impossible de charger le portefeuille Cartes</Text>
          <Text style={styles.caption}>{error}</Text>
          <MotionPressable
            accessibilityLabel="Réessayer le chargement des cartes"
            onPress={() => {
              setReloadKey((value) => value + 1);
            }}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Réessayer</Text>
          </MotionPressable>
        </GlassPanel>
      ) : (
        <>
          {wallet ? <WalletPanel wallet={wallet} /> : null}

          {data?.state === "UNAVAILABLE" ? (
            <GlassPanel accentColor={cardsTheme.accent}>
              <Text style={styles.cardTitle}>Cartes indisponibles</Text>
              <Text style={styles.caption}>{data.message}</Text>
            </GlassPanel>
          ) : data?.state === "EMPTY" ? (
            <>
              <GlassPanel accentColor={cardsTheme.accent}>
                <Text style={styles.cardTitle}>Aucune carte émise</Text>
                <Text style={styles.caption}>{data.message}</Text>
                <Text style={styles.caption}>
                  Aucune carte, aucun numéro et aucun avantage n’est simulé tant qu’un émetteur
                  vérifié n’est pas connecté.
                </Text>
              </GlassPanel>
              <GlassPanel accentColor={cardsTheme.accent}>
                <Text style={styles.sectionTitle}>Parcours prévu</Text>
                <Text style={styles.caption}>
                  Produits physiques et virtuels, éligibilité, commande, livraison, activation,
                  gel/dégel, limites, perte/vol, remplacement, renouvellement et données sensibles
                  uniquement via les mécanismes sécurisés de l’émetteur.
                </Text>
              </GlassPanel>
            </>
          ) : (
            <>
              <Text style={styles.sectionTitle}>Mes cartes</Text>
              {cards.map((card) => (
                <CardSummary card={card} key={card.cardId} />
              ))}
              <Text style={styles.sectionTitle}>Produits disponibles</Text>
              {products.map((product) => (
                <ProductCard
                  key={`${product.productId}:${product.version.toString()}`}
                  product={product}
                />
              ))}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl },
  headerRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  headerTextWrap: { flex: 1 },
  backButton: {
    alignItems: "center",
    backgroundColor: cardsTheme.glow,
    borderColor: cardsTheme.accent,
    borderWidth: 1,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.caption, marginTop: 2 },
  sectionTitle: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: "800",
    marginTop: spacing.sm,
  },
  cardPanel: { gap: spacing.xs },
  productPanel: { gap: spacing.xs },
  walletPanel: { gap: spacing.xs },
  rowBetween: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  cardTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  badge: { color: cardsTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  masked: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 2,
    marginVertical: spacing.xs,
  },
  walletReference: {
    color: colors.text,
    fontSize: typography.heading,
    fontWeight: "800",
    marginVertical: spacing.xs,
  },
  meta: { color: colors.textMuted, fontSize: typography.caption },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  primaryButton: {
    alignItems: "center",
    backgroundColor: cardsTheme.accent,
    borderRadius: 18,
    marginTop: spacing.sm,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  primaryButtonText: { color: colors.background, fontWeight: "800" },
  skeletonLarge: { backgroundColor: cardsTheme.glow, borderRadius: 24, height: 180 },
  skeletonSmall: { backgroundColor: cardsTheme.glow, borderRadius: 20, height: 110 },
});
