import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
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
import { ClientModal } from "../components/ClientModal";
import { ActionButton } from "../components/ActionButton";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatMinorAmount } from "../api/wallet";
import { CARD_TYPES, CARD_CONTROLS } from "../api/cards";
import {
  cardTypeLabels,
  cardStateLabels,
  cardControlLabels,
  cardProductLabels,
} from "../utils/card-presentation";

const cardsTheme = clientSpaceThemes.home;

function CardPreview({ digital }: { digital: boolean }) {
  const accent = digital ? "#92C9FF" : "#E8C379";
  return <View style={styles.previewFace} accessibilityLabel={digital ? "Illustration de carte virtuelle Mansa" : "Illustration de carte physique Mansa"}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 340 190" preserveAspectRatio="none">
        <Defs><LinearGradient id="cardPreviewLight" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0" stopColor="#0E121A" /><Stop offset="0.66" stopColor={digital ? "#1B3351" : "#32302C"} /><Stop offset="1" stopColor="#0D1014" />
        </LinearGradient></Defs>
        <Rect width={340} height={190} fill="url(#cardPreviewLight)" />
        <Path d="M75 199C120 75 188 150 232 64C260 11 301 8 365 1M105 199C150 90 212 135 252 63C283 15 309 11 365 9" fill="none" stroke={accent} strokeOpacity={0.38} strokeWidth={2} />
      </Svg>
    </View>
    <View style={styles.rowBetween}><Text style={[styles.previewBrand, { color: accent }]}>MANSA</Text><Text style={styles.previewTag}>APERÇU</Text></View>
    <MansaIcon name={digital ? "cards" : "finance"} color={accent} size={29} />
    <Text style={styles.previewLabel}>{digital ? "Carte virtuelle" : "Carte physique"}</Text>
  </View>;
}

function CardShowcase({ onGuide }: { onGuide: () => void }) {
  const [digital, setDigital] = useState(false);
  return <View style={styles.stack}>
    <View accessibilityRole="tablist" style={styles.previewOptions}>
      {([false, true] as const).map(value => <MotionPressable key={String(value)} accessibilityRole="tab" accessibilityState={{ selected: digital === value }} onPress={() => setDigital(value)} style={[styles.previewOption, digital === value && styles.previewOptionSelected]}><Text style={styles.cardTitle}>{value ? "Virtuelle" : "Physique"}</Text></MotionPressable>)}
    </View>
    <CardPreview digital={digital} />
    <Text style={styles.caption}>{digital ? "Pensée pour les paiements en ligne." : "Pensée pour les paiements en magasin."} Cet aperçu n’est pas une carte émise.</Text>
    <ActionButton variant="secondary" accessibilityHint="Consulte les usages et les contrôles sans commander de carte" onPress={onGuide}>Découvrir les cartes et contrôles</ActionButton>
  </View>;
}

function CardSummary({ card }: { card: ClientCardSummary }) {
  return (
    <GlassPanel accentColor={cardsTheme.accent} style={styles.cardPanel}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle}>{card.displayName}</Text>
        <Text style={styles.badge}>{cardStateLabels[card.state]}</Text>
      </View>
      <Text style={styles.masked}>•••• {card.last4}</Text>
      <Text style={styles.meta}>
        {card.networkName} · {cardTypeLabels[card.cardType]}
      </Text>
      {card.expiryLabel === null ? null : (
        <Text style={styles.meta}>Expiration : {card.expiryLabel}</Text>
      )}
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
        <Text style={styles.badge}>{cardProductLabels[product.status]}</Text>
      </View>
      <Text style={styles.meta}>
        {cardTypeLabels[product.cardType]} · {product.currencyCode}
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

type Props = ClientRuntime & { onBack: () => void; initialCardId?: string | null };
type CardsDetail =
  | { kind: "guide" }
  | { kind: "card"; id: string }
  | { kind: "product"; id: string; version: number };

export function CardsScreen(runtime: Props) {
  return (
    <CardsJourney
      key={JSON.stringify([
        runtime.session?.apiBaseUrl,
        runtime.session?.payerWalletId,
        runtime.initialCardId,
      ])}
      {...runtime}
    />
  );
}

function CardsJourney(runtime: Props) {
  const [data, setData] = useState<CardsRuntime | null>(null);
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [walletError, setWalletError] = useState(false);
  const [detail, setDetail] = useState<CardsDetail | null>(() =>
    runtime.initialCardId == null ? null : { kind: "card", id: runtime.initialCardId },
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setWallet(null);
    setWalletError(false);
    if (runtime.session === null || runtime.connectionState !== "online") {
      setLoading(false);
      setError("Connectez-vous au réseau pour consulter vos cartes.");
      return;
    }
    void getWalletContext(runtime.session)
      .then((walletContext) => {
        if (!cancelled) setWallet(walletContext);
      })
      .catch(() => {
        if (!cancelled) setWalletError(true);
      });
    void getCardsRuntime(runtime.session)
      .then((cardsRuntime) => {
        if (cancelled) return;
        setData(cardsRuntime);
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
  const selectedCard =
    detail?.kind === "card" ? cards.find(({ cardId }) => cardId === detail.id) : undefined;
  const selectedProduct =
    detail?.kind === "product"
      ? products.find(
          ({ productId, version }) => productId === detail.id && version === detail.version,
        )
      : undefined;
  const openGuide = () => {
    setDetail({ kind: "guide" });
  };
  const closeDetail = () => {
    setDetail(null);
  };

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
            Vos cartes et les modèles Mansa
          </Text>
        </View>
      </View>

      {cards.length === 0 && products.length === 0 ? <CardShowcase onGuide={openGuide} /> : null}
      {runtime.connectionState !== "online" ? null : wallet !== null ? (
        <WalletPanel wallet={wallet} />
      ) : walletError ? (
        <Text style={styles.caption}>Le portefeuille de financement n’a pas pu être chargé.</Text>
      ) : null}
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
              {cards.length === 0 ? (
                <Text style={styles.caption}>Aucune carte émise sur ce compte.</Text>
              ) : null}
              {cards.map((card) => (
                <View key={card.cardId} style={styles.stack}>
                  <CardSummary card={card} />
                  <ActionButton
                    variant="secondary"
                    accessibilityHint={`Ouvre les contrôles de ${card.displayName}`}
                    onPress={() => {
                      setDetail({ kind: "card", id: card.cardId });
                    }}
                  >
                    Détail et contrôles
                  </ActionButton>
                </View>
              ))}
              <Text style={styles.sectionTitle}>Produits disponibles</Text>
              {products.map((product) => (
                <View
                  style={styles.stack}
                  key={`${product.productId}:${product.version.toString()}`}
                >
                  <ProductCard product={product} />
                  <ActionButton
                    variant="secondary"
                    accessibilityHint={`Consulte la fiche ${product.name}`}
                    onPress={() => {
                      setDetail({
                        kind: "product",
                        id: product.productId,
                        version: product.version,
                      });
                    }}
                  >
                    Voir le produit
                  </ActionButton>
                </View>
              ))}
            </>
          )}
        </>
      )}
      {detail?.kind !== "guide" &&
      selectedCard === undefined &&
      selectedProduct === undefined ? null : (
        <ClientModal visible presentationStyle="fullScreen" onRequestClose={closeDetail}>
          <SafeAreaView style={styles.detailPage}>
            <ScrollView contentContainerStyle={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>
                {selectedCard?.displayName ?? selectedProduct?.name ?? "Découvrir les cartes Mansa"}
              </Text>
              {selectedCard !== undefined ? (
                <>
                  <CardSummary card={selectedCard} />
                  <Text style={styles.meta}>
                    {wallet?.id === selectedCard.fundingWalletId
                      ? `Compte lié : ${wallet.publicReference}`
                      : "Le compte de financement lié n’est pas disponible dans cette vue."}
                  </Text>
                  <Text style={styles.sectionTitle}>Contrôles de la carte</Text>
                  {selectedCard.controls.length === 0 ? (
                    <Text style={styles.caption}>
                      Aucun contrôle n’est publié pour cette carte.
                    </Text>
                  ) : null}
                  {selectedCard.controls.map((control) => (
                    <Text key={control} style={styles.meta}>
                      {cardControlLabels[control]}
                    </Text>
                  ))}
                  <Text style={styles.caption}>
                    Les informations de contrôle sont consultables. Aucune modification n’est
                    disponible depuis cet écran.
                  </Text>
                </>
              ) : selectedProduct !== undefined ? (
                <>
                  <ProductCard product={selectedProduct} />
                  <Text style={styles.meta}>
                    Frais d’émission :{" "}
                    {selectedProduct.issuanceFeeMinor === null ||
                    selectedProduct.issuanceFeeCurrency === null
                      ? "Non communiqués"
                      : formatMinorAmount(
                          selectedProduct.issuanceFeeMinor,
                          selectedProduct.issuanceFeeCurrency,
                        )}
                  </Text>
                  {selectedProduct.controls.map((control) => (
                    <Text key={control} style={styles.meta}>
                      {cardControlLabels[control]}
                    </Text>
                  ))}
                  <Text style={styles.caption}>
                    La consultation du catalogue ne lance ni commande ni paiement. L’éligibilité
                    n’est pas confirmée sur cette fiche.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.caption}>
                    Présentation des parcours prévus. Aucun produit éligible ou moyen de paiement
                    n’est annoncé ici.
                  </Text>
                  <Text style={styles.sectionTitle}>Familles de cartes</Text>
                  {CARD_TYPES.map((type) => (
                    <Text key={type} style={styles.meta}>
                      {cardTypeLabels[type]}
                    </Text>
                  ))}
                  <Text style={styles.sectionTitle}>Contrôles selon l’émetteur</Text>
                  {CARD_CONTROLS.map((control) => (
                    <Text key={control} style={styles.meta}>
                      {cardControlLabels[control]}
                    </Text>
                  ))}
                </>
              )}
              <ActionButton
                variant="secondary"
                accessibilityHint="Revient au portefeuille Cartes"
                onPress={closeDetail}
              >
                Retour aux cartes
              </ActionButton>
            </ScrollView>
          </SafeAreaView>
        </ClientModal>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  previewFace: { aspectRatio: 1.79, borderRadius: 19, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: spacing.md, justifyContent: "space-between", backgroundColor: "#151820" },
  previewBrand: { fontSize: 17, fontWeight: "900", letterSpacing: 3 },
  previewTag: { color: colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  previewLabel: { color: colors.text, fontSize: 17, fontWeight: "700" },
  previewOptions: { flexDirection: "row", gap: spacing.xs, padding: 3, borderRadius: 22, backgroundColor: colors.surface },
  previewOption: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 40, borderRadius: 20 },
  previewOptionSelected: { backgroundColor: colors.surfaceRaised },
  detailPage: { backgroundColor: colors.background, flex: 1 },
  stack: { gap: spacing.sm },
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
