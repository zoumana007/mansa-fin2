import assert from "node:assert/strict";
import test from "node:test";
import {
  findExpenseShareForSource,
  getOwnedExpenseShare,
  remindExpenseShareParticipant,
  sendExpenseShareParticipantRequest,
  transitionExpenseShare,
} from "../src/api/transfers";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "w",
};
const reference = `exp_${"a".repeat(32)}`;
const id = "11111111-1111-4111-8111-111111111111";
const lastRemindedAt = "2026-11-29T00:00:00.000Z";
const reminder = { id, status: "PENDING", reminderCount: 1, lastRemindedAt };
const share = {
  publicReference: reference,
  sourceTransactionId: id,
  currencyCode: "XOF",
  totalAmount: "1000",
  status: "CLOSED",
  participants: [{ ...reminder, participantRef: "ami", amount: "500", status: "CANCELLED" }],
};
const reply =
  (value: unknown): typeof fetch =>
  () =>
    Promise.resolve(Response.json(value));

void test("sending a missing collection request confirms the exact part and request reference", async () => {
  const paymentRequestPublicReference = `cpr_${"b".repeat(32)}`;
  const saved = { id, status: "PENDING", paymentRequestPublicReference };
  assert.deepEqual(
    await sendExpenseShareParticipantRequest(session, reference, id, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/expense-shares/${reference}/send/${id}`,
      );
      assert.equal(init?.method, "POST");
      assert.equal(new Headers(init.headers).get("Idempotency-Key"), `expense-send:${id}`);
      return Promise.resolve(Response.json(saved));
    }),
    { id, paymentRequestPublicReference },
  );
  for (const patch of [
    { id: "other" },
    { status: "PAID" },
    { paymentRequestPublicReference: null },
  ])
    await assert.rejects(
      sendExpenseShareParticipantRequest(session, reference, id, reply({ ...saved, ...patch })),
      /confirmé/,
    );
});

void test("terminal actions confirm the selected share and exact requested status", async () => {
  const closed = share;
  assert.deepEqual(
    await transitionExpenseShare(session, reference, "close", (url, init) => {
      assert.equal(url, `https://api.mansa.test/v1/transfers/expense-shares/${reference}/close`);
      assert.ok(init);
      assert.equal(init.method, "POST");
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      return Promise.resolve(Response.json(closed));
    }),
    closed,
  );
  await assert.rejects(
    transitionExpenseShare(session, reference, "cancel", reply(closed)),
    /confirmé/,
  );
  await assert.rejects(
    transitionExpenseShare(
      session,
      reference,
      "close",
      reply({
        ...closed,
        publicReference: `exp_${"b".repeat(32)}`,
      }),
    ),
    /confirmé/,
  );
});

void test("existing linked shares are recovered with a read-only request and matched to the transaction", async () => {
  assert.deepEqual(
    await findExpenseShareForSource(session, id, (url, init) => {
      assert.equal(url, `https://api.mansa.test/v1/transfers/expense-shares/me/source/${id}`);
      assert.equal(init?.method, "GET");
      return Promise.resolve(Response.json({ share }));
    }),
    share,
  );
  assert.equal(await findExpenseShareForSource(session, id, reply({ share: null })), null);
  await assert.rejects(
    findExpenseShareForSource(
      session,
      id,
      reply({ share: { ...share, sourceTransactionId: "other" } }),
    ),
  );
});

void test("exact tracking loads and verifies only the share selected from the discussion", async () => {
  assert.deepEqual(
    await getOwnedExpenseShare(session, reference, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/expense-shares/me/reference/${reference}`,
      );
      assert.equal(init?.method, "GET");
      assert.equal(init.cache, "no-store");
      return Promise.resolve(Response.json(share));
    }),
    share,
  );
  await assert.rejects(
    getOwnedExpenseShare(
      session,
      reference,
      reply({ ...share, publicReference: `exp_${"b".repeat(32)}` }),
    ),
    /référence/u,
  );
});

void test("reminder confirmation binds the participant and checks the actual count and timestamp", async () => {
  assert.deepEqual(await remindExpenseShareParticipant(session, reference, id, reply(reminder)), {
    id,
    reminderCount: 1,
    lastRemindedAt,
  });
  for (const patch of [
    { id: "other" },
    { status: "PAID" },
    { reminderCount: 0 },
    { lastRemindedAt: null },
  ])
    await assert.rejects(
      remindExpenseShareParticipant(session, reference, id, reply({ ...reminder, ...patch })),
      /confirmée/,
    );
});
