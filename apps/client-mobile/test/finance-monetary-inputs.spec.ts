import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const screens = [
  new URL("../src/screens/BudgetsScreen.tsx", import.meta.url),
  new URL("../src/screens/ProjectsScreen.tsx", import.meta.url),
  new URL("../src/screens/SavingsVaultsScreen.tsx", import.meta.url),
] as const;

void test("Finance forms accept human-readable amounts while preserving precise API amounts", async () => {
  for (const screen of screens) {
    const source = await readFile(screen, "utf8");
    assert.match(source, /majorAmountToMinor|financeMinorAmount/);
    assert.doesNotMatch(source, /placeholder="[^"]*unité mineure/i);
  }
});
