import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

function createService(credits: bigint, debits: bigint, fractions = { credit: 0, debit: 0 }) {
  const prisma = {
    kycProfile: {
      findUnique: () => Promise.resolve({ status: "APPROVED", expiresAt: null }),
    },
    wallet: {
      findFirst: () =>
        Promise.resolve({
          id: "00000000-0000-4000-8000-000000000001",
          publicReference: "wal_sender",
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
          status: "ACTIVE",
          ledgerAccountId: "ledger-account-id",
        }),
    },
    userProfile: {
      findFirst: () =>
        Promise.resolve({
          userId: "recipient-user-id",
          mansaIdentifier: "mansa_recipient",
          username: "recipient",
          firstName: "Aminata",
          lastName: "Camara",
          user: {
            kycProfile: { status: "APPROVED", level: "LEVEL_2", expiresAt: null },
            wallets: [{ id: "recipient-wallet-id" }],
          },
        }),
    },
    ledgerEntry: {
      groupBy: () =>
        Promise.resolve([
          { direction: "CREDIT", _sum: { amount: credits, fractionalAtoms: fractions.credit } },
          { direction: "DEBIT", _sum: { amount: debits, fractionalAtoms: fractions.debit } },
        ]),
    },
    p2pLimitRule: {
      findMany: () =>
        Promise.resolve([
          {
            id: "p2p-rule-id",
            version: 1,
            minimumAmount: 1n,
            maximumAmount: 10_000n,
            minimumKycLevel: "LEVEL_0",
            dailyAmountLimit: null,
            weeklyAmountLimit: null,
            monthlyAmountLimit: null,
          },
        ]),
    },
    payOperatingContext: {
      findMany: () =>
        Promise.resolve([
          {
            methodCapabilities: [
              {
                enabled: true,
                countryReady: true,
                legalReady: true,
                complianceReady: true,
                riskReady: true,
                pricingReady: true,
                providerReady: true,
              },
            ],
            pricingRules: [
              {
                id: "pricing-rule-id",
                version: 1,
                fixedFeeAmount: 0n,
                variableFeeBps: 0,
                minimumFeeAmount: null,
                maximumFeeAmount: null,
                taxBps: 0,
                mansaCommissionBps: 0,
                merchantCommissionBps: 0,
                partnerCommissionBps: 0,
              },
            ],
            transferPricingLedgerBinding: {
              feeRevenueLedgerAccountId: "fee-ledger-account-id",
              taxLedgerAccountId: null,
              commissionLedgerAccountId: null,
            },
          },
        ]),
    },
  };
  return new TransferService(prisma as never, {} as never);
}

void test("transfer quote exposes a masked recipient and creates no financial operation", async () => {
  const service = createService(10_000n, 2_000n);

  const quote = await service.quoteMansa(
    {
      senderWalletId: "00000000-0000-4000-8000-000000000001",
      recipientHandle: "RECIPIENT",
      amount: "5000",
    },
    "sender-user-id",
  );

  assert.deepEqual(quote.recipient, {
    mansaIdentifier: "mansa_recipient",
    username: "recipient",
    firstName: "Aminata",
    lastNameMasked: "C*****",
    verified: true,
    verificationLevel: "LEVEL_2",
  });
  assert.equal(quote.senderWallet.availableBalance, "8000");
  assert.equal(quote.feeAmount, "0");
  assert.equal(quote.totalDebit, "5000");
  assert.equal(quote.canProceed, true);
  assert.doesNotMatch(
    JSON.stringify(quote),
    /recipient-user-id|recipient-wallet-id|ledger-account-id/,
  );
});

void test("transfer quote reports insufficient balance without creating a debit", async () => {
  const quote = await createService(4_000n, 1_000n).quoteMansa(
    {
      senderWalletId: "00000000-0000-4000-8000-000000000001",
      recipientHandle: "recipient",
      amount: "5000",
    },
    "sender-user-id",
  );

  assert.equal(quote.senderWallet.availableBalance, "3000");
  assert.equal(quote.canProceed, false);
});

void test("transfer quote counts accumulated fractions without presenting a half-unit as a whole spendable unit", async () => {
  const input = {
    senderWalletId: "00000000-0000-4000-8000-000000000001",
    recipientHandle: "recipient",
    amount: "1",
  };
  const carried = await createService(0n, 0n, { credit: 10000, debit: 0 }).quoteMansa(
    input,
    "sender-user-id",
  );
  assert.equal(carried.canProceed, true);
  assert.equal(carried.senderWallet.availableBalance, "1");
  assert.deepEqual(carried.senderWallet.exactAccountingBalance, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "1",
    denominator: "1",
  });
  const half = await createService(1n, 0n, { credit: 0, debit: 5000 }).quoteMansa(
    input,
    "sender-user-id",
  );
  assert.equal(half.canProceed, false);
  assert.equal(half.senderWallet.availableBalance, "0");
  assert.deepEqual(half.senderWallet.exactAccountingBalance, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "1",
    denominator: "2",
  });
});
