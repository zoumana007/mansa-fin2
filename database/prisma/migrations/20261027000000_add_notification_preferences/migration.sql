CREATE TYPE "NotificationChannel" AS ENUM ('PUSH', 'SMS', 'EMAIL');

CREATE TABLE "notification_preferences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "recipient_user_id" UUID NOT NULL,
    "category" "NotificationCategory" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "quiet_hours_start_minute" SMALLINT,
    "quiet_hours_end_minute" SMALLINT,
    "locale" VARCHAR(15),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notification_preferences_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "notification_preferences_recipient_user_id_category_channel_key" ON "notification_preferences"("recipient_user_id", "category", "channel");
CREATE INDEX "notification_preferences_recipient_user_id_updated_at_idx" ON "notification_preferences"("recipient_user_id", "updated_at");

CREATE TABLE "notification_preference_audit" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "notification_preference_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(150) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notification_preference_audit_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notification_preference_audit_notification_preference_id_fkey" FOREIGN KEY ("notification_preference_id") REFERENCES "notification_preferences"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "notification_preference_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "notification_preference_audit_notification_preference_id_created_at_idx" ON "notification_preference_audit"("notification_preference_id", "created_at");
CREATE INDEX "notification_preference_audit_actor_user_id_created_at_idx" ON "notification_preference_audit"("actor_user_id", "created_at");
