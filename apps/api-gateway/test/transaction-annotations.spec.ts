import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TransactionNoteService } from "../src/transaction-note/transaction-note.service.js";
import { TransactionTagService } from "../src/transaction-tag/transaction-tag.service.js";

void test("notes and tags authorize posted wallet ownership, including received transactions", async () => {
  for (const kind of ["note", "tag"] as const) {
    let ownership: unknown;
    let write: unknown;
    const model = {
      findUnique: () => Promise.resolve(null),
      upsert: (input: unknown) => {
        write = input;
        return Promise.resolve({ id: `${kind}-id` });
      },
      create: (input: unknown) => {
        write = input;
        return Promise.resolve({ id: `${kind}-id` });
      },
    };
    const db = {
      $transaction: (operation: (transaction: unknown) => unknown) => operation(db),
      ledgerEntry: {
        findFirst: (input: unknown) => {
          ownership = input;
          return Promise.resolve({ transactionId: "tx" });
        },
      },
      userTransactionNote: model,
      userTransactionTag: model,
      userTransactionAnnotationAudit: { create: () => Promise.resolve({}) },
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
    $transaction: (operation: (transaction: unknown) => unknown) => operation(db),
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
    $transaction: (operation: (transaction: unknown) => unknown) =>
      operation({
        userTransactionTag: {
          findFirst: () => Promise.resolve({ id: "tag-id", tag: "Café" }),
          deleteMany: (value: unknown) => {
            query = value;
            return Promise.resolve({ count: 1 });
          },
        },
        userTransactionAnnotationAudit: { create: () => Promise.resolve({}) },
      }),
    userTransactionTag: {
      deleteMany: (value: unknown) => {
        query = value;
        return Promise.resolve({ count: 0 });
      },
    },
  } as never);
  await service.remove("owner", "tx", " Café ");
  assert.deepEqual(query, {
    where: { id: "tag-id", ownerUserId: "owner", transactionId: "tx", tag: "Café" },
  });
});

void test("annotation writes and removals create immutable audit evidence atomically", async () => {
  const audits: unknown[] = [];
  const notes = {
    findUnique: () =>
      Promise.resolve({
        id: "note-id",
        transactionId: "tx",
        body: "Avant",
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    upsert: () =>
      Promise.resolve({
        id: "note-id",
        transactionId: "tx",
        body: "Après",
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
  };
  const db = {
    $transaction: (operation: (transaction: unknown) => unknown, options: unknown) => {
      assert.deepEqual(options, { isolationLevel: "Serializable" });
      return operation(db);
    },
    ledgerEntry: { findFirst: () => Promise.resolve({ transactionId: "tx" }) },
    userTransactionNote: notes,
    userTransactionAnnotationAudit: {
      create: (input: unknown) => {
        audits.push(input);
        return Promise.resolve({});
      },
    },
  };
  await new TransactionNoteService(db as never).set("owner", "tx", "Après");
  assert.deepEqual(audits, [
    {
      data: {
        ownerUserId: "owner",
        transactionId: "tx",
        annotationId: "note-id",
        annotationType: "NOTE",
        action: "UPDATED",
        previousValueHash: "a6594f80458a068ce74e5f9400e0a5da1f7e46d983a603e82a31d5aa4d116bb2",
        newValueHash: "6f0f4bbdb64a336bb08b0537cb32f82164ad95879da7d4699c8cd0f95242a5ce",
      },
    },
  ]);
});

void test("annotation audit migration is append-only and database constrained", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20261015000000_add_transaction_annotation_audit/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /annotation_type.*NOTE.*TAG/s);
  assert.match(migration, /action.*CREATED.*UPDATED.*REMOVED/s);
  assert.match(migration, /previous_value_hash.*new_value_hash/s);
  assert.doesNotMatch(migration, /"previous_value"|"new_value"/);
  assert.match(migration, /BEFORE UPDATE/);
  assert.match(migration, /BEFORE DELETE/);
  assert.match(migration, /records are immutable/);
});
