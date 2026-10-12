-- SeedReferenceData
-- Register the critical permission only. Never grant it to an existing role.
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('c7613fd6-0888-41d7-b2be-cddf9cfd3b5c', 'tontine.refund.execute', 'Execute approved manual Tontine refunds with independent operator and unanimous consent.', true)
ON CONFLICT ("code") DO NOTHING;
