import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ValidationPipe } from "@nestjs/common";
import { PostLedgerTransactionDto } from "../src/ledger/dto/ledger.dto.js";

void test("public Ledger validation cannot activate precision 2 or inject fractional entry fields", async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const payload = {
    journalCode: "GENERAL",
    type: "TEST_ENTRY",
    idempotencyKey: "legacy-validation-test",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    description: "Ordinary whole unit entry",
    source: "TEST",
    effectiveAt: "2026-01-01T00:00:00.000Z",
    entries: [
      {
        accountId: "00000000-0000-4000-8000-000000000001",
        direction: "DEBIT",
        amount: "1",
        label: "Debit",
      },
      {
        accountId: "00000000-0000-4000-8000-000000000002",
        direction: "CREDIT",
        amount: "1",
        label: "Credit",
      },
    ],
  };
  const metadata = { type: "body" as const, metatype: PostLedgerTransactionDto };
  const legacy: unknown = await pipe.transform(payload, metadata);
  assert.ok(legacy instanceof PostLedgerTransactionDto);
  await assert.rejects(
    pipe.transform({ ...payload, precisionVersion: 2 }, metadata),
    /Bad Request/,
  );
  await assert.rejects(
    pipe.transform(
      { ...payload, entries: payload.entries.map((row) => ({ ...row, fractionalAtoms: 5000 })) },
      metadata,
    ),
    /Bad Request/,
  );
  await assert.rejects(
    pipe.transform(
      { ...payload, entries: payload.entries.map((row) => ({ ...row, amount: "0" })) },
      metadata,
    ),
    /Bad Request/,
  );
});
