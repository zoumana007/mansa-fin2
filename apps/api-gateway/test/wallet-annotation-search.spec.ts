/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import type { PrismaService } from "../src/database/prisma.service.js";
import { WalletService } from "../src/wallet/wallet.service.js";

test("annotation search is wallet scoped, owner scoped and cursor paginated", async () => {
  let searchQuery: Record<string, unknown> | undefined;
  const prisma = {
    ledgerEntry: {
      findMany: (input: Record<string, unknown>) => {
        searchQuery = input;
        return Promise.resolve([
          {
            id: "11111111-1111-4111-8111-111111111111",
            direction: "DEBIT",
            amount: 1500n,
            fractionalAtoms: 5000,
            currencyCode: "XOF",
            label: "Restaurant",
            reference: null,
            createdAt: new Date("2026-09-18T10:00:00.000Z"),
            transaction: {
              id: "transaction-id",
              type: "PAYMENT",
              description: "Déjeuner",
              effectiveAt: new Date("2026-09-18T10:00:00.000Z"),
              postedAt: new Date("2026-09-18T10:00:00.000Z"),
              businessReference: "payment-reference",
              transactionNotes: [
                { id: "note-id", body: "Équipe", createdAt: new Date(), updatedAt: new Date() },
              ],
              transactionTags: [{ id: "tag-id", tag: "travail", createdAt: new Date() }],
            },
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            direction: "DEBIT",
            amount: 500n,
            currencyCode: "XOF",
            label: "Transport",
            reference: null,
            createdAt: new Date("2026-09-17T10:00:00.000Z"),
            transaction: {
              id: "transaction-id-2",
              type: "PAYMENT",
              description: "Taxi",
              effectiveAt: new Date(),
              postedAt: new Date(),
              businessReference: "payment-reference-2",
              transactionNotes: [],
              transactionTags: [],
            },
          },
        ]);
      },
    },
  } as unknown as PrismaService;
  const service = new WalletService(prisma);
  service.getSelf = () => Promise.resolve({ ledgerAccountId: "owned-account" }) as never;

  const result = await service.searchSelfAnnotations("wallet-id", "owner-id", {
    query: "travail",
    limit: 1,
  });

  assert.equal(result.items.length, 1);
  const item = result.items[0];
  assert.ok(item);
  assert.ok(item.transaction.personalNote);
  assert.equal(item.amount, "1500");
  assert.deepEqual(item.exactAmount, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "3001",
    denominator: "2",
  });
  assert.equal(item.transaction.personalNote.body, "Équipe");
  assert.equal(result.nextCursor, "11111111-1111-4111-8111-111111111111");
  const serialized = JSON.stringify(searchQuery);
  assert.match(serialized, /"accountId":"owned-account"/);
  assert.match(serialized, /"ownerUserId":"owner-id"/);
  assert.match(serialized, /"contains":"travail","mode":"insensitive"/);
  assert.match(serialized, /"take":2/);
});
