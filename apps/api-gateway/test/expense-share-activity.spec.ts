import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("activity is scoped to the creator or assigned recipient and keeps the real deadline", async () => {
  const publicReference = `exp_${"1".repeat(32)}`;
  const requestReference = `cpr_${"2".repeat(32)}`;
  const share = {
    publicReference,
    creatorUserId: "owner",
    currencyCode: "XOF",
    createdAt: new Date("2099-01-01"),
    status: "OPEN",
  };
  const row = {
    id: "part",
    userId: "payer",
    status: "PENDING",
    amount: 500n,
    updatedAt: share.createdAt,
    paymentRequestPublicReference: requestReference,
    expenseShare: share,
  };
  const request = {
    publicReference: requestReference,
    reference: publicReference,
    requesterUserId: "owner",
    recipientUserId: "payer",
    currencyCode: "XOF",
    amount: 500n,
    status: "ACTIVE",
    expiresAt: new Date("2099-01-04"),
  };
  const db = {
    expenseShareParticipant: {
      findMany({
        where,
      }: {
        where: {
          OR: [{ expenseShare: { creatorUserId: string } }, { userId: string }];
          expenseShare: unknown;
        };
      }) {
        const reader = where.OR[0].expenseShare.creatorUserId;
        assert.deepEqual(where, {
          OR: [
            { expenseShare: { creatorUserId: reader } },
            { userId: reader, paymentRequestPublicReference: { not: null } },
          ],
          expenseShare: { publicReference },
        });
        return Promise.resolve(
          reader === "payer"
            ? [row]
            : reader === "owner"
              ? [row, { ...row, id: "guest", userId: null, paymentRequestPublicReference: null }]
              : [],
        );
      },
    },
    clientPaymentRequest: { findMany: () => Promise.resolve([request]) },
  };
  const service = new TransferService(db as never, {} as never);
  const read = (userId: string) => service.listExpenseShareActivity(userId, publicReference);
  const [pending] = await read("payer");
  assert.deepEqual(pending, {
    id: "part",
    shareReference: publicReference,
    perspective: "RECEIVED",
    amount: "500",
    currencyCode: "XOF",
    status: "PENDING",
    expiresAt: request.expiresAt,
    updatedAt: row.updatedAt,
    requestReference,
  });
  const sent = await read("owner");
  assert.equal(sent[0]?.requestReference, undefined);
  assert.equal(sent[1]?.status, "GUEST");
  assert.equal(sent[1].expiresAt, null);
  assert.deepEqual(await read("outsider"), []);
  assert.deepEqual(await service.listExpenseShareActivity("payer", "bad"), []);
  for (const [status, expected] of [
    ["DECLINED", "DECLINED"],
    ["CANCELLED", "CANCELLED"],
    ["ACCEPTED", "PAID"],
  ]) {
    assert.ok(status);
    request.status = status;
    const [closed] = await read("payer");
    assert.equal(closed?.status, expected);
    assert.equal(closed?.requestReference, undefined);
  }
  request.status = "ACTIVE";
  request.expiresAt = new Date(0);
  const [expired] = await read("payer");
  assert.equal(expired?.status, "EXPIRED");
  assert.equal(expired.requestReference, undefined);
});
