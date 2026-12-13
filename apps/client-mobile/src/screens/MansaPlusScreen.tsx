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

const catalogueJourneys: readonly {
  destination: MansaPlusDestination;
  icon: MansaIconName;
  title: string;
}[] = [
  { destination: "POINTS", icon: "sparkle", title: "Points" },
  { destination: "TRAVEL", icon: "globe", title: "Voyages" },
  { destination: "FLIGHTS", icon: "globe", title: "Vols" },
  { destination: "ESIM", icon: "cards", title: "eSIM" },
  { destination: "GIFT_CARDS", icon: "cards", title: "Cartes cadeaux" },
  { destination: "LOUNGES", icon: "services", title: "Lounges" },
  { destination: "FAST_TRACK", icon: "ticket", title: "Fast Track" },
  { destination: "EVENTS", icon: "ticket", title: "Événements" },
  { destination: "TRAVEL_INSURANCE", icon: "shield", title: "Assurance voyage" },
  { destination: "EXPERIENCES", icon: "sparkle", title: "Expériences" },
  { destination: "PARTNERS", icon: "profile", title: "Marché des partenaires" },
];
const catalogueGroups = [
  { title: "Fidélité et avantages", destinations: ["POINTS", "GIFT_CARDS", "PARTNERS"] },
  { title: "Préparer un voyage", destinations: ["TRAVEL", "FLIGHTS", "ESIM", "TRAVEL_INSURANCE"] },
  { title: "À l’aéroport", destinations: ["LOUNGES", "FAST_TRACK"] },
  { title: "Sorties et expériences", destinations: ["EVENTS", "EXPERIENCES"] },
] as const satisfies readonly { title: string; destinations: readonly MansaPlusDestination[] }[];

function MansaPlusCatalogue({
  message,
  onNavigate,
  membership,
}: {
  message: string;
  onNavigate: (destination: MansaPlusDestination) => void;
  membership?: ClientLoyaltyMembership | null;
}) {
  const reducedMotion = useReducedMotion();
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<Record<string, number>>({});
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <ScrollView ref={scroll} contentContainerStyle={styles.container} stickyHeaderIndices={[1]} showsVerticalScrollIndicator={false}>
      <View>
      {membership ? <ClientLoyaltyHero membership={membership} /> :
      <GlassPanel accentColor={plusTheme.accent} style={styles.catalogueHero}>
        <Text style={styles.heroEyebrow}>MANSA+</Text>
        <Text accessibilityRole="header" style={styles.heroTitle}>
          Mansa Points
        </Text>
        <Text style={styles.heroBody}>
          Voyages, marques et expériences, au même endroit.
        </Text>
      </GlassPanel>}
      </View>
      <View style={styles.stickyDirectory}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.directoryRail}>
          {(["Points", "Marques", "Voyages", "Aéroport", "Expériences"] as const).map((label, index) =>
            <MotionPressable key={label} accessibilityRole="button" accessibilityState={{ selected: picked === label }} onPress={() => {
              if (index === 0) { onNavigate("POINTS"); return; }
              setPicked(label);
              const target = catalogueGroups[index - 1];
              if (target) scroll.current?.scrollTo({ y: Math.max(0, (offsets.current[target.title] ?? 0) - 48), animated: !reducedMotion });
            }} style={[styles.chip, picked === label && styles.chipSelected]}><Text style={styles.chipText}>{label}</Text></MotionPressable>)}
        </ScrollView>
      </View>
      <View style={styles.catalogueNotice}>
        <Text style={styles.catalogueNoticeText}>{message}</Text>
      </View>
      {catalogueGroups.map(group => <View key={group.title} style={styles.section} onLayout={event => { offsets.current[group.title] = event.nativeEvent.layout.y; }}>
        <Text accessibilityRole="header" style={styles.catalogueHeading}>{group.title}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.directoryRail}>
          {catalogueJourneys.filter(journey => (group.destinations as readonly MansaPlusDestination[]).includes(journey.destination)).map((journey) => (
            <MotionPressable
              accessibilityHint={`Ouvre le parcours ${journey.title}`}
              accessibilityLabel={journey.title}
              key={journey.destination}
              onPress={() => {
                onNavigate(journey.destination);
              }}
              style={styles.catalogueTile}
            >
              <PlusEditorialImage destination={journey.destination} compact />
              <Text style={styles.catalogueTitle}>{journey.title}</Text>
            </MotionPressable>
          ))}
        </ScrollView>
      </View>)}
      <Text style={styles.catalogueFooter}>
        Aucun point, avantage, partenaire ou offre n’est simulé. Les éléments concrets viennent
        uniquement d’un snapshot publié et éligible pour votre pays.
      </Text>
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
      style={[
        styles.itemCard,
        variant === "banner" && styles.bannerCard,
        variant === "mini" && styles.miniCard,
      ]}
    >
      {variant === "mini" ? null : <PlusEditorialImage destination={item.destination} imageUrl={item.imageUrl} />}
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

function ClientLoyaltyHero({ membership }: { membership: ClientLoyaltyMembership }) {
  const { points, program } = membership;
  return (
    <GlassPanel accentColor={plusTheme.accent} style={styles.hero}>
      <View style={styles.heroTopLine}>
        <View>
          <Text style={styles.heroEyebrow}>FIDÉLITÉ</Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>
            {program.name}
          </Text>
        </View>
        <View style={styles.heroIcon}>
          <MansaIcon color={plusTheme.accent} name="sparkle" size={24} />
        </View>
      </View>
      <Text style={styles.heroPoints}>{points.balance} points</Text>
      {points.pendingBalance === "0" ? null : (
        <Text style={styles.heroBody}>
          {points.pendingBalance} point{points.pendingBalance === "1" ? "" : "s"} en attente
        </Text>
      )}
      {points.nextExpiration === null ? null : (
        <Text style={styles.caption}>
          Expiration la plus proche : {new Date(points.nextExpiration).toLocaleDateString("fr-FR")}
        </Text>
      )}
      <Text style={styles.caption}>
        Solde issu du journal de fidélité · ce n’est pas un solde wallet.
      </Text>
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
  const horizontal = section.componentType === "PARTNER_HORIZONTAL_RAIL";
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
      {horizontal ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRail}
        >
          {items}
        </ScrollView>
      ) : (
        <View style={isMiniGrid ? styles.miniGrid : styles.grid}>{items}</View>
      )}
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
  const [compactHeader, setCompactHeader] = useState(false);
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
  if (data === null || data.state === "UNAVAILABLE") {
    return (
      <MansaPlusCatalogue
        message={data?.message ?? "Mansa+ est en cours de préparation."}
        onNavigate={onNavigate}
        membership={pointsMembership}
      />
    );
  }
  if (data.state === "EMPTY" || data.snapshot === null) {
    return <MansaPlusCatalogue message={data.message} onNavigate={onNavigate} membership={pointsMembership} />;
  }
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      stickyHeaderIndices={[1]}
      onScroll={(event) => {
        setCompactHeader(event.nativeEvent.contentOffset.y > 86);
      }}
      scrollEventThrottle={32}
    >
      <View>{pointsMembership === null ? <Text style={styles.heroTitle}>Mansa+</Text> : <ClientLoyaltyHero membership={pointsMembership} />}</View>
      <View style={styles.stickyDirectory}>
        <View style={styles.compactHeader}>
          <Text style={styles.compactHeaderText}>{compactHeader ? "Mansa+" : "Découvrir"}</Text>
          <MotionPressable accessibilityRole="button" onPress={() => onNavigate("POINTS")} style={styles.chip}><Text style={styles.chipText}>Mansa Points</Text></MotionPressable>
        </View>
      </View>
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
      {sections
        .map((section) => selectMansaPlusBanners(section, hidePromotions))
        .map((section) =>
          section === null ? null : (
            <MansaPlusSectionRenderer
              key={section.sectionId}
              onNavigate={onNavigate}
              onOpenItem={setSelectedItem}
              section={section}
            />
          ),
        )}
      <Text style={styles.freshness}>Contenu publié · version {data.snapshot.version}</Text>
      {selectedItem === null ? null : (
        <MansaPlusItemSheet
          item={selectedItem}
          onClose={() => {
            setSelectedItem(null);
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm, padding: spacing.md, paddingBottom: spacing.xl },
  stickyDirectory: { backgroundColor: colors.background, paddingVertical: spacing.xs, zIndex: 2 },
  directoryRail: { gap: spacing.sm },
  centered: { flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.lg },
  skeleton: { backgroundColor: plusTheme.glow, borderRadius: radius.lg, opacity: 0.72 },
  emptyHero: { alignItems: "flex-start", gap: spacing.md, padding: spacing.xl },
  catalogueHero: { gap: spacing.xs, padding: spacing.md },
  catalogueNotice: {
    backgroundColor: plusTheme.glow,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  catalogueNoticeText: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  catalogueTile: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    minHeight: 120,
    width: 130,
    padding: 5,
  },
  catalogueTitle: { color: colors.text, fontSize: typography.caption, fontWeight: "800", paddingHorizontal: spacing.xs },
  catalogueHeading: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  catalogueFooter: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 19,
    textAlign: "center",
  },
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
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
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
  horizontalRail: { gap: spacing.md, paddingRight: spacing.lg },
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
  bannerCard: { minHeight: 170, width: "100%" },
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
  compactHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 42,
  },
  compactHeaderText: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  freshness: { color: colors.textMuted, fontSize: typography.caption, textAlign: "center" },
  safeActions: { gap: spacing.sm },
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
