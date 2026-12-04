import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { BadRequestException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

const migration = new URL(
  "../../../database/prisma/migrations/20261104000000_add_expense_groups/migration.sql",
  import.meta.url,
);

void test("expense groups are additive and preserve share history", async () => {
  const sql = await readFile(migration, "utf8");

  assert.match(sql, /CREATE TABLE "expense_groups"/);
  assert.match(sql, /CREATE TABLE "expense_group_members"/);
  assert.match(sql, /ADD COLUMN "expense_group_id" UUID/);
  assert.doesNotMatch(sql, /DELETE FROM|TRUNCATE|DROP TABLE/i);
});

void test("an expense group rejects duplicate member handles before resolving profiles", async () => {
  const service = new TransferService({} as never, {} as never);

  await assert.rejects(
    service.createExpenseGroup(
      {
        name: "Colocation Bamako",
        countryCode: "ML",
        environment: "test",
        memberHandles: ["amina", "AMINA"],
      },
      "user-id",
    ),
    (error: unknown) => error instanceof BadRequestException,
  );
});

void test("creation returns public members and refuses two aliases for the same account", async () => {
  const member = {
    userId: "member",
    username: "amina",
    mansaIdentifier: "mansa_amina",
    firstName: "Amina",
  };
  let writes = 0;
  const service = new TransferService(
    {
      userProfile: { findMany: () => Promise.resolve([member]) },
      $transaction: (run: (database: unknown) => Promise<unknown>) =>
        run({
          expenseGroup: {
            create: () => {
              writes++;
              return Promise.resolve({ id: "group", publicReference: "exg_group" });
            },
          },
        }),
    } as never,
    {} as never,
  );
  const input = {
    name: "Voyage",
    countryCode: "ML",
    environment: "test",
    memberHandles: ["AMINA"],
  };
  assert.deepEqual((await service.createExpenseGroup(input, "owner")).members, [
    { role: "MEMBER", firstName: "Amina", mansaIdentifier: "mansa_amina" },
  ]);
  await assert.rejects(
    service.createExpenseGroup({ ...input, memberHandles: ["amina", "mansa_amina"] }, "owner"),
    /unique/u,
  );
  assert.equal(writes, 1);
});
