import assert from "node:assert/strict";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../../src/config/environment.js";
import { TontineRefundProcessor } from "../../src/tontine/tontine-refund.processor.js";
import type { TontineRefundSettlementService } from "../../src/tontine/tontine-refund-settlement.service.js";
import type { Fixture } from "./tontine-reduced-http.js";

function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}

/** Explicitly invoked real processors; the application's scheduled worker stays disabled. */
export async function exerciseAutomaticRefund(
  f: Fixture,
  reference: string,
  settlements: TontineRefundSettlementService,
) {
  const { prisma, request, ledger } = f;
  const context = { countryCode: "ML", environment: "SANDBOX" };
  const query = `?${new URLSearchParams(context)}`;
  const root = `/v1/tontines/${reference}`;
  const group = await prisma.tontine.findUniqueOrThrow({ where: { publicReference: reference } });
  assert.ok(group.collectionLedgerAccountId);
  const contribution = await prisma.tontineContribution.findFirstOrThrow({
    where: { tontineId: group.id, member: { userId: f.member.user.id }, round: { roundNumber: 1 } },
  });
  assert.equal(contribution.amountBase, 2500n);
  const original = structuredClone(contribution);
  const before = BigInt((await ledger.getBalance(f.walletB.ledgerAccountId)).balance);
  const quote = await request(
    `${root}/contributions/${contribution.publicReference}/automatic-refund-quote${query}`,
    f.compliance.token,
    200,
  );
  assert.equal(quote.payload.eligible, true);
  assert.equal(quote.payload.amount, "2500");
  await request(root + "/refund-mode", f.compliance.token, 409, {
    ...context,
    mode: "MANUAL",
    note: "Cannot replace accepted automatic policy",
  });
  const preparePath = `${root}/contributions/${contribution.publicReference}/automatic-refund-instructions`;
  const intent = {
    ...context,
    idempotencyKey: "http-automatic-refund",
    note: "Prepare approved automatic principal formula",
  };
  await request(preparePath, f.compliance.token, 400, { ...intent, amount: "1" });
  const prepared = await request(preparePath, f.compliance.token, 201, intent);
  const refund = field(prepared.payload, "publicReference");
  assert.equal(prepared.payload.amount, "2500");
  assert.equal(
    (await request(preparePath, f.compliance.token, 201, intent)).payload.publicReference,
    refund,
  );
  await request(preparePath, f.compliance.token, 409, {
    ...intent,
    idempotencyKey: "another-automatic-refund",
  });
  const path = `${root}/refund-instructions/${refund}`;
  const checker = await f.actor("automatic_refund_checker", ["tontine.compliance.review"]);
  const operator = await f.actor("automatic_refund_operator", ["tontine.refund.automatic.execute"]);
  const worker = (enabled: boolean, actor?: string) =>
    new TontineRefundProcessor(
      new ConfigService<Environment, true>({
        TONTINE_REFUND_AUTOMATION_ENABLED: enabled,
        ...(actor === undefined ? {} : { TONTINE_REFUND_AUTOMATION_ACTOR_ID: actor }),
      }),
      prisma,
      settlements,
    );
  const count = () =>
    prisma.tontineRefundSettlement.count({ where: { instruction: { publicReference: refund } } });
  await worker(true, operator.user.id).settleApprovedAutomaticRefunds();
  assert.equal(await count(), 0);
  const review = { ...context, choice: "APPROVE", note: "Independent automatic refund review" };
  await request(path + "/compliance-review", checker.token, 201, review);
  await request(path + "/fraud-review", f.fraud.token, 201, review);
  const consent = await request(path + "/consent", f.creator.token, 201, {
    ...context,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });
  const decision = field(consent.payload, "publicReference");
  await request(`${root}/refund-consents/${decision}/votes`, f.creator.token, 201, {
    ...context,
    choice: "APPROVE",
  });
  await worker(true, operator.user.id).settleApprovedAutomaticRefunds();
  assert.equal(await count(), 0);
  await request(`${root}/refund-consents/${decision}/votes`, f.member.token, 201, {
    ...context,
    choice: "APPROVE",
  });
  await worker(false, operator.user.id).settleApprovedAutomaticRefunds();
  await worker(true).settleApprovedAutomaticRefunds();
  await worker(true, "not-an-actor-uuid").settleApprovedAutomaticRefunds();
  assert.equal(await count(), 0);
  await worker(true, f.stranger.user.id).settleApprovedAutomaticRefunds();
  await prisma.roleAssignment.update({
    where: { id: operator.assignment.id },
    data: { revokedAt: new Date() },
  });
  await worker(true, operator.user.id).settleApprovedAutomaticRefunds();
  assert.equal(await count(), 0);
  assert.equal((await ledger.getBalance(group.collectionLedgerAccountId)).balance, "30000");
  assert.equal(
    await prisma.tontineAudit.count({
      where: { tontineId: group.id, action: "tontine.refund.automatic_review_required" },
    }),
    1,
  );
  await prisma.roleAssignment.update({
    where: { id: operator.assignment.id },
    data: { revokedAt: null },
  });
  await Promise.all([
    worker(true, operator.user.id).settleApprovedAutomaticRefunds(),
    worker(true, operator.user.id).settleApprovedAutomaticRefunds(),
  ]);
  assert.equal(await count(), 1);
  const paid = await prisma.tontineRefundSettlement.findFirstOrThrow({
    where: { instruction: { publicReference: refund } },
  });
  assert.equal(paid.status, "PAID");
  assert.equal(paid.amount, 2500n);
  assert.ok(paid.paymentLedgerTransactionId);
  await worker(true, operator.user.id).settleApprovedAutomaticRefunds();
  assert.equal(await count(), 1);
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { id: paid.paymentLedgerTransactionId, type: "TONTINE_REFUND" },
    }),
    1,
  );
  assert.equal((await ledger.getBalance(group.collectionLedgerAccountId)).balance, "27500");
  assert.equal(
    (await ledger.getBalance(f.walletB.ledgerAccountId)).balance,
    (before + 2500n).toString(),
  );
  assert.deepEqual(
    await prisma.tontineContribution.findUniqueOrThrow({ where: { id: contribution.id } }),
    original,
  );
  const receipt = await request(path + "/receipt", f.member.token, 200);
  assert.equal(
    (await request(path + "/receipt", f.member.token, 200)).payload.publicReference,
    receipt.payload.publicReference,
  );
  assert.equal(receipt.response.headers.get("cache-control"), "private, no-store");
  const snapshot = receipt.payload.sourceSnapshot;
  assert.ok(snapshot !== null && typeof snapshot === "object" && "amountReceived" in snapshot);
  assert.equal(snapshot.amountReceived, "2500");
  await request(path + "/receipt", f.creator.token, 401);
  const pdf = await fetch(f.base + path + "/receipt/pdf", {
    headers: { authorization: `Bearer ${f.member.token}` },
  });
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/);
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
}
