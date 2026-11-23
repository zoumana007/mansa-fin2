export const HOME_WIDGETS = [
  { id: "budgets", label: "Budgets", caption: "Enveloppes et suivi", icon: "activity" },
  { id: "vaults", label: "Coffres", caption: "Objectifs et règles", icon: "services" },
  { id: "projects", label: "Crédit & Projets", caption: "Préparer vos projets", icon: "plus" },
  { id: "cards", label: "Cartes", caption: "Portefeuille et contrôles", icon: "cards" },
  { id: "documents", label: "Documents", caption: "Reçus et relevés", icon: "ticket" },
  { id: "plus", label: "Mansa+", caption: "Points et avantages", icon: "sparkle" },
  { id: "services", label: "Services", caption: "Démarches et mobilité", icon: "services" },
] as const;

export type HomeWidgetId = (typeof HOME_WIDGETS)[number]["id"];
export interface HomeWidget {
  id: HomeWidgetId;
  visible: boolean;
  size: "compact" | "wide";
}

export function defaultHomeWidgets(): HomeWidget[] {
  return HOME_WIDGETS.map(({ id }) => ({ id, visible: true, size: "compact" }));
}

export function parseHomeWidgets(raw: string | null): HomeWidget[] {
  if (raw === null) return defaultHomeWidgets();
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value !== "object" ||
      value === null ||
      !("version" in value) ||
      value.version !== 1 ||
      !("widgets" in value) ||
      !Array.isArray(value.widgets)
    )
      return defaultHomeWidgets();
    const widgets: HomeWidget[] = [];
    for (const entry of value.widgets as unknown[]) {
      if (
        typeof entry !== "object" ||
        entry === null ||
        !("id" in entry) ||
        !("visible" in entry) ||
        !("size" in entry)
      )
        return defaultHomeWidgets();
      const definition = HOME_WIDGETS.find(({ id }) => id === entry.id);
      if (definition === undefined) continue;
      if (
        typeof entry.visible !== "boolean" ||
        (entry.size !== "compact" && entry.size !== "wide") ||
        widgets.some(({ id }) => id === definition.id)
      )
        return defaultHomeWidgets();
      widgets.push({ id: definition.id, visible: entry.visible, size: entry.size });
    }
    return [
      ...widgets,
      ...defaultHomeWidgets().filter(({ id }) => !widgets.some((widget) => widget.id === id)),
    ];
  } catch {
    return defaultHomeWidgets();
  }
}

export function moveHomeWidget(
  widgets: readonly HomeWidget[],
  id: HomeWidgetId,
  direction: -1 | 1,
): HomeWidget[] {
  const index = widgets.findIndex((widget) => widget.id === id);
  const next = [...widgets];
  const current = next[index];
  const neighbour = next[index + direction];
  if (current !== undefined && neighbour !== undefined) {
    next[index] = neighbour;
    next[index + direction] = current;
  }
  return next;
}
