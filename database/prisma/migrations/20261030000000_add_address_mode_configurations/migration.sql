CREATE TABLE "address_mode_configurations" (
  "id" UUID NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "CapabilityLifecycleStatus" NOT NULL DEFAULT 'DRAFT',
  "manual_entry_enabled" BOOLEAN NOT NULL DEFAULT true,
  "map_selection_enabled" BOOLEAN NOT NULL DEFAULT false,
  "map_style_url" VARCHAR(2048),
  "map_attribution" VARCHAR(500),
  "source_reference" VARCHAR(160),
  "created_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "published_by_user_id" UUID,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "address_mode_configurations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "address_mode_configurations_country_code_version_key" UNIQUE ("country_code", "version"),
  CONSTRAINT "address_mode_configurations_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "address_mode_configurations_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "address_mode_configurations_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "address_mode_configurations_map_requires_style" CHECK (NOT "map_selection_enabled" OR "map_style_url" IS NOT NULL)
);

CREATE INDEX "address_mode_configurations_country_code_status_published_at_idx"
  ON "address_mode_configurations"("country_code", "status", "published_at");

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
('fa9b85f1-80dc-48c6-ae26-09a87c0c0131', 'address_mode.read', 'Lire les configurations d’adresse', false),
('fa9b85f1-80dc-48c6-ae26-09a87c0c0132', 'address_mode.create', 'Créer une configuration d’adresse', true),
('fa9b85f1-80dc-48c6-ae26-09a87c0c0133', 'address_mode.submit', 'Soumettre une configuration d’adresse', true),
('fa9b85f1-80dc-48c6-ae26-09a87c0c0134', 'address_mode.approve', 'Approuver une configuration d’adresse', true),
('fa9b85f1-80dc-48c6-ae26-09a87c0c0135', 'address_mode.publish', 'Publier une configuration d’adresse', true)
ON CONFLICT ("code") DO NOTHING;
