-- SeedReferenceData
-- Register permissions only. Never grant terminal powers to existing roles.
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
('e3dbef10-994d-4fea-b221-daf0c0dc1101', 'tontine.cancellation.execute', 'Finalize unanimously approved fully refunded Tontine cancellation.', true),
('e3dbef10-994d-4fea-b221-daf0c0dc1102', 'tontine.archive.execute', 'Archive a verified terminal Tontine without deleting history.', true)
ON CONFLICT ("code") DO NOTHING;
