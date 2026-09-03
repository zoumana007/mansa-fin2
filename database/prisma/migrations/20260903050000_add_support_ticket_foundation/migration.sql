CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'WAITING_INTERNAL', 'RESOLVED', 'CLOSED', 'REOPENED');
CREATE TYPE "SupportPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT', 'CRITICAL');
CREATE TYPE "SupportMessageVisibility" AS ENUM ('CUSTOMER', 'INTERNAL');

CREATE TABLE "support_tickets" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL,
  "requester_user_id" UUID NOT NULL, "product_code" VARCHAR(100) NOT NULL,
  "category_code" VARCHAR(100) NOT NULL, "subject" VARCHAR(150) NOT NULL,
  "description" VARCHAR(2000) NOT NULL,
  "priority" "SupportPriority" NOT NULL DEFAULT 'NORMAL',
  "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
  "channel" VARCHAR(50) NOT NULL DEFAULT 'IN_APP', "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL, "correlation_id" VARCHAR(100),
  "version" INTEGER NOT NULL DEFAULT 1, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "support_messages" (
  "id" UUID NOT NULL, "ticket_id" UUID NOT NULL, "author_user_id" UUID NOT NULL,
  "body" VARCHAR(2000) NOT NULL, "visibility" "SupportMessageVisibility" NOT NULL DEFAULT 'CUSTOMER',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "support_audit" (
  "id" UUID NOT NULL, "ticket_id" UUID NOT NULL, "actor_user_id" UUID,
  "action" VARCHAR(150) NOT NULL, "reason" VARCHAR(500), "details" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_audit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "support_tickets_public_reference_key" ON "support_tickets"("public_reference");
CREATE INDEX "support_tickets_requester_user_id_created_at_idx" ON "support_tickets"("requester_user_id", "created_at");
CREATE INDEX "support_tickets_status_priority_created_at_idx" ON "support_tickets"("status", "priority", "created_at");
CREATE INDEX "support_tickets_environment_product_code_category_code_stat_idx" ON "support_tickets"("environment", "product_code", "category_code", "status");
CREATE INDEX "support_tickets_correlation_id_idx" ON "support_tickets"("correlation_id");
CREATE INDEX "support_messages_ticket_id_created_at_idx" ON "support_messages"("ticket_id", "created_at");
CREATE INDEX "support_messages_author_user_id_created_at_idx" ON "support_messages"("author_user_id", "created_at");
CREATE INDEX "support_audit_ticket_id_created_at_idx" ON "support_audit"("ticket_id", "created_at");
CREATE INDEX "support_audit_actor_user_id_created_at_idx" ON "support_audit"("actor_user_id", "created_at");
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_user_id_fkey" FOREIGN KEY("requester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_fkey" FOREIGN KEY("ticket_id") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_user_id_fkey" FOREIGN KEY("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_audit" ADD CONSTRAINT "support_audit_ticket_id_fkey" FOREIGN KEY("ticket_id") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_audit" ADD CONSTRAINT "support_audit_actor_user_id_fkey" FOREIGN KEY("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- PrismaUnsupportedStart
CREATE TRIGGER support_audit_immutable BEFORE UPDATE OR DELETE ON "support_audit" FOR EACH ROW EXECUTE FUNCTION protect_wallet_audit();
-- PrismaUnsupportedEnd
INSERT INTO "permissions"("id","code","description","critical") VALUES
('8b719e02-d64c-4ac1-98d5-91ea10cb7b01','support.self.create','Créer un ticket de support',false),
('8b719e02-d64c-4ac1-98d5-91ea10cb7b02','support.self.read','Consulter ses tickets de support',false),
('8b719e02-d64c-4ac1-98d5-91ea10cb7b03','support.self.reply','Répondre à ses tickets de support',false);
