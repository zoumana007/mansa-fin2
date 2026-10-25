import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
void test("history PDF actions use the selected receipt identity, not the operation reference", () => {
  for (const [screen, kind, selected] of [
    ["PaymentHistoryScreen", "PAYMENT", "selected.receipt"],
    ["TransferHistoryScreen", "TRANSFER", "selectedReceipt"],
  ] as const) {
    const source = read(`screens/${screen}.tsx`);
    assert.ok(source.includes(`kind="${kind}"`));
    assert.ok(source.includes(`receiptId={${selected}.id}`));
    assert.ok(source.includes(`key={${selected}.id}`));
    assert.ok(source.includes(`${selected}.status === "ISSUED"`));
    assert.ok(source.includes("session={session}"));
  }
});

void test("shared receipt action is user initiated, single-flight, lazy and unmount guarded", () => {
  const source = read("components/OperationReceiptPdfButton.tsx");
  assert.ok(source.indexOf("locked.current = true") < source.indexOf("await import("));
  assert.ok(source.includes("if (locked.current) return"));
  assert.ok(source.includes("if (!mounted.current) return"));
  assert.ok(source.includes("if (mounted.current) setBusy(false)"));
  assert.ok(source.includes("disabled={busy}"));
  assert.ok(source.includes("onPress={() => void share()}"));
  assert.ok(source.includes("downloadAndShareOperationReceiptPdf(session, kind, receiptId)"));
  assert.ok(source.includes('state="error"'));
  assert.ok(!source.includes("console."));
});
