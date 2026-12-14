import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { GlassPanel, MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { ClientModal as Modal } from "../components/ClientModal";
import { useClientSheetDrag } from "../components/useClientSheetDrag";
import { PlusEditorialImage } from "../components/PlusEditorialImage";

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
import {
  getClientLoyalty,
  type ClientLoyaltyMembership,
  type ClientLoyaltyRuntime,
} from "../api/loyalty";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { bannerPage, selectMansaPlusBanners } from "../utils/mansa-plus-banners";
import { mansaPlusLabels } from "../utils/mansa-plus-labels";
import {
  bannerPreferencesKey,
  loadBannerPreference,
  saveBannerPreference,
} from "../services/mansa-plus-banner-preferences";

const supportedTypes = new Set<string>(MANSA_PLUS_COMPONENT_TYPES);
const plusTheme = clientSpaceThemes.plus;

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

const products: readonly {
  title: string;
  icon: MansaIconName;
  destination: MansaPlusDestination;
}[] = [
  { title: mansaPlusLabels.FLIGHTS, icon: "send", destination: "FLIGHTS" },
  { title: mansaPlusLabels.TRAVEL, icon: "home", destination: "TRAVEL" },
  { title: "eSIM", icon: "cards", destination: "ESIM" },
  { title: mansaPlusLabels.PARTNERS, icon: "services", destination: "PARTNERS" },
  { title: "Cartes cadeaux", icon: "ticket", destination: "GIFT_CARDS" },
  { title: "Lounges", icon: "globe", destination: "LOUNGES" },
  { title: "Poche de points", icon: "sparkle", destination: "POINTS_POCKET" },
  { title: mansaPlusLabels.FAST_TRACK, icon: "chevronRight", destination: "FAST_TRACK" },
  { title: "Expériences", icon: "calendar", destination: "EXPERIENCES" },
  { title: "Dons", icon: "target", destination: "DONATIONS" },
  { title: "Événements", icon: "ticket", destination: "EVENTS" },
  { title: "Assurance voyage", icon: "shield", destination: "TRAVEL_INSURANCE" },
];

const spotlight = [
  {
    destination: "TRAVEL",
    kicker: "L’ESCAPADE",
    title: "Changer d’air",
    description: "Voyages et séjours",
  },
  {
    destination: "EXPERIENCES",
    kicker: "LES DÉCOUVERTES",
    title: "Sortir de l’ordinaire",
    description: "Expériences et événements",
  },
  {
    destination: "GIFT_CARDS",
    kicker: "LE PETIT GESTE",
    title: "Offrir autrement",
    description: "Cartes cadeaux",
  },
] as const;

const showcaseExamples = [
  {
    destination: "TRAVEL",
    title: "Maison Naya",
    description: "Exemple d’une offre de séjour proposée par un partenaire.",
  },
  {
    destination: "GIFT_CARDS",
    title: "Atelier Kora",
    description: "Exemple d’une carte cadeau proposée par une boutique partenaire.",
  },
] as const;

const showcaseTypes = new Set(["PARTNER_GRID", "PARTNER_HORIZONTAL_RAIL", "REWARD_OFFER_CARD"]);

function ShowcaseCard({
  title,
  description,
  label,
  destination,
  imageUrl,
  onPress,
}: {
  title: string;
  description?: string | undefined;
  label?: string | undefined;
  destination?: MansaPlusDestination | undefined;
  imageUrl?: string | undefined;
  onPress?: (() => void) | undefined;
}) {
  const content = (
    <>
      <PlusEditorialImage destination={destination ?? "PARTNERS"} imageUrl={imageUrl} />
      <View style={styles.showcaseCopy}>
        {label ? <Text style={styles.editorialKicker}>{label}</Text> : null}
        <View style={styles.showcaseTitleRow}>
          <Text style={styles.showcaseTitle}>{title}</Text>
          {onPress ? <MansaIcon name="chevronRight" size={18} color={colors.accent} /> : null}
        </View>
        {description ? <Text style={styles.body}>{description}</Text> : null}
      </View>
    </>
  );
  return onPress ? (
    <MotionPressable accessibilityRole="button" onPress={onPress} style={styles.showcaseCard}>
      {content}
    </MotionPressable>
  ) : (
    <View style={styles.showcaseCard}>{content}</View>
  );
}

const historyLabels = {
  EARN: "Points gagnés",
  REDEEM: "Points utilisés",
  EXPIRE: "Points expirés",
  REVERSE: "Annulation",
  ADJUST: "Ajustement",
  TRANSFER_IN: "Points reçus",
  TRANSFER_OUT: "Points transférés",
  LOCK: "Points bloqués",
  UNLOCK: "Points débloqués",
} as const;

const historyStatuses = {
  PENDING: "En attente",
  POSTED: "Confirmé",
  REVERSED: "Annulé",
  BLOCKED: "Bloqué",
} as const;

function PlusLanding({
  membership,
  publishedHero,
  onNavigate,
  banners,
  campaigns,
  afterProducts,
  productsSection,
  onOpenItem,
}: {
  membership: ClientLoyaltyMembership | null;
  publishedHero: MansaPlusItem | undefined;
  onNavigate: (destination: MansaPlusDestination) => void;
  banners: ReactNode;
  campaigns: ReactNode;
  afterProducts: ReactNode;
  productsSection: MansaPlusSection | undefined;
  onOpenItem: (item: MansaPlusItem) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [allHistory, setAllHistory] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const reducedMotion = useReducedMotion();
  const productOffset = useRef(0);
  const history = [...(membership?.history ?? [])].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const controls = productsSection?.items ?? [];
  const productEntries = productsSection
    ? controls.map((item) => ({
        key: item.id,
        title: item.title,
        icon: item.iconKey
          ? iconForKey[item.iconKey]
          : (products.find((product) => product.destination === item.destination)?.icon ??
            ("services" as const)),
        press: () =>
          item.destination && isActionable(item) ? onNavigate(item.destination) : onOpenItem(item),
      }))
    : products.map((product) => ({
        key: product.destination,
        title: product.title,
        icon: product.icon,
        press: () => onNavigate(product.destination),
      }));

  const jumpToProducts = (showAll: boolean) => {
    if (showAll) setExpanded(true);
    scroll.current?.scrollTo({ y: productOffset.current, animated: !reducedMotion });
  };

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.landingHero}>
        <View pointerEvents="none" style={styles.heroGlow} accessible={false}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="plusHeroGlow" x1="20%" y1="0%" x2="75%" y2="100%">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.17} />
                <Stop offset="0.62" stopColor={colors.surfaceRaised} />
                <Stop offset="1" stopColor={colors.surface} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#plusHeroGlow)" />
          </Svg>
        </View>
        <Text style={styles.landingLabel}>
          {membership?.program.name ?? publishedHero?.title ?? "Mansa Points"}
        </Text>
        <Text accessibilityRole="header" style={styles.landingBalance}>
          {membership?.points.balance ?? "—"}
        </Text>
        <Text style={styles.landingLead}>
          {membership ? "Mansa Points" : "Solde de points indisponible"}
        </Text>
        {publishedHero?.subtitle ? (
          <Text style={styles.landingLead}>{publishedHero.subtitle}</Text>
        ) : null}
        {membership && membership.points.pendingBalance !== "0" ? (
          <Text style={styles.landingLead}>{membership.points.pendingBalance} pts en attente</Text>
        ) : null}
        <MotionPressable
          accessibilityRole="button"
          onPress={() => onNavigate("POINTS")}
          style={styles.landingPill}
        >
          <Text style={styles.pointsLink}>Mes points ›</Text>
        </MotionPressable>
        <View style={styles.landingActions}>
          {(
            [
              ["Gagner", "plus", () => onNavigate("POINTS")],
              ["Utiliser", "transfer", () => onNavigate("PARTNERS")],
              ["Avantages", "sparkle", () => jumpToProducts(false)],
              ["Plus", "more", () => jumpToProducts(true)],
            ] as const
          ).map(([label, icon, press]) => (
            <MotionPressable
              key={label}
              accessibilityRole="button"
              onPress={press}
              style={styles.landingAction}
              containerStyle={styles.actionCell}
            >
              <View style={styles.roundAction}>
                <MansaIcon name={icon} color={colors.text} size={25} />
              </View>
              <Text style={styles.landingButtonText}>{label}</Text>
            </MotionPressable>
          ))}
        </View>
      </View>
      {banners}
      {productEntries.length ? (
        <View
          style={styles.landingPanel}
          onLayout={(event) => {
            productOffset.current = event.nativeEvent.layout.y;
          }}
        >
          <Text accessibilityRole="header" style={styles.landingSectionTitle}>
            Produits
          </Text>
          <View style={styles.productGrid}>
            {productEntries.slice(0, expanded ? undefined : 8).map((product) => (
              <MotionPressable
                key={product.key}
                accessibilityRole="button"
                onPress={product.press}
                style={styles.productCell}
                containerStyle={styles.productColumn}
              >
                <View style={styles.productIcon}>
                  <MansaIcon name={product.icon} color={colors.text} size={27} />
                </View>
                <Text style={styles.productLabel}>{product.title}</Text>
              </MotionPressable>
            ))}
          </View>
          {productEntries.length > 8 ? (
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setExpanded((value) => !value)}
              style={styles.showMore}
            >
              <Text style={styles.landingButtonText}>
                {expanded ? "Afficher moins" : "Afficher plus"}
              </Text>
            </MotionPressable>
          ) : null}
        </View>
      ) : null}
      {campaigns}
      {membership ? (
        <View style={styles.landingPanel}>
          <Text accessibilityRole="header" style={styles.landingSectionTitle}>
            Transactions
          </Text>
          {history.length === 0 ? (
            <Text style={styles.landingLead}>Aucune transaction de points pour le moment.</Text>
          ) : (
            history.slice(0, allHistory ? undefined : 1).map((entry) => (
              <View key={entry.id} style={styles.historyRow}>
                <View style={styles.historyIcon}>
                  <MansaIcon name="sparkle" color={colors.text} size={20} />
                </View>
                <View style={styles.historyCopy}>
                  <Text style={styles.landingButtonText}>{historyLabels[entry.type]}</Text>
                  <Text style={styles.historyDetail}>
                    {new Date(entry.createdAt).toLocaleDateString("fr-FR")} ·{" "}
                    {historyStatuses[entry.status]}
                  </Text>
                </View>
                <Text style={styles.landingButtonText}>{entry.amount} pts</Text>
              </View>
            ))
          )}
          {history.length > 1 ? (
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ expanded: allHistory }}
              style={styles.showMore}
              onPress={() => setAllHistory((value) => !value)}
            >
              <Text style={styles.landingButtonText}>
                {allHistory ? "Afficher moins" : "Tout afficher"}
              </Text>
            </MotionPressable>
          ) : null}
        </View>
      ) : null}
      {afterProducts}
    </ScrollView>
  );
}

function SkeletonBlock({ height = 104 }: { height?: number }) {
  return <View accessibilityLabel="Chargement de Mansa+" style={[styles.skeleton, { height }]} />;
}

function ItemIcon({ item, size = 21 }: { item: MansaPlusItem; size?: number }) {
  return (
    <MansaIcon color={plusTheme.accent} name={iconForKey[item.iconKey ?? "OTHER"]} size={size} />
  );
}

function isActionable(item: MansaPlusItem) {
  return (
    item.destination !== undefined &&
    (item.availability === undefined ||
      item.availability === "AVAILABLE" ||
      item.availability === "AVAILABLE_WITH_PROVIDER")
  );
}

function availabilityDescription(availability: MansaPlusAvailability | undefined) {
  switch (availability) {
    case "AVAILABLE_WITH_PROVIDER":
      return "Ce parcours sera ouvert lorsque son fournisseur vérifié sera disponible.";
    case "COMING_SOON":
      return "Ce parcours est prévu, mais aucune disponibilité ni offre n’est encore annoncée.";
    case "WAITLIST":
      return "Une liste d’attente sera proposée uniquement lorsqu’elle aura été publiée et autorisée.";
    case "TEMPORARILY_UNAVAILABLE":
      return "Ce parcours est temporairement indisponible. Aucun contournement n’est proposé.";
    case "UNAVAILABLE_COUNTRY":
      return "Ce parcours n’est pas disponible pour le pays de votre compte.";
    case "UNAVAILABLE_PLAN":
      return "Votre plan actuel ne donne pas accès à ce parcours.";
    case "UNSUPPORTED_CLIENT":
      return "Une mise à jour de l’application sera nécessaire avant de continuer.";
    default:
      return "Les détails et actions s’afficheront uniquement lorsqu’un parcours vérifié sera publié.";
  }
}

function MansaPlusItemSheet({ item, onClose }: { item: MansaPlusItem; onClose: () => void }) {
  const { dragY, panHandlers } = useClientSheetDrag(onClose);
  const availability =
    item.availability === undefined
      ? "À vérifier"
      : (availabilityLabel[item.availability] ?? "À vérifier");
  return (
    <Modal onRequestClose={onClose} transparent visible>
      <View style={styles.sheetBackdrop}>
        <Pressable
          accessibilityLabel={`Fermer ${item.title}`}
          onPress={onClose}
          style={styles.sheetDismiss}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[styles.itemSheet, { transform: [{ translateY: dragY }] }]}
        >
          <View
            accessibilityHint="Glissez vers le bas ou utilisez Fermer"
            accessibilityLabel="Poignée de fermeture"
            accessible
            {...panHandlers}
            style={styles.sheetHandle}
          />
          <View style={styles.sheetHeader}>
            <View style={styles.itemIcon}>
              <ItemIcon item={item} size={22} />
            </View>
            <MotionPressable
              accessibilityLabel="Fermer"
              onPress={onClose}
              style={styles.sheetClose}
            >
              <MansaIcon color={colors.text} name="close" size={19} />
            </MotionPressable>
          </View>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            {item.title}
          </Text>
          <Text style={styles.sheetStatus}>{availability}</Text>
          {item.subtitle === undefined ? null : (
            <Text style={styles.sheetBody}>{item.subtitle}</Text>
          )}
          <Text style={styles.sheetBody}>{availabilityDescription(item.availability)}</Text>
          {item.pointsLabel === undefined ? null : (
            <Text style={styles.sheetPoints}>{item.pointsLabel}</Text>
          )}
          {item.priceLabel ? <Text style={styles.sheetPoints}>{item.priceLabel}</Text> : null}
          <Text style={styles.sheetCaption}>
            Les conditions et l’éligibilité sont vérifiées côté serveur avant toute action.
          </Text>
          <ActionButton accessibilityHint="Ferme cette fiche" onPress={onClose} variant="secondary">
            Retour à Mansa+
          </ActionButton>
        </Animated.View>
      </View>
    </Modal>
  );
}

function SectionItem({
  item,
  onNavigate,
  onOpenItem,
  variant = "card",
}: {
  item: MansaPlusItem;
  onNavigate: (destination: MansaPlusDestination) => void;
  onOpenItem: (item: MansaPlusItem) => void;
  variant?: "card" | "banner" | "mini";
}) {
  const actionable = isActionable(item);
  const availability =
    item.availability === undefined ? undefined : availabilityLabel[item.availability];
  if (variant === "banner") {
    return (
      <MotionPressable
        accessibilityRole="button"
        onPress={() => {
          if (item.destination !== undefined && actionable) onNavigate(item.destination);
          else onOpenItem(item);
        }}
        style={styles.editorialBanner}
      >
        <View style={styles.editorialCopy}>
          <Text style={styles.editorialKicker}>{item.badge ?? availability ?? "À LA UNE"}</Text>
          <Text style={styles.editorialTitle}>{item.title}</Text>
          {item.subtitle ? <Text style={styles.historyDetail}>{item.subtitle}</Text> : null}
        </View>
        <View style={styles.editorialArt}>
          <PlusEditorialImage
            destination={item.destination ?? "PARTNERS"}
            imageUrl={item.imageUrl}
            compact
          />
        </View>
      </MotionPressable>
    );
  }
  return (
    <MotionPressable
      accessibilityHint={
        actionable
          ? (item.subtitle ?? "Ouvre ce contenu Mansa+")
          : (availability ?? "Ouvre les informations de disponibilité")
      }
      accessibilityLabel={item.title}
      accessibilityRole="button"
      onPress={() => {
        if (item.destination !== undefined && actionable) onNavigate(item.destination);
        else onOpenItem(item);
      }}
      style={[styles.itemCard, variant === "mini" && styles.miniCard]}
    >
      {variant === "mini" ? null : (
        <PlusEditorialImage destination={item.destination} imageUrl={item.imageUrl} />
      )}
      <View style={styles.itemTopLine}>
        <View style={styles.itemIcon}>
          <ItemIcon item={item} />
        </View>
        {item.badge === undefined && availability === undefined ? null : (
          <Text style={styles.badge}>{item.badge ?? availability}</Text>
        )}
      </View>
      <Text numberOfLines={variant === "mini" ? 2 : undefined} style={styles.itemTitle}>
        {item.title}
      </Text>
      {item.subtitle === undefined ? null : (
        <Text numberOfLines={variant === "mini" ? 2 : undefined} style={styles.body}>
          {item.subtitle}
        </Text>
      )}
      {item.pointsLabel === undefined ? null : (
        <Text style={styles.points}>{item.pointsLabel}</Text>
      )}
    </MotionPressable>
  );
}

function LoyaltyHero({
  items,
  onNavigate,
}: {
  items: MansaPlusItem[];
  onNavigate: (destination: MansaPlusDestination) => void;
}) {
  const hero = items[0];
  if (hero === undefined) return null;
  return (
    <GlassPanel accentColor={plusTheme.accent} style={styles.hero}>
      <View style={styles.heroTopLine}>
        <View>
          <Text style={styles.heroEyebrow}>MANSA+</Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>
            {hero.title}
          </Text>
        </View>
        <View style={styles.heroIcon}>
          <ItemIcon item={hero} size={24} />
        </View>
      </View>
      {hero.pointsLabel === undefined ? null : (
        <Text style={styles.heroPoints}>{hero.pointsLabel}</Text>
      )}
      {hero.subtitle === undefined ? null : <Text style={styles.heroBody}>{hero.subtitle}</Text>}
      {items.length < 2 ? null : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.heroActions}
        >
          {items.slice(1).map((item) => (
            <MotionPressable
              accessibilityLabel={item.title}
              accessibilityState={{ disabled: !isActionable(item) }}
              disabled={!isActionable(item)}
              key={item.id}
              onPress={() => {
                if (item.destination !== undefined && isActionable(item))
                  onNavigate(item.destination);
              }}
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

function DiscoveryChips({
  section,
  onNavigate,
}: {
  section: MansaPlusSection;
  onNavigate: (destination: MansaPlusDestination) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return (
    <View style={styles.section}>
      <Text style={styles.eyebrow}>{section.placementKey.replaceAll("_", " ")}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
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
              onPress={() => {
                setSelectedId(item.id);
                if (item.destination !== undefined) onNavigate(item.destination);
              }}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {item.title}
              </Text>
            </MotionPressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function MansaPlusBannerRail({ items }: { items: readonly { id: string; element: ReactNode }[] }) {
  const { width } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const viewport = measured || width - spacing.lg * 2;
  const cardWidth = Math.max(1, viewport - (items.length > 1 ? 28 : 0));
  const stride = cardWidth + spacing.md;
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    setPage(0);
    scroll.current?.scrollTo({ x: 0, animated: false });
  }, [stride]);

  return (
    <View
      onLayout={(event) => {
        setMeasured(event.nativeEvent.layout.width);
      }}
    >
      <ScrollView
        ref={scroll}
        horizontal
        snapToInterval={stride}
        decelerationRate="fast"
        contentContainerStyle={[styles.bannerRail, { paddingRight: viewport - cardWidth }]}
        onScroll={(event) => {
          setPage(bannerPage(event.nativeEvent.contentOffset.x, stride, items.length));
        }}
        scrollEventThrottle={48}
        showsHorizontalScrollIndicator={false}
      >
        {items.map(({ id, element }) => (
          <View key={id} style={{ width: cardWidth }}>
            {element}
          </View>
        ))}
      </ScrollView>
      {items.length < 2 ? null : (
        <View accessibilityRole="tablist" style={styles.pagination}>
          {items.map(({ id }, index) => (
            <MotionPressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={`Bannière ${String(index + 1)} sur ${String(items.length)}`}
              accessibilityState={{ selected: index === page }}
              style={styles.pageTarget}
              onPress={() => {
                scroll.current?.scrollTo({ x: index * stride, animated: !reduced });
                setPage(index);
              }}
            >
              <View style={[styles.pageDot, index === page ? styles.pageDotActive : null]} />
            </MotionPressable>
          ))}
        </View>
      )}
    </View>
  );
}

function MansaPlusSectionRenderer({
  section,
  onNavigate,
  onOpenItem,
}: {
  section: MansaPlusSection;
  onNavigate: (destination: MansaPlusDestination) => void;
  onOpenItem: (item: MansaPlusItem) => void;
}) {
  if (!supportedTypes.has(section.componentType)) return null;
  if (section.items.length === 0) {
    return section.emptyBehavior === "COLLAPSE" ? null : (
      <GlassPanel accentColor={plusTheme.accent}>
        <Text style={styles.sectionTitle}>{section.placementKey.replaceAll("_", " ")}</Text>
        <Text style={styles.body}>Aucun contenu n’est disponible dans cette section.</Text>
      </GlassPanel>
    );
  }
  if (section.componentType === "LOYALTY_HERO")
    return <LoyaltyHero items={section.items} onNavigate={onNavigate} />;
  if (section.componentType === "DISCOVERY_CHIP_ROW" || section.componentType === "FILTER_CHIP_ROW")
    return <DiscoveryChips onNavigate={onNavigate} section={section} />;

  if (section.componentType === "SMART_BANNER_CAROUSEL") {
    const notices = section.items.filter(({ bannerKind }) => bannerKind === "NOTICE");
    const banners = section.items.filter(({ bannerKind }) => bannerKind !== "NOTICE");
    return (
      <View style={styles.section}>
        <Text style={styles.eyebrow}>{section.placementKey.replaceAll("_", " ")}</Text>
        {notices.map((item) => (
          <SectionItem key={item.id} item={item} onNavigate={onNavigate} onOpenItem={onOpenItem} />
        ))}
        {banners.length === 0 ? null : (
          <MansaPlusBannerRail
            key={JSON.stringify(banners.map(({ id }) => id))}
            items={banners.map((item) => ({
              id: item.id,
              element: (
                <SectionItem
                  item={item}
                  onNavigate={onNavigate}
                  onOpenItem={onOpenItem}
                  variant="banner"
                />
              ),
            }))}
          />
        )}
      </View>
    );
  }
  const isMiniGrid =
    section.componentType === "MINI_PRODUCT_GRID" || section.componentType === "PRIMARY_ACTION_ROW";
  const items = section.items.map((item) => (
    <SectionItem
      item={item}
      key={item.id}
      onNavigate={onNavigate}
      onOpenItem={onOpenItem}
      variant={isMiniGrid ? "mini" : "card"}
    />
  ));

  return (
    <View style={styles.section}>
      <Text style={styles.eyebrow}>{section.placementKey.replaceAll("_", " ")}</Text>
      <View style={isMiniGrid ? styles.miniGrid : styles.grid}>{items}</View>
    </View>
  );
}

type MansaPlusProps = ClientRuntime & { onNavigate: (destination: MansaPlusDestination) => void };

export function MansaPlusScreen(props: MansaPlusProps) {
  return (
    <MansaPlusJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function MansaPlusJourney({ onNavigate, ...runtime }: MansaPlusProps) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<MansaPlusRuntime | null>(null);
  const [loyalty, setLoyalty] = useState<ClientLoyaltyRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedItem, setSelectedItem] = useState<MansaPlusItem | null>(null);
  const [hidePromotions, setHidePromotions] = useState(true);
  const [preferencesKey, setPreferencesKey] = useState<string | null>(null);
  const [preferenceSaving, setPreferenceSaving] = useState(false);
  const [preferenceError, setPreferenceError] = useState(false);
  const saving = useRef(false);
  const apiBaseUrl = runtime.session?.apiBaseUrl;
  const payerWalletId = runtime.session?.payerWalletId;
  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void bannerPreferencesKey({ apiBaseUrl, payerWalletId })
      .then(async (key) => {
        const hidden = await loadBannerPreference(key);
        if (active) {
          setPreferencesKey(key);
          setHidePromotions(hidden);
        }
      })
      .catch(() => {
        if (active) setPreferenceError(true);
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId]);

  const updatePromotions = async (hidden: boolean) => {
    if (preferencesKey === null || saving.current) return;
    saving.current = true;
    setPreferenceSaving(true);
    setPreferenceError(false);
    try {
      await saveBannerPreference(preferencesKey, hidden);
      setHidePromotions(hidden);
    } catch {
      setPreferenceError(true);
    } finally {
      saving.current = false;
      setPreferenceSaving(false);
    }
  };

  useEffect(() => {
    if (runtime.session === null) {
      setState("ready");
      setData(null);
      setLoyalty(null);
      return;
    }
    if (runtime.connectionState !== "online") {
      setState("ready");
      return;
    }
    let active = true;
    setState("loading");
    setError(null);
    void Promise.all([
      getMansaPlusRuntime(runtime.session),
      getClientLoyalty(runtime.session).catch(() => null),
    ])
      .then(([value, loyaltyValue]) => {
        if (active) {
          setData(value);
          setLoyalty(loyaltyValue);
          setState("ready");
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Mansa+ est indisponible.");
          setState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshKey, runtime.connectionState, runtime.session]);

  const sections = useMemo(
    () =>
      [...(data?.snapshot?.sections ?? [])].sort((left, right) => left.position - right.position),
    [data?.snapshot?.sections],
  );
  const hasPromotions = sections.some(
    (section) =>
      section.componentType === "SMART_BANNER_CAROUSEL" &&
      section.items.some((item) => item.bannerKind === "PROMOTION"),
  );
  const pointsMembership = useMemo(
    () => loyalty?.memberships.find((membership) => membership.program.type === "POINTS") ?? null,
    [loyalty],
  );

  if (runtime.session === null)
    return <ContentState message="Connectez-vous pour accéder à Mansa+." state="empty" />;
  if (runtime.connectionState !== "online" && data === null)
    return (
      <ContentState
        message="Mansa+ nécessite une première connexion pour charger un contenu publié."
        state="empty"
      />
    );
  if (state === "loading")
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <SkeletonBlock height={188} />
        <SkeletonBlock height={74} />
        <SkeletonBlock height={142} />
        <SkeletonBlock height={192} />
      </ScrollView>
    );
  if (state === "error")
    return (
      <View style={styles.centered}>
        <ContentState message={error ?? "Mansa+ est indisponible."} state="empty" />
        <ActionButton
          accessibilityHint="Recharge Mansa+"
          onPress={() => {
            setRefreshKey((value) => value + 1);
          }}
        >
          Réessayer
        </ActionButton>
      </View>
    );
  const visibleSections = sections.flatMap((section) => {
    const visible = selectMansaPlusBanners(section, hidePromotions);
    return visible ? [visible] : [];
  });
  const renderSection = (section: MansaPlusSection) => (
    <MansaPlusSectionRenderer
      key={section.sectionId}
      onNavigate={onNavigate}
      onOpenItem={setSelectedItem}
      section={section}
    />
  );
  const productSection = visibleSections.find(
    (section) => section.componentType === "MINI_PRODUCT_GRID",
  );
  const heroSection = visibleSections.find((section) => section.componentType === "LOYALTY_HERO");
  const publishedBanners = visibleSections.filter(
    (section) => section.componentType === "SMART_BANNER_CAROUSEL" && section.items.length > 0,
  );
  const campaigns = visibleSections.filter(
    (section) => section.componentType === "CAMPAIGN_PROGRESS_CARD",
  );
  const rest = visibleSections.filter(
    (section) =>
      section !== productSection &&
      section !== heroSection &&
      !publishedBanners.includes(section) &&
      !campaigns.includes(section),
  );
  const showcaseItems = [
    ...new Map(
      rest
        .filter((section) => showcaseTypes.has(section.componentType))
        .flatMap((section) => section.items.map((item) => [item.id, item] as const)),
    ).values(),
  ];
  return (
    <>
      <PlusLanding
        membership={pointsMembership}
        publishedHero={heroSection?.items[0]}
        productsSection={productSection}
        onOpenItem={setSelectedItem}
        onNavigate={onNavigate}
        banners={
          publishedBanners.length > 0 ? (
            publishedBanners.map(renderSection)
          ) : (
            <MansaPlusBannerRail
              items={spotlight.map((product) => ({
                id: product.destination,
                element: (
                  <MotionPressable
                    accessibilityRole="button"
                    onPress={() => onNavigate(product.destination)}
                    style={styles.editorialBanner}
                  >
                    <View style={styles.editorialCopy}>
                      <Text style={styles.editorialKicker}>{product.kicker}</Text>
                      <Text style={styles.editorialTitle}>{product.title}</Text>
                      <Text style={styles.historyDetail}>{product.description}</Text>
                    </View>
                    <View style={styles.editorialArt}>
                      <PlusEditorialImage destination={product.destination} compact />
                    </View>
                  </MotionPressable>
                ),
              }))}
            />
          )
        }
        campaigns={campaigns.map(renderSection)}
        afterProducts={
          <>
            <View style={styles.section}>
              <Text style={styles.editorialKicker}>LA VITRINE MANSA+</Text>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Offres et marques
              </Text>
              {showcaseItems.length ? (
                showcaseItems.map((item) => (
                  <ShowcaseCard
                    key={item.id}
                    title={item.title}
                    description={item.subtitle}
                    label={
                      item.priceLabel ??
                      item.pointsLabel ??
                      item.badge ??
                      availabilityLabel[item.availability ?? "AVAILABLE"]
                    }
                    destination={item.destination}
                    imageUrl={item.imageUrl}
                    onPress={() => {
                      if (item.destination && isActionable(item)) onNavigate(item.destination);
                      else setSelectedItem(item);
                    }}
                  />
                ))
              ) : (
                <>
                  <Text style={styles.body}>
                    Aperçu de la vitrine. Ces exemples ne sont pas disponibles à l’achat.
                  </Text>
                  {showcaseExamples.map((example) => (
                    <ShowcaseCard key={example.title} {...example} label="EXEMPLE FICTIF" />
                  ))}
                </>
              )}
            </View>
            {rest.filter((section) => !showcaseTypes.has(section.componentType)).map(renderSection)}
            {data?.state !== "READY" ? (
              <Text style={styles.freshness}>
                {data?.message ??
                  "Les offres s’affichent à partir d’un snapshot publié et éligible."}{" "}
                Aucun point, avantage, partenaire ou offre n’est simulé comme contenu actif.
              </Text>
            ) : null}
            {hasPromotions ? (
              <View style={styles.promotionSetting}>
                <View style={styles.promotionCopy}>
                  <Text style={styles.itemTitle}>Bannières promotionnelles</Text>
                  <Text style={styles.body}>Les informations importantes restent visibles.</Text>
                </View>
                <Switch
                  accessibilityLabel="Afficher les bannières promotionnelles"
                  disabled={preferencesKey === null || preferenceSaving}
                  value={!hidePromotions}
                  onValueChange={(visible) => {
                    void updatePromotions(!visible);
                  }}
                />
              </View>
            ) : null}
            {hasPromotions && preferenceError ? (
              <ContentState
                message="Le réglage des promotions est indisponible sur cet appareil."
                state="error"
              />
            ) : null}
          </>
        }
      />
      {selectedItem === null ? null : (
        <MansaPlusItemSheet item={selectedItem} onClose={() => setSelectedItem(null)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  heroGlow: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
  landingHero: {
    alignItems: "center",
    paddingTop: 16,
    gap: 3,
    paddingBottom: 9,
    overflow: "hidden",
    borderRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: colors.surface,
  },
  landingLabel: { color: colors.text, fontSize: 14, fontWeight: "600", textAlign: "center" },
  landingBalance: {
    color: colors.text,
    fontSize: 42,
    fontWeight: "800",
    letterSpacing: -2,
    textAlign: "center",
  },
  landingLead: { color: colors.textMuted, fontSize: 12, textAlign: "center" },
  landingPill: {
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  pointsLink: { color: colors.accent, fontSize: 13, fontWeight: "700" },
  landingActions: { flexDirection: "row", alignSelf: "stretch", paddingHorizontal: 5 },
  actionCell: { flex: 1 },
  landingAction: { alignItems: "center", gap: 4, minHeight: 55 },
  roundAction: {
    backgroundColor: "rgba(255,255,255,0.08)",
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  landingButtonText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  landingPanel: {
    gap: 9,
    borderRadius: radius.lg,
    padding: 12,
    backgroundColor: colors.surface,
  },
  landingSectionTitle: { color: colors.textMuted, fontSize: 16, fontWeight: "600" },
  productGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 7 },
  productColumn: { width: "25%" },
  productCell: { alignItems: "center", gap: 5, paddingHorizontal: 2, minHeight: 76 },
  productIcon: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.surfaceRaised,
  },
  productLabel: {
    color: colors.text,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
    textAlign: "center",
  },
  showMore: { alignItems: "center", padding: 12, minHeight: 44 },
  historyRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceRaised,
  },
  historyCopy: { flex: 1 },
  historyDetail: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  editorialBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 9,
    paddingLeft: 13,
    gap: 9,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  editorialArt: { width: "41%" },
  editorialCopy: { flex: 1, gap: 4 },
  editorialKicker: { color: colors.accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.15 },
  editorialTitle: { color: colors.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.5 },
  showcaseCard: {
    overflow: "hidden",
    padding: 7,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  showcaseCopy: { padding: 9, gap: 5 },
  showcaseTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  showcaseTitle: {
    color: colors.text,
    flex: 1,
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  container: { gap: spacing.sm, padding: spacing.md, paddingBottom: spacing.xl },
  centered: { flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.lg },
  skeleton: { backgroundColor: plusTheme.glow, borderRadius: radius.lg, opacity: 0.72 },
  hero: { gap: spacing.xs, overflow: "hidden", padding: spacing.md },
  heroTopLine: { alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" },
  heroEyebrow: {
    color: plusTheme.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  heroTitle: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: "900",
    letterSpacing: -0.7,
  },
  heroPoints: { color: colors.text, fontSize: 30, fontWeight: "900", letterSpacing: -1 },
  heroBody: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  heroIcon: {
    alignItems: "center",
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  heroActions: { gap: spacing.sm, paddingTop: spacing.xs },
  heroAction: {
    alignItems: "center",
    backgroundColor: "rgba(250, 246, 244, 0.09)",
    borderRadius: radius.pill,
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: 42,
    paddingHorizontal: spacing.md,
  },
  heroActionText: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  section: { gap: spacing.sm },
  eyebrow: {
    color: plusTheme.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 21 },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 38,
    paddingHorizontal: spacing.md,
  },
  chipSelected: { backgroundColor: plusTheme.glow, borderColor: plusTheme.accent },
  chipText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  chipTextSelected: { color: colors.text },
  bannerRail: { gap: spacing.md },
  promotionSetting: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  promotionCopy: { flex: 1 },
  grid: { gap: spacing.md },
  miniGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  itemCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    minWidth: 196,
    padding: spacing.sm,
  },
  miniCard: { flexGrow: 1, minHeight: 136, minWidth: "47%", padding: spacing.md },
  itemTopLine: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  itemIcon: {
    alignItems: "center",
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  itemTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  badge: {
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    color: plusTheme.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    maxWidth: 150,
    overflow: "hidden",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  points: { color: plusTheme.accent, fontSize: typography.heading, fontWeight: "900" },
  pagination: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    justifyContent: "center",
    minHeight: 12,
  },
  pageDot: { backgroundColor: colors.border, borderRadius: radius.pill, height: 5, width: 5 },
  pageDotActive: { backgroundColor: plusTheme.accent, width: 16 },
  pageTarget: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  freshness: { color: colors.textMuted, fontSize: typography.caption, textAlign: "center" },
  sheetBackdrop: { backgroundColor: colors.scrim, flex: 1, justifyContent: "flex-end" },
  sheetDismiss: { ...StyleSheet.absoluteFill },
  itemSheet: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    maxHeight: "82%",
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  sheetHandle: {
    alignSelf: "center",
    backgroundColor: colors.grip,
    borderRadius: radius.pill,
    height: 4,
    width: 44,
  },
  sheetHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  sheetClose: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: "900",
    letterSpacing: -0.7,
  },
  sheetStatus: {
    alignSelf: "flex-start",
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    color: plusTheme.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  sheetBody: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  sheetPoints: { color: plusTheme.accent, fontSize: typography.heading, fontWeight: "900" },
  sheetCaption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
});
