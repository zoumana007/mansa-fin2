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
  assert.match(source, /setItems\(\(current\) => \[\s*result,/);
});

void test("request decisions preserve confirmed statuses without depending on a second fetch", async () => {
  const source = await readScreen("PaymentRequestScreen");
  assert.match(
    source,
    /const result = await declineClientPaymentRequest\([^;]+;\s*applyDecision\(result\)/,
  );
  assert.match(
    source,
    /const result = await cancelClientPaymentRequest\([^;]+;\s*applyDecision\(result\)/,
  );
  assert.match(
    source,
    /setCreated\(\(current\) =>\s*current\?\.publicReference === result\.publicReference \? result : current/,
  );
  assert.match(source, /Promise\.allSettled/);
});

void test("confirmed requests and schedules offer a local-only cleanup without a second send", async () => {
  const [payment, schedule] = await Promise.all([
    readScreen("PaymentRequestScreen"),
    readScreen("ScheduledTransfersScreen"),
  ]);
  assert.match(
    payment,
    /if \(creationClosurePending\) \{\s*await closeRequestCreation\(session, command\)/,
  );
  assert.match(payment, /if \(closingOnly\) \{\s*await closeRequestAcceptance\(session, intent\)/);
  assert.match(payment, /setPending\(closed \? null : intent\)/);
  assert.match(
    schedule,
    /if \(closurePending && command !== null\) \{\s*await closeScheduledCreation\(session, command\)/,
  );
  assert.match(schedule, /setPendingCreation\(closed \? null : command\)/);
});
