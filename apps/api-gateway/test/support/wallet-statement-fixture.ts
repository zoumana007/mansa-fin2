import type { WalletStatementSnapshot } from "../../src/financial-document/wallet-statement-policy.js";

export function walletStatementFixture(count = 40): WalletStatementSnapshot {
  let balance = -5000n;
  const lines = Array.from({ length: count }, (_, index) => {
    balance += 505000n;
    return {
      entryId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      direction: "CREDIT" as const,
      amountAtoms: "505000",
      balanceAtoms: balance.toString(),
      effectiveAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
      postedAt: "2026-02-01T00:00:00.000Z",
    };
  });
  return {
    kind: "WALLET_LEDGER_STATEMENT_V1",
    version: 1,
    templateVersion: "wallet-csv-v1",
    requestHash: "a".repeat(64),
    walletId: "00000000-0000-4000-8000-000000000001",
    userId: "00000000-0000-4000-8000-000000000002",
    currencyCode: "XOF",
    currencyDigits: 0,
    countryCode: "ML",
    environment: "SANDBOX",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-02-01T00:00:00.000Z",
    capturedAt: "2026-10-01T00:00:00.000Z",
    openingAtoms: "-5000",
    closingAtoms: balance.toString(),
    creditAtoms: (BigInt(count) * 505000n).toString(),
    debitAtoms: "0",
    lines,
  };
}
