import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("shared requests are read only for an eligible recipient, without returning internal fields", async () => {
  const publicReference = `cpr_${"a".repeat(32)}`;
  let queries = 0;
  const service = new TransferService(
    {
      clientPaymentRequest: {
        findFirst({ where }: { where: Record<string, unknown> }) {
          queries++;
          assert.deepEqual(where.requesterUserId, { not: "payer" });
          assert.deepEqual(where.OR, [{ recipientUserId: "payer" }, { recipientUserId: null }]);
          assert.equal(where.status, "ACTIVE");
          assert.ok(where.expiresAt);
          return Promise.resolve({
            publicReference,
            recipientUserId: null,
            amount: 5000n,
            status: "ACTIVE",
            expiresAt: new Date("2099-01-01"),
            requester: { profile: { firstName: "Ami" } },
          });
        },
      },
    } as never,
    {} as never,
  );
  await assert.rejects(service.readSharedPaymentRequest("bad", "payer"));
  const result = await service.readSharedPaymentRequest(publicReference, "payer");
  assert.equal(queries, 1);
  assert.equal(result.amount, "5000");
  assert.equal(result.canDecline, false);
  assert.equal("recipientUserId" in result, false);
});
