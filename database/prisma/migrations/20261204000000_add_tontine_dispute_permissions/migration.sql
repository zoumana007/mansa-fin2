-- SeedReferenceData
-- Deliberately does not assign these permissions to any role. Role assignment
-- remains an audited Mansa Control / RBAC operation.
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('e8f03891-968b-4cb5-9d25-8bb86901a32c', 'tontine.admin.resolve_dispute', 'Transition and resolve Tontine disputes without direct financial mutation.', true),
  ('36ab915e-261c-43ca-bfbd-4664f5301848', 'tontine.compliance.review', 'Review Tontine compliance evidence and eligibility.', true),
  ('d57f467a-b480-4ec5-8511-6b2616204126', 'tontine.fraud.review', 'Review Tontine fraud signals and risk evidence.', true)
ON CONFLICT ("code") DO NOTHING;
