CREATE TYPE "SubscriptionSeatStatus" AS ENUM ('INVITED', 'ACTIVE', 'REMOVAL_SCHEDULED', 'REVOKED');

CREATE TABLE "subscription_seats" (
  "id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL,
  "assignee_user_id" UUID,
  "assignee_reference" VARCHAR(160),
  "status" "SubscriptionSeatStatus" NOT NULL DEFAULT 'INVITED',
  "active_at" TIMESTAMPTZ(6),
  "removal_scheduled_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_seats_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "subscription_workspaces" (
  "id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL,
  "workspace_type" VARCHAR(50) NOT NULL,
  "workspace_reference" VARCHAR(100) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_workspaces_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_seats_subscription_id_assignee_user_id_key" ON "subscription_seats"("subscription_id", "assignee_user_id");
CREATE INDEX "subscription_seats_subscription_id_status_idx" ON "subscription_seats"("subscription_id", "status");
CREATE UNIQUE INDEX "subscription_workspaces_subscription_id_workspace_type_workspace_reference_key" ON "subscription_workspaces"("subscription_id", "workspace_type", "workspace_reference");
CREATE INDEX "subscription_workspaces_workspace_type_workspace_reference_active_idx" ON "subscription_workspaces"("workspace_type", "workspace_reference", "active");

ALTER TABLE "subscription_seats" ADD CONSTRAINT "subscription_seats_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_workspaces" ADD CONSTRAINT "subscription_workspaces_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
