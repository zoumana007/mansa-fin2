import assert from "node:assert/strict";
import test from "node:test";
import { SavingsService } from "../src/savings/savings.service.js";

void test("discovery scopes shared membership and projects no owner secrets or Ledger accounts", async () => {
  let query: unknown;
  const database = {
    clientSavingsVault: {
      findMany: (input: unknown) => {
        query = input;
        return Promise.resolve([
          {
            id: "vault",
            walletId: "wallet",
            ownerUserId: "owner",
            title: "Objectif",
            category: "voyage",
            imageUrl: null,
            targetAmount: 9007199254740993n,
            targetDate: null,
            status: "ACTIVE",
            visibility: "SHARED",
            withdrawalPolicy: "OWNER_APPROVAL",
            requestHash: "private-hash",
            idempotencyKey: "private-key",
            participants: [{ role: "CONTRIBUTOR" }],
            wallet: {
              id: "wallet",
              ledgerAccountId: "private-account",
              currencyCode: "XOF",
              countryCode: "ML",
              environment: "SANDBOX",
            },
          },
        ]);
      },
    },
    ledgerEntry: { groupBy: () => Promise.resolve([]) },
  };
  const service = new SavingsService(
    {
      $transaction: (read: (client: typeof database) => Promise<unknown>, options: unknown) => {
        assert.deepEqual(options, { isolationLevel: "RepeatableRead" });
        return read(database);
      },
    } as never,
    {} as never,
    {} as never,
  );
  const result = await service.list("member");
  const first = result[0];
  assert.ok(first);
  assert.equal(first.accessRole, "CONTRIBUTOR");
  assert.equal(first.targetAmount, "9007199254740993");
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes("private"));
  assert.ok(!serialized.includes("ownerUserId"));
  assert.ok(!serialized.includes("participants"));
  const criteria = JSON.stringify(query);
  assert.ok(criteria.includes('"visibility":"SHARED"'));
  assert.ok(criteria.includes('"userId":"member"'));
  assert.ok(criteria.includes('"status":"ACTIVE"'));
});
