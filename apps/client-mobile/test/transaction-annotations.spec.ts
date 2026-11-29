import assert from "node:assert/strict";
import test from "node:test";
import { listClientTransactionNotes, setClientTransactionNote } from "../src/api/transaction-notes";
import {
  addClientTransactionTag,
  listClientTransactionTags,
  removeClientTransactionTag,
} from "../src/api/transaction-tags";
import { setClientTransactionCategory } from "../src/api/transaction-categories";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "w",
};
const transactionId = "transaction-a";
const date = "2026-11-29T00:00:00.000Z";
const note = { id: "n", transactionId, body: "Café", createdAt: date, updatedAt: date };
const tag = { id: "t", transactionId, tag: "Café", createdAt: date };
const reply =
  (payload: unknown): typeof fetch =>
  () =>
    Promise.resolve(Response.json(payload));

void test("normalized annotations are authenticated, uncached and confirmed against the request", async () => {
  const put: typeof fetch = (url, init) => {
    assert.equal(url, "https://api.mansa.test/v1/transaction-notes/transaction-a");
    assert.ok(init);
    assert.equal(init.method, "PUT");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture");
    assert.equal(init.body, JSON.stringify({ body: "Café" }));
    return Promise.resolve(Response.json(note));
  };
  assert.deepEqual(
    await setClientTransactionNote(session, transactionId, " Cafe\u0301 ", put),
    note,
  );
  assert.deepEqual(await listClientTransactionNotes(session, reply([note])), [note]);
  assert.deepEqual(
    await addClientTransactionTag(session, transactionId, " Café ", reply(tag)),
    tag,
  );
  assert.deepEqual(await listClientTransactionTags(session, reply([tag])), [tag]);
  for (const count of [0, 1])
    assert.deepEqual(
      await removeClientTransactionTag(session, transactionId, "Café", reply({ count })),
      { count },
    );
});

void test("wrong transaction, changed values and malformed confirmations do not update local annotations", async () => {
  await assert.rejects(
    setClientTransactionNote(
      session,
      transactionId,
      "Café",
      reply({ ...note, transactionId: "other" }),
    ),
  );
  await assert.rejects(
    addClientTransactionTag(session, transactionId, "Café", reply({ ...tag, tag: "autre" })),
  );
  await assert.rejects(
    removeClientTransactionTag(session, transactionId, "Café", reply({ count: 2 })),
  );
  await assert.rejects(
    setClientTransactionCategory(
      session,
      transactionId,
      "Transport",
      reply({
        id: "c",
        transactionId: "other",
        category: "Transport",
        source: "USER",
      }),
    ),
  );
  await assert.rejects(
    listClientTransactionTags(session, reply([{ ...tag, createdAt: "invalid" }])),
  );
});
