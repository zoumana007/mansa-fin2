ALTER TYPE "PayAcceptedMethod" ADD VALUE IF NOT EXISTS 'MANSA_INTERNAL_TRANSFER';

ALTER TABLE "pay_method_capabilities" DROP CONSTRAINT IF EXISTS "pay_method_capability_gate_valid";
ALTER TABLE "pay_method_capabilities" ADD CONSTRAINT "pay_method_capability_gate_valid" CHECK (
  "configuration_version" > 0 AND
  (("method" = 'MANSA_QR' AND "qr_scheme_reference" IS NOT NULL AND "acquirer_reference" IS NULL AND "mobile_money_provider_reference" IS NULL) OR
   ("method" = 'MANSA_INTERNAL_TRANSFER' AND "qr_scheme_reference" IS NULL AND "acquirer_reference" IS NULL AND "mobile_money_provider_reference" IS NULL AND NOT "requires_terminal") OR
   ("method" IN ('CARD_CONTACTLESS', 'CARD_CHIP') AND "acquirer_reference" IS NOT NULL AND "qr_scheme_reference" IS NULL AND "mobile_money_provider_reference" IS NULL AND "requires_terminal") OR
   ("method" = 'MOBILE_MONEY' AND "mobile_money_provider_reference" IS NOT NULL AND "qr_scheme_reference" IS NULL AND "acquirer_reference" IS NULL))
);
