import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable, useReducedMotion } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getMansaPlusRuntime,
  MANSA_PLUS_COMPONENT_TYPES,
  type MansaPlusAvailability,
  type MansaPlusDestination,
  type MansaPlusIconKey,
  type MansaPlusItem,
  type MansaPlusRuntime,
  type MansaPlusSection,
} from "../api/mansa-plus";
import { getClientLoyalty, type ClientLoyaltyMembership, type ClientLoyaltyRuntime } from "../api/loyalty";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const supportedTypes = new Set<string>(MANSA_PLUS_COMPONENT_TYPES);
const plusTheme = clientSpaceThemes.plus;

// These are product shells, not commercial offers: their real availability, price and execution
// remain entirely published by Mansa Control and validated by a provider integration.
const productPreviewSections: MansaPlusSection[] = [
  {
    sectionId: "preview-connectivity",
    componentType: "MINI_PRODUCT_GRID",
    placementKey: "Connectivité",
    position: 10,
    contentVersion: 1,
    emptyBehavior: "SHOW_EMPTY_STATE",
    trackingKey: "mansa_plus_preview_connectivity",
    items: [
      { id: "preview-esim", title: "eSIM voyage", subtitle: "Choisir un pays, comparer un forfait et installer une eSIM quand un opérateur sera connecté.", iconKey: "ESIM", availability: "AVAILABLE_WITH_PROVIDER" },
      { id: "preview-sim", title: "SIM Mansa", subtitle: "Gérer une SIM, ses données et son assistance quand cette offre sera activée.", iconKey: "ESIM", availability: "COMING_SOON" },
    ],
  },
  {
    sectionId: "preview-travel",
    componentType: "MINI_PRODUCT_GRID",
    placementKey: "Voyages",
    position: 20,
    contentVersion: 1,
    emptyBehavior: "SHOW_EMPTY_STATE",
    trackingKey: "mansa_plus_preview_travel",
    items: [
      { id: "preview-miles", title: "Miles & récompenses", subtitle: "Suivre, convertir ou utiliser des miles selon les programmes partenaires autorisés.", iconKey: "POINTS", availability: "AVAILABLE_WITH_PROVIDER" },
      { id: "preview-lounges", title: "Salons & Fast Track", subtitle: "Rechercher un aéroport, vérifier les conditions et présenter un pass une fois publié.", iconKey: "LOUNGE", availability: "AVAILABLE_WITH_PROVIDER" },
      { id: "preview-insurance", title: "Protection voyage", subtitle: "Consulter les garanties réellement incluses dans votre plan ou votre réservation.", iconKey: "INSURANCE", availability: "AVAILABLE_WITH_PROVIDER" },
      { id: "preview-tickets", title: "Billets & réservations", subtitle: "Retrouver vos réservations et reçus lorsque le parcours partenaire sera disponible.", iconKey: "TICKET", availability: "COMING_SOON" },
    ],
  },
  {
    sectionId: "preview-benefits",
    componentType: "MINI_PRODUCT_GRID",
    placementKey: "Avantages Mansa+",
    position: 30,
    contentVersion: 1,
    emptyBehavior: "SHOW_EMPTY_STATE",
    trackingKey: "mansa_plus_preview_benefits",
    items: [
      { id: "preview-points", title: "Mansa Points", subtitle: "Voir votre solde, les règles de gain et les récompenses publiées pour votre compte.", iconKey: "POINTS", availability: "AVAILABLE_WITH_PROVIDER" },
      { id: "preview-partners", title: "Avantages partenaires", subtitle: "Découvrir des avantages admissibles sans afficher de promotion non approuvée.", iconKey: "PARTNER", availability: "COMING_SOON" },
    ],
  },
];

interface ProductShellDetail {
  panels: readonly { label: string; value: string }[];
  title: string;
}

// These panels make the planned journeys tangible without inventing a provider price,
// inventory, contract or eligibility decision. Those remain server-published facts.
const productShellDetails: Record<string, ProductShellDetail> = {
  "preview-esim": { title: "Préparer votre eSIM", panels: [
    { label: "Destination", value: "Choisir un pays ou une région" },
    { label: "Forfait", value: "Comparer les données lorsqu’un opérateur est connecté" },
    { label: "Installation", value: "Installer et suivre l’activation depuis Mansa" },
  ] },
  "preview-sim": { title: "Gérer votre SIM Mansa", panels: [
    { label: "Ma ligne", value: "Statut et numéro une fois attribués" },
    { label: "Données", value: "Consommation et recharges autorisées" },
    { label: "Assistance", value: "Aide, suspension ou remplacement" },
  ] },
  "preview-miles": { title: "Vos miles", panels: [
    { label: "Solde", value: "Miles des programmes partenaires liés" },
    { label: "Gagner", value: "Règles de gain publiées pour votre compte" },
    { label: "Utiliser", value: "Conversion ou utilisation une fois autorisée" },
  ] },
  "preview-lounges": { title: "Préparer votre passage", panels: [
    { label: "Aéroport", value: "Rechercher un salon ou un Fast Track" },
    { label: "Accès", value: "Vérifier invités, conditions et horaires" },
    { label: "Pass", value: "Présenter un pass après réservation confirmée" },
  ] },
  "preview-insurance": { title: "Protection voyage", panels: [
    { label: "Garanties", value: "Voir uniquement les garanties réellement incluses" },
    { label: "Voyage", value: "Vérifier l’éligibilité avant le départ" },
    { label: "Assistance", value: "Déclarer ou demander de l’aide depuis le parcours publié" },
  ] },
  "preview-tickets": { title: "Billets et réservations", panels: [
    { label: "Mes voyages", value: "Retrouver les réservations confirmées" },
    { label: "Documents", value: "Billets, reçus et références utiles" },
    { label: "Assistance", value: "Obtenir de l’aide dans le bon contexte" },
  ] },
  "preview-points": { title: "Mansa Points", panels: [
    { label: "Solde", value: "Consulter le journal de fidélité" },
    { label: "Historique", value: "Comprendre les gains et expirations" },
    { label: "Récompenses", value: "Voir les avantages publiés pour votre profil" },
  ] },
  "preview-partners": { title: "Avantages partenaires", panels: [
    { label: "Pour vous", value: "Découvrir des avantages validés" },
    { label: "Conditions", value: "Vérifier la période et l’éligibilité" },
    { label: "Utilisation", value: "Accéder au parcours partenaire après publication" },
  ] },
};

const availabilityLabel: Partial<Record<MansaPlusAvailability, string>> = {
  COMING_SOON: "Bientôt",
  WAITLIST: "Liste d’attente",
  TEMPORARILY_UNAVAILABLE: "Indisponible",
  UNAVAILABLE_COUNTRY: "Non disponible dans votre pays",
  UNAVAILABLE_PLAN: "Plan requis",
  UNSUPPORTED_CLIENT: "Mise à jour requise",
};

const iconForKey: Record<MansaPlusIconKey, MansaIconName> = {
  POINTS: "sparkle",
  TRAVEL: "globe",
  TICKET: "ticket",
  ESIM: "cards",
  GIFT_CARD: "cards",
  LOUNGE: "services",
  INSURANCE: "shield",
  PARTNER: "profile",
  OTHER: "plus",
};

function SkeletonBlock({ height = 104 }: { height?: number }) {
  return <View accessibilityLabel="Chargement de Mansa+" style={[styles.skeleton, { height }]} />;
}

function ItemIcon({ item, size = 21 }: { item: MansaPlusItem; size?: number }) {
  return <MansaIcon color={plusTheme.accent} name={iconForKey[item.iconKey ?? "OTHER"]} size={size} />;
}

function isActionable(item: MansaPlusItem) {
  return item.destination !== undefined &&
    (item.availability === undefined || item.availability === "AVAILABLE" || item.availability === "AVAILABLE_WITH_PROVIDER");
}

function availabilityDescription(availability: MansaPlusAvailability | undefined) {
  switch (availability) {
    case "AVAILABLE_WITH_PROVIDER": return "Ce parcours sera ouvert lorsque son fournisseur vérifié sera disponible.";
    case "COMING_SOON": return "Ce parcours est prévu, mais aucune disponibilité ni offre n’est encore annoncée.";
    case "WAITLIST": return "Une liste d’attente sera proposée uniquement lorsqu’elle aura été publiée et autorisée.";
    case "TEMPORARILY_UNAVAILABLE": return "Ce parcours est temporairement indisponible. Aucun contournement n’est proposé.";
    case "UNAVAILABLE_COUNTRY": return "Ce parcours n’est pas disponible pour le pays de votre compte.";
    case "UNAVAILABLE_PLAN": return "Votre plan actuel ne donne pas accès à ce parcours.";
    case "UNSUPPORTED_CLIENT": return "Une mise à jour de l’application sera nécessaire avant de continuer.";
    default: return "Les détails et actions s’afficheront uniquement lorsqu’un parcours vérifié sera publié.";
  }
}

function MansaPlusItemSheet({ item, onClose }: { item: MansaPlusItem; onClose: () => void }) {
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) { progress.setValue(1); return; }
    Animated.spring(progress, { bounciness: 0, speed: 22, toValue: 1, useNativeDriver: true }).start();
  }, [progress, reducedMotion]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [72, 0] });
  const panResponder = useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 8 && Math.abs(gesture.dx) < 24,
      onPanResponderMove: (_event, gesture) => { dragY.setValue(Math.max(0, gesture.dy)); },
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dy >= 88) { onClose(); return; }
        if (reducedMotion) { dragY.setValue(0); return; }
        Animated.spring(dragY, { bounciness: 0, speed: 24, toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => { dragY.setValue(0); },
    }),
    [dragY, onClose, reducedMotion],
  );
  const availability = item.availability === undefined ? "À vérifier" : availabilityLabel[item.availability] ?? "À vérifier";
  const shellDetail = productShellDetails[item.id];
  return (
    <Modal animationType={reducedMotion ? "none" : "fade"} onRequestClose={onClose} transparent visible>
      <View style={styles.sheetBackdrop}>
        <Pressable accessibilityLabel={`Fermer ${item.title}`} onPress={onClose} style={styles.sheetDismiss} />
        <Animated.View accessibilityViewIsModal style={[styles.itemSheet, { opacity: progress, transform: [{ translateY: Animated.add(translateY, dragY) }] }]}>
          <View accessibilityHint="Glissez vers le bas ou utilisez Fermer" accessibilityLabel="Poignée de fermeture" accessible {...panResponder.panHandlers} style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={styles.itemIcon}><ItemIcon item={item} size={22} /></View>
            <MotionPressable accessibilityLabel="Fermer" onPress={onClose} style={styles.sheetClose}><MansaIcon color={colors.text} name="close" size={19} /></MotionPressable>
          </View>
          <Text accessibilityRole="header" style={styles.sheetTitle}>{item.title}</Text>
          <Text style={styles.sheetStatus}>{availability}</Text>
          {item.subtitle === undefined ? null : <Text style={styles.sheetBody}>{item.subtitle}</Text>}
          {shellDetail === undefined ? null : (
            <View style={styles.productShell}>
              <Text style={styles.productShellTitle}>{shellDetail.title}</Text>
              {shellDetail.panels.map((panel) => (
                <View key={panel.label} style={styles.productPanel}>
                  <Text style={styles.productPanelLabel}>{panel.label}</Text>
                  <Text style={styles.productPanelValue}>{panel.value}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.sheetBody}>{availabilityDescription(item.availability)}</Text>
          {item.pointsLabel === undefined ? null : <Text style={styles.sheetPoints}>{item.pointsLabel}</Text>}
          <Text style={styles.sheetCaption}>Les conditions et l’éligibilité sont vérifiées côté serveur avant toute action.</Text>
          <ActionButton accessibilityHint="Ferme cette fiche" onPress={onClose} variant="secondary">Retour à Mansa+</ActionButton>
        </Animated.View>
      </View>
    </Modal>
  );
}

function SectionItem({ item, onNavigate, onOpenItem, variant = "card" }: {
  item: MansaPlusItem;
  onNavigate: (destination: MansaPlusDestination) => void;
  onOpenItem: (item: MansaPlusItem) => void;
  variant?: "card" | "banner" | "mini";
}) {
  const actionable = isActionable(item);
  const availability = item.availability === undefined ? undefined : availabilityLabel[item.availability];
  return (
    <MotionPressable
      accessibilityHint={actionable ? (item.subtitle ?? "Ouvre ce contenu Mansa+") : (availability ?? "Ouvre les informations de disponibilité")}
      accessibilityLabel={item.title}
      accessibilityRole="button"
      onPress={() => { if (item.destination !== undefined && actionable) onNavigate(item.destination); else onOpenItem(item); }}
      style={[styles.itemCard, variant === "banner" && styles.bannerCard, variant === "mini" && styles.miniCard]}
    >
      <View style={styles.itemTopLine}>
        <View style={styles.itemIcon}><ItemIcon item={item} /></View>
        {item.badge === undefined && availability === undefined ? null : <Text style={styles.badge}>{item.badge ?? availability}</Text>}
      </View>
      <Text numberOfLines={variant === "mini" ? 2 : undefined} style={styles.itemTitle}>{item.title}</Text>
      {item.subtitle === undefined ? null : <Text numberOfLines={variant === "mini" ? 2 : undefined} style={styles.body}>{item.subtitle}</Text>}
      {item.pointsLabel === undefined ? null : <Text style={styles.points}>{item.pointsLabel}</Text>}
    </MotionPressable>
  );
}

function LoyaltyHero({ items, onNavigate }: { items: MansaPlusItem[]; onNavigate: (destination: MansaPlusDestination) => void }) {
  const hero = items[0];
  if (hero === undefined) return null;
  return (
    <GlassPanel accentColor={plusTheme.accent} style={styles.hero}>
      <View style={styles.heroTopLine}>
        <View>
          <Text style={styles.heroEyebrow}>MANSA+</Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>{hero.title}</Text>
        </View>
        <View style={styles.heroIcon}><ItemIcon item={hero} size={24} /></View>
      </View>
      {hero.pointsLabel === undefined ? null : <Text style={styles.heroPoints}>{hero.pointsLabel}</Text>}
      {hero.subtitle === undefined ? null : <Text style={styles.heroBody}>{hero.subtitle}</Text>}
      {items.length < 2 ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.heroActions}>
          {items.slice(1).map((item) => (
            <MotionPressable
              accessibilityLabel={item.title}
              accessibilityState={{ disabled: !isActionable(item) }}
              disabled={!isActionable(item)}
              key={item.id}
              onPress={() => { if (item.destination !== undefined && isActionable(item)) onNavigate(item.destination); }}
              style={styles.heroAction}
            >
              <ItemIcon item={item} size={18} />
              <Text style={styles.heroActionText}>{item.title}</Text>
            </MotionPressable>
          ))}
        </ScrollView>
      )}
    </GlassPanel>
  );
}

function ClientLoyaltyHero({ membership }: { membership: ClientLoyaltyMembership }) {
  const { points, program } = membership;
  return (
    <GlassPanel accentColor={plusTheme.accent} style={styles.hero}>
      <View style={styles.heroTopLine}>
        <View>
          <Text style={styles.heroEyebrow}>FIDÉLITÉ</Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>{program.name}</Text>
        </View>
        <View style={styles.heroIcon}><MansaIcon color={plusTheme.accent} name="sparkle" size={24} /></View>
      </View>
      <Text style={styles.heroPoints}>{points.balance} points</Text>
      {points.pendingBalance === "0" ? null : <Text style={styles.heroBody}>{points.pendingBalance} point{points.pendingBalance === "1" ? "" : "s"} en attente</Text>}
      {points.nextExpiration === null ? null : <Text style={styles.caption}>Expiration la plus proche : {new Date(points.nextExpiration).toLocaleDateString("fr-FR")}</Text>}
      <Text style={styles.caption}>Solde issu du journal de fidélité · ce n’est pas un solde wallet.</Text>
    </GlassPanel>
  );
}

function DiscoveryChips({ section, onNavigate }: { section: MansaPlusSection; onNavigate: (destination: MansaPlusDestination) => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return (
    <View style={styles.section}>
      <Text style={styles.eyebrow}>{section.placementKey.replaceAll("_", " ")}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {section.items.map((item) => {
          const selected = selectedId === item.id;
          const actionable = isActionable(item);
          return (
            <MotionPressable
              accessibilityLabel={item.title}
              accessibilityRole="tab"
              accessibilityState={{ disabled: !actionable, selected }}
              disabled={!actionable}
              key={item.id}
              onPress={() => { setSelectedId(item.id); if (item.destination !== undefined) onNavigate(item.destination); }}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{item.title}</Text>
            </MotionPressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function MansaPlusSectionRenderer({ section, onNavigate, onOpenItem }: { section: MansaPlusSection; onNavigate: (destination: MansaPlusDestination) => void; onOpenItem: (item: MansaPlusItem) => void }) {
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  if (!supportedTypes.has(section.componentType)) return null;
  if (section.items.length === 0) {
    return section.emptyBehavior === "COLLAPSE" ? null : (
      <GlassPanel accentColor={plusTheme.accent}>
        <Text style={styles.sectionTitle}>{section.placementKey.replaceAll("_", " ")}</Text>
        <Text style={styles.body}>Aucun contenu n’est disponible dans cette section.</Text>
      </GlassPanel>
    );
  }
  if (section.componentType === "LOYALTY_HERO") return <LoyaltyHero items={section.items} onNavigate={onNavigate} />;
  if (section.componentType === "DISCOVERY_CHIP_ROW" || section.componentType === "FILTER_CHIP_ROW") return <DiscoveryChips onNavigate={onNavigate} section={section} />;

  const isBanner = section.componentType === "SMART_BANNER_CAROUSEL";
  const isMiniGrid = section.componentType === "MINI_PRODUCT_GRID" || section.componentType === "PRIMARY_ACTION_ROW";
  const horizontal = isBanner || section.componentType === "PARTNER_HORIZONTAL_RAIL";
  const items = section.items.map((item) => <SectionItem item={item} key={item.id} onNavigate={onNavigate} onOpenItem={onOpenItem} variant={isBanner ? "banner" : isMiniGrid ? "mini" : "card"} />);

  return (
    <View style={styles.section}>
      <Text style={styles.eyebrow}>{section.placementKey.replaceAll("_", " ")}</Text>
      {horizontal ? (
        <>
          <ScrollView
            horizontal
            onMomentumScrollEnd={(event) => {
              const next = Math.round(event.nativeEvent.contentOffset.x / 302);
              setActiveBannerIndex(Math.max(0, Math.min(section.items.length - 1, next)));
            }}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalRail}
          >{items}</ScrollView>
          {isBanner ? <View accessibilityLabel={`Pagination des bannières : ${String(activeBannerIndex + 1)} sur ${String(section.items.length)}`} style={styles.pagination}>{section.items.map((item, index) => <View key={item.id} style={[styles.pageDot, index === activeBannerIndex && styles.pageDotActive]} />)}</View> : null}
        </>
      ) : <View style={isMiniGrid ? styles.miniGrid : styles.grid}>{items}</View>}
    </View>
  );
}

export function MansaPlusScreen({ onNavigate, ...runtime }: ClientRuntime & { onNavigate: (destination: MansaPlusDestination) => void }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<MansaPlusRuntime | null>(null);
  const [loyalty, setLoyalty] = useState<ClientLoyaltyRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [compactHeader, setCompactHeader] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MansaPlusItem | null>(null);

  useEffect(() => {
    if (runtime.session === null) { setState("ready"); setData(null); setLoyalty(null); return; }
    if (runtime.connectionState !== "online") { setState("ready"); return; }
    let active = true;
    setState("loading"); setError(null);
    void Promise.all([getMansaPlusRuntime(runtime.session), getClientLoyalty(runtime.session).catch(() => null)])
      .then(([value, loyaltyValue]) => { if (active) { setData(value); setLoyalty(loyaltyValue); setState("ready"); } })
      .catch((reason: unknown) => { if (active) { setError(reason instanceof Error ? reason.message : "Mansa+ est indisponible."); setState("error"); } });
    return () => { active = false; };
  }, [refreshKey, runtime.connectionState, runtime.session]);

  const sections = useMemo(() => [...(data?.snapshot?.sections ?? [])].sort((left, right) => left.position - right.position), [data?.snapshot?.sections]);
  const hasVisiblePublishedSections = sections.some((section) => section.items.length > 0);
  const pointsMembership = useMemo(
    () => loyalty?.memberships.find((membership) => membership.program.type === "POINTS") ?? null,
    [loyalty],
  );

  if (runtime.session === null) return <ContentState message="Connectez-vous pour accéder à Mansa+." state="empty" />;
  if (runtime.connectionState !== "online" && data === null) return <ContentState message="Mansa+ nécessite une première connexion pour charger un contenu publié." state="empty" />;
  if (state === "loading") return <ScrollView contentContainerStyle={styles.container}><SkeletonBlock height={188} /><SkeletonBlock height={74} /><SkeletonBlock height={142} /><SkeletonBlock height={192} /></ScrollView>;
  if (state === "error") return <View style={styles.centered}><ContentState message={error ?? "Mansa+ est indisponible."} state="empty" /><ActionButton accessibilityHint="Recharge Mansa+" onPress={() => { setRefreshKey((value) => value + 1); }}>Réessayer</ActionButton></View>;
  if (data === null) return <ContentState message="Mansa+ est indisponible." state="empty" />;
  // A newly published Control snapshot can be structurally READY while deliberately
  // containing no products yet. It must still expose the client journeys.
  if (data.state === "UNAVAILABLE" || data.state === "EMPTY" || data.snapshot === null || !hasVisiblePublishedSections) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        {pointsMembership === null ? null : <ClientLoyaltyHero membership={pointsMembership} />}
        <GlassPanel accentColor={plusTheme.accent} style={styles.emptyHero}>
          <View style={styles.heroIcon}><MansaIcon color={plusTheme.accent} name="sparkle" size={24} /></View>
          <Text accessibilityRole="header" style={styles.heroTitle}>Mansa+</Text>
          <Text style={styles.heroBody}>Vos avantages, voyages et connectivité, réunis au même endroit.</Text>
          <Text style={styles.caption}>Les parcours sont prêts. Les prix, stocks, contrats, éligibilités et actions réelles ne s’affichent qu’après publication depuis Mansa Control et vérification du fournisseur.</Text>
        </GlassPanel>
        {productPreviewSections.map((section) => <MansaPlusSectionRenderer key={section.sectionId} onNavigate={onNavigate} onOpenItem={setSelectedItem} section={section} />)}
        {data.state === "UNAVAILABLE" ? <Text style={styles.freshness}>Certaines actions seront disponibles après activation pour votre compte dans Mansa Control.</Text> : <Text style={styles.freshness}>{data.message}</Text>}
        {selectedItem === null ? null : <MansaPlusItemSheet item={selectedItem} onClose={() => { setSelectedItem(null); }} />}
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.container} onScroll={(event) => { setCompactHeader(event.nativeEvent.contentOffset.y > 86); }} scrollEventThrottle={32}>
      <View style={[styles.compactHeader, compactHeader && styles.compactHeaderVisible]}><Text style={styles.compactHeaderText}>Mansa+</Text><Text style={styles.compactVersion}>v{data.snapshot.version}</Text></View>
      {pointsMembership === null ? null : <ClientLoyaltyHero membership={pointsMembership} />}
      {sections.map((section) => <MansaPlusSectionRenderer key={section.sectionId} onNavigate={onNavigate} onOpenItem={setSelectedItem} section={section} />)}
      <Text style={styles.freshness}>Contenu publié · version {data.snapshot.version}</Text>
      {selectedItem === null ? null : <MansaPlusItemSheet item={selectedItem} onClose={() => { setSelectedItem(null); }} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  centered: { flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.lg },
  skeleton: { backgroundColor: plusTheme.glow, borderRadius: radius.lg, opacity: 0.72 },
  emptyHero: { alignItems: "flex-start", gap: spacing.md, padding: spacing.xl },
  hero: { gap: spacing.md, overflow: "hidden", padding: spacing.xl },
  heroTopLine: { alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" },
  heroEyebrow: { color: plusTheme.accent, fontSize: typography.caption, fontWeight: "800", letterSpacing: 1.1 },
  heroTitle: { color: colors.text, fontSize: typography.title, fontWeight: "900", letterSpacing: -0.7 },
  heroPoints: { color: colors.text, fontSize: 30, fontWeight: "900", letterSpacing: -1 },
  heroBody: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  heroIcon: { alignItems: "center", backgroundColor: plusTheme.glow, borderRadius: radius.pill, height: 48, justifyContent: "center", width: 48 },
  heroActions: { gap: spacing.sm, paddingTop: spacing.xs },
  heroAction: { alignItems: "center", backgroundColor: "rgba(250, 246, 244, 0.09)", borderRadius: radius.pill, flexDirection: "row", gap: spacing.xs, minHeight: 42, paddingHorizontal: spacing.md },
  heroActionText: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  section: { gap: spacing.sm },
  eyebrow: { color: plusTheme.accent, fontSize: typography.caption, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 21 },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.pill, borderWidth: 1, justifyContent: "center", minHeight: 38, paddingHorizontal: spacing.md },
  chipSelected: { backgroundColor: plusTheme.glow, borderColor: plusTheme.accent },
  chipText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  chipTextSelected: { color: colors.text },
  horizontalRail: { gap: spacing.md, paddingRight: spacing.lg }, grid: { gap: spacing.md }, miniGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  itemCard: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, gap: spacing.sm, minWidth: 196, padding: spacing.lg },
  bannerCard: { minHeight: 188, width: 286 }, miniCard: { flexGrow: 1, minHeight: 136, minWidth: "47%", padding: spacing.md },
  itemTopLine: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, itemIcon: { alignItems: "center", backgroundColor: plusTheme.glow, borderRadius: radius.pill, height: 40, justifyContent: "center", width: 40 },
  itemTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" }, badge: { backgroundColor: plusTheme.glow, borderRadius: radius.pill, color: plusTheme.accent, fontSize: typography.caption, fontWeight: "800", maxWidth: 150, overflow: "hidden", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  points: { color: plusTheme.accent, fontSize: typography.heading, fontWeight: "900" }, pagination: { alignItems: "center", flexDirection: "row", gap: 5, justifyContent: "center", minHeight: 12 }, pageDot: { backgroundColor: colors.border, borderRadius: radius.pill, height: 5, width: 5 }, pageDotActive: { backgroundColor: plusTheme.accent, width: 16 },
  compactHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", maxHeight: 0, opacity: 0, overflow: "hidden" }, compactHeaderVisible: { maxHeight: 32, opacity: 1 }, compactHeaderText: { color: colors.text, fontSize: typography.heading, fontWeight: "900" }, compactVersion: { color: colors.textMuted, fontSize: typography.caption }, freshness: { color: colors.textMuted, fontSize: typography.caption, textAlign: "center" }, safeActions: { gap: spacing.sm },
  sheetBackdrop: { backgroundColor: "rgba(2, 7, 16, 0.7)", flex: 1, justifyContent: "flex-end" }, sheetDismiss: { ...StyleSheet.absoluteFill }, itemSheet: { backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderWidth: 1, gap: spacing.md, maxHeight: "82%", padding: spacing.lg, paddingBottom: spacing.xxl }, sheetHandle: { alignSelf: "center", backgroundColor: colors.border, borderRadius: radius.pill, height: 4, width: 44 }, sheetHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, sheetClose: { alignItems: "center", backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.pill, borderWidth: 1, height: 42, justifyContent: "center", width: 42 }, sheetTitle: { color: colors.text, fontSize: typography.title, fontWeight: "900", letterSpacing: -0.7 }, sheetStatus: { alignSelf: "flex-start", backgroundColor: plusTheme.glow, borderRadius: radius.pill, color: plusTheme.accent, fontSize: typography.caption, fontWeight: "800", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }, sheetBody: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 }, sheetPoints: { color: plusTheme.accent, fontSize: typography.heading, fontWeight: "900" }, sheetCaption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  productShell: { gap: spacing.sm }, productShellTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" }, productPanel: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, gap: 3, padding: spacing.md }, productPanelLabel: { color: plusTheme.accent, fontSize: typography.caption, fontWeight: "800" }, productPanelValue: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
});
