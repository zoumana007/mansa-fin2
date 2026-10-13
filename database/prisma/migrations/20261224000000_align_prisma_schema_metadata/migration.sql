-- Add only the two schema objects absent from historical SQL.
-- Preserve all existing rows, foreign keys, defaults, constraints and index names.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
                 WHERE n.nspname = 'public' AND t.typname = 'P2pLimitDecision') THEN
    CREATE TYPE "P2pLimitDecision" AS ENUM ('ALLOW', 'REJECT', 'UNDER_REVIEW');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "expense_shares_status_created_at_idx"
  ON "expense_shares"("status", "created_at");

-- PostgreSQL accepts an index and FK with the same truncated name, but Prisma
-- requires them to be distinct. Rename only the index; preserve its definition.
DO $$
BEGIN
  IF to_regclass('public.payment_conversation_message_envelopes_recipient_device_key_id_') IS NOT NULL THEN
    ALTER INDEX "payment_conversation_message_envelopes_recipient_device_key_id_"
      RENAME TO "payment_conversation_message_envelopes_recipient_device_key_idx";
  END IF;
END $$;
