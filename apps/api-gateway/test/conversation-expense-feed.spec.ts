import assert from "node:assert/strict";
import test from "node:test";
import { PaymentConversationService } from "../src/payment-conversation/payment-conversation.service.js";

void test("expense receipts are projected only for the reader's paid part and exact source share", async () => {
  const receipt = { id: "receipt", publicReference: "trr_receipt", status: "ISSUED" };
  const share = {
    id: "share",
    creatorUserId: "owner",
    publicReference: "exp_share",
    totalAmount: 1000n,
    currencyCode: "XOF",
    status: "CLOSED",
    createdAt: new Date(),
    participants: [{ status: "PAID", amount: 500n, paymentRequestPublicReference: "cpr_paid" }],
  };
  let linkedShare = share.publicReference;
  const service = new PaymentConversationService({
    paymentConversation: {
      findFirst: () =>
        Promise.resolve({
          kind: "DIRECT",
          expenseGroupId: null,
          countryCode: "ML",
          environment: "test",
          participants: [{ userId: "reader" }, { userId: "owner" }],
        }),
    },
    expenseShare: {
      findMany({ select }: { select: { participants: { where: unknown } } }) {
        assert.deepEqual(select.participants.where, { userId: "reader" });
        return Promise.resolve([share]);
      },
    },
    clientPaymentRequest: {
      findMany({ where }: { where: unknown }) {
        assert.deepEqual(where, {
          publicReference: { in: ["cpr_paid"] },
          status: "ACCEPTED",
          recipientUserId: "reader",
          acceptedPayment: { is: { initiatedByUserId: "reader", status: "COMPLETED" } },
        });
        return Promise.resolve([
          {
            publicReference: "cpr_paid",
            requesterUserId: "owner",
            reference: linkedShare,
            acceptedPayment: {
              ledgerTransactionId: "ledger",
              transfer: {
                status: "COMPLETED",
                publicReference: "trf_receipt",
                amount: 500n,
                currencyCode: "XOF",
                receipt,
              },
            },
          },
        ]);
      },
    },
  } as never);
  const read = () => service.listConversationExpenseShares({ userId: "reader" } as never, "thread");
  assert.deepEqual((await read())[0]?.myPart, {
    amount: "500",
    status: "PAID",
    receipt: { id: "receipt", reference: "trr_receipt", operationReference: "trf_receipt" },
  });
  linkedShare = "exp_different";
  assert.deepEqual((await read())[0]?.myPart, { amount: "500", status: "PAID" });
});

void test("exact expense recovery preserves the conversation context before the recent-history limit", async () => {
  const expenseReference = `exp_${"c".repeat(32)}`;
  const service = new PaymentConversationService({
    paymentConversation: {
      findFirst: (args: unknown) => {
        assert.match(JSON.stringify(args), /"participants":\{"some":\{"userId":"reader"\}\}/u);
        return Promise.resolve({
          kind: "GROUP",
          expenseGroupId: "group",
          countryCode: "ML",
          environment: "test",
          participants: [],
        });
      },
    },
    expenseShare: {
      findMany({ where, take }: { where: unknown; take: number }) {
        assert.deepEqual(where, {
          expenseGroupId: "group",
          countryCode: "ML",
          environment: "test",
          publicReference: expenseReference,
        });
        assert.equal(take, 1);
        return Promise.resolve([]);
      },
    },
  } as never);
  assert.deepEqual(
    await service.listConversationExpenseShares(
      { userId: "reader" } as never,
      "thread",
      expenseReference,
    ),
    [],
  );
});

void test("opening a thread by reference requires current membership", async () => {
  const publicReference = `pcv_${"1".repeat(32)}`;
  const thread = { publicReference, kind: "GROUP", participants: [] };
  let queries = 0;
  const service = new PaymentConversationService({
    paymentConversation: {
      findFirst({
        where,
        select,
      }: {
        where: { publicReference: string; participants: { some: { userId: string } } };
        select: { participants: { where: unknown } };
      }) {
        queries++;
        const reader = where.participants.some.userId;
        assert.equal(where.publicReference, publicReference);
        assert.deepEqual(select.participants.where, { userId: { not: reader } });
        return Promise.resolve(reader === "member" ? thread : null);
      },
    },
  } as never);
  await assert.rejects(
    service.findOwnConversation({ userId: "member" } as never, "bad"),
    /unavailable/u,
  );
  assert.equal(queries, 0);
  await assert.rejects(
    service.findOwnConversation({ userId: "outsider" } as never, publicReference),
    /unavailable/u,
  );
  assert.deepEqual(
    await service.findOwnConversation({ userId: "member" } as never, publicReference),
    thread,
  );
});

void test("transfer cards are scoped to the exact pair and do not expose pending inbound transfers", async () => {
  const first = new Date("2030-01-01");
  const second = new Date("2030-01-02");
  const third = new Date("2030-01-03");
  const service = new PaymentConversationService({
    paymentConversation: {
      findFirst: () =>
        Promise.resolve({
          kind: "DIRECT",
          environment: "test",
          participants: [{ userId: "reader" }, { userId: "peer" }],
        }),
    },
    transfer: {
      findMany({ where }: { where: unknown }) {
        assert.deepEqual(where, {
          environment: "test",
          OR: [
            { initiatedByUserId: "reader", recipientUserId: "peer" },
            {
              initiatedByUserId: "peer",
              recipientUserId: "reader",
              status: { in: ["COMPLETED", "REVERSED"] },
            },
          ],
        });
        return Promise.resolve([
          {
            publicReference: "trf_sent",
            amount: 100n,
            initiatedByUserId: "reader",
            createdAt: first,
            receipt: {
              id: "receipt-a",
              publicReference: "trr_a",
              status: "ISSUED",
              senderUserId: "reader",
              recipientUserId: "peer",
            },
          },
          {
            publicReference: "trf_received",
            amount: 200n,
            initiatedByUserId: "peer",
            createdAt: third,
            receipt: {
              id: "receipt-b",
              publicReference: "trr_b",
              status: "ISSUED",
              senderUserId: "other-a",
              recipientUserId: "other-b",
            },
          },
        ]);
      },
    },
    payment: {
      findMany({ where }: { where: unknown }) {
        assert.deepEqual(where, {
          environment: "test",
          type: "INTERNAL",
          transfer: { is: null },
          paymentRequest: { is: null },
          OR: [
            {
              initiatedByUserId: "reader",
              payerWallet: { ownerUserId: "reader" },
              payeeWallet: { ownerUserId: "peer" },
            },
            {
              initiatedByUserId: "peer",
              payerWallet: { ownerUserId: "peer" },
              payeeWallet: { ownerUserId: "reader" },
              status: { in: ["COMPLETED", "REVERSED"] },
            },
          ],
        });
        return Promise.resolve([
          {
            publicReference: "pay_received",
            amount: 150n,
            initiatedByUserId: "peer",
            createdAt: second,
          },
        ]);
      },
    },
  } as never);
  assert.deepEqual(
    await service.listConversationTransfers({ userId: "reader" } as never, "conversation"),
    [
      {
        publicReference: "trf_received",
        amount: "200",
        direction: "RECEIVED",
        createdAt: third,
        receipt: null,
      },
      {
        publicReference: "pay_received",
        amount: "150",
        direction: "RECEIVED",
        createdAt: second,
        receipt: null,
      },
      {
        publicReference: "trf_sent",
        amount: "100",
        direction: "SENT",
        createdAt: first,
        receipt: { id: "receipt-a", reference: "trr_a" },
      },
    ],
  );
});

void test("only a conversation member can read dated group expense cards and their own part", async () => {
  let allowed = false;
  const service = new PaymentConversationService({
    paymentConversation: {
      findFirst(args: unknown) {
        assert.match(JSON.stringify(args), /"participants":\{"some":\{"userId":"reader"\}\}/u);
        return Promise.resolve(
          allowed
            ? {
                kind: "GROUP",
                expenseGroupId: "group",
                countryCode: "ML",
                environment: "test",
                participants: [],
              }
            : null,
        );
      },
    },
    expenseShare: {
      findMany(args: unknown) {
        assert.equal(allowed, true);
        assert.match(
          JSON.stringify(args),
          /"where":\{"expenseGroupId":"group","countryCode":"ML","environment":"test"\}/u,
        );
        assert.match(JSON.stringify(args), /"participants":\{"where":\{"userId":"reader"\}/u);
        return Promise.resolve([
          {
            id: "share-id",
            creatorUserId: "owner",
            publicReference: "exp_test",
            totalAmount: 9007199254740993n,
            currencyCode: "XOF",
            status: "OPEN",
            createdAt: new Date("2030-01-01"),
            participants: [
              { amount: 5n, status: "PENDING", paymentRequestPublicReference: "cpr_mine" },
            ],
          },
        ]);
      },
    },
    expenseShareParticipant: {
      groupBy(args: { by: string[]; where: Record<string, unknown> }) {
        if (args.by.length === 1) {
          assert.deepEqual(args.where.expenseShareId, { in: ["share-id"] });
          assert.equal(args.where.status, "PENDING");
          if (args.where.userId !== null) {
            assert.deepEqual(args.where.userId, { not: null });
            assert.equal(args.where.paymentRequestPublicReference, null);
          }
          return Promise.resolve([{ expenseShareId: "share-id", _count: { _all: 1 } }]);
        }
        assert.deepEqual(args, {
          by: ["expenseShareId", "status"],
          where: { expenseShareId: { in: ["share-id"] } },
          _count: { _all: true },
        });
        return Promise.resolve([
          { expenseShareId: "share-id", status: "PAID", _count: { _all: 2 } },
          { expenseShareId: "share-id", status: "PENDING", _count: { _all: 3 } },
          { expenseShareId: "share-id", status: "EXPIRED", _count: { _all: 1 } },
        ]);
      },
    },
    $transaction(queries: Promise<unknown>[], options: unknown) {
      assert.deepEqual(options, { isolationLevel: "RepeatableRead" });
      return Promise.all(queries);
    },
  } as never);
  const auth = { userId: "reader" } as never;
  await assert.rejects(service.listConversationExpenseShares(auth, "conversation"), /unavailable/u);
  allowed = true;
  assert.deepEqual(await service.listConversationExpenseShares(auth, "conversation"), [
    {
      publicReference: "exp_test",
      canManage: false,
      totalAmount: "9007199254740993",
      currencyCode: "XOF",
      status: "OPEN",
      createdAt: new Date("2030-01-01"),
      progress: {
        total: 6,
        paid: 2,
        pending: 3,
        awaitingPayment: 1,
        unsent: 1,
        guests: 1,
        expired: 1,
      },
      myPart: { amount: "5", status: "PENDING", requestReference: "cpr_mine" },
    },
  ]);
});

void test("direct discussions exclude shares with other or unidentified participants", async () => {
  const service = new PaymentConversationService({
    paymentConversation: {
      findFirst: () =>
        Promise.resolve({
          kind: "DIRECT",
          expenseGroupId: null,
          countryCode: "ML",
          environment: "test",
          participants: [{ userId: "reader" }, { userId: "peer" }],
        }),
    },
    expenseShare: {
      findMany({ where }: { where: unknown }) {
        assert.deepEqual(where, {
          expenseGroupId: null,
          countryCode: "ML",
          environment: "test",
          OR: [
            {
              creatorUserId: "reader",
              participants: {
                some: { userId: "peer" },
                none: { OR: [{ userId: null }, { userId: { not: "peer" } }] },
              },
            },
            {
              creatorUserId: "peer",
              participants: {
                some: { userId: "reader" },
                none: { OR: [{ userId: null }, { userId: { not: "reader" } }] },
              },
            },
          ],
        });
        return Promise.resolve([]);
      },
    },
  } as never);
  assert.deepEqual(
    await service.listConversationExpenseShares({ userId: "reader" } as never, "conversation"),
    [],
  );
});
