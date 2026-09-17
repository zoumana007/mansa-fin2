/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import type { PrismaService } from "../src/database/prisma.service.js";
import { WalletService } from "../src/wallet/wallet.service.js";

test("wallet history exposes only the linked operation summary for an owned ledger entry", async () => {
  const prisma = {
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: 1500n } }]),
      findMany: () =>
        Promise.resolve([
          {
            id: "entry-id",
            direction: "CREDIT",
            amount: 1500n,
            currencyCode: "XOF",
            label: "Paiement reçu",
            reference: "entry-reference",
            createdAt: new Date("2026-09-15T10:00:00.000Z"),
            transaction: {
              id: "ledger-transaction-id",
              type: "PAYMENT",
              description: "Paiement Mansa",
              effectiveAt: new Date("2026-09-15T10:00:00.000Z"),
              postedAt: new Date("2026-09-15T10:00:00.000Z"),
              businessReference: "pay_reference",
              payment: {
                publicReference: "pay_reference",
                type: "INTERNAL",
                status: "COMPLETED",
                feeAmount: 25n,
                receipt: { publicReference: "receipt_reference" },
                transfer: null,
              },
            },
          },
        ]),
    },
  } as unknown as PrismaService;
  const service = new WalletService(prisma);
  service.getSelf = () => Promise.resolve({ ledgerAccountId: "owned-account" }) as never;

  const [entry] = await service.getSelfHistory("wallet-id", "owner-id");
  if (entry === undefined) throw new Error("Expected one wallet history entry");

  assert.deepEqual(entry.operation, {
    kind: "PAYMENT",
    reference: "pay_reference",
    status: "COMPLETED",
    feeAmount: "25",
    receiptReference: "receipt_reference",
  });
  assert.equal("payment" in entry.transaction, false);
  assert.equal(entry.accountingBalanceAfter, "1500");
});
