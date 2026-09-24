-- An AddressProfile may be identified by a landmark, neighbourhood, pickup point,
-- or voluntary map pin. Street/number must not be mandatory across countries.
ALTER TABLE "client_addresses"
  ALTER COLUMN "line1" DROP NOT NULL;
