import type { MansaPlusItem, MansaPlusRuntime, MansaPlusSection } from "../api/mansa-plus";
import {
  isPublicEventSummary,
  type EventCategory,
  type PublicEventSummary,
} from "../api/public-event-summary";
import { selectMansaPlusBanners } from "./mansa-plus-banners";

export const EVENT_CATEGORY_LABELS = {
  CONCERT: "Concerts",
  SHOWCASE: "Showcases",
  CHILL: "Chill",
  FESTIVAL: "Festivals",
  PRIVATE_SALE: "Ventes privées",
  PARTY: "Soirées",
  SPORT: "Sport",
  PERFORMANCE: "Spectacles",
  CINEMA: "Cinéma",
  CULTURE: "Culture",
  CONFERENCE: "Conférences",
  FAIR: "Salons",
  OTHER: "Autres",
} satisfies Record<EventCategory, string>;

const marketplaceTypes = new Set(["PARTNER_GRID", "PARTNER_HORIZONTAL_RAIL", "REWARD_OFFER_CARD"]);
const discoveryTypes = new Set(["DISCOVERY_CHIP_ROW", "FILTER_CHIP_ROW"]);
const editorialTypes = new Set(["EDITORIAL_HERO_CARD", "EDITORIAL_CARD_GRID"]);

export function isPublishedAvailable(item: MansaPlusItem): boolean {
  return item.availability === "AVAILABLE" || item.availability === "AVAILABLE_WITH_PROVIDER";
}

/** A snapshot must be active, published and backed by the existing server capability. */
export function activePlusSections(
  runtime: MansaPlusRuntime | null,
  now = Date.now(),
): MansaPlusSection[] {
  const snapshot = runtime?.snapshot;
  if (
    runtime?.state !== "READY" ||
    !runtime.capability.allowed ||
    !runtime.capability.visible ||
    !runtime.capability.backendEnabled ||
    runtime.capability.mode === "MAINTENANCE" ||
    runtime.capability.mode === "DISABLED" ||
    // Validate runtime data regardless of the narrowed compile-time literal type.

    snapshot?.status !== "PUBLISHED"
  )
    return [];
  const start = Date.parse(snapshot.validFrom);
  const end = snapshot.validUntil === null ? Infinity : Date.parse(snapshot.validUntil);
  if (!Number.isFinite(start) || !(start <= now && now < end)) return [];
  return [...snapshot.sections].sort((a, b) => a.position - b.position);
}

/** Retain server-configured order within each section family. No synthetic catalogue fallback. */
export function composePlusHome(
  sections: readonly MansaPlusSection[],
  hidePromotions: boolean,
  now = Date.now(),
) {
  const visible = sections.flatMap((section) => {
    const banner = selectMansaPlusBanners(section, hidePromotions);
    if (!banner) return [];
    if (section.componentType === "MINI_PRODUCT_GRID") {
      return [
        {
          ...banner,
          items: banner.items.filter(
            (item) => item.destination !== undefined && isPublishedAvailable(item),
          ),
        },
      ];
    }
    if (marketplaceTypes.has(section.componentType)) {
      const items = banner.items.filter(
        (item) =>
          isPublishedAvailable(item) &&
          (item.destination !== "EVENTS" ||
            (isPublicEventSummary(item.publicEvent) &&
              Date.parse(item.publicEvent.endsAt ?? item.publicEvent.startsAt) > now)),
      );
      return items.length ? [{ ...banner, items }] : [];
    }
    return [banner];
  });
  const products = visible.filter((section) => section.componentType === "MINI_PRODUCT_GRID");
  const seen = new Set<string>();
  const productItems = products
    .flatMap((section) => section.items)
    .filter((item) => {
      if (!item.destination || seen.has(item.destination)) return false;
      seen.add(item.destination);
      return true;
    });
  const firstProduct = products[0];
  const productSection = firstProduct ? { ...firstProduct, items: productItems } : undefined;
  const heroSection = visible.find((section) => section.componentType === "LOYALTY_HERO");
  const banners = visible.filter((section) => section.componentType === "SMART_BANNER_CAROUSEL");
  const discovery = visible.filter((section) => discoveryTypes.has(section.componentType));
  const editorial = visible.filter((section) => editorialTypes.has(section.componentType));
  const marketplace = visible.filter((section) => marketplaceTypes.has(section.componentType));
  const campaigns = visible.filter((section) => section.componentType === "CAMPAIGN_PROGRESS_CARD");
  const rest = visible.filter(
    (section) =>
      section.componentType !== "MINI_PRODUCT_GRID" &&
      section.componentType !== "LOYALTY_HERO" &&
      !banners.includes(section) &&
      !discovery.includes(section) &&
      !editorial.includes(section) &&
      !marketplace.includes(section) &&
      !campaigns.includes(section),
  );
  return {
    productSection,
    heroSection,
    banners,
    discovery,
    editorial,
    marketplace,
    campaigns,
    rest,
  };
}

export type PublishedEvent = MansaPlusItem & { publicEvent: PublicEventSummary };

export function publicEventCatalogue(
  sections: readonly MansaPlusSection[],
  now = Date.now(),
): PublishedEvent[] {
  const seen = new Set<string>();
  return sections
    .filter((section) => marketplaceTypes.has(section.componentType))
    .flatMap((section) => section.items)
    .filter((item): item is PublishedEvent => {
      if (
        item.destination !== "EVENTS" ||
        !isPublishedAvailable(item) ||
        !isPublicEventSummary(item.publicEvent) ||
        Date.parse(item.publicEvent.endsAt ?? item.publicEvent.startsAt) <= now ||
        seen.has(item.id)
      )
        return false;
      seen.add(item.id);
      return true;
    });
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr-FR")
    .trim();
}

export function filterPublicEvents(
  items: readonly PublishedEvent[],
  query: string,
  category: EventCategory | null,
) {
  const needle = normalize(query);
  return items.filter(
    ({ title, subtitle, publicEvent }) =>
      (category === null || publicEvent.category === category) &&
      normalize(
        [
          title,
          subtitle ?? "",
          publicEvent.city,
          publicEvent.venue,
          publicEvent.organizer,
          EVENT_CATEGORY_LABELS[publicEvent.category],
        ].join(" "),
      ).includes(needle),
  );
}
