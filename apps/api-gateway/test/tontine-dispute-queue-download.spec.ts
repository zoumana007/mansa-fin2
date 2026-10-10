import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { TontineService } from "../src/tontine/tontine.service.js";
import { TontinePayoutService } from "../src/tontine/tontine-payout.service.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";

void test("dispute queue has stable bounded pagination, scoped cursor and minimized search projection", async () => {
  const queries: unknown[] = [];
  const anchor = { id: "anchor", openedAt: new Date(0) };
  const records = Array.from({ length: 51 }, (_, i) => ({
    publicReference: `tndsp_${String(i).padStart(32, "0")}`,
  }));
  const service = new TontineService(
    {
      tontineDispute: {
        findFirst: (input: unknown) => {
          queries.push(input);
          return Promise.resolve(anchor);
        },
        findMany: (input: unknown) => {
          queries.push(input);
          return Promise.resolve(records);
        },
      },
    } as never,
    {} as never,
    {} as never,
  );
  const result = await service.listDisputesForReview({
    environment: "development",
    countryCode: "ML",
    search: "famille",
    cursor: `tndsp_${"a".repeat(32)}`,
  });
  assert.equal(result.items.length, 50);
  assert.equal(result.nextCursor, records[49]?.publicReference);
  assert.deepEqual(queries[0], {
    where: {
      publicReference: `tndsp_${"a".repeat(32)}`,
      tontine: { environment: "development", countryCode: "ML" },
    },
    select: { id: true, openedAt: true },
  });
  const query = JSON.stringify(queries[1]);
  assert.match(query, /"take":51/);
  assert.match(query, /"not":"FINAL"/);
  assert.match(query, /famille/);
  assert.doesNotMatch(query, /reason|sourceSnapshot|userId|storage/);
});
void test("invalid filters and out-of-scope queue cursors fail closed", async () => {
  const service = new TontineService(
    { tontineDispute: { findFirst: () => Promise.resolve(null) } } as never,
    {} as never,
    {} as never,
  );
  for (const extra of [
    { countryCode: "ml" },
    { search: " " },
    { search: "a".repeat(121) },
    { cursor: "bad" },
    { status: "bad" as never },
  ])
    await assert.rejects(
      service.listDisputesForReview({ environment: "development", ...extra }),
      /filter/,
    );
  await assert.rejects(
    service.listDisputesForReview({
      environment: "development",
      cursor: `tndsp_${"a".repeat(32)}`,
    }),
    /cursor/,
  );
  const source = readFileSync(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.ok(
    source.indexOf('@Get("review/disputes")') < source.indexOf('@Get(":publicReference/disputes")'),
  );
});
const snapshot = {
  payoutReference: "tnpay_test",
  tontineReference: "tnt_test",
  roundNumber: 1,
  grossAmount: "20000",
  feeAmount: "400",
  taxAmount: "40",
  netAmount: "19560",
  allocationBps: 7500,
  amountReceived: "14670",
  ledgerTransactionId: "ledger-test",
  paidAt: "2026-10-09T12:00:00.000Z",
};
const document = {
  publicReference: "fnd_test",
  userId: "owner",
  documentType: "PAYMENT_RECEIPT",
  status: "AVAILABLE",
  currencyCode: "XOF",
  countryCode: "ML",
  sourceSnapshot: snapshot,
  sourceSnapshotHash: payoutSnapshotHash(snapshot),
};
function downloadFixture(financialDocument: unknown = document, auditFails = false) {
  const queries: unknown[] = [];
  const service = new TontinePayoutService(
    {
      tontineDisputeEvidence: {
        findFirst: (query: unknown) => {
          queries.push(query);
          return Promise.resolve(
            financialDocument === null
              ? null
              : {
                  publicReference: "evidence",
                  submittedByUserId: "owner",
                  dispute: { tontineId: "group" },
                  financialDocument,
                },
          );
        },
      },
      tontineAudit: {
        create: (query: unknown) => {
          queries.push(query);
          return auditFails ? Promise.reject(new Error("Audit unavailable")) : Promise.resolve({});
        },
      },
    } as never,
    {} as never,
    {} as never,
  );
  return { service, queries };
}
void test("review download renders only the attached verified receipt and audits the real operator", async (context) => {
  const run = downloadFixture();
  context.mock.method(run.service, "receipt", (owner: string, group: string, round: number) => {
    assert.deepEqual([owner, group, round], ["owner", "tnt_test", 1]);
    return Promise.resolve(document);
  });
  const pdf = await run.service.disputeEvidencePdf("operator", "tnt_test", "dispute", "evidence");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.match(JSON.stringify(run.queries[0]), /"publicReference":"dispute"/);
  assert.deepEqual(run.queries[1], {
    data: {
      tontineId: "group",
      actorUserId: "operator",
      action: "tontine.dispute.evidence_downloaded",
      details: {
        disputeReference: "dispute",
        evidenceReference: "evidence",
        documentReference: "fnd_test",
      },
    },
  });
});
void test("missing, foreign, malformed or unsupported evidence never becomes a download", async () => {
  for (const value of [
    null,
    { ...document, userId: "other" },
    { ...document, userId: null },
    { ...document, documentType: "INVOICE" },
    { ...document, sourceSnapshot: {} },
    { ...document, sourceSnapshot: { ...snapshot, tontineReference: "other" } },
  ]) {
    const run = downloadFixture(value);
    await assert.rejects(
      run.service.disputeEvidencePdf("operator", "tnt_test", "dispute", "evidence"),
      /unavailable/,
    );
    assert.equal(run.queries.length, 1);
  }
});
void test("document substitution and failed download audit prevent delivery", async (context) => {
  const substituted = downloadFixture();
  context.mock.method(substituted.service, "receipt", () =>
    Promise.resolve({ ...document, publicReference: "different" }),
  );
  await assert.rejects(
    substituted.service.disputeEvidencePdf("operator", "tnt_test", "dispute", "evidence"),
    /unavailable/,
  );
  const failed = downloadFixture(document, true);
  context.mock.method(failed.service, "receipt", () => Promise.resolve(document));
  await assert.rejects(
    failed.service.disputeEvidencePdf("operator", "tnt_test", "dispute", "evidence"),
    /Audit unavailable/,
  );
});
