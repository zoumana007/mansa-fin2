-- No journal activation. Versions 1/2 and their immutable history remain unchanged.
-- PrismaUnsupportedStart
CREATE FUNCTION protect_exact_tontine_payout() RETURNS trigger AS $$
DECLARE
  amounts JSONB; allocation JSONB; field TEXT;
  gross BIGINT; net BIGINT; fee BIGINT; tax BIGINT; commission BIGINT;
  share_sum INTEGER := 0; account_count INTEGER; invalid BOOLEAN;
  group_row RECORD;
BEGIN
  IF NEW.snapshot->>'version' IS DISTINCT FROM '3' THEN RETURN NEW; END IF;
  amounts := NEW.snapshot->'amounts';
  IF jsonb_typeof(NEW.snapshot->'version') IS DISTINCT FROM 'number'
    OR jsonb_typeof(amounts) IS DISTINCT FROM 'object'
    OR jsonb_typeof(amounts->'allocations') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid exact payout snapshot';
  END IF;
  FOREACH field IN ARRAY ARRAY['gross','net','fee','tax','commission'] LOOP
    IF jsonb_typeof(amounts->field) IS DISTINCT FROM 'string'
      OR COALESCE(amounts->>field,'') !~ '^(0|[1-9][0-9]{0,18})$' THEN
      RAISE EXCEPTION 'Invalid exact payout amount';
    END IF;
  END LOOP;
  gross := (amounts->>'gross')::BIGINT; net := (amounts->>'net')::BIGINT;
  fee := (amounts->>'fee')::BIGINT; tax := (amounts->>'tax')::BIGINT;
  commission := (amounts->>'commission')::BIGINT;
  IF net <= 0 OR gross::NUMERIC <> net::NUMERIC + fee + tax OR commission > fee
    OR jsonb_array_length(amounts->'allocations') NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Unbalanced exact payout snapshot';
  END IF;
  SELECT t.*, r.expected_gross_amount INTO group_row FROM tontines t
    JOIN tontine_rounds r ON r.tontine_id=t.id WHERE r.id=NEW.round_id;
  IF NOT FOUND OR group_row.collection_ledger_account_id IS NULL
    OR gross <> group_row.expected_gross_amount OR NEW.prepared_by_user_id <> group_row.creator_user_id THEN
    RAISE EXCEPTION 'Invalid exact payout context';
  END IF;
  FOR allocation IN SELECT value FROM jsonb_array_elements(amounts->'allocations') LOOP
    IF jsonb_typeof(allocation->'amount') IS DISTINCT FROM 'string'
      OR COALESCE(allocation->>'amount','') !~ '^(0|[1-9][0-9]{0,18})$'
      OR jsonb_typeof(allocation->'fractionalAtoms') IS DISTINCT FROM 'number'
      OR COALESCE(allocation->>'fractionalAtoms','') !~ '^(0|[1-9][0-9]{0,3})$'
      OR jsonb_typeof(allocation->'allocationBps') IS DISTINCT FROM 'number'
      OR COALESCE(allocation->>'allocationBps','') !~ '^[1-9][0-9]{0,4}$'
      OR (allocation->>'allocationBps')::INTEGER > 10000 THEN
      RAISE EXCEPTION 'Invalid exact payout allocation';
    END IF;
    IF (allocation->>'amount')::BIGINT::NUMERIC * 10000 + (allocation->>'fractionalAtoms')::INTEGER
      <> net::NUMERIC * (allocation->>'allocationBps')::INTEGER THEN
      RAISE EXCEPTION 'Exact payout entitlement differs';
    END IF;
    share_sum := share_sum + (allocation->>'allocationBps')::INTEGER;
    IF NOT EXISTS (SELECT 1 FROM wallets w JOIN tontine_members m ON m.user_id=w.owner_user_id
      WHERE w.id::TEXT=allocation->>'walletId' AND w.ledger_account_id::TEXT=allocation->>'accountId'
        AND w.owner_user_id::TEXT=allocation->>'userId' AND m.id::TEXT=allocation->>'memberId'
        AND m.tontine_id=group_row.id AND w.currency_code=group_row.currency_code
        AND w.country_code=group_row.country_code AND w.environment=group_row.environment) THEN
      RAISE EXCEPTION 'Exact payout beneficiary context differs';
    END IF;
  END LOOP;
  SELECT COUNT(DISTINCT value->>'accountId') INTO account_count FROM jsonb_array_elements(amounts->'allocations');
  IF share_sum <> 10000 OR account_count <> jsonb_array_length(amounts->'allocations') THEN
    RAISE EXCEPTION 'Invalid exact payout shares';
  END IF;
  IF NEW.status='PAID' THEN
    IF NOT EXISTS (SELECT 1 FROM ledger_transactions l WHERE l.id=NEW.ledger_transaction_id
      AND l.status='POSTED' AND l.precision_version=2 AND l.type='TONTINE_PAYOUT'
      AND l.business_reference=NEW.public_reference AND l.created_by_user_id=group_row.creator_user_id
      AND l.currency_code=group_row.currency_code AND l.country_code=group_row.country_code
      AND l.environment=group_row.environment AND l.effective_at=NEW.paid_at) THEN
      RAISE EXCEPTION 'Exact payout Ledger proof is invalid';
    END IF;
    WITH expected(account_id,direction,amount,fraction) AS (
      SELECT group_row.collection_ledger_account_id::TEXT,'DEBIT',gross::TEXT,'0'
      UNION ALL SELECT value->>'accountId','CREDIT',value->>'amount',value->>'fractionalAtoms' FROM jsonb_array_elements(amounts->'allocations')
      UNION ALL SELECT NEW.snapshot->>'feeAccountId','CREDIT',(fee-commission)::TEXT,'0' WHERE fee>commission
      UNION ALL SELECT NEW.snapshot->>'commissionAccountId','CREDIT',commission::TEXT,'0' WHERE commission>0
      UNION ALL SELECT NEW.snapshot->>'taxAccountId','CREDIT',tax::TEXT,'0' WHERE tax>0
    ), actual AS (
      SELECT account_id::TEXT,direction::TEXT,amount::TEXT,fractional_atoms::TEXT FROM ledger_entries
        WHERE transaction_id=NEW.ledger_transaction_id AND status='POSTED' AND currency_code=group_row.currency_code
    ) SELECT EXISTS ((TABLE expected EXCEPT ALL TABLE actual) UNION ALL (TABLE actual EXCEPT ALL TABLE expected)) INTO invalid;
    IF invalid THEN RAISE EXCEPTION 'Exact payout Ledger allocations differ'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER tontine_exact_payout_guard BEFORE INSERT OR UPDATE ON tontine_payouts
  FOR EACH ROW EXECUTE FUNCTION protect_exact_tontine_payout();
-- PrismaUnsupportedEnd
