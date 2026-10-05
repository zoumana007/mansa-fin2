CREATE TABLE "tontine_audit" (
  "id" UUID NOT NULL,
  "tontine_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "action" VARCHAR(150) NOT NULL,
  "reason" VARCHAR(500),
  "details" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_audit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tontine_audit_tontine_id_created_at_idx" ON "tontine_audit"("tontine_id", "created_at");
CREATE INDEX "tontine_audit_actor_user_id_created_at_idx" ON "tontine_audit"("actor_user_id", "created_at");
ALTER TABLE "tontine_audit" ADD CONSTRAINT "tontine_audit_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
