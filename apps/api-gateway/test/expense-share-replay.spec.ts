import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("standalone expense replay returns the original share; changed amounts and participants conflict", async () => {
  const command = {
    clientRequestKey: `esh_${"1".repeat(32)}`,
    totalAmount: "1000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    participants: [{ participantRef: "ami", amount: "500" }],
  };
  let reference: string | undefined;
  const service = new TransferService(
    {
      clientPaymentRequest: {},
      expenseShare: {
        findFirst({ where }: { where: { publicReference: string; creatorUserId: string } }) {
          assert.equal(where.creatorUserId, "creator");
          reference ??= where.publicReference;
          assert.equal(where.publicReference, reference);
          assert.match(reference, /^exp_[a-f0-9]{32}$/u);
          return Promise.resolve({
            publicReference: reference,
            totalAmount: 1000n,
            currencyCode: "XOF",
            countryCode: "ML",
            environment: "test",
            sourceTransactionId: null,
            description: null,
            expenseGroup: null,
            participants: [{ participantRef: "ami", amount: 500n }],
          });
        },
      },
      $transaction() {
        assert.fail("Replay must not create another share or payment request");
      },
    } as never,
    {} as never,
  );
  assert.equal((await service.createExpenseShare(command, "creator")).publicReference, reference);
  assert.equal(
    (await service.reconcileExpenseShare(command, "creator"))?.publicReference,
    reference,
  );
  await assert.rejects(
    service.createExpenseShare({ ...command, totalAmount: "1200" }, "creator"),
    /original expense share/u,
  );
  await assert.rejects(
    service.createExpenseShare(
      { ...command, participants: [{ participantRef: "autre", amount: "500" }] },
      "creator",
    ),
    /original expense share/u,
  );
});
