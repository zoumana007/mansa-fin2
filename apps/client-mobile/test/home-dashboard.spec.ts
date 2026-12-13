/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createBalanceVisibilityPreference } from "../src/utils/balance-visibility";

test("home dashboard keeps authoritative balance controls and connected shortcuts", async () => {
  const source = await readFile(new URL("../src/screens/HomeScreen.tsx", import.meta.url), "utf8");

  assert.match(source, /snapshot\.balance\.availableBalance/);
  assert.match(source, /snapshot\.balance\.accountingBalance/);
  assert.match(source, /snapshot\.balance\.reservedBalance/);
  assert.doesNotMatch(source, /mansa-primary-mark\.png/u);
  assert.match(source, /canonicalMansaClientVisualDirection/);
  assert.match(source, /setVisibility\(!balanceVisible\)/);
  assert.match(source, /void load\(\)/);
  for (const callback of ["onOpenPayment", "onOpenTransfer", "onOpenHistory"])
    assert.match(source, new RegExp(`onPress=\\{${callback}\\}`));
  assert.match(source, /"Dépôt en espèces"[^\n]+onOpenFunding/);
  assert.match(source, /"Demander de l’argent"[^\n]+onOpenRequest/);
  assert.match(source, /"Virement programmé"[^\n]+onOpenScheduled/);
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
  assert.match(source, /accessibilityLabel=\{balanceVisible \? undefined : "Montant masqué"\}/);
});

test("a late or failed SecureStore operation cannot reveal a balance the user just hid", async () => {
  const read = Promise.withResolvers<string | null>();
  const preference = createBalanceVisibilityPreference({
    read: () => read.promise,
    write: () => Promise.reject(new Error("storage unavailable")),
  });
  const hydration = preference.load();
  await assert.rejects(preference.save(false));
  read.resolve("visible");
  assert.equal(await hydration, false);
  assert.equal(await preference.load(), false);
});

test("balance visibility writes are ordered and a failed write does not block the later choice", async () => {
  const first = Promise.withResolvers<undefined>();
  const writes: string[] = [];
  const preference = createBalanceVisibilityPreference({
    read: () => Promise.resolve("unexpected-value"),
    write: (value) => {
      writes.push(value);
      return writes.length === 1 ? first.promise : Promise.resolve();
    },
  });
  assert.equal(await preference.load(), false);
  const hidden = preference.save(false);
  const visible = preference.save(true);
  assert.equal(await preference.load(), true);
  assert.deepEqual(writes, ["hidden"]);
  first.reject(new Error("storage unavailable"));
  await assert.rejects(hidden);
  await visible;
  assert.deepEqual(writes, ["hidden", "visible"]);
});
