INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000960', 'merchant.self.create', 'Créer son profil commerçant', true),
  ('00000000-0000-4000-8000-000000000961', 'merchant.self.read', 'Consulter son profil commerçant', false),
  ('00000000-0000-4000-8000-000000000962', 'merchant.identity.read', 'Identifier un commerçant', false),
  ('00000000-0000-4000-8000-000000000963', 'merchant.read', 'Consulter les commerçants', true),
  ('00000000-0000-4000-8000-000000000964', 'merchant.manage', 'Gérer le statut des commerçants', true),
  ('00000000-0000-4000-8000-000000000965', 'merchant.kyb.review', 'Réviser le KYB commerçant', true),
  ('00000000-0000-4000-8000-000000000966', 'merchant.audit.read', 'Consulter les audits commerçants', true);
