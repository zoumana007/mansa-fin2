import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readTerminalPaymentRequest } from "../src/api/transfers";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "wallet",
};
const reference = `cpr_${"a".repeat(32)}`;
const respond =
  (terminal: unknown): typeof fetch =>
  () =>
    Promise.resolve(Response.json({ terminal }));

void test("terminal proof is private read-only and matches the exact request", async () => {
  const terminal = { publicReference: reference, status: "EXPIRED" };
  assert.deepEqual(
    await readTerminalPaymentRequest(session, reference, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/payment-requests/${reference}/terminal`,
      );
      assert.equal(init?.cache, "no-store");
      assert.equal(init.body, undefined);
      return Promise.resolve(Response.json({ terminal }));
    }),
    terminal,
  );
  assert.equal(await readTerminalPaymentRequest(session, reference, respond(null)), null);
  for (const value of [
    { ...terminal, status: "ACTIVE" },
    { ...terminal, status: "ACCEPTED" },
    { ...terminal, publicReference: `cpr_${"b".repeat(32)}` },
  ])
    await assert.rejects(
      readTerminalPaymentRequest(session, reference, respond(value)),
      /confirmée/u,
    );
});

void test("the resume flow reads the terminal proof before it can replay a payment", () => {
  const source = readFileSync(
    new URL("../src/services/payment-request-acceptance.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /if \(previous !== null\) \{\s+const terminal = await recoverTerminal\(\);\s+if \(terminal !== null\) return terminal;/u,
  );
  assert.match(
    source,
    /if \(result === null\) return null;\s+const closed = await SecureStore\.deleteItemAsync/u,
  );
});
