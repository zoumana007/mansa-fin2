CREATE TABLE "client_subscription_creation_requests" (
  "owner_user_id" UUID NOT NULL,
  "request_key" UUID NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "subscription_id" UUID NOT NULL,
  CONSTRAINT "client_subscription_creation_requests_pkey" PRIMARY KEY ("owner_user_id", "request_key"),
  CONSTRAINT "client_sub_requests_subscription_key" UNIQUE ("subscription_id"),
  CONSTRAINT "client_sub_requests_subscription_fkey" FOREIGN KEY ("subscription_id") REFERENCES "client_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
