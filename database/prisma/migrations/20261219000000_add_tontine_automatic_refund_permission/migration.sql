-- SeedReferenceData
-- Register the automation permission, never assign it to a role or create a user.
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('c80745b2-f65d-4e68-aaf7-76d934fb5f56', 'tontine.refund.automatic.execute', 'Execute consented Tontine refunds using the approved remaining-principal formula.', true)
ON CONFLICT ("code") DO NOTHING;
