import type { BudgetHistoryItem } from "../api/budgets";
import { formatMinorAmount } from "../api/wallet";

const statusLabels = { ACTIVE: "Actif", PAUSED: "En pause", ARCHIVED: "Archivé" };
const scopeLabels = {
  CATEGORY: "Catégorie",
  PERIOD: "Période",
  MERCHANT: "Commerçant",
  GROUP: "Groupe",
  PROJECT: "Projet",
  CARD: "Carte",
  COUNTRY: "Pays",
};
/** Only fields actually recorded at the time are described; never reconstruct past titles. */
export function budgetHistoryDetails(item: BudgetHistoryItem, currencyCode: string) {
  const lines: string[] = [];
  const add = <T>(
    previous: T | undefined,
    current: T | undefined,
    label: string,
    format: (value: T) => string,
  ) => {
    if (current === undefined || JSON.stringify(previous) === JSON.stringify(current)) return;
    lines.push(
      `${label} : ${previous === undefined ? "" : `${format(previous)} → `}${format(current)}`,
    );
  };
  add(item.previous.limitAmount, item.current.limitAmount, "Limite", (value) =>
    formatMinorAmount(value, currencyCode),
  );
  add(item.previous.status, item.current.status, "Statut", (value) => statusLabels[value]);
  add(item.previous.scope, item.current.scope, "Périmètre", (value) => scopeLabels[value]);
  const date = (value: string) =>
    new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(value),
    );
  add(item.previous.periodStart, item.current.periodStart, "Début", date);
  add(item.previous.periodEnd, item.current.periodEnd, "Fin", date);
  add(item.previous.thresholds, item.current.thresholds, "Seuils", (values) =>
    values.length === 0 ? "Désactivés" : values.map((value) => `${String(value)} %`).join(", "),
  );
  add(item.previous.exceeded, item.current.exceeded, "Alerte de dépassement", (value) =>
    value ? "Activée" : "Désactivée",
  );
  if (item.current.titleChanged === true)
    lines.push("Nom modifié. L’ancien nom n’est pas conservé dans cet historique.");
  if ((item.current.removedProjectLinks ?? 0) > 0)
    lines.push(
      `${String(item.current.removedProjectLinks)} affectation(s) de dépenses retirée(s) lors du changement de périmètre.`,
    );
  return lines;
}
