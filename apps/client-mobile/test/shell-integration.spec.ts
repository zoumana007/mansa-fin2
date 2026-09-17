import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("cards loads the authenticated session rather than the runtime wrapper", async () => {
  const source = await readFile(new URL("../src/screens/CardsScreen.tsx", import.meta.url), "utf8");
  assert.match(source, /getCardsRuntime\(runtime\.session\)/);
  assert.match(source, /getWalletContext\(runtime\.session\)/);
  assert.match(source, /runtime\.connectionState !== "online"/);
});

void test("cash quote edits invalidate pending responses and Jini respects reduced motion", async () => {
  const cash = await readFile(
    new URL("../src/screens/CashNetworkScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(cash, /ticket === quoteSequence\.current/);
  assert.match(cash, /setAmount\(value\);\s*invalidateQuote\(\)/);
  assert.match(cash, /setMode\(value\);\s*invalidateQuote\(\)/);
  const jini = await readFile(
    new URL("../src/components/JiniPullShell.tsx", import.meta.url),
    "utf8",
  );
  assert.match(jini, /animationType=\{reducedMotion \? "none" : "slide"\}/);
});
