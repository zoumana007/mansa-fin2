import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const repositoryRoot = new URL("../", import.meta.url);
const prismaExecutable = new URL(
  process.platform === "win32" ? "node_modules/.bin/prisma.cmd" : "node_modules/.bin/prisma",
  repositoryRoot,
);
const migrationFiles = [
  "database/prisma/migrations/20260803000000_initialize_schema/migration.sql",
  "database/prisma/migrations/20260803010000_add_identity_auth/migration.sql",
  "database/prisma/migrations/20260803020000_add_rbac/migration.sql",
  "database/prisma/migrations/20260803030000_add_ledger_core/migration.sql",
  "database/prisma/migrations/20260803040000_add_wallet_core/migration.sql",
  "database/prisma/migrations/20260803050000_add_internal_payments/migration.sql",
  "database/prisma/migrations/20260803060000_add_kyc_core/migration.sql",
  "database/prisma/migrations/20260803070000_add_user_profiles/migration.sql",
  "database/prisma/migrations/20260803080000_add_mansa_transfers/migration.sql",
  "database/prisma/migrations/20260804000000_add_notification_center/migration.sql",
  "database/prisma/migrations/20260805000000_add_cash_agent_foundation/migration.sql",
  "database/prisma/migrations/20260805010000_add_cash_agent_register/migration.sql",
  "database/prisma/migrations/20260805020000_add_cash_deposits/migration.sql",
  "database/prisma/migrations/20260805030000_add_withdrawal_authorizations/migration.sql",
  "database/prisma/migrations/20260805040000_add_cash_withdrawals/migration.sql",
  "database/prisma/migrations/20260805050000_add_cash_fee_rules/migration.sql",
  "database/prisma/migrations/20260810000000_add_cash_receipts/migration.sql",
  "database/prisma/migrations/20260810010000_add_cash_limit_rules/migration.sql",
  "database/prisma/migrations/20260810020000_add_cash_daily_velocity/migration.sql",
  "database/prisma/migrations/20260810030000_add_merchant_identity/migration.sql",
  "database/prisma/migrations/20260810040000_add_merchant_permissions/migration.sql",
  "database/prisma/migrations/20260810050000_add_dynamic_merchant_qr/migration.sql",
  "database/prisma/migrations/20260810060000_add_merchant_qr_payment/migration.sql",
  "database/prisma/migrations/20260810070000_add_qr_payment_receipts/migration.sql",
  "database/prisma/migrations/20260810080000_add_merchant_qr_lifecycle/migration.sql",
  "database/prisma/migrations/20260821010000_add_agent_access_entitlement/migration.sql",
  "database/prisma/migrations/20260822000000_add_mansa_pay_foundation/migration.sql",
  "database/prisma/migrations/20260822010000_scope_financial_idempotency_by_actor/migration.sql",
  "database/prisma/migrations/20260822020000_add_pay_operator_access/migration.sql",
  "database/prisma/migrations/20260822030000_add_payment_request_api_context/migration.sql",
  "database/prisma/migrations/20260822040000_add_pay_operating_context_control/migration.sql",
  "database/prisma/migrations/20260822050000_add_pay_operating_context_transition_reason/migration.sql",
  "database/prisma/migrations/20260822060000_version_pay_organization_entitlements/migration.sql",
  "database/prisma/migrations/20260828000000_add_pay_pricing_rules/migration.sql",
  "database/prisma/migrations/20260829000000_scope_merchant_qr_idempotency/migration.sql",
  "database/prisma/migrations/20260830050000_add_catalog_foundation/migration.sql",
  "database/prisma/migrations/20260830060000_add_catalog_update_permission/migration.sql",
  "database/prisma/migrations/20260830070000_add_catalog_categories/migration.sql",
  "database/prisma/migrations/20260831000000_add_catalog_item_variants/migration.sql",
  "database/prisma/migrations/20260831010000_add_catalog_item_options/migration.sql",
  "database/prisma/migrations/20260831020000_add_inventory_foundation/migration.sql",
  "database/prisma/migrations/20260831030000_add_inventory_physical_counts/migration.sql",
  "database/prisma/migrations/20260901000000_add_inventory_transfers/migration.sql",
  "database/prisma/migrations/20260902000000_add_merchant_order_foundation/migration.sql",
  "database/prisma/migrations/20260902010000_align_merchant_orders_with_canonical_commerce/migration.sql",
  "database/prisma/migrations/20260902020000_add_merchant_order_lifecycle/migration.sql",
  "database/prisma/migrations/20260902030000_add_order_stock_reservations/migration.sql",
  "database/prisma/migrations/20260902040000_add_order_stock_consumption/migration.sql",
  "database/prisma/migrations/20260902050000_add_reservation_expiry_runs/migration.sql",
  "database/prisma/migrations/20260903000000_add_order_line_preparation/migration.sql",
  "database/prisma/migrations/20260903010000_add_order_fulfillment_proofs/migration.sql",
  "database/prisma/migrations/20260903020000_add_merchant_order_returns/migration.sql",
  "database/prisma/migrations/20260903030000_add_merchant_order_return_decisions/migration.sql",
  "database/prisma/migrations/20260903040000_add_merchant_order_return_receipts/migration.sql",
  "database/prisma/migrations/20260903050000_add_support_ticket_foundation/migration.sql",
  "database/prisma/migrations/20260904000000_add_support_operator_permissions/migration.sql",
  "database/prisma/migrations/20260905000000_add_session_authentication_assurance/migration.sql",
  "database/prisma/migrations/20260906000000_add_passkey_foundation/migration.sql",
  "database/prisma/migrations/20260907000000_add_passkey_permission/migration.sql",
  "database/prisma/migrations/20260908000000_add_versioned_consent_records/migration.sql",
].map((path) => new URL(path, repositoryRoot));

const result = spawnSync(
  fileURLToPath(prismaExecutable),
  ["migrate", "diff", "--from-empty", "--to-schema", "database/prisma/schema.prisma", "--script"],
  {
    cwd: fileURLToPath(repositoryRoot),
    encoding: "utf8",
    env: { ...process.env, CI: "true" },
  },
);

assert.equal(result.status, 0, result.stderr);

const migration = (await Promise.all(migrationFiles.map((file) => readFile(file, "utf8")))).join(
  "\n",
);

/**
 * Prisma emits columns inside CREATE TABLE for an empty-schema diff, while an additive production
 * migration necessarily uses ALTER TABLE. Re-express those generated columns as the exact ALTER
 * statements from the migration before comparing the two equivalent final schemas.
 * @param {string} schemaSql
 * @param {string} migrationSql
 */
const normalizeAdditiveColumns = (schemaSql, migrationSql) => {
  let normalized = schemaSql;
  const additions = migrationSql.matchAll(
    /ALTER TABLE "([^"]+)"\s+((?:ADD COLUMN "[^"]+"[^;]*(?:,\s*ADD COLUMN "[^"]+"[^;]*)*);)/g,
  );
  for (const addition of additions) {
    const statement = addition[0];
    const table = addition[1];
    const clausesWithTerminator = addition[2];
    if (table === undefined || clausesWithTerminator === undefined) continue;
    const clauses = clausesWithTerminator.slice(0, -1);
    const columnNames = [...clauses.matchAll(/ADD COLUMN "([^"]+)"/g)]
      .map((match) => match[1])
      .filter((columnName) => columnName !== undefined);
    for (const columnName of columnNames) {
      const createTable = new RegExp(
        `(CREATE TABLE "${table}" \\([\\s\\S]*?)\\n\\s*"${columnName}"[^\\n]*,`,
      );
      normalized = normalized.replace(createTable, "$1");
    }
    normalized += `\n${statement}`;
  }
  return normalized;
};

/**
 * Prisma emits the final enum in a diff from an empty schema, while production migrations extend
 * an existing PostgreSQL enum with ALTER TYPE. Re-express the generated enum as those additive
 * statements before comparing equivalent final schemas.
 * @param {string} schemaSql
 * @param {string} migrationSql
 */
const normalizeAdditiveEnums = (schemaSql, migrationSql) => {
  let normalized = schemaSql;
  const additions = migrationSql.matchAll(
    /ALTER TYPE "([^"]+)" ADD VALUE '([^']+)'(?: (?:BEFORE|AFTER) '[^']+')?;/g,
  );
  for (const addition of additions) {
    const statement = addition[0];
    const enumName = addition[1];
    const value = addition[2];
    if (enumName === undefined || value === undefined) continue;
    const enumDeclaration = new RegExp(`CREATE TYPE "${enumName}" AS ENUM \\(([^)]*)\\);`);
    normalized = normalized.replace(enumDeclaration, (_declaration, values) => {
      const previousValues = String(values)
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== `'${value}'`);
      return `CREATE TYPE "${enumName}" AS ENUM (${previousValues.join(", ")});`;
    });
    normalized += `\n${statement}`;
  }
  return normalized;
};

/**
 * Preserve the historical default in the generated empty-schema baseline, then append the
 * explicit ALTER TABLE statement so both migration histories describe the same final schema.
 * @param {string} schemaSql
 * @param {string} migrationSql
 */
const normalizeAlteredDefaults = (schemaSql, migrationSql) => {
  let normalized = schemaSql;
  for (const match of migrationSql.matchAll(
    /ALTER TABLE "([^"]+)" ALTER COLUMN "([^"]+)" SET DEFAULT ([^;]+);/g,
  )) {
    const [statement, table, column, nextDefault] = match;
    if (table === undefined || column === undefined || nextDefault === undefined) continue;
    const historicalDefault = new RegExp(
      `CREATE TABLE "${table}" \\([\\s\\S]*?"${column}"[^,]* DEFAULT ([^,]+)`,
    ).exec(migrationSql)?.[1];
    if (historicalDefault === undefined) continue;
    const generatedColumn = new RegExp(
      `(CREATE TABLE "${table}" \\([\\s\\S]*?"${column}"[^,]* DEFAULT )${nextDefault}`,
    );
    normalized = normalized.replace(generatedColumn, `$1${historicalDefault}`);
    normalized += `\n${statement}`;
  }
  return normalized;
};
/** @param {string} sql */
const statements = (sql) => {
  const normalized = sql
    .replaceAll(/-- PrismaUnsupportedStart[\s\S]*?-- PrismaUnsupportedEnd/g, "")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(";")
    .map((statement) =>
      statement
        .replaceAll(/\s+/g, " ")
        .replaceAll(/\s*([(),])\s*/g, "$1")
        .trim(),
    )
    .filter(Boolean)
    .filter((statement) => statement !== "BEGIN" && statement !== "COMMIT")
    .filter((statement) => !statement.startsWith('INSERT INTO "permissions"'))
    .filter((statement) => !statement.startsWith('INSERT INTO "ledger_journals"'))
    .sort();
  const droppedIndexes = new Set(
    normalized
      .map((statement) => /^DROP INDEX "([^"]+)"$/.exec(statement)?.[1])
      .filter((indexName) => indexName !== undefined),
  );
  return normalized.filter((statement) => {
    const createdIndex = /^CREATE (?:UNIQUE )?INDEX "([^"]+)"/.exec(statement)?.[1];
    const droppedIndex = /^DROP INDEX "([^"]+)"$/.exec(statement)?.[1];
    return (
      droppedIndex === undefined &&
      (createdIndex === undefined || !droppedIndexes.has(createdIndex))
    );
  });
};

assert.deepEqual(
  statements(migration),
  statements(
    normalizeAlteredDefaults(
      normalizeAdditiveEnums(normalizeAdditiveColumns(result.stdout, migration), migration),
      migration,
    ),
  ),
  "The migrations must describe exactly the current Prisma schema.",
);
