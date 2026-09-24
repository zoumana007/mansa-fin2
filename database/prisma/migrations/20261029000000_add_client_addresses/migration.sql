CREATE TABLE "client_addresses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "recipient_name" VARCHAR(200) NOT NULL,
    "line1" VARCHAR(200) NOT NULL,
    "line2" VARCHAR(200),
    "city" VARCHAR(100) NOT NULL,
    "region" VARCHAR(100),
    "postal_code" VARCHAR(30),
    "country_code" CHAR(2) NOT NULL,
    "is_delivery" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "client_addresses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "client_addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "client_addresses_user_id_archived_at_updated_at_idx" ON "client_addresses"("user_id", "archived_at", "updated_at");
CREATE UNIQUE INDEX "client_addresses_one_delivery_per_user" ON "client_addresses"("user_id") WHERE "is_delivery" AND "archived_at" IS NULL;

CREATE TABLE "client_address_audit" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "address_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(150) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "client_address_audit_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "client_address_audit_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "client_addresses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "client_address_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "client_address_audit_address_id_created_at_idx" ON "client_address_audit"("address_id", "created_at");
CREATE INDEX "client_address_audit_actor_user_id_created_at_idx" ON "client_address_audit"("actor_user_id", "created_at");
