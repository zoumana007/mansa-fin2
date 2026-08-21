-- DEPLOYMENT GATE: drain every application instance using the legacy two-column
-- selectors before applying this migration, then deploy the owner-scoped code.
BEGIN;

CREATE UNIQUE INDEX "ledger_transactions_environment_created_by_user_id_idempote_key"
  ON "ledger_transactions"("environment", "created_by_user_id", "idempotency_key");
CREATE UNIQUE INDEX "payments_environment_initiated_by_user_id_idempotency_key_key"
  ON "payments"("environment", "initiated_by_user_id", "idempotency_key");
CREATE UNIQUE INDEX "transfers_environment_initiated_by_user_id_idempotency_key_key"
  ON "transfers"("environment", "initiated_by_user_id", "idempotency_key");

DROP INDEX "ledger_transactions_environment_idempotency_key_key";
DROP INDEX "payments_environment_idempotency_key_key";
DROP INDEX "transfers_environment_idempotency_key_key";

COMMIT;
