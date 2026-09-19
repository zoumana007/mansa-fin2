-- Registered clients receive only the SELF-scoped permissions needed by the
-- Client app. Admin, Agent, Merchant and MANSA Pay authorities are excluded.
INSERT INTO "roles" (
  "id", "code", "name", "description", "status", "version", "created_at", "updated_at"
) VALUES (
  '00000000-0000-4000-8000-00000000c001',
  'CLIENT_SELF_SERVICE',
  'Client self-service',
  'Accès strictement limité aux ressources personnelles du client',
  'ACTIVE',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
) ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT '00000000-0000-4000-8000-00000000c001', "id"
FROM "permissions"
WHERE "code" IN (
  'wallet.self.create',
  'wallet.self.read',
  'payment.self.create',
  'payment.self.read',
  'kyc.self.write',
  'kyc.self.read',
  'profile.self.read',
  'profile.self.write',
  'profile.recipient.resolve',
  'transfer.self.create',
  'transfer.self.read',
  'notification.self.read',
  'notification.self.update',
  'support.self.create',
  'support.self.read',
  'support.self.reply',
  'identity.passkey.manage'
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

INSERT INTO "role_assignments" (
  "id", "user_id", "role_id", "scope_type", "scope_id", "reason", "valid_from", "created_at"
)
SELECT
  gen_random_uuid(),
  "users"."id",
  '00000000-0000-4000-8000-00000000c001',
  'SELF',
  "users"."id"::text,
  'Backfill client self-service access',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "users"
WHERE NOT EXISTS (
  SELECT 1
  FROM "role_assignments"
  WHERE "role_assignments"."user_id" = "users"."id"
    AND "role_assignments"."role_id" = '00000000-0000-4000-8000-00000000c001'
    AND "role_assignments"."scope_type" = 'SELF'
    AND "role_assignments"."revoked_at" IS NULL
);
