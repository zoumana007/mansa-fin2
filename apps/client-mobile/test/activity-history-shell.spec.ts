import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const walletHistoryUrl = new URL("../src/screens/WalletHistoryScreen.tsx", import.meta.url);
const paymentHistoryUrl = new URL("../src/screens/PaymentHistoryScreen.tsx", import.meta.url);

void test("activity keeps ledger-derived historical balances and accessible glass interactions", async () => {
  const source = await readFile(walletHistoryUrl, "utf8");
  assert.match(source, /Solde après l’opération visible/);
  assert.match(source, /Montant issu du Ledger, sans calcul effectué par l’application/);
  assert.match(source, /MotionPressable/);
  assert.match(source, /clientSpaceThemes\.home/);
  assert.match(source, /ActivityReceiptScreen/);
  assert.match(source, /key=\{JSON.stringify\(\[session.apiBaseUrl, session.payerWalletId\]\)\}/);
  assert.match(source, /historyRequests.invalidate\(\)/);
  assert.match(source, /Catégories indisponibles. Les transactions restent consultables./);
  assert.ok(source.indexOf("setEntries(snapshot.history)") < source.indexOf("await categoryRead"));
});

void test("payment history renders authenticated transaction details and receipts", async () => {
  const source = await readFile(paymentHistoryUrl, "utf8");
  assert.match(source, /getPaymentsOverview/);
  assert.match(source, /getPaymentReceipt/);
  assert.match(source, /Preuve de vérification disponible/);
  assert.match(source, /GlassPanel/);
  assert.match(source, /buildTransactionSupportDraft/);
});
