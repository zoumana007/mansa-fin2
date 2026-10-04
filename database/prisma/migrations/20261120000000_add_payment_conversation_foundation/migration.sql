CREATE TYPE "PaymentConversationKind" AS ENUM ('DIRECT', 'GROUP');
CREATE TYPE "PaymentConversationParticipantRole" AS ENUM ('OWNER', 'MEMBER');

CREATE TABLE "payment_conversations" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "kind" "PaymentConversationKind" NOT NULL,
  "direct_key" VARCHAR(128),
  "expense_group_id" UUID,
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "payment_conversations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_conversations_public_reference_key" ON "payment_conversations"("public_reference");
CREATE UNIQUE INDEX "payment_conversations_direct_key_key" ON "payment_conversations"("direct_key");
CREATE UNIQUE INDEX "payment_conversations_expense_group_id_key" ON "payment_conversations"("expense_group_id");
CREATE INDEX "payment_conversations_country_code_environment_created_at_idx" ON "payment_conversations"("country_code", "environment", "created_at");
ALTER TABLE "payment_conversations" ADD CONSTRAINT "payment_conversations_expense_group_id_fkey" FOREIGN KEY ("expense_group_id") REFERENCES "expense_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "payment_conversation_participants" (
  "id" UUID NOT NULL,
  "conversation_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "PaymentConversationParticipantRole" NOT NULL DEFAULT 'MEMBER',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_conversation_participants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_conversation_participants_conversation_id_user_id_key" ON "payment_conversation_participants"("conversation_id", "user_id");
CREATE INDEX "payment_conversation_participants_user_id_created_at_idx" ON "payment_conversation_participants"("user_id", "created_at");
ALTER TABLE "payment_conversation_participants" ADD CONSTRAINT "payment_conversation_participants_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "payment_conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_conversation_participants" ADD CONSTRAINT "payment_conversation_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "payment_conversation_device_keys" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "device_id" UUID NOT NULL,
  "key_id" VARCHAR(100) NOT NULL,
  "algorithm" VARCHAR(80) NOT NULL,
  "public_key" TEXT NOT NULL,
  "fingerprint" CHAR(64) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_conversation_device_keys_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_conversation_device_keys_key_id_key" ON "payment_conversation_device_keys"("key_id");
CREATE UNIQUE INDEX "payment_conversation_device_keys_fingerprint_key" ON "payment_conversation_device_keys"("fingerprint");
CREATE UNIQUE INDEX "payment_conversation_device_keys_user_id_device_id_key_id_key" ON "payment_conversation_device_keys"("user_id", "device_id", "key_id");
CREATE INDEX "payment_conversation_device_keys_user_id_revoked_at_idx" ON "payment_conversation_device_keys"("user_id", "revoked_at");
ALTER TABLE "payment_conversation_device_keys" ADD CONSTRAINT "payment_conversation_device_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_conversation_device_keys" ADD CONSTRAINT "payment_conversation_device_keys_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "user_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "payment_conversation_messages" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "conversation_id" UUID NOT NULL,
  "sender_user_id" UUID NOT NULL,
  "sender_device_key_id" UUID NOT NULL,
  "client_message_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "payment_conversation_messages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_conversation_messages_public_reference_key" ON "payment_conversation_messages"("public_reference");
CREATE UNIQUE INDEX "payment_conversation_messages_sender_user_id_client_message_id_key" ON "payment_conversation_messages"("sender_user_id", "client_message_id");
CREATE INDEX "payment_conversation_messages_conversation_id_created_at_idx" ON "payment_conversation_messages"("conversation_id", "created_at");
ALTER TABLE "payment_conversation_messages" ADD CONSTRAINT "payment_conversation_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "payment_conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_conversation_messages" ADD CONSTRAINT "payment_conversation_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_conversation_messages" ADD CONSTRAINT "payment_conversation_messages_sender_device_key_id_fkey" FOREIGN KEY ("sender_device_key_id") REFERENCES "payment_conversation_device_keys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "payment_conversation_message_envelopes" (
  "id" UUID NOT NULL,
  "message_id" UUID NOT NULL,
  "recipient_device_key_id" UUID NOT NULL,
  "algorithm" VARCHAR(80) NOT NULL,
  "nonce" VARCHAR(300) NOT NULL,
  "ciphertext" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_conversation_message_envelopes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_conversation_message_envelopes_message_id_recipient_device_key_id_key" ON "payment_conversation_message_envelopes"("message_id", "recipient_device_key_id");
CREATE INDEX "payment_conversation_message_envelopes_recipient_device_key_id_created_at_idx" ON "payment_conversation_message_envelopes"("recipient_device_key_id", "created_at");
ALTER TABLE "payment_conversation_message_envelopes" ADD CONSTRAINT "payment_conversation_message_envelopes_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "payment_conversation_messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_conversation_message_envelopes" ADD CONSTRAINT "payment_conversation_message_envelopes_recipient_device_key_id_fkey" FOREIGN KEY ("recipient_device_key_id") REFERENCES "payment_conversation_device_keys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
