import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const walletHistoryUrl = new URL("../src/screens/WalletHistoryScreen.tsx", import.meta.url);
const paymentHistoryUrl = new URL("../src/screens/PaymentHistoryScreen.tsx", import.meta.url);

void test("activity masks amounts from the first render, including spoken labels and scroll feedback", async () => {
  const source = await readFile(walletHistoryUrl, "utf8");
  assert.match(source, /\[balanceVisible, setBalanceVisible\] = useState\(false\)/);
  assert.match(source, /balanceVisible \? formatWalletAmount\(\.\.\.values\) : "Montant masqué"/);
  assert.match(source, /accessibilityLabel=\{[^\n]*displayAmount\(entry\.amount/);
  assert.match(source, /const feedbackAllowed =\s*activityMode &&\s*balanceVisible/);
  assert.equal((source.match(/formatWalletAmount\(/g) ?? []).length, 1);
});

void test("activity keeps ledger-derived historical balances and accessible glass interactions", async () => {
  const source = await readFile(walletHistoryUrl, "utf8");
  assert.match(source, /Solde après l’opération visible/);
  assert.match(source, /Montant issu du Ledger, sans calcul effectué par l’application/);
  assert.match(source, /stickyHeaderIndices=\{activityMode && balance !== null \? \[1\]/);
  assert.match(source, /monthOffsets\.current\.set\(month\.key, event\.nativeEvent\.layout\.y\)/);
  assert.match(source, /Le Ledger n’a pas fourni de solde pour cette opération/);
  assert.match(source, /MotionPressable/);
  assert.match(source, /clientSpaceThemes\.home/);
  assert.match(source, /ActivityReceiptScreen/);
  assert.match(source, /key=\{JSON.stringify\(\[session.apiBaseUrl, session.payerWalletId\]\)\}/);
  assert.match(source, /historyRequests.invalidate\(\)/);
  assert.match(source, /Catégories indisponibles. Les transactions restent consultables./);
  assert.ok(source.indexOf("setEntries(snapshot.history)") < source.indexOf("await categoryRead"));
});

void test("eligible receipts are directly accessible and technical detail stays collapsed initially", async () => {
  const source = await readFile(walletHistoryUrl, "utf8");
  assert.match(source, /\{hasReceipt \? \([\s\S]*Reçu \/ Justificatif/);
  assert.match(source, /\[technicalOpen, setTechnicalOpen\] = useState\(false\)/);
  assert.match(source, /\{!technicalOpen \? null : \(/);
  assert.match(source, /onRequestClose=\{goBackFromDetail\}/);
});

void test("opening from Home consumes the selection once and explains an unavailable recent entry", async () => {
  const source = await readFile(walletHistoryUrl, "utf8");
  assert.match(source, /handledInitialEntry\.current = intent\.entryId/);
  assert.match(source, /handledInitialEntry\.current = initialSelectedEntryId \?\? null/);
  assert.match(source, /Cette opération ne figure plus dans l’activité récente/);
});

void test("payment history renders authenticated transaction details and receipts", async () => {
  const source = await readFile(paymentHistoryUrl, "utf8");
  assert.match(source, /getPaymentsOverview/);
  assert.match(source, /getPaymentReceipt/);
  assert.match(source, /Preuve de vérification disponible/);
  assert.match(source, /Détail de la transaction/);
  assert.match(source, /openTransaction\(payment\)/);
  assert.match(source, /buildTransactionSupportDraft/);
});
