/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { reconcileMansaTransfer } from "../src/api/transfers";
import { quickTransferRecipient } from "../src/utils/quick-transfer-recipient";

test("quick transfer never interprets typed phone digits as a Mansa handle", () => {
  assert.deepEqual(quickTransferRecipient("+223 76 12 34 56"), {
    kind: "phone",
    value: "+22376123456",
  });
  assert.deepEqual(quickTransferRecipient("76123456"), { kind: "phone", value: "76123456" });
  assert.deepEqual(quickTransferRecipient("@Awa_Mansa"), { kind: "handle", value: "awa_mansa" });
  assert.equal(quickTransferRecipient("12345"), null);
});

test("an unknown transfer is checked without sending a new order", async () => {
  const intent = {
    senderWalletId: "wallet",
    recipientHandle: "recipient",
    amount: "500",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "sandbox",
    idempotencyKey: "original-key",
  };
  const result = await reconcileMansaTransfer(
    { apiBaseUrl: "https://api.mansa.test", accessToken: "token", payerWalletId: "wallet" },
    intent,
    (url, init) => {
      assert.equal(url, "https://api.mansa.test/v1/transfers/mansa/reconcile");
      assert.equal(init?.body, JSON.stringify(intent));
      return Promise.resolve(Response.json({ transfer: null }));
    },
  );
  assert.equal(result.transfer, null);
  const screen = await readFile(
    new URL("../src/screens/MansaTransferScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(screen, /submit\(pendingTransfer, true, completed\?\.id, true\)/);
  assert.match(screen, /Renvoyer le transfert d’origine/);
});

test("transfer space exposes connected accessible routes and Control unavailability copy", async () => {
  const source = await readFile(
    new URL("../src/screens/PaymentsScreen.tsx", import.meta.url),
    "utf8",
  );

  for (const view of [
    "Payer",
    "Envoyer",
    "Demander",
    "Bénéficiaires",
    "Planifiés",
    "Dépenses",
    "Conversations",
    "Transferts",
  ])
    assert.match(source, new RegExp(`"${view}"`));
  assert.match(source, /accessibilityRole="tab"/);
  assert.match(source, /decision\.clientMessage/);
  assert.match(source, /<TransferQuickSheet/);
  assert.match(source, /visual\.spaces\.transfers/);
  assert.match(source, /onSendToRecipient/);
  assert.match(source, /onRequestFromRecipient/);
  assert.match(source, /onSplitExpenseGroup/);
  const quickSheet = await readFile(
    new URL("../src/components/TransferQuickSheet.tsx", import.meta.url),
    "utf8",
  );
  assert.match(quickSheet, /MotionPressable/);
  assert.match(quickSheet, /keyboardShouldPersistTaps="handled"/);
  assert.match(quickSheet, /resolveMansaPhoneContacts\(\s*session,\s*\[recipient\.value\]/);
  assert.match(quickSheet, /onSendToRecipient\(match\.mansaIdentifier\)/);
  assert.match(quickSheet, /setReview\(false\);\s*setSetupMode\(mode\)/);
  assert.match(quickSheet, /APERÇU · Données fictives, service non raccordé/);
  assert.match(quickSheet, /Aucun envoi ni frais réel/);
  assert.match(quickSheet, /Voir le récapitulatif fictif/);
  const preview = quickSheet.slice(
    quickSheet.indexOf("{setup === null ? null : ("),
    quickSheet.indexOf("</GlassPanel>", quickSheet.indexOf("{setup === null ? null : (")),
  );
  assert.ok(preview.length > 0);
  assert.match(preview, /onPress=\{\(\) => setReview\(\(current\) => !current\)\}/);
  assert.doesNotMatch(
    preview,
    /onSendToRecipient|onSelect|fetch\(|create.*Payment|execute.*Payment/,
  );
  assert.doesNotMatch(quickSheet, /\? "M"/);
});
