CREATE TABLE "cash_receipts" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "verification_code" VARCHAR(64) NOT NULL,
  "operation_type" "CashFeeOperationType" NOT NULL,
  "cash_agent_id" UUID NOT NULL,
  "customer_user_id" UUID NOT NULL,
  "cash_deposit_id" UUID,
  "cash_withdrawal_id" UUID,
  "amount" BIGINT NOT NULL,
  "fee_amount" BIGINT NOT NULL,
  "agent_commission_amount" BIGINT NOT NULL,
  "customer_amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "status" "CashOperationStatus" NOT NULL DEFAULT 'COMPLETED',
  "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cash_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cash_receipts_public_reference_key" ON "cash_receipts"("public_reference");
CREATE UNIQUE INDEX "cash_receipts_verification_code_key" ON "cash_receipts"("verification_code");
CREATE UNIQUE INDEX "cash_receipts_cash_deposit_id_key" ON "cash_receipts"("cash_deposit_id");
CREATE UNIQUE INDEX "cash_receipts_cash_withdrawal_id_key" ON "cash_receipts"("cash_withdrawal_id");
CREATE INDEX "cash_receipts_cash_agent_id_issued_at_idx" ON "cash_receipts"("cash_agent_id", "issued_at");
CREATE INDEX "cash_receipts_customer_user_id_issued_at_idx" ON "cash_receipts"("customer_user_id", "issued_at");
CREATE INDEX "cash_receipts_environment_issued_at_idx" ON "cash_receipts"("environment", "issued_at");

ALTER TABLE "cash_receipts" ADD CONSTRAINT "cash_receipts_cash_agent_id_fkey" FOREIGN KEY ("cash_agent_id") REFERENCES "cash_agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_receipts" ADD CONSTRAINT "cash_receipts_customer_user_id_fkey" FOREIGN KEY ("customer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_receipts" ADD CONSTRAINT "cash_receipts_cash_deposit_id_fkey" FOREIGN KEY ("cash_deposit_id") REFERENCES "cash_deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_receipts" ADD CONSTRAINT "cash_receipts_cash_withdrawal_id_fkey" FOREIGN KEY ("cash_withdrawal_id") REFERENCES "cash_withdrawals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "cash_receipts" ADD CONSTRAINT "cash_receipts_values_valid" CHECK (
  "amount" > 0 AND
  "fee_amount" >= 0 AND
  "agent_commission_amount" >= 0 AND
  "agent_commission_amount" <= "fee_amount" AND
  "customer_amount" > 0 AND
  "status" = 'COMPLETED' AND
  (("operation_type" = 'DEPOSIT' AND "cash_deposit_id" IS NOT NULL AND "cash_withdrawal_id" IS NULL) OR
   ("operation_type" = 'WITHDRAWAL' AND "cash_withdrawal_id" IS NOT NULL AND "cash_deposit_id" IS NULL))
);
CREATE FUNCTION protect_cash_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'cash receipts are immutable';
END $$;
CREATE TRIGGER cash_receipts_immutable
BEFORE UPDATE OR DELETE ON "cash_receipts"
FOR EACH ROW EXECUTE FUNCTION protect_cash_receipt();
-- PrismaUnsupportedEnd

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000955', 'agent.receipt.read', 'Consulter les reçus Cash Network', false);
