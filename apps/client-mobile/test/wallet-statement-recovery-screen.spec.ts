import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createStatementAbandonmentPrompt } from "../src/utils/statement-abandonment-prompt";
import { createDocumentRequestGate } from "../src/utils/document-request-gate";

void test("native acceptance releases the UI guard before submitting exactly once", () => {
  const events: string[] = [];
  const prompt = createStatementAbandonmentPrompt({
    isCurrent: () => true,
    onClose: () => {
      events.push("closed");
    },
    onAccept: () => {
      events.push("abandon");
    },
  });
  prompt.accept();
  prompt.accept();
  assert.equal(prompt.cancel(), false);
  assert.deepEqual(events, ["closed", "abandon"]);
});
void test("cancel and dismissal never submit, even when an old accept callback fires", () => {
  let closed = 0;
  const prompt = createStatementAbandonmentPrompt({
    isCurrent: () => true,
    onClose: () => {
      closed++;
    },
    onAccept: () => {
      throw new Error("must not submit");
    },
  });
  assert.equal(prompt.cancel(), true);
  assert.equal(prompt.cancel(), false);
  prompt.accept();
  assert.equal(closed, 1);
});
void test("session cleanup and replacement invalidate old native callbacks without closing a new prompt", () => {
  const gate = createDocumentRequestGate();
  let closed = 0;
  const old = createStatementAbandonmentPrompt({
    isCurrent: gate.begin("abandon"),
    onClose: () => {
      throw new Error("must not close replacement");
    },
    onAccept: () => {
      throw new Error("must not act on old wallet");
    },
  });
  gate.invalidate();
  const current = createStatementAbandonmentPrompt({
    isCurrent: gate.begin("abandon"),
    onClose: () => {
      closed++;
    },
    onAccept: () => {
      closed++;
    },
  });
  old.accept();
  assert.equal(old.cancel(), false);
  assert.equal(closed, 0);
  current.accept();
  assert.equal(closed, 2);
});
void test("Mes documents recovery is explicit, confirmation-gated and preserves a created document", () => {
  const panel = readFileSync(
    new URL("../src/components/WalletStatementRequestPanel.tsx", import.meta.url),
    "utf8",
  );
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(screen.includes("<WalletStatementRequestPanel"));
  for (const fragment of [
    "await flow.reconcile()",
    "await flow.abandon()",
    "onPress={requestAbandonment}",
    "Alert.alert(",
    "prompt.accept()",
    "prompt.cancel()",
    'style: "cancel"',
    'style: "destructive"',
    "onDismiss:",
    "confirmationOpen.current",
    "epoch.current === current",
    'result?.outcome === "CREATED"',
    "setConfirmed(result.statement)",
    "await onConfirmed(result.statement)",
    'accessibilityLiveRegion="polite"',
    "confirmingAbandonment ||",
  ])
    assert.ok(panel.includes(fragment), fragment);
  assert.match(panel, /period !== null\s*\? "retry"/);
  assert.ok(!panel.includes("SecureStore.deleteItemAsync"));
  for (const effect of panel.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\}, \[/g)) {
    assert.ok(!effect[1]?.includes(".abandon("));
    assert.ok(!effect[1]?.includes(".reconcile("));
  }
});
