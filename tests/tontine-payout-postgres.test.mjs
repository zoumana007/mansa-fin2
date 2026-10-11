import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// Opt-in: starts its own cluster, never reads DATABASE_URL or uses an existing database.
void test(
  "Tontine payout migration constraints on isolated PostgreSQL",
  {
    skip: process.env.RUN_TONTINE_POSTGRES_TEST !== "1",
    timeout: 120_000,
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "mansa-tontine-pg-"));
    const data = join(root, "data");
    const port = "55439";
    const connection = [
      "-X",
      "-h",
      root,
      "-p",
      port,
      "-U",
      "tontine_test",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ];
    let started = false;
    t.after(() => {
      try {
        if (started)
          execFileSync("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
    execFileSync("initdb", ["-D", data, "-U", "tontine_test", "-A", "trust", "--no-locale"], {
      stdio: "pipe",
    });
    // No TCP listener. The socket and trust-authenticated cluster are private to this mkdtemp directory.
    execFileSync(
      "pg_ctl",
      [
        "-D",
        data,
        "-l",
        join(root, "server.log"),
        "-o",
        `-h '' -k ${root} -p ${port}`,
        "-w",
        "start",
      ],
      { stdio: "pipe" },
    );
    started = true;
    /** @param {string} input */
    const sql = (input) =>
      execFileSync("psql", connection, {
        input,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      });
    // Minimal referenced tables isolate the actual payout migration, not the entire Prisma schema.
    sql(`CREATE TYPE "TontinePayoutStatus" AS ENUM ('PENDING_REVIEW','APPROVED','PROCESSING','PAID','BLOCKED');
    CREATE TABLE users(id UUID PRIMARY KEY);
    CREATE TABLE tontine_rounds(id UUID PRIMARY KEY);
    CREATE TABLE ledger_transactions(id UUID PRIMARY KEY);
    INSERT INTO users VALUES ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
    INSERT INTO tontine_rounds VALUES ('00000000-0000-0000-0000-000000000010'),('00000000-0000-0000-0000-000000000011');
    INSERT INTO ledger_transactions VALUES ('00000000-0000-0000-0000-000000000020');`);
    sql(
      readFileSync(
        new URL(
          "../database/prisma/migrations/20261213000000_add_tontine_payout_execution/migration.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    sql(`CREATE TABLE tontines(id UUID PRIMARY KEY);
      CREATE TABLE tontine_contributions(id UUID PRIMARY KEY);
      INSERT INTO tontines VALUES ('00000000-0000-0000-0000-000000000100');
      INSERT INTO tontine_contributions VALUES ('00000000-0000-0000-0000-000000000101');`);
    sql(
      readFileSync(
        new URL(
          "../database/prisma/migrations/20261215000000_add_tontine_refund_instructions/migration.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const insert = `INSERT INTO tontine_payouts(id,public_reference,round_id,snapshot,snapshot_hash,prepared_by_user_id,updated_at)
    VALUES ('00000000-0000-0000-0000-000000000030','tnpay_test','00000000-0000-0000-0000-000000000010','{"version":1}',repeat('a',64),'00000000-0000-0000-0000-000000000001',now())`;
    sql(insert);
    /** @param {string} statement @param {RegExp} pattern */
    const rejected = (statement, pattern) => {
      assert.throws(
        () => sql(statement),
        (error) => {
          assert.match(String(error.stderr), pattern);
          return true;
        },
      );
    };
    await t.test(
      "refund instructions enforce maker-checker, immutable evidence and no paid status",
      () => {
        sql(`INSERT INTO tontine_refund_instructions(id,public_reference,tontine_id,contribution_id,idempotency_key,request_hash,amount,snapshot,snapshot_hash,maker_user_id,beneficiary_user_id,updated_at)
        VALUES ('00000000-0000-0000-0000-000000000102','tnrf_test','00000000-0000-0000-0000-000000000100','00000000-0000-0000-0000-000000000101','refund-test',repeat('a',64),1000,'{}',repeat('b',64),'00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',now());`);
        rejected(
          "UPDATE tontine_refund_instructions SET status='APPROVED'",
          /tontine_refund_approval/,
        );
        rejected(
          "UPDATE tontine_refund_instructions SET status='REJECTED'",
          /tontine_refund_rejection/,
        );
        rejected(
          `INSERT INTO tontine_refund_instructions(id,public_reference,tontine_id,contribution_id,idempotency_key,request_hash,amount,snapshot,snapshot_hash,maker_user_id,beneficiary_user_id,updated_at)
        SELECT '00000000-0000-0000-0000-000000000103','tnrf_duplicate',tontine_id,contribution_id,idempotency_key,request_hash,amount,snapshot,snapshot_hash,maker_user_id,beneficiary_user_id,now() FROM tontine_refund_instructions`,
          /idempotency_key_key/,
        );
        rejected("UPDATE tontine_refund_instructions SET status='PAID'", /tontine_refund_status/);
        rejected(
          "UPDATE tontine_refund_instructions SET compliance_reviewer_id=maker_user_id",
          /tontine_refund_independence/,
        );
        rejected(
          "UPDATE tontine_refund_instructions SET fraud_reviewer_id='00000000-0000-0000-0000-000000000003'",
          /tontine_refund_review_order/,
        );
        rejected("UPDATE tontine_refund_instructions SET amount=2000", /evidence is immutable/);
        rejected(
          "UPDATE tontine_refund_instructions SET snapshot='{}'::jsonb || '{\"changed\":true}'",
          /evidence is immutable/,
        );
        rejected("DELETE FROM tontine_refund_instructions", /history cannot be deleted/);
        sql(
          "UPDATE tontine_refund_instructions SET compliance_reviewer_id='00000000-0000-0000-0000-000000000002'",
        );
        rejected(
          "UPDATE tontine_refund_instructions SET fraud_reviewer_id=compliance_reviewer_id",
          /tontine_refund_independence/,
        );
        rejected(
          "UPDATE tontine_refund_instructions SET compliance_reviewer_id=NULL",
          /approvals cannot be replaced/,
        );
        sql(
          "UPDATE tontine_refund_instructions SET fraud_reviewer_id='00000000-0000-0000-0000-000000000003',status='APPROVED'",
        );
        rejected(
          "UPDATE tontine_refund_instructions SET status='PENDING_REVIEW'",
          /Reviewed refund instructions are immutable/,
        );
      },
    );
    await t.test("approvals and payment require distinct reviewers and financial evidence", () => {
      rejected("UPDATE tontine_payouts SET status='APPROVED'", /approved_evidence/);
      rejected(
        "UPDATE tontine_payouts SET compliance_reviewer_id='00000000-0000-0000-0000-000000000002',fraud_reviewer_id='00000000-0000-0000-0000-000000000002'",
        /reviewers_distinct/,
      );
      rejected("UPDATE tontine_payouts SET status='PAID'", /paid_evidence|approved_evidence/);
      sql(
        "UPDATE tontine_payouts SET compliance_reviewer_id='00000000-0000-0000-0000-000000000002',fraud_reviewer_id='00000000-0000-0000-0000-000000000003',status='APPROVED'",
      );
      rejected("UPDATE tontine_payouts SET status='PAID'", /paid_evidence/);
    });
    await t.test("preparation evidence cannot be rewritten", () => {
      for (const change of [
        "snapshot='{}'",
        "snapshot_hash=repeat('b',64)",
        "public_reference='changed'",
        "round_id='00000000-0000-0000-0000-000000000011'",
        "prepared_by_user_id='00000000-0000-0000-0000-000000000002'",
      ])
        rejected(`UPDATE tontine_payouts SET ${change}`, /preparation evidence is immutable/);
    });
    await t.test("failed financial transaction rolls its payout state back", () => {
      rejected(
        "BEGIN; UPDATE tontine_payouts SET status='PAID',paid_at=now(),ledger_transaction_id='00000000-0000-0000-0000-000000000020'; SELECT 1/0; COMMIT;",
        /division by zero/,
      );
      assert.match(
        sql("SELECT status,paid_at IS NULL,ledger_transaction_id IS NULL FROM tontine_payouts"),
        /APPROVED\s+\| t\s+\| t/,
      );
    });
    await t.test("one concurrent claimant wins and a paid payout remains immutable", async () => {
      const claim =
        "BEGIN; UPDATE tontine_payouts SET status='PAID',paid_at=now(),ledger_transaction_id='00000000-0000-0000-0000-000000000020' WHERE status='APPROVED' RETURNING id; SELECT pg_sleep(0.15); COMMIT;";
      /** @returns {Promise<string>} */
      const run = () =>
        new Promise((resolve, reject) => {
          const child = spawn("psql", [...connection, "-At"], { stdio: ["pipe", "pipe", "pipe"] });
          let output = "";
          let error = "";
          child.stdout.on("data", (chunk) => {
            output += String(chunk);
          });
          child.stderr.on("data", (chunk) => {
            error += String(chunk);
          });
          child.on("error", reject);
          child.on("close", (code) => {
            if (code === 0) resolve(output);
            else reject(new Error(error));
          });
          child.stdin.end(claim);
        });
      const outputs = await Promise.all([run(), run()]);
      assert.equal(
        outputs.filter((output) => output.includes("00000000-0000-0000-0000-000000000030")).length,
        1,
      );
      rejected("UPDATE tontine_payouts SET status='BLOCKED'", /Paid tontine payouts are immutable/);
      rejected("UPDATE tontine_payouts SET paid_at=now()", /Paid tontine payouts are immutable/);
      rejected(
        "UPDATE tontine_payouts SET fraud_reviewer_id=NULL",
        /Paid tontine payouts are immutable/,
      );
    });
    await t.test(
      "unique round and foreign-key constraints reject duplicate or orphan payouts",
      () => {
        rejected(
          insert.replace("000000000030", "000000000031").replace("tnpay_test", "tnpay_duplicate"),
          /round_id_key/,
        );
        rejected(
          insert
            .replace("000000000030", "000000000032")
            .replace("tnpay_test", "tnpay_orphan")
            .replace("000000000010", "000000000099"),
          /round_id_fkey/,
        );
      },
    );
  },
);
