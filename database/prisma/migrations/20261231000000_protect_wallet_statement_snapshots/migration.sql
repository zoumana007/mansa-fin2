-- Register least-privilege capabilities, without assigning them to any role.
INSERT INTO permissions(id,code,description,critical) VALUES
 ('ded32aca-8bbf-4e64-b857-7ca56939dc41','statement.generate.self','Capture own Wallet statement from posted Ledger entries',true),
 ('ded32aca-8bbf-4e64-b857-7ca56939dc42','statement.read.self','Read own captured Wallet statement',false),
 ('ded32aca-8bbf-4e64-b857-7ca56939dc43','statement.export.self','Download own Wallet statement export',true)
ON CONFLICT(code) DO NOTHING;
-- PrismaUnsupportedStart
CREATE FUNCTION protect_wallet_statement_snapshot() RETURNS trigger AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.source_snapshot->>'kind'='WALLET_LEDGER_STATEMENT_V1' THEN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Wallet statement snapshot history is immutable'; END IF;
    IF (to_jsonb(NEW)-'status'-'issued_at'-'voided_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'issued_at'-'voided_at') THEN
      RAISE EXCEPTION 'Wallet statement snapshot history is immutable';
    END IF;
    IF NEW.status::TEXT IN ('ISSUED','AVAILABLE') AND NOT EXISTS (SELECT 1 FROM financial_document_versions v WHERE v.document_id=OLD.id) THEN
      RAISE EXCEPTION 'Wallet statement issuance requires an archived artifact version';
    END IF;
  END IF;
  IF TG_OP='INSERT' AND NEW.source_snapshot->>'kind'='WALLET_LEDGER_STATEMENT_V1' THEN
    IF NEW.document_type::TEXT<>'WALLET_ACTIVITY_STATEMENT' OR NEW.status::TEXT<>'GENERATING'
      OR NEW.issued_at IS NOT NULL OR NEW.voided_at IS NOT NULL
      OR NEW.source_snapshot->>'version' IS DISTINCT FROM '1'
      OR jsonb_typeof(NEW.source_snapshot->'version') IS DISTINCT FROM 'number'
      OR jsonb_typeof(NEW.source_snapshot->'lines') IS DISTINCT FROM 'array'
      OR jsonb_array_length(NEW.source_snapshot->'lines')>5000
      OR NEW.source_snapshot->>'walletId' IS DISTINCT FROM NEW.wallet_id::TEXT
      OR NEW.source_snapshot->>'userId' IS DISTINCT FROM NEW.user_id::TEXT
      OR NEW.source_snapshot->>'currencyCode' IS DISTINCT FROM NEW.currency_code
      OR NEW.source_snapshot->>'countryCode' IS DISTINCT FROM NEW.country_code
      OR NEW.period_start IS NULL OR NEW.period_end IS NULL OR NEW.period_start>=NEW.period_end
      OR (NEW.source_snapshot->>'periodStart')::TIMESTAMPTZ IS DISTINCT FROM NEW.period_start
      OR (NEW.source_snapshot->>'periodEnd')::TIMESTAMPTZ IS DISTINCT FROM NEW.period_end
      OR NEW.period_end>(NEW.source_snapshot->>'capturedAt')::TIMESTAMPTZ
      OR NEW.period_end-NEW.period_start>INTERVAL '366 days'
      OR NEW.source_snapshot_hash IS NULL OR NEW.source_snapshot_hash !~ '^[a-f0-9]{64}$'
      OR NOT EXISTS (SELECT 1 FROM wallets w WHERE w.id=NEW.wallet_id AND w.owner_user_id=NEW.user_id
        AND w.currency_code=NEW.currency_code AND w.country_code=NEW.country_code
        AND w.environment=NEW.source_snapshot->>'environment') THEN
      RAISE EXCEPTION 'Invalid Wallet statement snapshot scope';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER wallet_statement_snapshot_guard BEFORE INSERT OR UPDATE OR DELETE ON financial_documents
  FOR EACH ROW EXECUTE FUNCTION protect_wallet_statement_snapshot();
-- PrismaUnsupportedEnd
