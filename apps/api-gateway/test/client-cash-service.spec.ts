import assert from "node:assert/strict";
import test from "node:test";

import { ClientCashService } from "../src/agent/client-cash.service.js";

test("client cash directory exposes only active public agent fields for the owned wallet context", async () => {
  const prisma = {
    wallet: {
      findFirst: async () => ({
        id: "11111111-1111-4111-8111-111111111111",
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "production",
        status: "ACTIVE",
      }),
    },
    cashAgent: {
      findMany: async () => [
        {
          publicReference: "agt_public_1",
          type: "STANDARD",
          status: "ACTIVE",
          countryCode: "ML",
          activatedAt: new Date("2026-09-01T00:00:00.000Z"),
        },
      ],
    },
  };
  const agents = { quoteFee: async () => { throw new Error("unused"); } };
  const service = new ClientCashService(prisma as never, agents as never);

  const result = await service.listVisibleAgents("user-1", "11111111-1111-4111-8111-111111111111");
  assert.equal(result.agents.length, 1);
  assert.equal(result.agents[0]?.publicReference, "agt_public_1");
  assert.equal(result.agents[0]?.address, null);
  assert.equal(result.locationDataAvailable, false);
  assert.equal("floatAccounts" in (result.agents[0] ?? {}), false);
});

test("client cash fee quote derives country currency and environment from the owned wallet", async () => {
  const prisma = {
    wallet: {
      findFirst: async () => ({
        id: "11111111-1111-4111-8111-111111111111",
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "production",
        status: "ACTIVE",
      }),
    },
    cashAgent: { findMany: async () => [] },
  };
  let feeInput: unknown = null;
  const agents = {
    quoteFee: async (input: unknown) => {
      feeInput = input;
      return {
        operationType: "WITHDRAWAL",
        currencyCode: "XOF",
        amount: "10000",
        feeAmount: "100",
        agentCommissionAmount: "50",
        mansaRevenueAmount: "50",
        totalCustomerDebit: "10100",
        ruleVersion: 3,
        effectiveFrom: new Date("2026-09-01T00:00:00.000Z"),
        effectiveTo: null,
      };
    },
  };
  const service = new ClientCashService(prisma as never, agents as never);

  const quote = await service.quoteFee("user-1", {
    walletId: "11111111-1111-4111-8111-111111111111",
    operationType: "WITHDRAWAL",
    amount: "10000",
  });

  assert.deepEqual(feeInput, {
    operationType: "WITHDRAWAL",
    amount: "10000",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "production",
  });
  assert.equal(quote.totalCustomerDebit, "10100");
  assert.equal("agentCommissionAmount" in quote, false);
  assert.equal("mansaRevenueAmount" in quote, false);
});
