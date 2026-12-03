/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("home dashboard keeps authoritative balance controls and connected shortcuts", async () => {
  const source = await readFile(new URL("../src/screens/HomeScreen.tsx", import.meta.url), "utf8");

  assert.match(source, /snapshot\.balance\.availableBalance/);
  assert.match(source, /snapshot\.balance\.accountingBalance/);
  assert.match(source, /snapshot\.balance\.reservedBalance/);
  assert.match(source, /mansaPrimaryMark/);
  assert.match(source, /canonicalMansaClientVisualDirection/);
  assert.match(source, /setVisibility\(!balanceVisible\)/);
  assert.match(source, /void load\(\)/);
  for (const callback of ["onOpenPayment", "onOpenTransfer", "onOpenRequest", "onOpenHistory"])
    assert.match(source, new RegExp(`onPress=\\{${callback}\\}`));
  assert.match(source, /onOpenActivity\(entry\.id\)/);
  assert.doesNotMatch(source, /Math\.random|mock|fake/i);
});

test("home isolates account snapshots, ignores outdated loads and exposes retry without a balance", async () => {
  const source = await readFile(new URL("../src/screens/HomeScreen.tsx", import.meta.url), "utf8");
  assert.match(
    source,
    /key=\{JSON\.stringify\(\[session\.apiBaseUrl, session\.payerWalletId\]\)\}/,
  );
  assert.match(source, /activeLoad\.current !== null/);
  assert.match(source, /await getWalletSnapshot\(session\);\s*if \(!current\(\)\) return;/);
  assert.match(source, /requests\.invalidate\("wallet"\)/);
  assert.match(source, /accessibilityLabel="Réessayer de charger le wallet"/);
  const settings = await readFile(
    new URL("../src/api/wallet-preferences.ts", import.meta.url),
    "utf8",
  );
  assert.match(settings, /await pendingWrite/);
  assert.match(settings, /pendingWrite\.then/);
});
