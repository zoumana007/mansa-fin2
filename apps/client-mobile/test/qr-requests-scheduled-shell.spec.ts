import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const readScreen = (name: string) =>
  readFile(new URL(`../src/screens/${name}.tsx`, import.meta.url), "utf8");

void test("QR payment stays bounded, online and idempotent inside the transfer shell", async () => {
  const source = await readScreen("QrPaymentScreen");
  assert.match(source, /normalizeMerchantQrPayload/);
  assert.match(source, /canUseQrPayment/);
  assert.match(source, /createQrPaymentIdempotencyKey/);
  assert.match(source, /clientSpaceThemes\.transfers/);
  assert.match(source, /GlassPanel/);
});

void test("payment requests preserve voluntary acceptance and backend quotes", async () => {
  const source = await readScreen("PaymentRequestScreen");
  assert.match(source, /ne peut jamais\s+débit(?:er|er son wallet) automatiquement/s);
  assert.match(source, /quoteClientPaymentRequest/);
  assert.match(source, /submitRequestAcceptance/);
  assert.match(source, /createClientPaymentRequestIdempotencyKey/);
});

void test("scheduled transfers keep server-backed lifecycle controls", async () => {
  const source = await readScreen("ScheduledTransfersScreen");
  assert.match(source, /getScheduledTransfers/);
  assert.match(source, /transitionScheduledTransfer/);
  assert.match(source, /loadScheduledCreation/);
  assert.match(source, /submitScheduledCreation\(session, command\)/);
  assert.match(source, /Chaque exécution est vérifiée par Mansa avant débit/);
  assert.match(source, /GlassPanel/);
});

void test("an uncertain request creation retries the original command", async () => {
  const source = await readScreen("PaymentRequestScreen");
  assert.match(source, /if \(creating\.current \|\| creationJournal !== "ready"\) return/);
  assert.match(source, /loadRequestCreation/);
  assert.match(source, /submitRequestCreation\(session, command\)/);
  assert.match(source, /sendCreation\(creationToRetry\)/);
  assert.match(source, /editable=\{!loading && creationToRetry === null\}/);
  assert.match(source, /Demande créée\. La liste n’a pas pu être actualisée/);
});
