import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

const migration = readFileSync(
  new URL(
    "../database/prisma/migrations/20270107000000_allow_multiple_savings_wallets/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
const setup = `CREATE TYPE "WalletType" AS ENUM ('MAIN','SECONDARY','PROFESSIONAL','SAVINGS','CHILD','STUDENT','INVESTMENT');
CREATE TABLE wallets(id uuid PRIMARY KEY, owner_type text NOT NULL, owner_id text NOT NULL, type "WalletType" NOT NULL,currency_code char(3) NOT NULL,environment text NOT NULL,ledger_account_id uuid UNIQUE NOT NULL,status text NOT NULL DEFAULT 'ACTIVE');
CREATE UNIQUE INDEX wallets_owner_type_owner_id_type_currency_code_environment_key ON wallets(owner_type,owner_id,type,currency_code,environment);
CREATE TABLE vaults(id uuid PRIMARY KEY,wallet_id uuid UNIQUE NOT NULL REFERENCES wallets(id));
INSERT INTO wallets SELECT gen_random_uuid(),'USER','owner',value::"WalletType",'XOF','SANDBOX',gen_random_uuid(),'ACTIVE'
FROM unnest(ARRAY['MAIN','SECONDARY','PROFESSIONAL','SAVINGS','CHILD','STUDENT','INVESTMENT']) value;
INSERT INTO vaults SELECT gen_random_uuid(),id FROM wallets WHERE type='SAVINGS';`;
/** @param {string} type */
const insert = (
  type,
  currency = "XOF",
  environment = "SANDBOX",
  owner = "owner",
  ownerType = "USER",
  status = "ACTIVE",
) =>
  `INSERT INTO wallets VALUES(gen_random_uuid(),'${ownerType}','${owner}','${type}','${currency}','${environment}',gen_random_uuid(),'${status}')`;

void test(
  "wallet upgrade preserves rows and protects singleton contexts while allowing multiple savings",
  {
    skip: process.env.RUN_SAVINGS_MULTI_VAULT_POSTGRES_TEST !== "1",
    timeout: 60000,
  },
  (t) => {
    const db = isolatedPostgres(t);
    db.sql(setup);
    const before = db.sql("SELECT jsonb_agg(to_jsonb(w) ORDER BY id) FROM wallets w;");
    const vaults = db.sql("SELECT jsonb_agg(to_jsonb(v) ORDER BY id) FROM vaults v;");
    assert.throws(
      () => db.sql(insert("SAVINGS")),
      /wallets_owner_type_owner_id_type_currency_code_environment_key/,
    );
    db.sql(migration);
    assert.equal(db.sql("SELECT jsonb_agg(to_jsonb(w) ORDER BY id) FROM wallets w;"), before);
    assert.equal(db.sql("SELECT jsonb_agg(to_jsonb(v) ORDER BY id) FROM vaults v;"), vaults);
    for (const type of ["MAIN", "SECONDARY", "PROFESSIONAL", "CHILD", "STUDENT", "INVESTMENT"]) {
      assert.throws(() => db.sql(insert(type)), /wallets_non_savings_owner_context_key/);
      assert.throws(
        () => db.sql(insert(type, "XOF", "SANDBOX", "owner", "USER", "CLOSED")),
        /wallets_non_savings_owner_context_key/,
      );
    }
    db.sql("UPDATE wallets SET status='CLOSED' WHERE type='MAIN'");
    assert.throws(() => db.sql(insert("MAIN")), /wallets_non_savings_owner_context_key/);
    db.sql(insert("SAVINGS"));
    db.sql(insert("SAVINGS"));
    /** @type {Array<[string, string, string?, string?, string?]>} */
    const contexts = [
      ["MAIN", "EUR"],
      ["MAIN", "XOF", "DEVELOPMENT"],
      ["MAIN", "XOF", "SANDBOX", "other"],
      ["MAIN", "XOF", "SANDBOX", "owner", "MERCHANT"],
    ];
    for (const args of contexts) db.sql(insert(...args));
    assert.throws(
      () => db.sql("INSERT INTO vaults SELECT gen_random_uuid(),wallet_id FROM vaults LIMIT 1"),
      /unique/,
    );
    assert.throws(
      () =>
        db.sql(
          "INSERT INTO wallets SELECT gen_random_uuid(),owner_type,owner_id,type,currency_code,environment,ledger_account_id,status FROM wallets WHERE type='SAVINGS' LIMIT 1",
        ),
      /unique/,
    );
    assert.match(db.sql("SELECT count(*) FROM wallets WHERE type='SAVINGS'"), /\n\s*3\s*\n/);
  },
);

void test(
  "a failed replacement leaves the original wallet uniqueness and rows untouched",
  {
    skip: process.env.RUN_SAVINGS_MULTI_VAULT_POSTGRES_TEST !== "1",
    timeout: 60000,
  },
  (t) => {
    const db = isolatedPostgres(t);
    db.sql(setup);
    const before = db.sql("SELECT jsonb_agg(to_jsonb(w) ORDER BY id) FROM wallets w;");
    db.sql("CREATE INDEX wallets_non_savings_owner_context_key ON wallets(id)");
    assert.throws(() => db.sql(migration), /already exists/);
    assert.equal(db.sql("SELECT jsonb_agg(to_jsonb(w) ORDER BY id) FROM wallets w;"), before);
    assert.throws(
      () => db.sql(insert("MAIN")),
      /wallets_owner_type_owner_id_type_currency_code_environment_key/,
    );
    assert.throws(
      () => db.sql(insert("SAVINGS")),
      /wallets_owner_type_owner_id_type_currency_code_environment_key/,
    );
  },
);
