CREATE TABLE "financial_idempotency_records" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "route" VARCHAR(240) NOT NULL,
  "key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "fingerprint_version" INTEGER NOT NULL DEFAULT 1,
  "state" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "response_status" INTEGER,
  "response_body" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),
  CONSTRAINT "financial_idempotency_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "financial_idempotency_route_valid" CHECK (length("route") > 0),
  CONSTRAINT "financial_idempotency_hashes_valid" CHECK (
    "key_hash" ~ '^[0-9a-f]{64}$' AND "request_hash" ~ '^[0-9a-f]{64}$'
    AND "fingerprint_version" = 1
  ),
  CONSTRAINT "financial_idempotency_response_valid" CHECK (
    ("state" = 'PENDING' AND "response_status" IS NULL AND "response_body" IS NULL AND "completed_at" IS NULL)
    OR ("state" = 'COMPLETED' AND "response_status" IS NOT NULL AND "response_status" BETWEEN 200 AND 299
      AND "response_body" IS NOT NULL AND "completed_at" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "financial_idempotency_user_route_key"
  ON "financial_idempotency_records" ("user_id", "route", "key_hash");
