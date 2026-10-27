import type { ClientBudget } from "../api/budgets";

/** Presentation only: archives remain server-owned and are never deleted by a filter. */
export function filterBudgets(budgets: readonly ClientBudget[], status: string, search: string) {
  const query = search.normalize("NFC").trim().toLocaleLowerCase("fr-FR");
  return budgets.filter(
    (budget) =>
      (status === "ALL" ||
        (status === "CURRENT" ? budget.status !== "ARCHIVED" : budget.status === status)) &&
      budget.title.normalize("NFC").toLocaleLowerCase("fr-FR").includes(query),
  );
}
