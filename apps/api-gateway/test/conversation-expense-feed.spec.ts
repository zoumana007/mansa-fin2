import assert from "node:assert/strict";
import test from "node:test";
import { PaymentConversationService } from "../src/payment-conversation/payment-conversation.service.js";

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
            publicReference: "exp_test",
            totalAmount: 9007199254740993n,
            currencyCode: "XOF",
            status: "OPEN",
            createdAt: new Date("2030-01-01"),
            participants: [{ amount: 5n, status: "PENDING" }],
          },
        ]);
      },
    },
  } as never);
  const auth = { userId: "reader" } as never;
  await assert.rejects(service.listConversationExpenseShares(auth, "conversation"), /unavailable/u);
  allowed = true;
  assert.deepEqual(await service.listConversationExpenseShares(auth, "conversation"), [
    {
      publicReference: "exp_test",
      totalAmount: "9007199254740993",
      currencyCode: "XOF",
      status: "OPEN",
      createdAt: new Date("2030-01-01"),
      myPart: { amount: "5", status: "PENDING" },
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
