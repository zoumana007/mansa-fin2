CREATE TABLE "client_request_expiry_policies" (
  "id" VARCHAR(20) PRIMARY KEY CHECK ("id" = 'default'),
  "request_days" INTEGER NOT NULL CHECK ("request_days" BETWEEN 1 AND 90),
  "share_days" INTEGER NOT NULL CHECK ("share_days" BETWEEN 1 AND 90),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "updated_at" TIMESTAMPTZ(6) NOT NULL
);

INSERT INTO "client_request_expiry_policies" ("id", "request_days", "share_days", "updated_at")
VALUES ('default', 7, 30, CURRENT_TIMESTAMP);

ALTER TABLE "expense_shares"
  ADD COLUMN "collection_expires_at" TIMESTAMPTZ(6);

INSERT INTO "permissions" ("id", "code", "description", "critical")
VALUES ('15c481b0-1c49-420e-8ca6-66a286130d91', 'transfer.request-expiry.manage',
        'Gérer les échéances des demandes d’argent et des parts de dépense', true);
