-- SeedReferenceData
-- Critical permissions only: no role assignment.
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
('a3418906-835b-4f05-b652-fab1b781fa01', 'tontine.completion.configure', 'Configure natural Tontine completion.', true),
('a3418906-835b-4f05-b652-fab1b781fa02', 'tontine.completion.execute', 'Complete a settled Tontine after financial verification.', true)
ON CONFLICT ("code") DO NOTHING;
