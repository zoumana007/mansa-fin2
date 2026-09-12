import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("admin transfer trace exposes ledger evidence without request secrets", async () => {
  const prisma = {
    transfer: {
      findFirst: () =>
        Promise.resolve({
          id: "transfer-id",
          publicReference: "trf_reference",
          type: "MANSA_TO_MANSA",
          status: "COMPLETED",
          recipientHandle: "mansa_recipient",
          amount: 5_000n,
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
          message: null,
          completedAt: null,
          failureCode: null,
          createdAt: new Date("2026-09-10T00:00:00.000Z"),
          updatedAt: new Date("2026-09-10T00:00:00.000Z"),
          senderWallet: { publicReference: "wal_sender" },
          recipientUser: {
            profile: {
              mansaIdentifier: "mansa_recipient",
              username: "recipient",
              firstName: "Aminata",
            },
          },
          payment: {
            publicReference: "pay_reference",
            status: "COMPLETED",
            amount: 5_000n,
            feeAmount: 100n,
            currencyCode: "XOF",
            completedAt: null,
            failureCode: null,
            ledgerTransaction: {
              id: "ledger-transaction-id",
              businessReference: "trf_reference",
              status: "POSTED",
              currencyCode: "XOF",
              postedAt: null,
              entries: [
                {
                  direction: "DEBIT",
                  amount: 5_100n,
                  currencyCode: "XOF",
                  sequence: 1,
                  status: "POSTED",
                  label: "Transfer debit",
                  reference: "trf_reference",
                },
              ],
            },
          },
          receipt: {
            publicReference: "trr_reference",
            status: "ISSUED",
            totalAmount: 5_100n,
            currencyCode: "XOF",
            issuedAt: new Date("2026-09-10T00:00:00.000Z"),
          },
          reviewedTransfer: {
            publicReference: "trf_reviewed",
            status: "CANCELLED",
            createdAt: new Date("2026-09-09T00:00:00.000Z"),
          },
          reviewReplacement: null,
          auditEntries: [],
        }),
    },
    notification: {
      findMany: () =>
        Promise.resolve([
          {
            type: "transfer.mansa.completed",
            status: "CREATED",
            createdAt: new Date("2026-09-10T00:00:00.000Z"),
            recipientUserId: "sender-user-id",
          },
        ]),
    },
  };
  const service = new TransferService(prisma as never, {} as never);

  const trace = await service.getAdminTransfer("trf_reference");
  if (trace.payment === null) assert.fail("Missing payment trace");
  if (trace.payment.ledgerTransaction === null) assert.fail("Missing Ledger trace");

  assert.equal(trace.amount, "5000");
  assert.equal(trace.payment.amount, "5000");
  assert.equal(trace.payment.feeAmount, "100");
  assert.equal(trace.payment.ledgerTransaction.entries[0]?.amount, "5100");
  if (trace.receipt === null) assert.fail("Missing transfer receipt trace");
  assert.equal(trace.receipt.publicReference, "trr_reference");
  assert.equal(trace.receipt.totalAmount, "5100");
  assert.equal(trace.notifications[0]?.type, "transfer.mansa.completed");
  assert.equal(trace.reviewedTransfer?.publicReference, "trf_reviewed");
  assert.doesNotMatch(JSON.stringify(trace), /idempotencyKey|requestHash/);
});
