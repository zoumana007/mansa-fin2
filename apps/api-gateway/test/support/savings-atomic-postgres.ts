import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../../src/generated/prisma/client.js";
import { SavingsService } from "../../src/savings/savings.service.js";

const url = process.env.SAVINGS_ATOMIC_TEST_URL;
if (!url) throw Error("An isolated PostgreSQL URL is required");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const owner = "11111111-1111-4111-8111-111111111111";
const vaultId = "22222222-2222-4222-8222-222222222222";
const requestId = "33333333-3333-4333-8333-333333333333";
const ruleId = "44444444-4444-4444-8444-444444444444";
const walletId = "55555555-5555-4555-8555-555555555555";
const ledgerId = "66666666-6666-4666-8666-666666666666";
const wallet = {
  id: walletId,
  ledgerAccountId: owner,
  countryCode: "ML",
  currencyCode: "XOF",
  environment: "SANDBOX",
};
const vault = {
  id: vaultId,
  ownerUserId: owner,
  status: "ACTIVE",
  withdrawalPolicy: "OWNER_APPROVAL",
  wallet,
};
let failAudit = false;
let failRuleCommit = false;
let entered: (() => void) | undefined;
let release: Promise<void> | undefined;

// Actual Prisma models/CAS/Serializable transactions. The Ledger seam writes a test
// posting inside that same transaction; this is not a full Ledger accounting test.
function client(database: Prisma.TransactionClient) {
  return {
    clientSavingsVaultWithdrawalRequest: database.clientSavingsVaultWithdrawalRequest,
    clientSavingsRule: {
      findFirst: database.clientSavingsRule.findFirst.bind(database.clientSavingsRule),
      findUniqueOrThrow: database.clientSavingsRule.findUniqueOrThrow.bind(
        database.clientSavingsRule,
      ),
      updateMany: database.clientSavingsRule.updateMany.bind(database.clientSavingsRule),
      update: (args: Prisma.ClientSavingsRuleUpdateArgs) => {
        if (failRuleCommit) throw Error("Injected cursor write failure");
        return database.clientSavingsRule.update(args);
      },
    },
    clientSavingsRuleRun: database.clientSavingsRuleRun,
    clientSavingsVault: database.clientSavingsVault,
    wallet: { findFirst: () => Promise.resolve(wallet) },
    ledgerEntry: {
      groupBy: () =>
        Promise.resolve([{ direction: "CREDIT", _sum: { amount: 999999999999999999n } }]),
    },
    ledgerTransaction: {
      findUnique: async ({
        where,
      }: {
        where: { environment_createdByUserId_idempotencyKey: { idempotencyKey: string } };
      }) => {
        const rows = await database.$queryRaw<
          { id: string }[]
        >`SELECT id FROM test_postings WHERE key=${where.environment_createdByUserId_idempotencyKey.idempotencyKey}`;
        return rows[0] ?? null;
      },
    },
    accessAudit: {
      create: async () => {
        if (failAudit) throw Error("Injected audit failure");
        await database.$executeRaw`INSERT INTO test_audits DEFAULT VALUES`;
        return {};
      },
    },
    $executeRaw: database.$executeRaw.bind(database),
  };
}
const service = new SavingsService(
  {
    clientSavingsVault: { findFirst: () => Promise.resolve(vault) },
    clientSavingsRule: {
      findMany: () =>
        prisma.clientSavingsRule.findMany({
          where: { status: "ACTIVE", nextExecutionAt: { lte: new Date() } },
        }),
      findFirst: async ({ where }: { where: Prisma.ClientSavingsRuleWhereInput }) => {
        const rule = await prisma.clientSavingsRule.findFirst({
          where,
          include: { runs: { orderBy: { scheduledAt: "asc" }, take: 1 } },
        });
        return rule === null ? null : { ...rule, vault, sourceWallet: wallet };
      },
    },
    $transaction: (
      callback: (db: ReturnType<typeof client>) => Promise<unknown>,
      options: { isolationLevel: "Serializable" },
    ) => prisma.$transaction((db) => callback(client(db)), options),
  } as never,
  {
    evaluate: () =>
      Promise.resolve({ allowed: true, servicingEnabled: true, newOperationsEnabled: true }),
  } as never,
  {
    postTransactionWithClient: async (
      db: ReturnType<typeof client>,
      input: { idempotencyKey: string; entries: { amount: string }[] },
    ) => {
      assert.equal(input.entries[0]?.amount, "9007199254740993");
      await db.$executeRaw`INSERT INTO test_postings(id,key,amount) VALUES(${ledgerId}::uuid,${input.idempotencyKey},${input.entries[0].amount}::bigint)`;
      entered?.();
      if (release) await release;
      return { id: ledgerId, status: "POSTED" };
    },
  } as never,
);

async function reset() {
  await prisma.$executeRawUnsafe(
    "TRUNCATE test_postings,test_audits,client_savings_rules,client_savings_rule_runs,client_savings_vault_withdrawal_requests",
  );
  await prisma.$executeRaw`INSERT INTO client_savings_vault_withdrawal_requests(id,vault_id,requester_user_id,destination_wallet_id,amount) VALUES(${requestId}::uuid,${vaultId}::uuid,${owner}::uuid,${walletId}::uuid,9007199254740993)`;
  await prisma.$executeRaw`INSERT INTO client_savings_rules(id,vault_id,source_wallet_id,amount,next_execution_at) VALUES(${ruleId}::uuid,${vaultId}::uuid,${walletId}::uuid,9007199254740993,'2020-01-31T12:00:00Z')`;
}
async function postingCount() {
  return (await prisma.$queryRaw<{ count: bigint }[]>`SELECT count(*) FROM test_postings`)[0]
    ?.count;
}
try {
  // Minimal isolated tables retain model types, columns, uniqueness and row locks.
  for (const sql of [
    `CREATE TYPE "ClientSavingsVaultWithdrawalRequestStatus" AS ENUM ('PENDING','APPROVED','REJECTED','EXECUTED','CANCELLED')`,
    `CREATE TYPE "ClientSavingsRuleStatus" AS ENUM ('ACTIVE','PAUSED','COMPLETED')`,
    `CREATE TYPE "ClientSavingsRuleFrequency" AS ENUM ('WEEKLY','MONTHLY','CUSTOM_DAYS')`,
    `CREATE TYPE "ClientSavingsRuleRunStatus" AS ENUM ('PROCESSING','COMPLETED','FAILED')`,
    `CREATE TYPE "ClientSavingsVaultStatus" AS ENUM ('ACTIVE','PAUSED','ARCHIVED')`,
    `CREATE TYPE "ClientSavingsVaultWithdrawalPolicy" AS ENUM ('FREE','OWNER_APPROVAL')`,
    `CREATE TABLE client_savings_vaults(id uuid PRIMARY KEY, owner_user_id uuid, status "ClientSavingsVaultStatus" DEFAULT 'ACTIVE',withdrawal_policy "ClientSavingsVaultWithdrawalPolicy" DEFAULT 'OWNER_APPROVAL',updated_at timestamptz DEFAULT now())`,
    `CREATE TABLE client_savings_vault_withdrawal_requests(id uuid PRIMARY KEY,vault_id uuid,requester_user_id uuid,destination_wallet_id uuid,amount bigint,status "ClientSavingsVaultWithdrawalRequestStatus" DEFAULT 'PENDING',decision_reason varchar(280),ledger_transaction_id uuid UNIQUE,idempotency_key text DEFAULT 'test',request_hash char(64) DEFAULT '',decided_at timestamptz,executed_at timestamptz,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now())`,
    `CREATE TABLE client_savings_rules(id uuid PRIMARY KEY,vault_id uuid,source_wallet_id uuid,amount bigint,frequency "ClientSavingsRuleFrequency" DEFAULT 'MONTHLY',interval_days int,next_execution_at timestamptz,ends_at timestamptz,max_occurrences int DEFAULT 1,completed_occurrences int DEFAULT 0,failure_attempts int DEFAULT 0,status "ClientSavingsRuleStatus" DEFAULT 'ACTIVE',idempotency_key text DEFAULT 'test',request_hash char(64) DEFAULT '',created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now())`,
    `CREATE TABLE client_savings_rule_runs(id uuid PRIMARY KEY,rule_id uuid,scheduled_at timestamptz,status "ClientSavingsRuleRunStatus" DEFAULT 'PROCESSING',ledger_transaction_id uuid UNIQUE,failure_code varchar(100),failure_message varchar(280),completed_at timestamptz,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),UNIQUE(rule_id,scheduled_at))`,
    `CREATE TABLE test_postings(id uuid PRIMARY KEY,key text UNIQUE,amount bigint)`,
    `CREATE TABLE test_audits(id bigserial PRIMARY KEY)`,
  ])
    await prisma.$executeRawUnsafe(sql);
  await prisma.$executeRaw`INSERT INTO client_savings_vaults(id,owner_user_id) VALUES(${vaultId}::uuid,${owner}::uuid)`;

  await reset();
  const decisions = await Promise.allSettled(
    [true, true, false].map((approved) =>
      service.decideWithdrawal(owner, vaultId, requestId, { approved }),
    ),
  );
  assert.equal(decisions.filter((d) => d.status === "fulfilled").length, 1);
  const decided = await prisma.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
    where: { id: requestId },
  });
  assert.equal(await postingCount(), decided.status === "EXECUTED" ? 1n : 0n);

  await reset();
  failAudit = true;
  await assert.rejects(service.decideWithdrawal(owner, vaultId, requestId, { approved: true }));
  failAudit = false;
  assert.equal(await postingCount(), 0n);
  assert.equal(
    (
      await prisma.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
        where: { id: requestId },
      })
    ).status,
    "PENDING",
  );

  await reset();
  await Promise.all([service.runDueRules(), service.runDueRules(), service.runDueRules()]);
  assert.equal(await postingCount(), 1n);
  assert.equal(
    (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: ruleId } }))
      .completedOccurrences,
    1,
  );
  assert.equal(await prisma.clientSavingsRuleRun.count({ where: { status: "COMPLETED" } }), 1);

  await reset();
  failRuleCommit = true;
  await service.runDueRules();
  failRuleCommit = false;
  assert.equal(await postingCount(), 0n);
  const failedRule = await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: ruleId } });
  assert.equal(failedRule.completedOccurrences, 0);
  assert.equal(failedRule.status, "PAUSED");
  assert.equal(await prisma.clientSavingsRuleRun.count({ where: { status: "COMPLETED" } }), 0);
  assert.equal(
    await prisma.clientSavingsRuleRun.count({
      where: { status: "FAILED", failureCode: "EXECUTION_REJECTED" },
    }),
    1,
  );

  await reset();
  await prisma.clientSavingsRule.update({ where: { id: ruleId }, data: { maxOccurrences: null } });
  let unlock!: () => void;
  release = new Promise<void>((resolve) => {
    unlock = resolve;
  });
  const postingStarted = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const worker = service.runDueRules();
  await postingStarted;
  const pause = service.setRuleStatus(owner, vaultId, ruleId, { status: "PAUSED" });
  unlock();
  await worker;
  await pause.catch(() => undefined); // Serializable conflict is an explicit retry, never a false success.
  release = undefined;
  entered = undefined;
  await service.setRuleStatus(owner, vaultId, ruleId, { status: "PAUSED" });
  assert.equal(await postingCount(), 1n);
  assert.equal(
    (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: ruleId } }))
      .completedOccurrences,
    1,
  );
  assert.equal(
    (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: ruleId } })).status,
    "PAUSED",
  );

  await reset();
  await service.setRuleStatus(owner, vaultId, ruleId, { status: "PAUSED" });
  await service.runDueRules();
  assert.equal(await postingCount(), 0n);
  assert.equal(
    (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: ruleId } })).status,
    "PAUSED",
  );
  for (const exhausted of [false, true]) {
    await reset();
    await prisma.clientSavingsRule.update({
      where: { id: ruleId },
      data: exhausted ? { completedOccurrences: 1 } : { endsAt: new Date("2020-01-01T00:00:00Z") },
    });
    await service.runDueRules();
    assert.equal(await postingCount(), 0n);
    assert.equal(
      (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: ruleId } })).status,
      "PAUSED",
    );
  }
} finally {
  await prisma.$disconnect();
}
