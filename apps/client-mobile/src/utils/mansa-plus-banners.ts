import type { MansaPlusSection } from "../api/mansa-plus";

export function selectMansaPlusBanners(section: MansaPlusSection, hidePromotions: boolean) {
  if (section.componentType !== "SMART_BANNER_CAROUSEL") return section;
  const items = section.items.filter((item) => !hidePromotions || item.bannerKind !== "PROMOTION");
  if (section.items.length > 0 && items.length === 0) return null;
  return {
    ...section,
    items: [
      ...items.filter(({ bannerKind }) => bannerKind === "NOTICE"),
      ...items.filter(({ bannerKind }) => bannerKind !== "NOTICE"),
    ],
  };
}

export function bannerPage(offset: number, stride: number, count: number) {
  return Math.max(0, Math.min(count - 1, Math.round(offset / stride)));
}
