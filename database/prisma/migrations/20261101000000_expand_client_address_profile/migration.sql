ALTER TABLE "client_addresses"
  ADD COLUMN "neighborhood" VARCHAR(100),
  ADD COLUMN "landmark" VARCHAR(200),
  ADD COLUMN "contact_phone" VARCHAR(20),
  ADD COLUMN "delivery_instructions" VARCHAR(500),
  ADD COLUMN "pickup_point_label" VARCHAR(160);
