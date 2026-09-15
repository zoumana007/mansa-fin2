CREATE TYPE "CapabilityClientPresentation" AS ENUM ('STANDARD', 'COMING_SOON', 'UNAVAILABLE', 'CUSTOM_MESSAGE');

ALTER TABLE "capability_definitions"
  ADD COLUMN "default_client_presentation" "CapabilityClientPresentation" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "default_client_message" VARCHAR(280);

ALTER TABLE "capability_rules"
  ADD COLUMN "client_presentation" "CapabilityClientPresentation" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "client_message" VARCHAR(280);

ALTER TABLE "capability_definitions"
  ADD CONSTRAINT "capability_definitions_default_client_message_required"
  CHECK ("default_client_presentation" <> 'CUSTOM_MESSAGE' OR char_length(btrim("default_client_message")) BETWEEN 1 AND 280);

ALTER TABLE "capability_rules"
  ADD CONSTRAINT "capability_rules_client_message_required"
  CHECK ("client_presentation" <> 'CUSTOM_MESSAGE' OR char_length(btrim("client_message")) BETWEEN 1 AND 280);
