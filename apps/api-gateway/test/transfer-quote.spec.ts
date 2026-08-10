import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

function createService(credits: bigint, debits: bigint) {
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
          { direction: "CREDIT", _sum: { amount: credits } },
          { direction: "DEBIT", _sum: { amount: debits } },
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
