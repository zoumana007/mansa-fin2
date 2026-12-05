import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("sending targets only the owner's open pending Mansa part and replays its persisted link", async () => {
  const part = {
    id: "part",
    participantRef: "ami",
    userId: null as string | null,
    amount: 500n,
    paymentRequestPublicReference: null as string | null,
  };
  const createdAt = new Date();
  const collectionExpiresAt = new Date(createdAt.getTime() + 10 * 86_400_000);
  const share = {
    id: "share",
    publicReference: "exp_test",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    createdAt,
    collectionExpiresAt,
    description: null,
    participants: [part],
  };
  const service = new TransferService(
    {
      expenseShare: {
        findFirst({ where, include }: { where: Record<string, unknown>; include: unknown }) {
          assert.equal(where.publicReference, "exp_test");
          assert.equal(where.status, "OPEN");
          assert.deepEqual(include, { participants: { where: { id: "part", status: "PENDING" } } });
          return Promise.resolve(where.creatorUserId === "owner" ? share : null);
        },
      },
    } as never,
    {} as never,
  );
  let sends = 0;
  test.mock.method(
    service,
    "createClientPaymentRequest",
    (...args: Parameters<TransferService["createClientPaymentRequest"]>) => {
      sends++;
      const [input, owner, recipient, link] = args;
      assert.equal(input.idempotencyKey, "expense-share:share:ami");
      assert.equal(input.amount, "500");
      assert.equal(input.expiresAt, collectionExpiresAt.toISOString());
      assert.equal(owner, "owner");
      assert.equal(recipient, "recipient");
      assert.deepEqual(link, { shareId: "share", participantId: "part" });
      if (sends > 1) part.paymentRequestPublicReference = "cpr_test";
      return Promise.resolve({});
    },
  );
  const send = (owner = "owner") =>
    service.sendExpenseShareParticipantRequest("exp_test", "part", owner);
  await assert.rejects(send("outsider"), /not found/u);
  await assert.rejects(send(), /not eligible/u);
  assert.equal(sends, 0);
  part.userId = "recipient";
  await assert.rejects(send(), /could not be verified/u);
  const expected = { id: "part", paymentRequestPublicReference: "cpr_test", status: "PENDING" };
  assert.deepEqual(await send(), expected);
  assert.deepEqual(await send(), expected);
  assert.equal(sends, 2);
});

void test("issuing a collection request locks the open share and links the part before committing", async () => {
  let open = false;
  let pending = true;
  const steps: string[] = [];
  const database = {
    kycProfile: { findUnique: () => Promise.resolve({ status: "APPROVED", expiresAt: null }) },
    userProfile: {
      findFirst: () =>
        Promise.resolve({
          userId: "member",
          user: { kycProfile: { status: "APPROVED", expiresAt: null } },
        }),
    },
    expenseShare: {
      updateMany({ where }: { where: Record<string, unknown> }) {
        assert.equal(where.id, "share");
        assert.equal(where.creatorUserId, "creator");
        assert.equal(where.status, "OPEN");
        steps.push("lock");
        return Promise.resolve({ count: open ? 1 : 0 });
      },
    },
    clientPaymentRequest: {
      create: () => {
        steps.push("create");
        return Promise.resolve({
          id: "request",
          publicReference: "cpr_test",
          recipientUserId: "member",
          amount: 500n,
          status: "ACTIVE",
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
        });
      },
    },
    expenseShareParticipant: {
      updateMany({ where }: { where: Record<string, unknown> }) {
        assert.equal(where.id, "part");
        assert.equal(where.userId, "member");
        assert.equal(where.amount, 500n);
        assert.equal(where.paymentRequestPublicReference, null);
        steps.push("link");
        return Promise.resolve({ count: pending ? 1 : 0 });
      },
    },
    clientPaymentRequestAudit: {
      create: () => {
        steps.push("audit");
        return Promise.resolve({});
      },
    },
  };
  const service = new TransferService(
    {
      clientPaymentRequest: { findUnique: () => Promise.resolve(null) },
      $transaction: async (run: (client: typeof database) => Promise<unknown>) => {
        const result = await run(database);
        steps.push("commit");
        return result;
      },
    } as never,
    {} as never,
    {
      createWithClient(client: unknown, notification: Record<string, unknown>, actor: unknown) {
        assert.equal(client, database);
        assert.equal(actor, "creator");
        assert.equal(notification.recipientUserId, "member");
        assert.equal(notification.type, "client.expense_share.received");
        assert.equal(notification.businessReference, "exp_test");
        assert.equal(notification.expiresAt, "2099-01-01T00:00:00.000Z");
        steps.push("notification");
        return Promise.resolve({});
      },
    } as never,
  );
  const send = () =>
    service.createClientPaymentRequest(
      {
        recipientHandle: "member",
        amount: "500",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: "expense-share:share:member",
        reference: "exp_test",
        expiresAt: "2099-01-01T00:00:00.000Z",
      },
      "creator",
      "member",
      { shareId: "share", participantId: "part" },
    );

  await assert.rejects(send(), /already final/u);
  assert.deepEqual(steps.splice(0), ["lock"]);
  open = true;
  pending = false;
  await assert.rejects(send(), /no longer available/u);
  assert.deepEqual(steps.splice(0), ["lock", "create", "link"]);
  pending = true;
  await send();
  assert.deepEqual(steps, ["lock", "create", "link", "audit", "notification", "commit"]);
});

void test("closing an expense share revokes only its active collection requests and pending parts", async () => {
  const writes: unknown[] = [];
  let open = true;
  const share = { id: "share-id", publicReference: "exp_reference", participants: [] };
  const db = {
    expenseShare: {
      findFirst: () => Promise.resolve(share),
      updateMany: (query: unknown) => {
        writes.push(query);
        const count = open ? 1 : 0;
        open = false;
        return Promise.resolve({ count });
      },
      findUniqueOrThrow: () => Promise.resolve(share),
    },
    clientPaymentRequest: { updateMany: (query: unknown) => Promise.resolve(writes.push(query)) },
    expenseShareParticipant: {
      updateMany: (query: unknown) => Promise.resolve(writes.push(query)),
    },
  };
  const service = new TransferService(
    {
      ...db,
      $transaction: <T>(callback: (database: typeof db) => Promise<T>) => callback(db),
    } as never,
    {} as never,
  );
  await service.transitionExpenseShare(share.publicReference, "owner", "CLOSED");
  assert.deepEqual(writes, [
    { where: { id: share.id, creatorUserId: "owner", status: "OPEN" }, data: { status: "CLOSED" } },
    {
      where: {
        requesterUserId: "owner",
        reference: share.publicReference,
        idempotencyKey: { startsWith: "expense-share:share-id:" },
        status: "ACTIVE",
      },
      data: { status: "CANCELLED" },
    },
    { where: { expenseShareId: share.id, status: "PENDING" }, data: { status: "CANCELLED" } },
  ]);
  await assert.rejects(
    service.transitionExpenseShare(share.publicReference, "owner", "CANCELLED"),
    ConflictException,
  );
  assert.equal(writes.length, 4);
});
