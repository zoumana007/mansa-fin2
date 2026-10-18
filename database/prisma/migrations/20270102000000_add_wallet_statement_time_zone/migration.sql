ALTER TABLE wallets ADD COLUMN statement_time_zone VARCHAR(100) NOT NULL DEFAULT 'UTC';
ALTER TABLE wallets ADD COLUMN statement_time_zone_version INTEGER NOT NULL DEFAULT 1;
INSERT INTO permissions(id,code,description,critical) VALUES
 ('ded32aca-8bbf-4e64-b857-7ca56939dc44','statement.period.manage','Manage audited account statement reference time zones',true)
ON CONFLICT(code) DO NOTHING;
-- PrismaUnsupportedStart
CREATE FUNCTION protect_wallet_statement_time_zone() RETURNS trigger AS $$
BEGIN
  IF NEW.statement_time_zone_version<1 THEN
    RAISE EXCEPTION 'Invalid statement time zone policy';
  END IF;
  IF (TG_OP='INSERT' OR NEW.statement_time_zone IS DISTINCT FROM OLD.statement_time_zone) AND NEW.statement_time_zone<>'UTC' THEN
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name=NEW.statement_time_zone) THEN RAISE EXCEPTION 'Invalid statement time zone policy'; END IF;
  END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.statement_time_zone IS DISTINCT FROM OLD.statement_time_zone THEN
      IF NEW.statement_time_zone_version<>OLD.statement_time_zone_version+1 THEN RAISE EXCEPTION 'Statement time zone revision required'; END IF;
    ELSIF NEW.statement_time_zone_version<>OLD.statement_time_zone_version THEN
      RAISE EXCEPTION 'Statement time zone revision cannot change alone';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER wallet_statement_time_zone_guard BEFORE INSERT OR UPDATE ON wallets
 FOR EACH ROW EXECUTE FUNCTION protect_wallet_statement_time_zone();
-- PrismaUnsupportedEnd
