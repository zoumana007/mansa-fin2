import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { ClientTransfer } from "../src/api/transfers";
import {
  assertTransferMatchesIntent,
  describeTransferOutcome,
} from "../src/utils/transfer-outcome";

const intent = {
  senderWalletId: "wallet-a",
  recipientHandle: "mansa_a",
  amount: "9007199254740993",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "development",
  idempotencyKey: "one-request",
};
const transfer: ClientTransfer = {
  id: "transfer-a",
  publicReference: "trf_abcdefabcdefabcdefabcdefabcdefab",
  status: "COMPLETED",
  senderWalletId: intent.senderWalletId,
  recipientHandle: intent.recipientHandle,
  amount: intent.amount,
  currencyCode: intent.currencyCode,
  lastTransferAt: null,
  availableTransferMethods: [],
  message: null,
  completedAt: "2026-11-20T19:00:00.000Z",
  createdAt: "2026-11-20T19:00:00.000Z",
};

void test("only an explicit completed response with a valid server completion date is a success", () => {
  assert.equal(describeTransferOutcome(transfer).tone, "success");
  for (const status of [
    "UNDER_REVIEW",
    "PENDING_CONFIRMATION",
    "PENDING",
    "PROCESSING",
    "FAILED",
    "REJECTED",
    "CANCELLED",
    "REVERSED",
    "UNKNOWN",
    "__proto__",
  ]) {
    assert.notEqual(describeTransferOutcome({ ...transfer, status }).tone, "success");
  }
  for (const completedAt of [null, "invalid", "2026-11-20"]) {
    assert.equal(describeTransferOutcome({ ...transfer, completedAt }).acknowledged, false);
  }
  assert.equal(describeTransferOutcome({ ...transfer, status: "PROCESSING" }).acknowledged, false);
  assert.equal(describeTransferOutcome({ ...transfer, status: "UNDER_REVIEW" }).acknowledged, true);
});

void test("the original wallet, recipient, amount and currency must match exactly", () => {
  assert.doesNotThrow(() => {
    assertTransferMatchesIntent(transfer, { ...intent, reviewedTransferId: "previous-transfer" });
  });
  for (const mismatch of [
    { senderWalletId: "another" },
    { amount: "9007199254740992" },
    { currencyCode: "EUR" },
    { recipientHandle: "someone-else" },
    { publicReference: "" },
  ]) {
    assert.throws(() => {
      assertTransferMatchesIntent({ ...transfer, ...mismatch }, intent);
    });
  }
});

void test("the pending journal is kept for unresolved responses and known references refresh by read", () => {
  const screen = readFileSync(
    new URL("../src/screens/MansaTransferScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(screen, /if \(outcome.acknowledged\) \{\s*try \{\s*await clearPendingMansaTransfer/);
  assert.match(
    screen,
    /transferId !== undefined\s*\? await getClientTransfer\(session, transferId\)/,
  );
  assert.match(screen, /outcome.tone === "success" \? <ConfirmedTransferMark/);
  assert.match(screen, /useReducedMotion\(\)/);
});

void test("a confirmed transfer with a locked local record can only refresh by reading", () => {
  const screen = readFileSync(
    new URL("../src/screens/MansaTransferScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    screen,
    /catch \{\s*setPendingTransfer\(pending\);\s*setError\(\s*"Le statut est confirmé/,
  );
  assert.match(screen, /outcome\.acknowledged && pendingTransfer === null/);
  assert.match(screen, /submit\(pendingTransfer, true, completed\?\.id, true\)/);
});
