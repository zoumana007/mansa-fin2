import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
void test("history PDF actions use the selected receipt identity, not the operation reference", () => {
  for (const [screen, kind, selected] of [
    ["PaymentHistoryScreen", "PAYMENT", "selected.receipt"],
  ] as const) {
    const source = read(`screens/${screen}.tsx`);
    assert.ok(source.includes(`kind="${kind}"`));
    assert.ok(source.includes(`receiptId={${selected}.id}`));
    assert.ok(source.includes(`key={${selected}.id}`));
    assert.ok(source.includes(`${selected}.status === "ISSUED"`));
    assert.ok(source.includes("session={session}"));
  }
});

void test("transfer history opens the shared preview with the issued receipt and the originating transfer identity", () => {
  const source = read("screens/TransferHistoryScreen.tsx");
  assert.ok(source.includes('receipt?.status !== "ISSUED"'));
  assert.ok(source.includes("<OperationReceiptPreviewButton"));
  assert.ok(source.includes('kind: "TRANSFER"'));
  assert.ok(source.includes("id: receipt.id"));
  assert.ok(source.includes("reference: receipt.reference"));
  assert.ok(source.includes("operationReference: transfer.publicReference"));
  assert.ok(source.includes("amount: transfer.amount"));
  assert.ok(source.includes("currencyCode: transfer.currencyCode"));
});

void test("shared receipt action is user initiated, single-flight, lazy and unmount guarded", () => {
  const source = read("components/OperationReceiptPdfButton.tsx");
  const hook = read("hooks/useOperationReceiptPdfShare.ts");
  const action = read("services/operation-receipt-share-action.ts");
  assert.ok(source.includes("useOperationReceiptPdfShare(session, kind, receiptId)"));
  assert.ok(read("screens/ActivityReceiptScreen.tsx").includes("useOperationReceiptPdfShare("));
  assert.ok(action.includes('await import("./operation-receipt-pdf")'));
  assert.ok(hook.includes("action.isBusy()"));
  assert.ok(hook.includes("if (!isActive()) return"));
  assert.ok(source.includes("disabled={busy}"));
  assert.ok(source.includes("onPress={() => void share()}"));
  assert.ok(source.includes('state="error"'));
  assert.ok(!source.includes("console."));
});
