CREATE TABLE "location_points" (
  "id" UUID NOT NULL,
  "address_id" UUID NOT NULL,
  "latitude" DECIMAL(9,6) NOT NULL,
  "longitude" DECIMAL(9,6) NOT NULL,
  "accuracy_meters" INTEGER,
  "source_type" VARCHAR(50) NOT NULL,
  "purpose" VARCHAR(100) NOT NULL,
  "precision_class" VARCHAR(50) NOT NULL,
  "consent_reference" VARCHAR(160),
  "retention_class" VARCHAR(80) NOT NULL,
  "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "location_points_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "location_points_address_id_key" UNIQUE ("address_id"),
  CONSTRAINT "location_points_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "client_addresses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "location_points_latitude_range" CHECK ("latitude" >= -90 AND "latitude" <= 90),
  CONSTRAINT "location_points_longitude_range" CHECK ("longitude" >= -180 AND "longitude" <= 180),
  CONSTRAINT "location_points_accuracy_positive" CHECK ("accuracy_meters" IS NULL OR "accuracy_meters" > 0)
);

CREATE INDEX "location_points_purpose_expires_at_idx" ON "location_points"("purpose", "expires_at");
