-- CreateEnum
CREATE TYPE "ClientPaymentRequestStatus" AS ENUM ('ACTIVE', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED');

-- CreateTable
CREATE TABLE "client_payment_requests" (
    "id" UUID NOT NULL,
    "public_reference" VARCHAR(50) NOT NULL,
    "requester_user_id" UUID NOT NULL,
    "recipient_user_id" UUID,
    "recipient_handle" VARCHAR(30),
    "amount" BIGINT,
    "currency_code" CHAR(3) NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "environment" VARCHAR(30) NOT NULL,
    "reason" VARCHAR(280),
    "reference" VARCHAR(100),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "max_uses" INTEGER NOT NULL DEFAULT 1,
    "accepted_payment_id" UUID,
    "status" "ClientPaymentRequestStatus" NOT NULL DEFAULT 'ACTIVE',
    "idempotency_key" VARCHAR(150) NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "declined_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "client_payment_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_payment_request_audit" (
    "id" UUID NOT NULL,
    "client_payment_request_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(150) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_payment_request_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_payment_requests_public_reference_key" ON "client_payment_requests"("public_reference");
CREATE UNIQUE INDEX "client_payment_requests_accepted_payment_id_key" ON "client_payment_requests"("accepted_payment_id");
CREATE UNIQUE INDEX "client_payment_requests_environment_requester_user_id_idempotency_key_key" ON "client_payment_requests"("environment", "requester_user_id", "idempotency_key");
CREATE INDEX "client_payment_requests_requester_user_id_created_at_idx" ON "client_payment_requests"("requester_user_id", "created_at");
CREATE INDEX "client_payment_requests_recipient_user_id_status_created_at_idx" ON "client_payment_requests"("recipient_user_id", "status", "created_at");
CREATE INDEX "client_payment_requests_status_expires_at_idx" ON "client_payment_requests"("status", "expires_at");
CREATE INDEX "client_payment_request_audit_client_payment_request_id_created_at_idx" ON "client_payment_request_audit"("client_payment_request_id", "created_at");
CREATE INDEX "client_payment_request_audit_actor_user_id_created_at_idx" ON "client_payment_request_audit"("actor_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "client_payment_requests" ADD CONSTRAINT "client_payment_requests_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_payment_requests" ADD CONSTRAINT "client_payment_requests_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_payment_requests" ADD CONSTRAINT "client_payment_requests_accepted_payment_id_fkey" FOREIGN KEY ("accepted_payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_payment_request_audit" ADD CONSTRAINT "client_payment_request_audit_client_payment_request_id_fkey" FOREIGN KEY ("client_payment_request_id") REFERENCES "client_payment_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_payment_request_audit" ADD CONSTRAINT "client_payment_request_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "client_payment_requests" ADD CONSTRAINT "client_payment_requests_amount_positive" CHECK ("amount" IS NULL OR "amount" > 0);
ALTER TABLE "client_payment_requests" ADD CONSTRAINT "client_payment_requests_max_uses_positive" CHECK ("max_uses" > 0);
CREATE TRIGGER client_payment_request_audit_immutable BEFORE UPDATE OR DELETE ON "client_payment_request_audit" FOR EACH ROW EXECUTE FUNCTION protect_wallet_audit();
-- PrismaUnsupportedEnd
