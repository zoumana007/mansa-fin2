import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("multi-vault migration preserves data and replaces only global wallet uniqueness", async () => {
  const sql = await readFile(
    new URL(
      "../../../database/prisma/migrations/20270107000000_allow_multiple_savings_wallets/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const schema = await readFile(
    new URL("../../../database/prisma/schema.prisma", import.meta.url),
    "utf8",
  );
  assert.match(sql, /BEGIN;[\s\S]*COMMIT;/);
  assert.match(sql, /LOCK TABLE "wallets" IN SHARE ROW EXCLUSIVE MODE/);
  assert.match(sql, /WHERE "type" <> 'SAVINGS'::"WalletType"/);
  assert.ok(
    sql.indexOf('CREATE UNIQUE INDEX "wallets_non_savings_owner_context_key"') <
      sql.indexOf('DROP INDEX "wallets_owner_type_owner_id_type_currency_code_environment_key"'),
  );
  assert.doesNotMatch(
    sql.replace(/--[^\n]*/g, ""),
    /\b(?:DELETE|TRUNCATE|UPDATE|DROP\s+TABLE|ALTER\s+TABLE)\b/i,
  );
  const wallet = /model Wallet \{([\s\S]*?)\n\}/.exec(schema)?.[1];
  assert.ok(wallet);
  assert.match(wallet, /ledgerAccountId\s+String\s+@unique/);
  assert.match(
    wallet,
    /@@index\(\[ownerType, ownerId, type, currencyCode, environment\], map: "wallets_owner_context_idx"\)/,
  );
  assert.doesNotMatch(
    wallet,
    /@@unique\(\[ownerType, ownerId, type, currencyCode, environment\]\)/,
  );
  assert.match(schema, /walletId\s+String\s+@unique\s+@map\("wallet_id"\)/);
});
