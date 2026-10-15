import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import type { PrismaService } from "../src/database/prisma.service.js";
import { TontineContributionReceiptService } from "../src/tontine/tontine-contribution-receipt.service.js";
import {
  contributionReceiptHash,
  contributionReceiptSnapshot,
  renderContributionReceiptPdf,
} from "../src/tontine/tontine-contribution-receipt-pdf.js";

function setup(options: { documents?: number; missingLedger?: boolean } = {}) {
  const snapshot = {
    contributionReference: "tnc_test",
    tontineReference: "tnt_test",
    amountBase: "10000",
    feeAmount: "100",
    taxAmount: "20",
    totalAmount: "10120",
    ledgerTransactionId: "ledger",
  };
  const context = { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
  const row = {
    publicReference: "tnc_test",
    ledgerTransactionId: "ledger",
    status: "CONFIRMED",
    confirmedAt: new Date("2026-10-15T00:00:00.000Z"),
    amountBase: 10000n,
    feeAmount: 100n,
    taxAmount: 20n,
    amountDue: 10120n,
    pricingSnapshot: {
      feeAmount: "100",
      taxAmount: "20",
      commissionAmount: "10",
      feeRevenueLedgerAccountId: "fee",
      commissionLedgerAccountId: "commission",
      taxLedgerAccountId: "tax",
    },
    sourceWallet: { id: "wallet", ledgerAccountId: "source", ownerUserId: "payer" },
    tontine: { ...context, publicReference: "tnt_test", collectionLedgerAccountId: "collection" },
    ledgerTransaction: {
      id: "ledger",
      ...context,
      status: "POSTED",
      type: "TONTINE_CONTRIBUTION",
      businessReference: "tnc_test",
      createdByUserId: "payer",
      entries: [
        { accountId: "source", direction: "DEBIT", amount: 10120n },
        { accountId: "collection", direction: "CREDIT", amount: 10000n },
        { accountId: "fee", direction: "CREDIT", amount: 90n },
        { accountId: "commission", direction: "CREDIT", amount: 10n },
        { accountId: "tax", direction: "CREDIT", amount: 20n },
      ].map((entry) => ({ ...entry, currencyCode: "XOF", status: "POSTED" })),
    },
  };
  const document = {
    id: "document",
    publicReference: "fnd_test",
    walletId: "wallet",
    ...context,
    status: "GENERATING",
    sourceSnapshot: snapshot,
    sourceSnapshotHash: contributionReceiptHash(snapshot),
    voidedAt: null,
  };
  let writes = 0;
  const db = {
    ledgerTransaction: {
      findUnique: () => Promise.resolve(options.missingLedger ? null : row.ledgerTransaction),
    },
    tontineContribution: {
      findFirst: (query: { where: { member: { userId: string } } }) =>
        Promise.resolve(query.where.member.userId === "payer" ? row : null),
    },
    financialDocument: {
      findMany: () =>
        Promise.resolve(Array.from({ length: options.documents ?? 1 }, () => document)),
      updateMany: () => {
        writes++;
        document.status = "AVAILABLE";
        return Promise.resolve({ count: 1 });
      },
    },
    financialDocumentAudit: { create: () => Promise.resolve({}) },
  };
  const service = new TontineContributionReceiptService({
    $transaction: (run: (client: typeof db) => Promise<unknown>) => run(db),
  } as unknown as PrismaService);
  return { service, row, document, snapshot, writes: () => writes };
}
void test("confirmed cotisation exposes the original document without issuing another payment or receipt", async () => {
  const f = setup();
  const first = await f.service.receipt("payer", "tnc_test");
  assert.equal(first.status, "AVAILABLE");
  assert.equal(first.publicReference, "fnd_test");
  assert.deepEqual(first.sourceSnapshot, f.snapshot);
  assert.deepEqual(await f.service.receipt("payer", "tnc_test"), first);
  assert.equal(f.writes(), 1);
});
void test("another member or operator cannot read the payer's receipt", async () => {
  const f = setup();
  await assert.rejects(f.service.receipt("other", "tnc_test"));
  assert.equal(f.writes(), 0);
});
void test("unconfirmed, reversed and inconsistent payments cannot issue a receipt", async () => {
  for (const change of [
    "INITIATED",
    "REVERSED",
    "FAILED",
    "amount",
    "ledger",
    "actor",
    "country",
    "entry",
    "commission",
  ]) {
    const f = setup();
    if (change === "amount") f.row.amountDue = 1n;
    else if (change === "ledger") f.row.ledgerTransaction.status = "PREPARED";
    else if (change === "actor") f.row.ledgerTransaction.createdByUserId = "other";
    else if (change === "country") f.row.ledgerTransaction.countryCode = "FR";
    else if (change === "entry") f.row.ledgerTransaction.entries.pop();
    else if (change === "commission") f.row.pricingSnapshot.commissionAmount = "101";
    else f.row.status = change;
    await assert.rejects(f.service.receipt("payer", "tnc_test"));
    assert.equal(f.writes(), 0);
  }
});
void test("voided, substituted or corrupted document snapshots are never silently repaired", async () => {
  for (const change of ["VOIDED", "hash", "snapshot", "wallet", "currency"]) {
    const f = setup();
    if (change === "hash") f.document.sourceSnapshotHash = "0".repeat(64);
    else if (change === "snapshot") f.document.sourceSnapshot.totalAmount = "1";
    else if (change === "wallet") f.document.walletId = "other";
    else if (change === "currency") f.document.currencyCode = "EUR";
    else f.document.status = change;
    await assert.rejects(f.service.receipt("payer", "tnc_test"));
    assert.equal(f.writes(), 0);
  }
});
void test("legacy ordered SHA256 survives JSONB key ordering without rewriting historical evidence", () => {
  const f = setup();
  const legacyHash = createHash("sha256").update(JSON.stringify(f.snapshot)).digest("hex");
  const reordered = Object.fromEntries(Object.entries(f.snapshot).reverse());
  assert.equal(contributionReceiptHash(contributionReceiptSnapshot(reordered)), legacyHash);
});
void test("missing Ledger or missing/duplicate original documents require reconciliation", async () => {
  for (const options of [{ missingLedger: true }, { documents: 0 }, { documents: 2 }]) {
    const f = setup(options);
    await assert.rejects(f.service.receipt("payer", "tnc_test"));
    assert.equal(f.writes(), 0);
  }
});
void test("PDF is a real single-page personal payment proof and refuses corrupt integrity", async () => {
  const f = setup();
  const receipt = await f.service.receipt("payer", "tnc_test");
  const bytes = await renderContributionReceiptPdf(receipt);
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getTitle(), "Reçu de cotisation Tontine Mansa");
  await assert.rejects(
    renderContributionReceiptPdf({ ...receipt, sourceSnapshotHash: "0".repeat(64) }),
  );
});
