import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";
import { assertConfirmedTransferTotal } from "../src/transfer/transfer-confirmed-total.js";

void test("reconciliation only reads the caller's exact transfer and returns a narrow projection", async () => {
  const input = {
    senderWalletId: "wallet",
    recipientHandle: "recipient",
    amount: "500",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "sandbox",
    idempotencyKey: "original-key",
    reviewedTransferId: "review",
  };
  const row = {
    id: "transfer",
    initiatedByUserId: "owner",
    status: "COMPLETED",
    amount: 500n,
    requestHash: createHash("sha256")
      .update(
        JSON.stringify(["wallet", "recipient", "500", "XOF", "ML", "sandbox", null, "review"]),
      )
      .digest("hex"),
    receipt: { id: "receipt", publicReference: "receipt-reference", status: "ISSUED" },
  };
  const service = new TransferService(
    {
      transfer: {
        findUnique: ({
          where,
        }: {
          where: {
            environment_initiatedByUserId_idempotencyKey: {
              environment: string;
              initiatedByUserId: string;
              idempotencyKey: string;
            };
          };
        }) => {
          const scope = where.environment_initiatedByUserId_idempotencyKey;
          return Promise.resolve(
            scope.initiatedByUserId === "owner" &&
              scope.environment === "sandbox" &&
              scope.idempotencyKey === "original-key"
              ? row
              : null,
          );
        },
      },
    } as never,
    {} as never,
  );
  const { transfer } = await service.reconcileMansaTransfer(input, "owner");
  assert.ok(transfer);
  assert.equal(transfer.amount, "500");
  assert.equal(transfer.receiptReference, "receipt-reference");
  assert.equal("requestHash" in transfer, false);
  assert.equal("initiatedByUserId" in transfer, false);
  row.requestHash = createHash("sha256")
    .update(
      JSON.stringify(["wallet", "recipient", "500", "XOF", "ML", "sandbox", null, "review", "550"]),
    )
    .digest("hex");
  const confirmed = { ...input, expectedTotalDebit: "550" };
  assert.ok((await service.reconcileMansaTransfer(confirmed, "owner")).transfer);
  await assert.rejects(
    service.reconcileMansaTransfer({ ...confirmed, expectedTotalDebit: "551" }, "owner"),
    ConflictException,
  );
  assert.deepEqual(await service.reconcileMansaTransfer(input, "other"), { transfer: null });
  await assert.rejects(
    service.reconcileMansaTransfer({ ...confirmed, reviewedTransferId: "other" }, "owner"),
    ConflictException,
  );
});

void test("the confirmed total includes exact fees and taxes and rejects a changed quote", () => {
  assert.doesNotThrow(() => {
    assertConfirmedTransferTotal("9007199254740995", 9007199254740993n, 2n);
  });
  assert.doesNotThrow(() => {
    assertConfirmedTransferTotal(undefined, 500n, 50n);
  });
  assert.throws(
    () => {
      assertConfirmedTransferTotal("549", 500n, 50n);
    },
    (error: unknown) => {
      assert.ok(error instanceof ConflictException);
      assert.deepEqual(error.getResponse(), {
        code: "TRANSFER_QUOTE_CHANGED",
        message: "Le total du virement a changé. Consultez un nouveau devis avant de confirmer.",
      });
      return true;
    },
  );
});
