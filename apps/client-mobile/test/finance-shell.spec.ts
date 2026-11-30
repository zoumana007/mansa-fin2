/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("finance keeps credit and projects in dedicated journeys from its direct overview", async () => {
  const source = await readFile(
    new URL("../src/screens/FinanceScreen.tsx", import.meta.url),
    "utf8",
  );

  for (const view of ["Wallet", "Paiements", "Budgets", "Coffres", "Crédit & Projets", "Analyse"])
    assert.match(source, new RegExp(`label: "${view.replace("&", "&")}"`));
  assert.match(source, /<CreditScreen/);
  assert.match(source, /<BudgetsScreen/);
  assert.match(source, /<SavingsVaultsScreen/);
  assert.match(source, /clientSpaceThemes\.finance/);
  assert.match(source, /accessibilityLabel={`Ouvrir \$\{entry\.label\}`}/);
  assert.match(source, /accessibilityLabel="Retour à Finances"/);
  assert.doesNotMatch(source, /Math\.random|fake market|mock market/i);
});
