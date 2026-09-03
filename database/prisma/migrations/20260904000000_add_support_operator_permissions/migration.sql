-- Global supervisor access only; no role assignment is granted by this migration.
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
('cc326e74-3690-496e-a61d-eb26d92f5101', 'support.operator.read', 'Consulter les tickets en supervision globale', true),
('cc326e74-3690-496e-a61d-eb26d92f5102', 'support.operator.reply', 'Répondre aux clients en supervision globale', true);
