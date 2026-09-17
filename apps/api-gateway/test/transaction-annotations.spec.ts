import assert from "node:assert/strict";
import test from "node:test";
import { TransactionNoteService } from "../src/transaction-note/transaction-note.service.js";
import { TransactionTagService } from "../src/transaction-tag/transaction-tag.service.js";

void test("notes and tags authorize posted wallet ownership, including received transactions", async () => {
  for (const kind of ["note", "tag"] as const) {
    let ownership: unknown;
    let write: unknown;
    const model = {
      upsert: (input: unknown) => {
        write = input;
        return Promise.resolve({});
      },
    };
    const db = {
      ledgerEntry: {
        findFirst: (input: unknown) => {
          ownership = input;
          return Promise.resolve({ transactionId: "tx" });
        },
      },
      userTransactionNote: model,
      userTransactionTag: model,
    };
    if (kind === "note")
      await new TransactionNoteService(db as never).set("owner", "tx", "  Cafe\u0301  ");
    else await new TransactionTagService(db as never).add("owner", "tx", "  Cafe\u0301  ");
    assert.deepEqual(ownership, {
      where: {
        transactionId: "tx",
        status: "POSTED",
        transaction: { status: "POSTED" },
        account: { wallet: { ownerUserId: "owner" } },
      },
      select: { transactionId: true },
    });
    assert.match(JSON.stringify(write), /Café/);
  }
});

void test("foreign transactions and whitespace-only annotations cannot cause writes", async () => {
  let writes = 0;
  const db = {
    ledgerEntry: { findFirst: () => Promise.resolve(null) },
    userTransactionNote: {
      upsert: () => {
        writes++;
        return Promise.resolve({});
      },
    },
    userTransactionTag: {
      upsert: () => {
        writes++;
        return Promise.resolve({});
      },
    },
  };
  for (const value of ["  ", "valid"]) {
    await assert.rejects(new TransactionNoteService(db as never).set("owner", "tx", value));
    await assert.rejects(new TransactionTagService(db as never).add("owner", "tx", value));
  }
  assert.equal(writes, 0);
});

void test("tag removal cannot remove another owner's annotation", async () => {
  let query: unknown;
  const service = new TransactionTagService({
    userTransactionTag: {
      deleteMany: (value: unknown) => {
        query = value;
        return Promise.resolve({ count: 0 });
      },
    },
  } as never);
  await service.remove("owner", "tx", " Café ");
  assert.deepEqual(query, { where: { ownerUserId: "owner", transactionId: "tx", tag: "Café" } });
});
