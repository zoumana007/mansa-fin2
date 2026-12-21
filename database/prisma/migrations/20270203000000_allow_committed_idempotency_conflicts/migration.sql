-- Keep the original migration immutable. Only explicit business conflicts join
-- successful responses; never persist 5xx failures or authorization denials.
BEGIN;
SET LOCAL lock_timeout = '2s';
ALTER TABLE "financial_idempotency_records"
  DROP CONSTRAINT "financial_idempotency_response_valid";
ALTER TABLE "financial_idempotency_records"
  ADD CONSTRAINT "financial_idempotency_response_valid" CHECK (
    ("state" = 'PENDING' AND "response_status" IS NULL
      AND "response_body" IS NULL AND "completed_at" IS NULL)
    OR ("state" = 'COMPLETED' AND "response_status" IS NOT NULL
      AND ("response_status" BETWEEN 200 AND 299 OR "response_status" = 409)
      AND "response_body" IS NOT NULL AND "completed_at" IS NOT NULL)
  ) NOT VALID;
ALTER TABLE "financial_idempotency_records"
  VALIDATE CONSTRAINT "financial_idempotency_response_valid";
COMMIT;
