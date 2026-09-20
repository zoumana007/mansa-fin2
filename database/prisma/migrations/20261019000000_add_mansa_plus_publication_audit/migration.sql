-- Content governance authority for Mansa+. Existing snapshots remain readable;
-- new publication flows populate the separate maker/checker identities and audit.
ALTER TABLE "mansa_plus_experience_snapshots"
  ADD COLUMN "created_by_user_id" UUID,
  ADD COLUMN "reviewed_by_user_id" UUID,
  ADD COLUMN "approved_by_user_id" UUID;

ALTER TABLE "mansa_plus_experience_snapshots"
  ADD CONSTRAINT "mansa_plus_experience_snapshots_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "mansa_plus_experience_snapshots_reviewed_by_user_id_fkey"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "mansa_plus_experience_snapshots_approved_by_user_id_fkey"
    FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "mansa_plus_experience_snapshots_created_by_user_id_status_idx"
  ON "mansa_plus_experience_snapshots"("created_by_user_id", "status");

CREATE TABLE "mansa_plus_snapshot_audit" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "snapshot_id" UUID NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "action" VARCHAR(120) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "details" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mansa_plus_snapshot_audit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mansa_plus_snapshot_audit_snapshot_id_fkey"
    FOREIGN KEY ("snapshot_id") REFERENCES "mansa_plus_experience_snapshots"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mansa_plus_snapshot_audit_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "mansa_plus_snapshot_audit_snapshot_id_created_at_idx"
  ON "mansa_plus_snapshot_audit"("snapshot_id", "created_at");
CREATE INDEX "mansa_plus_snapshot_audit_actor_user_id_created_at_idx"
  ON "mansa_plus_snapshot_audit"("actor_user_id", "created_at");

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('72ce750c-b5e2-4a45-8000-000000000001', 'mansa_plus.snapshot.read', 'Lire les snapshots Mansa+', true),
  ('72ce750c-b5e2-4a45-8000-000000000002', 'mansa_plus.snapshot.create', 'Créer un brouillon Mansa+', true),
  ('72ce750c-b5e2-4a45-8000-000000000003', 'mansa_plus.snapshot.update', 'Modifier un brouillon Mansa+', true),
  ('72ce750c-b5e2-4a45-8000-000000000004', 'mansa_plus.snapshot.submit', 'Soumettre un snapshot Mansa+', true),
  ('72ce750c-b5e2-4a45-8000-000000000005', 'mansa_plus.snapshot.approve', 'Approuver un snapshot Mansa+', true),
  ('72ce750c-b5e2-4a45-8000-000000000006', 'mansa_plus.snapshot.publish', 'Publier un snapshot Mansa+', true)
  ,('72ce750c-b5e2-4a45-8000-000000000007', 'mansa_plus.snapshot.review', 'Revoir un snapshot Mansa+', true)
ON CONFLICT ("code") DO NOTHING;
