-- Governance is additive: a program cannot be activated by its maker.
ALTER TABLE "loyalty_programs"
  ADD COLUMN "created_by_user_id" UUID,
  ADD COLUMN "reviewed_by_user_id" UUID,
  ADD COLUMN "activated_by_user_id" UUID;

ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_activated_by_user_id_fkey" FOREIGN KEY ("activated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('72ce750c-b5e2-4a45-8000-000000000101', 'loyalty.program.read', 'Lire les programmes de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000102', 'loyalty.program.create', 'Créer un brouillon de programme de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000103', 'loyalty.program.update', 'Modifier un brouillon de programme de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000104', 'loyalty.program.submit', 'Soumettre un programme de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000105', 'loyalty.program.review', 'Revoir un programme de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000106', 'loyalty.program.activate', 'Activer un programme de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000107', 'loyalty.program.pause', 'Suspendre ou terminer un programme de fidélité', true)
ON CONFLICT ("code") DO NOTHING;
