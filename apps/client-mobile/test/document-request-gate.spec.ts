import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createDocumentRequestGate } from "../src/utils/document-request-gate";

void test("newest document read wins even when earlier reads resolve last", async () => {
  const gate = createDocumentRequestGate();
  const applied: string[] = [];
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  const old = gate.begin("detail");
  const first = delayed.then(() => {
    if (old()) applied.push("old");
  });
  const latest = gate.begin("detail");
  if (latest()) applied.push("latest");
  release();
  await first;
  assert.deepEqual(applied, ["latest"]);
});

void test("list refresh and detail reads are independent; session cleanup invalidates all", () => {
  const gate = createDocumentRequestGate();
  const list = gate.begin("list");
  const detail = gate.begin("detail");
  assert.ok(list() && detail());
  gate.invalidate("detail");
  assert.ok(list());
  assert.equal(detail(), false);
  const download = gate.begin("download");
  gate.invalidate();
  assert.equal(list(), false);
  assert.equal(download(), false);
  assert.equal(gate.begin("list")(), true);
});

void test("document integration refreshes only after persisted confirmation and isolates wallet state", () => {
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  const panel = readFileSync(
    new URL("../src/components/WalletStatementRequestPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(screen.includes("onConfirmed={handleConfirmed}"));
  assert.ok(screen.includes("open({ id: result.documentId }, result.publicReference)"));
  assert.ok(screen.includes("<FinancialDocumentsContent key="));
  assert.match(screen, /return \(\) => \{\s*requests.invalidate\(\)/);
  assert.ok(!screen.includes("setDocuments(null)"));
  assert.ok(
    panel.indexOf("await flow.submit(requested)") < panel.indexOf("await onConfirmed(result)"),
  );
});
