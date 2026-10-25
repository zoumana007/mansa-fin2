import { ConflictException } from "@nestjs/common";
import { ledgerPostingRequestHash, type LedgerPostingInput } from "../ledger/ledger.service.js";

export interface SavingsMovementWallet {
  ledgerAccountId: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

export function savingsMovementPosting(
  vault: { id: string; wallet: SavingsMovementWallet },
  other: SavingsMovementWallet,
  amount: bigint,
  key: string,
  type: string,
  description: string,
  withdraw: boolean,
  effectiveAt: Date,
): LedgerPostingInput {
  return {
    journalCode: "GENERAL",
    type,
    businessReference: vault.id,
    idempotencyKey: key,
    currencyCode: vault.wallet.currencyCode,
    countryCode: vault.wallet.countryCode,
    environment: vault.wallet.environment,
    description,
    correlationId: vault.id,
    source: "savings-service",
    effectiveAt: effectiveAt.toISOString(),
    metadata: { savingsVaultId: vault.id },
    entries: [
      {
        accountId: (withdraw ? vault.wallet : other).ledgerAccountId,
        direction: "DEBIT",
        amount: amount.toString(),
        label: description,
      },
      {
        accountId: (withdraw ? other : vault.wallet).ledgerAccountId,
        direction: "CREDIT",
        amount: amount.toString(),
        label: description,
      },
    ],
  };
}

interface MovementEvidence {
  id: string;
  status: string;
  createdByUserId: string | null;
  requestHash: string;
  type: string;
  businessReference: string | null;
  currencyCode: string;
  countryCode: string;
  environment: string;
  source: string;
  precisionVersion: number;
  effectiveAt: Date;
  postedAt: Date | null;
  idempotencyKey: string;
  description: string;
  correlationId: string | null;
  journal: { code: string };
  entries: {
    accountId: string;
    direction: string;
    amount: bigint;
    fractionalAtoms: number;
    status: string;
    currencyCode: string;
    sequence: number;
  }[];
}

/** Verify both original request binding and actual committed entries, not merely a key. */
export function confirmedSavingsMovementReplay(
  value: MovementEvidence,
  expected: LedgerPostingInput,
  actor: string,
) {
  if (
    value.status !== "POSTED" ||
    value.postedAt === null ||
    value.journal.code !== expected.journalCode ||
    value.idempotencyKey !== expected.idempotencyKey ||
    value.description !== expected.description ||
    value.correlationId !== expected.correlationId ||
    value.createdByUserId !== actor ||
    value.precisionVersion !== 1 ||
    value.type !== expected.type ||
    value.businessReference !== expected.businessReference ||
    value.currencyCode !== expected.currencyCode ||
    value.countryCode !== expected.countryCode ||
    value.environment !== expected.environment ||
    value.source !== "savings-service" ||
    value.requestHash !== ledgerPostingRequestHash(expected) ||
    value.entries.length !== 2 ||
    value.entries.some((entry, index) => {
      const wanted = expected.entries[index];
      return (
        wanted === undefined ||
        entry.status !== "POSTED" ||
        entry.accountId !== wanted.accountId ||
        entry.direction !== wanted.direction ||
        entry.amount.toString() !== wanted.amount ||
        entry.fractionalAtoms !== 0 ||
        entry.currencyCode !== expected.currencyCode ||
        entry.sequence !== index + 1
      );
    })
  )
    throw new ConflictException(
      "Savings movement requires reconciliation or its replay key conflicts",
    );
  return { id: value.id, status: "POSTED" as const };
}
