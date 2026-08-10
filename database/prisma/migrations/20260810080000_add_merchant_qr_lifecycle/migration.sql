-- PrismaUnsupportedStart
ALTER TABLE "merchant_qr_codes" ADD CONSTRAINT "merchant_qr_codes_cancellation_valid" CHECK (
  ("status" = 'CANCELLED' AND "cancelled_at" IS NOT NULL)
  OR ("status" <> 'CANCELLED' AND "cancelled_at" IS NULL)
);
-- PrismaUnsupportedEnd

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000969', 'merchant.qr.read', 'Consulter ses QR commerçants', false),
  ('00000000-0000-4000-8000-000000000970', 'merchant.qr.cancel', 'Annuler un QR commerçant actif', true);
