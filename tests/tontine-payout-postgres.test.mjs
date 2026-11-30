import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

// Opt-in: starts its own cluster, never reads DATABASE_URL or uses an existing database.
void test(
  "Tontine payout migration constraints on isolated PostgreSQL",
  {
    skip: process.env.RUN_TONTINE_POSTGRES_TEST !== "1",
    timeout: 120_000,
  },
  async (t) => {
    const { connection, sql } = isolatedPostgres(t);
    await t.test(
      "manual refund execution permission is critical, idempotent and not automatically assigned",
      () => {
        sql(`CREATE TABLE permissions(id UUID PRIMARY KEY, code TEXT UNIQUE, description TEXT, critical BOOLEAN);
        CREATE TABLE role_permissions(role_id UUID, permission_id UUID REFERENCES permissions(id));`);
        const migration = readFileSync(
          new URL(
            "../database/prisma/migrations/20261218000000_add_tontine_refund_execution_permission/migration.sql",
            import.meta.url,
          ),
          "utf8",
        );
        sql(migration);
        sql(migration);
        const automaticPermission = readFileSync(
          new URL(
            "../database/prisma/migrations/20261219000000_add_tontine_automatic_refund_permission/migration.sql",
            import.meta.url,
          ),
          "utf8",
        );
        sql(automaticPermission);
        sql(automaticPermission);
        assert.match(
          sql(
            "SELECT count(*) FROM permissions WHERE code='tontine.refund.automatic.execute' AND critical=true;",
          ),
          /\b1\b/,
        );
        assert.match(
          sql(
            "SELECT count(*) FROM permissions WHERE code='tontine.refund.execute' AND critical=true;",
          ),
          /\b1\b/,
        );
        assert.match(sql("SELECT count(*) FROM role_permissions;"), /\b0\b/);
      },
    );
    await t.test("terminal permissions are critical, repeatable and never grant a role", () => {
      const migration = readFileSync(
        new URL(
          "../database/prisma/migrations/20261226000000_add_tontine_terminal_permissions/migration.sql",
          import.meta.url,
        ),
        "utf8",
      );
      sql(migration);
      sql(migration);
      for (const code of ["tontine.cancellation.execute", "tontine.archive.execute"]) {
        assert.match(
          sql(`SELECT count(*) FROM permissions WHERE code='${code}' AND critical=true;`),
          /\b1\b/,
        );
      }
      assert.match(sql("SELECT count(*) FROM role_permissions;"), /\b0\b/);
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
          assert.ok(error instanceof Error && "stderr" in error);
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
    await t.test(
      "refund settlement requires real reservation and payment postings, consent and immutable history",
      () => {
        sql(`
        INSERT INTO users VALUES ('00000000-0000-0000-0000-000000000004');
        ALTER TABLE tontines ADD COLUMN collection_ledger_account_id UUID,
          ADD COLUMN country_code TEXT DEFAULT 'ML', ADD COLUMN currency_code TEXT DEFAULT 'XOF', ADD COLUMN environment TEXT DEFAULT 'SANDBOX';
        ALTER TABLE tontine_rounds ADD COLUMN tontine_id UUID, ADD COLUMN round_number INT;
        ALTER TABLE tontine_contributions ADD COLUMN tontine_id UUID, ADD COLUMN round_id UUID,
          ADD COLUMN source_wallet_id UUID, ADD COLUMN public_reference TEXT, ADD COLUMN ledger_transaction_id UUID;
        CREATE TABLE ledger_accounts(id UUID PRIMARY KEY,owner_type TEXT,owner_id TEXT,type TEXT,subtype TEXT,normal_balance TEXT,status TEXT,country_code TEXT,currency_code TEXT,environment TEXT);
        CREATE TABLE wallets(id UUID PRIMARY KEY,ledger_account_id UUID,owner_user_id UUID);
        CREATE TABLE tontine_decisions(id UUID PRIMARY KEY,tontine_id UUID,type TEXT,status TEXT,payload JSONB,quorum_rule JSONB);
        CREATE TABLE tontine_decision_votes(decision_id UUID,voter_user_id UUID,choice TEXT,UNIQUE(decision_id,voter_user_id));
        ALTER TABLE ledger_transactions ADD COLUMN status TEXT DEFAULT 'POSTED', ADD COLUMN type TEXT,
          ADD COLUMN business_reference TEXT, ADD COLUMN parent_id UUID, ADD COLUMN created_by_user_id UUID,
          ADD COLUMN country_code TEXT DEFAULT 'ML', ADD COLUMN currency_code TEXT DEFAULT 'XOF', ADD COLUMN environment TEXT DEFAULT 'SANDBOX';
        CREATE TABLE ledger_entries(transaction_id UUID,account_id UUID,direction TEXT,amount BIGINT,status TEXT,currency_code TEXT);
        INSERT INTO ledger_accounts VALUES
          ('00000000-0000-0000-0000-000000000201','TECHNICAL','00000000-0000-0000-0000-000000000100','LIABILITY','TONTINE_COLLECTION','CREDIT','ACTIVE','ML','XOF','SANDBOX'),
          ('00000000-0000-0000-0000-000000000202','TECHNICAL','00000000-0000-0000-0000-000000000102','RESERVE','TONTINE_REFUND_RESERVE','CREDIT','ACTIVE','ML','XOF','SANDBOX'),
          ('00000000-0000-0000-0000-000000000203','USER','00000000-0000-0000-0000-000000000001','LIABILITY',NULL,'CREDIT','ACTIVE','ML','XOF','SANDBOX');
        INSERT INTO wallets VALUES ('00000000-0000-0000-0000-000000000204','00000000-0000-0000-0000-000000000203','00000000-0000-0000-0000-000000000001');
        UPDATE tontines SET collection_ledger_account_id='00000000-0000-0000-0000-000000000201';
        UPDATE tontine_rounds SET tontine_id='00000000-0000-0000-0000-000000000100',round_number=1 WHERE id='00000000-0000-0000-0000-000000000010';
        UPDATE tontine_contributions SET tontine_id='00000000-0000-0000-0000-000000000100',round_id='00000000-0000-0000-0000-000000000010',source_wallet_id='00000000-0000-0000-0000-000000000204',public_reference='contribution_test',ledger_transaction_id='00000000-0000-0000-0000-000000000020';
        INSERT INTO tontine_decisions VALUES ('00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-000000000100','REFUND_FUND_RELEASE','APPROVED',
          jsonb_build_object('refundReference','tnrf_test','snapshotHash',repeat('b',64),'amount','1000','sourceRoundNumber',1,'countryCode','ML','currencyCode','XOF','environment','SANDBOX'),
          '{"mode":"UNANIMOUS_ACTIVE_MEMBERS","requiredApprovals":2,"eligibleVoterUserIds":["00000000-0000-0000-0000-000000000001","00000000-0000-0000-0000-000000000002"]}');
        INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-000000000001','APPROVE'),('00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-000000000002','APPROVE');
        INSERT INTO ledger_transactions(id,type,business_reference,parent_id,created_by_user_id) VALUES
          ('00000000-0000-0000-0000-000000000300','TONTINE_REFUND_RESERVE','tnrf_test','00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000004'),
          ('00000000-0000-0000-0000-000000000301','TONTINE_REFUND','contribution_test','00000000-0000-0000-0000-000000000300','00000000-0000-0000-0000-000000000004');
        INSERT INTO ledger_entries VALUES
          ('00000000-0000-0000-0000-000000000300','00000000-0000-0000-0000-000000000201','DEBIT',1000,'POSTED','XOF'),
          ('00000000-0000-0000-0000-000000000300','00000000-0000-0000-0000-000000000202','CREDIT',1000,'POSTED','XOF'),
          ('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-000000000202','DEBIT',1000,'POSTED','XOF'),
          ('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-000000000203','CREDIT',1000,'POSTED','XOF');
      `);
        sql(
          readFileSync(
            new URL(
              "../database/prisma/migrations/20261216000000_add_tontine_refund_settlements/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        const reserve = `INSERT INTO tontine_refund_settlements(id,public_reference,instruction_id,decision_id,reserve_account_id,reservation_ledger_transaction_id,amount,snapshot_hash,reserved_by_user_id)
        VALUES ('00000000-0000-0000-0000-000000000400','tnrs_test','00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000300',1000,repeat('b',64),'00000000-0000-0000-0000-000000000004')`;
        sql(
          readFileSync(
            new URL(
              "../database/prisma/migrations/20261217000000_protect_tontine_refund_consent_evidence/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        sql(
          "UPDATE ledger_transactions SET status='PREPARED' WHERE id='00000000-0000-0000-0000-000000000300'",
        );
        rejected(reserve, /Ledger posting is invalid/);
        sql(
          "UPDATE ledger_transactions SET status='POSTED' WHERE id='00000000-0000-0000-0000-000000000300'",
        );
        sql(
          "UPDATE tontine_decision_votes SET choice='ABSTAIN' WHERE voter_user_id='00000000-0000-0000-0000-000000000002'",
        );
        rejected(reserve, /lacks unanimous consent/);
        sql("UPDATE tontine_decision_votes SET choice='APPROVE'");
        sql(
          "UPDATE ledger_entries SET amount=999 WHERE transaction_id='00000000-0000-0000-0000-000000000300' AND direction='CREDIT'",
        );
        rejected(reserve, /Ledger entries are invalid/);
        sql("UPDATE ledger_entries SET amount=1000");
        rejected(
          reserve.replace(
            "'00000000-0000-0000-0000-000000000004')",
            "'00000000-0000-0000-0000-000000000001')",
          ),
          /independent operator/,
        );
        sql(reserve);
        rejected("UPDATE tontine_decisions SET payload='{}'", /consent evidence is immutable/);
        rejected("DELETE FROM tontine_decisions", /consent evidence is immutable/);
        rejected(
          "UPDATE tontine_decision_votes SET choice='ABSTAIN'",
          /consent evidence is immutable/,
        );
        rejected("DELETE FROM tontine_decision_votes", /consent evidence is immutable/);
        rejected(
          "INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000205','00000000-0000-0000-0000-000000000003','APPROVE')",
          /consent evidence is immutable/,
        );
        rejected(
          reserve.replace("000000000400", "000000000401").replace("tnrs_test", "tnrs_duplicate"),
          /instruction_id_key|decision_id_key|reserve_account_id_key/,
        );
        rejected(
          "UPDATE tontine_refund_settlements SET status='PAID'",
          /Ledger posting is invalid|payment_state/,
        );
        const pay =
          "UPDATE tontine_refund_settlements SET status='PAID',payment_ledger_transaction_id='00000000-0000-0000-0000-000000000301',paid_by_user_id='00000000-0000-0000-0000-000000000004',paid_at=now()";
        rejected(pay + ",amount=2000", /evidence is immutable/);
        sql(
          "UPDATE ledger_transactions SET currency_code='EUR' WHERE id='00000000-0000-0000-0000-000000000301'",
        );
        rejected(pay, /Ledger posting is invalid/);
        sql(
          "UPDATE ledger_transactions SET currency_code='XOF' WHERE id='00000000-0000-0000-0000-000000000301'",
        );
        sql(pay);
        rejected(
          "UPDATE tontine_refund_settlements SET status='RESERVED'",
          /transition is invalid/,
        );
        rejected("DELETE FROM tontine_refund_settlements", /history cannot be deleted/);
        assert.match(sql("SELECT status FROM tontine_refund_settlements"), /PAID/);
      },
    );
    await t.test(
      "round replans retain immutable evidence and require unanimous votes without executing a payout",
      () => {
        sql(`ALTER TABLE tontine_decisions ADD COLUMN public_reference TEXT, ADD COLUMN proposed_by_user_id UUID,
        ADD COLUMN expires_at TIMESTAMPTZ DEFAULT now()+interval '1 day', ADD COLUMN approved_at TIMESTAMPTZ;
        INSERT INTO users VALUES ('00000000-0000-0000-0000-000000000005');`);
        sql(
          readFileSync(
            new URL(
              "../database/prisma/migrations/20261220000000_protect_tontine_round_replans/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        const plan = `INSERT INTO tontine_decisions(id,tontine_id,type,status,payload,quorum_rule,public_reference,proposed_by_user_id)
        VALUES ('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000100','REFUND_ROUND_REPLAN','VOTING',
        jsonb_build_object('version',1,'roundNumber',1,'mode','REDUCED_PAYOUT','originalGross','20000','remainingGross','19000','refundedPrincipal','1000','snapshotHash',repeat('a',64),'evidenceHash',repeat('b',64)),
        '{"mode":"UNANIMOUS_ACTIVE_MEMBERS","requiredApprovals":2,"eligibleVoterUserIds":["00000000-0000-0000-0000-000000000001","00000000-0000-0000-0000-000000000002"]}',
        'tnd_replan','00000000-0000-0000-0000-000000000004')`;
        const where = "WHERE id='00000000-0000-0000-0000-000000000401'";
        sql(plan);
        rejected(plan.replace("000000000401", "000000000402"), /tontine_round_replan_open_key/);
        rejected(
          `UPDATE tontine_decisions SET payload=payload||'{"remainingGross":"20000"}' ${where}`,
          /evidence is immutable/,
        );
        rejected(
          `UPDATE tontine_decisions SET expires_at=now()+interval '2 days' ${where}`,
          /evidence is immutable/,
        );
        rejected(
          `UPDATE tontine_decisions SET status='APPROVED',approved_at=now() ${where}`,
          /requires all votes/,
        );
        rejected(
          `UPDATE tontine_decisions SET status='EXECUTED' ${where}`,
          /consent, not execution/,
        );
        rejected(
          "INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000005','APPROVE')",
          /not eligible/,
        );
        sql(
          "INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000001','APPROVE'),('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000002','ABSTAIN')",
        );
        rejected(
          `UPDATE tontine_decisions SET status='APPROVED',approved_at=now() ${where}`,
          /unanimous approval/,
        );
        sql(
          "UPDATE tontine_decision_votes SET choice='APPROVE' WHERE decision_id='00000000-0000-0000-0000-000000000401'",
        );
        sql(`UPDATE tontine_decisions SET status='APPROVED',approved_at=now() ${where}`);
        rejected(`DELETE FROM tontine_decisions ${where}`, /history cannot be deleted/);
        rejected(
          `UPDATE tontine_decisions SET status='VOTING' ${where}`,
          /Final round replans are immutable/,
        );
        rejected(
          "UPDATE tontine_decision_votes SET choice='REJECT' WHERE decision_id='00000000-0000-0000-0000-000000000401'",
          /votes are immutable/,
        );
        rejected(
          "DELETE FROM tontine_decision_votes WHERE decision_id='00000000-0000-0000-0000-000000000401'",
          /votes are immutable/,
        );
        assert.match(sql("SELECT status FROM tontine_payouts"), /APPROVED|PENDING_REVIEW/);
      },
    );
    await t.test(
      "deferred applications need fresh independent reviews and an actual blocked date change",
      () => {
        sql(`ALTER TABLE tontine_rounds ADD COLUMN due_at TIMESTAMPTZ, ADD COLUMN grace_ends_at TIMESTAMPTZ,
        ADD COLUMN payout_status TEXT, ADD COLUMN expected_gross_amount BIGINT, ADD COLUMN confirmed_gross_amount BIGINT;
        INSERT INTO users VALUES ('00000000-0000-0000-0000-000000000006'),('00000000-0000-0000-0000-000000000007'),('00000000-0000-0000-0000-000000000008');
        UPDATE tontine_rounds SET tontine_id='00000000-0000-0000-0000-000000000100',round_number=2,
          due_at='2026-01-01T00:00:00Z',grace_ends_at='2026-01-03T00:00:00Z',payout_status='APPROVED',expected_gross_amount=20000,confirmed_gross_amount=20000
          WHERE id='00000000-0000-0000-0000-000000000011';`);
        sql(
          readFileSync(
            new URL(
              "../database/prisma/migrations/20261221000000_add_tontine_deferred_round_applications/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        assert.match(
          sql(
            "SELECT count(*) FROM permissions WHERE code='tontine.round.replan.apply' AND critical=true",
          ),
          /\b1\b/,
        );
        assert.match(sql("SELECT count(*) FROM role_permissions"), /\b0\b/);
        sql(`INSERT INTO tontine_decisions(id,tontine_id,type,status,payload,quorum_rule,public_reference,proposed_by_user_id)
        VALUES ('00000000-0000-0000-0000-000000000403','00000000-0000-0000-0000-000000000100','REFUND_ROUND_REPLAN','VOTING',
        jsonb_build_object('version',1,'roundNumber',2,'mode','DEFER','originalGross','20000','remainingGross','15000','refundedPrincipal','5000',
        'previousDueAt','2026-01-01T00:00:00.000Z','newDueAt','2099-01-01T00:00:00.000Z','snapshotHash',repeat('a',64),'evidenceHash',repeat('b',64),'countryCode','ML','currencyCode','XOF','environment','SANDBOX'),
        '{"mode":"UNANIMOUS_ACTIVE_MEMBERS","requiredApprovals":2,"eligibleVoterUserIds":["00000000-0000-0000-0000-000000000001","00000000-0000-0000-0000-000000000002"]}',
        'tnd_deferred','00000000-0000-0000-0000-000000000004');
        INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000403','00000000-0000-0000-0000-000000000001','APPROVE'),('00000000-0000-0000-0000-000000000403','00000000-0000-0000-0000-000000000002','APPROVE');
        UPDATE tontine_decisions SET status='APPROVED',approved_at=now() WHERE id='00000000-0000-0000-0000-000000000403';`);
        const decisionWhere = "WHERE id='00000000-0000-0000-0000-000000000403'";
        rejected(
          `UPDATE tontine_decisions SET status='EXECUTED' ${decisionWhere}`,
          /requires an applied deferred proof/,
        );
        sql(`INSERT INTO tontine_deferred_round_applications(id,public_reference,decision_id,round_id,snapshot,snapshot_hash,prepared_by_user_id,updated_at)
        SELECT '00000000-0000-0000-0000-000000000500','tnda_test',id,'00000000-0000-0000-0000-000000000011',
        payload || jsonb_build_object('operation','DEFER_ONLY','decisionReference',public_reference,'decisionSnapshotHash',payload->>'snapshotHash',
        'previousGraceEndsAt','2026-01-03T00:00:00.000Z','newGraceEndsAt','2099-01-03T00:00:00.000Z','originalPayoutStatus','APPROVED',
        'excludedUserIds',jsonb_build_array('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002')),
        repeat('c',64),'00000000-0000-0000-0000-000000000005',now() FROM tontine_decisions ${decisionWhere};`);
        rejected("UPDATE tontine_deferred_round_applications SET status='APPROVED'", /approval/);
        rejected(
          'UPDATE tontine_deferred_round_applications SET snapshot=snapshot||\'{"newDueAt":"2100-01-01"}\'',
          /evidence is immutable/,
        );
        rejected(
          "UPDATE tontine_deferred_round_applications SET compliance_reviewer_id=prepared_by_user_id",
          /independence/,
        );
        sql(
          "UPDATE tontine_deferred_round_applications SET compliance_reviewer_id='00000000-0000-0000-0000-000000000006'",
        );
        rejected(
          "UPDATE tontine_deferred_round_applications SET fraud_reviewer_id=compliance_reviewer_id",
          /independence/,
        );
        sql(
          "UPDATE tontine_deferred_round_applications SET fraud_reviewer_id='00000000-0000-0000-0000-000000000007',status='APPROVED'",
        );
        rejected(
          "UPDATE tontine_deferred_round_applications SET status='APPLIED',applied_by_user_id='00000000-0000-0000-0000-000000000008',applied_at=now()",
          /actual blocked round change/,
        );
        rejected(
          `BEGIN; UPDATE tontine_rounds SET due_at='2099-01-01T00:00:00Z',grace_ends_at='2099-01-03T00:00:00Z',payout_status='BLOCKED' WHERE round_number=2;
        UPDATE tontine_deferred_round_applications SET status='APPLIED',applied_by_user_id='00000000-0000-0000-0000-000000000008',applied_at=now(); COMMIT;`,
          /must commit with its executed consent/,
        );
        rejected(
          `BEGIN; UPDATE tontine_rounds SET due_at='2099-01-01T00:00:00Z',grace_ends_at='2099-01-03T00:00:00Z',payout_status='BLOCKED' WHERE round_number=2;
        UPDATE tontine_deferred_round_applications SET status='APPLIED',applied_by_user_id='00000000-0000-0000-0000-000000000008',applied_at=now(); SELECT 1/0; COMMIT;`,
          /division by zero/,
        );
        assert.match(
          sql("SELECT extract(year from due_at) FROM tontine_rounds WHERE round_number=2"),
          /2026/,
        );
        sql(`BEGIN; UPDATE tontine_rounds SET due_at='2099-01-01T00:00:00Z',grace_ends_at='2099-01-03T00:00:00Z',payout_status='BLOCKED' WHERE round_number=2;
        UPDATE tontine_deferred_round_applications SET status='APPLIED',applied_by_user_id='00000000-0000-0000-0000-000000000008',applied_at=now();
        UPDATE tontine_decisions SET status='EXECUTED' ${decisionWhere}; COMMIT;`);
        rejected(
          "UPDATE tontine_deferred_round_applications SET status='PENDING_REVIEW'",
          /Final deferred applications are immutable/,
        );
        rejected("DELETE FROM tontine_deferred_round_applications", /history cannot be deleted/);
        rejected(
          `UPDATE tontine_decisions SET status='APPROVED' ${decisionWhere}`,
          /Final round replans are immutable/,
        );
        assert.match(
          sql(
            "SELECT expected_gross_amount,confirmed_gross_amount,payout_status FROM tontine_rounds WHERE round_number=2",
          ),
          /20000\s+\|\s+20000\s+\|\s+BLOCKED/,
        );
      },
    );
    await t.test(
      "reduced preparations preserve history, require new ordered reviews and never execute consent",
      () => {
        sql(
          readFileSync(
            new URL(
              "../database/prisma/migrations/20261222000000_add_tontine_reduced_payout_preparations/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        sql(`INSERT INTO tontine_rounds(id,tontine_id,round_number,due_at,payout_status,expected_gross_amount,confirmed_gross_amount)
        VALUES ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000100',3,'2026-02-01T00:00:00Z','BLOCKED',20000,20000);
        INSERT INTO tontine_decisions(id,tontine_id,type,status,payload,quorum_rule,public_reference,proposed_by_user_id)
        VALUES ('00000000-0000-0000-0000-000000000404','00000000-0000-0000-0000-000000000100','REFUND_ROUND_REPLAN','VOTING',
        jsonb_build_object('version',1,'roundNumber',3,'mode','REDUCED_PAYOUT','originalGross','20000','remainingGross','15000','refundedPrincipal','5000',
        'previousDueAt','2026-02-01T00:00:00.000Z','newDueAt',NULL,'snapshotHash',repeat('a',64),'evidenceHash',repeat('b',64),'countryCode','ML','currencyCode','XOF','environment','SANDBOX'),
        '{"mode":"UNANIMOUS_ACTIVE_MEMBERS","requiredApprovals":2,"eligibleVoterUserIds":["00000000-0000-0000-0000-000000000001","00000000-0000-0000-0000-000000000002"]}',
        'tnd_reduced','00000000-0000-0000-0000-000000000004');
        INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000404','00000000-0000-0000-0000-000000000001','APPROVE'),('00000000-0000-0000-0000-000000000404','00000000-0000-0000-0000-000000000002','APPROVE');
        UPDATE tontine_decisions SET status='APPROVED',approved_at=now() WHERE id='00000000-0000-0000-0000-000000000404';`);
        const before = sql(
          "SELECT snapshot::TEXT,snapshot_hash,status FROM tontine_payouts ORDER BY id",
        );
        const create = `INSERT INTO tontine_reduced_payout_preparations(id,public_reference,decision_id,round_id,snapshot,snapshot_hash,prepared_by_user_id,updated_at)
        SELECT '00000000-0000-0000-0000-000000000600','tnrp_test',id,'00000000-0000-0000-0000-000000000012',
        jsonb_build_object('version',1,'operation','REDUCED_PAYOUT_PREPARATION','decisionReference',public_reference,'plan',payload,'originalPayout',NULL,
          'excludedUserIds',jsonb_build_array('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002'),
          'payout',jsonb_build_object('version',1,'evidenceHash',repeat('c',64),'pricingRuleId','pricing','pricingVersion',1,
            'feeAccountId','00000000-0000-0000-0000-000000000207','commissionAccountId','00000000-0000-0000-0000-000000000208','taxAccountId','00000000-0000-0000-0000-000000000209',
            'amounts',jsonb_build_object('gross','15000','fee','400','tax','40','commission','100','net','14560',
              'allocations',jsonb_build_array(jsonb_build_object('memberId','member','userId','00000000-0000-0000-0000-000000000001','walletId','wallet','accountId','00000000-0000-0000-0000-000000000203','allocationBps',7500,'amount','10920'),
                jsonb_build_object('memberId','member2','userId','00000000-0000-0000-0000-000000000002','walletId','wallet2','accountId','00000000-0000-0000-0000-000000000206','allocationBps',2500,'amount','3640'))))),
        repeat('d',64),'00000000-0000-0000-0000-000000000005',now() FROM tontine_decisions WHERE id='00000000-0000-0000-0000-000000000404'`;
        rejected(create.replace("'net','14560'", "'net','14561'"), /Unbalanced reduced/);
        rejected(create.replace("'amount','10920'", "'amount','10921'"), /shared allocation/);
        rejected(create.replace("'gross','15000'", "'gross','20000'"), /Unbalanced reduced/);
        sql(create);
        rejected(
          create.replace("000000000600", "000000000601").replace("tnrp_test", "tnrp_duplicate"),
          /decision_id_key/,
        );
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET snapshot=snapshot||'{\"version\":2}'",
          /evidence is immutable/,
        );
        rejected("UPDATE tontine_reduced_payout_preparations SET status='APPROVED'", /approval/);
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET compliance_reviewer_id='00000000-0000-0000-0000-000000000006',fraud_reviewer_id='00000000-0000-0000-0000-000000000007'",
          /sequential/,
        );
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET compliance_reviewer_id=prepared_by_user_id",
          /independence/,
        );
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET compliance_reviewer_id='00000000-0000-0000-0000-000000000001'",
          /independent/,
        );
        sql(
          "UPDATE tontine_reduced_payout_preparations SET compliance_reviewer_id='00000000-0000-0000-0000-000000000006'",
        );
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET compliance_reviewer_id='00000000-0000-0000-0000-000000000008'",
          /cannot be replaced/,
        );
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET fraud_reviewer_id=compliance_reviewer_id",
          /independence/,
        );
        rejected(
          "BEGIN; UPDATE tontine_reduced_payout_preparations SET fraud_reviewer_id='00000000-0000-0000-0000-000000000007',status='APPROVED'; SELECT 1/0; COMMIT",
          /division by zero/,
        );
        assert.match(
          sql("SELECT status,fraud_reviewer_id FROM tontine_reduced_payout_preparations"),
          /PENDING_REVIEW/,
        );
        sql(
          "UPDATE tontine_reduced_payout_preparations SET fraud_reviewer_id='00000000-0000-0000-0000-000000000007',status='APPROVED'",
        );
        rejected(
          "UPDATE tontine_reduced_payout_preparations SET status='PENDING_REVIEW'",
          /Final reduced/,
        );
        rejected("DELETE FROM tontine_reduced_payout_preparations", /history cannot be deleted/);
        rejected(
          "UPDATE tontine_decisions SET status='EXECUTED' WHERE id='00000000-0000-0000-0000-000000000404'",
          /deferred proof/,
        );
        assert.equal(
          sql("SELECT snapshot::TEXT,snapshot_hash,status FROM tontine_payouts ORDER BY id"),
          before,
        );
        assert.match(
          sql(
            "SELECT expected_gross_amount,confirmed_gross_amount,payout_status FROM tontine_rounds WHERE round_number=3",
          ),
          /20000\s+\|\s+20000\s+\|\s+BLOCKED/,
        );
        assert.match(
          sql(
            "SELECT status FROM tontine_decisions WHERE id='00000000-0000-0000-0000-000000000404'",
          ),
          /APPROVED/,
        );
      },
    );
    await t.test(
      "reduced settlement verifies actual Ledger, consumes consent atomically and freezes both payment paths",
      () => {
        sql("ALTER TABLE ledger_transactions ADD COLUMN effective_at TIMESTAMPTZ");
        sql(
          readFileSync(
            new URL(
              "../database/prisma/migrations/20261223000000_add_tontine_reduced_payout_settlements/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        assert.match(
          sql(
            "SELECT count(*) FROM permissions WHERE code='tontine.payout.reduced.execute' AND critical=true",
          ),
          /\b1\b/,
        );
        assert.match(sql("SELECT count(*) FROM role_permissions"), /\b0\b/);
        sql(`INSERT INTO ledger_transactions(id,type,business_reference,created_by_user_id,effective_at) VALUES
        ('00000000-0000-0000-0000-000000000700','TONTINE_PAYOUT','tnrpay_test','00000000-0000-0000-0000-000000000008','2026-03-01T00:00:00Z');
        INSERT INTO ledger_entries VALUES
        ('00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000201','DEBIT',15000,'POSTED','XOF'),
        ('00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000203','CREDIT',10920,'POSTED','XOF'),
        ('00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000206','CREDIT',3640,'POSTED','XOF'),
        ('00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000207','CREDIT',300,'POSTED','XOF'),
        ('00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000208','CREDIT',100,'POSTED','XOF'),
        ('00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000209','CREDIT',40,'POSTED','XOF');`);
        const insertReduced = `INSERT INTO tontine_reduced_payout_settlements(id,public_reference,preparation_id,round_id,ledger_transaction_id,executed_by_user_id,preparation_snapshot_hash,paid_at)
        VALUES ('00000000-0000-0000-0000-000000000701','tnrpay_test','00000000-0000-0000-0000-000000000600','00000000-0000-0000-0000-000000000012',
        '00000000-0000-0000-0000-000000000700','00000000-0000-0000-0000-000000000008',repeat('d',64),'2026-03-01T00:00:00Z')`;
        const begin =
          "BEGIN; UPDATE tontine_rounds SET payout_status='PAID' WHERE round_number=3; ";
        const consume =
          "UPDATE tontine_decisions SET status='EXECUTED' WHERE id='00000000-0000-0000-0000-000000000404'";
        rejected(insertReduced, /approved independent proof/);
        rejected(consume, /confirmed reduced payment proof/);
        rejected(begin + insertReduced + "; COMMIT", /consumed consent/);
        rejected(
          begin +
            insertReduced.replace("repeat('d',64)", "repeat('e',64)") +
            ";" +
            consume +
            "; COMMIT",
          /approved independent proof/,
        );
        sql(
          "UPDATE ledger_transactions SET status='PREPARED' WHERE id='00000000-0000-0000-0000-000000000700'",
        );
        rejected(begin + insertReduced + ";" + consume + "; COMMIT", /Ledger posting is invalid/);
        sql(
          "UPDATE ledger_transactions SET status='POSTED' WHERE id='00000000-0000-0000-0000-000000000700'",
        );
        sql(
          "UPDATE ledger_entries SET amount=10921 WHERE transaction_id='00000000-0000-0000-0000-000000000700' AND account_id='00000000-0000-0000-0000-000000000203'",
        );
        rejected(begin + insertReduced + ";" + consume + "; COMMIT", /Ledger entries are invalid/);
        sql(
          "UPDATE ledger_entries SET amount=10920 WHERE transaction_id='00000000-0000-0000-0000-000000000700' AND account_id='00000000-0000-0000-0000-000000000203'",
        );
        rejected(
          begin +
            insertReduced +
            ";" +
            consume +
            "; UPDATE ledger_entries SET amount=1 WHERE transaction_id='00000000-0000-0000-0000-000000000700'; COMMIT",
          /Ledger entries are invalid/,
        );
        assert.match(
          sql("SELECT payout_status FROM tontine_rounds WHERE round_number=3"),
          /BLOCKED/,
        );
        sql(begin + insertReduced + ";" + consume + "; COMMIT");
        rejected(
          "UPDATE tontine_reduced_payout_settlements SET paid_at=now()",
          /history is immutable/,
        );
        rejected("DELETE FROM tontine_reduced_payout_settlements", /history is immutable/);
        rejected(
          "UPDATE tontine_rounds SET payout_status='APPROVED' WHERE round_number=3",
          /paid round history is immutable/,
        );
        rejected(
          "INSERT INTO tontine_payouts(id,public_reference,round_id,snapshot,snapshot_hash,prepared_by_user_id,updated_at) VALUES ('00000000-0000-0000-0000-000000000702','tnpay_after_reduced','00000000-0000-0000-0000-000000000012','{\"version\":1}',repeat('a',64),'00000000-0000-0000-0000-000000000001',now())",
          /frozen after reduced settlement/,
        );
        assert.match(
          sql(
            "SELECT status FROM tontine_decisions WHERE id='00000000-0000-0000-0000-000000000404'",
          ),
          /EXECUTED/,
        );
        assert.match(
          sql(
            "SELECT expected_gross_amount,confirmed_gross_amount,payout_status FROM tontine_rounds WHERE round_number=3",
          ),
          /20000\s+\|\s+20000\s+\|\s+PAID/,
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
    await t.test(
      "two concurrent reduced claims produce one settlement and preserve the original dossier",
      async () => {
        sql(`INSERT INTO tontine_rounds(id,tontine_id,round_number,due_at,payout_status,expected_gross_amount,confirmed_gross_amount)
        VALUES ('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000100',4,'2026-03-01T00:00:00Z','BLOCKED',20000,20000);
        INSERT INTO tontine_payouts(id,public_reference,round_id,snapshot,snapshot_hash,prepared_by_user_id,updated_at)
        VALUES ('00000000-0000-0000-0000-000000000703','tnpay_concurrent','00000000-0000-0000-0000-000000000013','{"version":1}',repeat('a',64),'00000000-0000-0000-0000-000000000001',now());
        INSERT INTO tontine_decisions(id,tontine_id,type,status,payload,quorum_rule,public_reference,proposed_by_user_id)
        SELECT '00000000-0000-0000-0000-000000000405',tontine_id,type,'VOTING',payload||'{"roundNumber":4,"previousDueAt":"2026-03-01T00:00:00.000Z"}',quorum_rule,'tnd_concurrent',proposed_by_user_id
        FROM tontine_decisions WHERE id='00000000-0000-0000-0000-000000000404';
        INSERT INTO tontine_decision_votes VALUES ('00000000-0000-0000-0000-000000000405','00000000-0000-0000-0000-000000000001','APPROVE'),('00000000-0000-0000-0000-000000000405','00000000-0000-0000-0000-000000000002','APPROVE');
        UPDATE tontine_decisions SET status='APPROVED',approved_at=now() WHERE id='00000000-0000-0000-0000-000000000405';
        INSERT INTO tontine_reduced_payout_preparations(id,public_reference,decision_id,round_id,snapshot,snapshot_hash,prepared_by_user_id,updated_at)
        SELECT '00000000-0000-0000-0000-000000000602','tnrp_concurrent','00000000-0000-0000-0000-000000000405','00000000-0000-0000-0000-000000000013',
          snapshot||jsonb_build_object('decisionReference','tnd_concurrent','plan',(SELECT payload FROM tontine_decisions WHERE id='00000000-0000-0000-0000-000000000405'),
          'originalPayout',jsonb_build_object('publicReference','tnpay_concurrent','snapshotHash',repeat('a',64),'status','PENDING_REVIEW')),
          repeat('e',64),prepared_by_user_id,now() FROM tontine_reduced_payout_preparations WHERE id='00000000-0000-0000-0000-000000000600';
        UPDATE tontine_reduced_payout_preparations SET compliance_reviewer_id='00000000-0000-0000-0000-000000000006' WHERE id='00000000-0000-0000-0000-000000000602';
        UPDATE tontine_reduced_payout_preparations SET fraud_reviewer_id='00000000-0000-0000-0000-000000000007',status='APPROVED' WHERE id='00000000-0000-0000-0000-000000000602';
        INSERT INTO ledger_transactions(id,type,business_reference,created_by_user_id,effective_at) VALUES
          ('00000000-0000-0000-0000-000000000703','TONTINE_PAYOUT','tnrpay_concurrent','00000000-0000-0000-0000-000000000008','2026-04-01T00:00:00Z');
        INSERT INTO ledger_entries SELECT '00000000-0000-0000-0000-000000000703',account_id,direction,amount,status,currency_code FROM ledger_entries WHERE transaction_id='00000000-0000-0000-0000-000000000700';`);
        rejected(
          "UPDATE tontine_payouts SET status='PROCESSING' WHERE public_reference='tnpay_concurrent'",
          /frozen by its approved reduced revision/,
        );
        const claim = `BEGIN; DO $$ DECLARE claimed UUID; BEGIN
        UPDATE tontine_rounds SET payout_status='PROCESSING' WHERE id='00000000-0000-0000-0000-000000000013' AND payout_status='BLOCKED' RETURNING id INTO claimed;
        IF claimed IS NULL THEN RETURN; END IF; PERFORM pg_sleep(0.15);
        UPDATE tontine_rounds SET payout_status='PAID' WHERE id=claimed;
        INSERT INTO tontine_reduced_payout_settlements(id,public_reference,preparation_id,round_id,ledger_transaction_id,executed_by_user_id,preparation_snapshot_hash,paid_at)
          VALUES ('00000000-0000-0000-0000-000000000704','tnrpay_concurrent','00000000-0000-0000-0000-000000000602',claimed,
            '00000000-0000-0000-0000-000000000703','00000000-0000-0000-0000-000000000008',repeat('e',64),'2026-04-01T00:00:00Z');
        UPDATE tontine_decisions SET status='EXECUTED' WHERE id='00000000-0000-0000-0000-000000000405';
        RAISE NOTICE 'reduced-claimed'; END $$; COMMIT;`;
        /** @returns {Promise<string>} */
        const run = () =>
          new Promise((resolve, reject) => {
            const child = spawn("psql", connection, { stdio: ["pipe", "pipe", "pipe"] });
            let output = "";
            child.stdout.on("data", (chunk) => {
              output += String(chunk);
            });
            child.stderr.on("data", (chunk) => {
              output += String(chunk);
            });
            child.on("error", reject);
            child.on("close", (code) => {
              if (code === 0) resolve(output);
              else reject(new Error(output));
            });
            child.stdin.end(claim);
          });
        const outputs = await Promise.all([run(), run()]);
        assert.equal(outputs.filter((output) => output.includes("reduced-claimed")).length, 1);
        assert.match(
          sql(
            "SELECT count(*) FROM tontine_reduced_payout_settlements WHERE round_id='00000000-0000-0000-0000-000000000013'",
          ),
          /\b1\b/,
        );
        assert.match(
          sql(
            "SELECT status,snapshot_hash FROM tontine_payouts WHERE public_reference='tnpay_concurrent'",
          ),
          /PENDING_REVIEW\s+\|\s+a{64}/,
        );
        rejected(
          "DELETE FROM tontine_payouts WHERE public_reference='tnpay_concurrent'",
          /history is frozen/,
        );
      },
    );
  },
);
