-- Extend existing guards, retaining consent, refund and history protections.
-- No journal is activated by this migration.
-- PrismaUnsupportedStart
DO $migration$
DECLARE original TEXT; marker TEXT; replacement TEXT; change RECORD;
BEGIN
  original := pg_get_functiondef('public.protect_tontine_reduced_preparation()'::regprocedure);
  FOR change IN SELECT * FROM (VALUES
    ($old$COALESCE(NEW."snapshot"->'payout'->>'version', '') NOT IN ('1','2')$old$,
     $new$COALESCE(NEW."snapshot"->'payout'->>'version', '') NOT IN ('1','2','3')$new$),
    ($old$COALESCE(allocation->>'amount','') !~ '^[1-9][0-9]{0,18}$'$old$,
     $new$COALESCE(allocation->>'amount','') !~ (CASE WHEN NEW."snapshot"->'payout'->>'version'='3' THEN '^(0|[1-9][0-9]{0,18})$' ELSE '^[1-9][0-9]{0,18}$' END)$new$),
    ($old$(NEW."snapshot"->'payout'->>'version' = '1' AND (allocation->>'amount')::NUMERIC*10000<>net::NUMERIC*(allocation->>'allocationBps')::INTEGER)$old$,
     $new$(NEW."snapshot"->'payout'->>'version' IN ('1','3') AND ((allocation->>'amount')::BIGINT::NUMERIC*10000 + CASE WHEN NEW."snapshot"->'payout'->>'version'='3' THEN (allocation->>'fractionalAtoms')::INTEGER ELSE 0 END)<>net::NUMERIC*(allocation->>'allocationBps')::INTEGER)$new$),
    ($old$allocated := allocated+(allocation->>'amount')::NUMERIC;$old$,
     $new$allocated := allocated+(allocation->>'amount')::BIGINT::NUMERIC*10000 + CASE WHEN NEW."snapshot"->'payout'->>'version'='3' THEN (allocation->>'fractionalAtoms')::INTEGER ELSE 0 END;$new$),
    ($old$IF allocated<>net OR shares<>10000$old$,
     $new$IF allocated<>net::NUMERIC*10000 OR shares<>10000$new$),
    ($old$FOR allocation IN SELECT * FROM jsonb_array_elements(amounts->'allocations') LOOP$old$,
     $new$FOR allocation IN SELECT * FROM jsonb_array_elements(amounts->'allocations') LOOP
       IF NEW."snapshot"->'payout'->>'version'='3' THEN
         IF jsonb_typeof(NEW."snapshot"->'payout'->'version') IS DISTINCT FROM 'number'
           OR jsonb_typeof(allocation->'fractionalAtoms') IS DISTINCT FROM 'number'
           OR COALESCE(allocation->>'fractionalAtoms','') !~ '^(0|[1-9][0-9]{0,3})$'
           OR jsonb_typeof(allocation->'allocationBps') IS DISTINCT FROM 'number'
           OR jsonb_typeof(allocation->'amount') IS DISTINCT FROM 'string' THEN
           RAISE EXCEPTION 'Invalid reduced exact encoding' USING ERRCODE='23514';
         END IF;
         IF NOT EXISTS (SELECT 1 FROM wallets w JOIN tontine_members m ON m.user_id=w.owner_user_id
           JOIN tontines t ON t.id=m.tontine_id
           WHERE m.tontine_id=source."tontine_id" AND m.id::TEXT=allocation->>'memberId'
             AND w.id::TEXT=allocation->>'walletId' AND w.owner_user_id::TEXT=allocation->>'userId'
             AND w.ledger_account_id::TEXT=allocation->>'accountId'
             AND w.country_code=t.country_code AND w.currency_code=t.currency_code AND w.environment=t.environment) THEN
           RAISE EXCEPTION 'Invalid reduced exact beneficiary' USING ERRCODE='23514';
         END IF;
       ELSIF COALESCE(allocation->>'fractionalAtoms','0') <> '0' THEN
         RAISE EXCEPTION 'Legacy reduced fraction is forbidden' USING ERRCODE='23514';
       END IF;
     $new$)
  ) AS edits(old_text,new_text) LOOP
    marker := change.old_text; replacement := change.new_text;
    IF strpos(original,marker)=0 THEN RAISE EXCEPTION 'Unexpected reduced preparation guard version'; END IF;
    original := replace(original,marker,replacement);
  END LOOP;
  EXECUTE original;

  original := pg_get_functiondef('public.verify_tontine_reduced_settlement_evidence(tontine_reduced_payout_settlements,boolean)'::regprocedure);
  FOR change IN SELECT * FROM (VALUES
    ($old$amounts := prep."snapshot"->'payout'->'amounts';$old$,
     $new$amounts := prep."snapshot"->'payout'->'amounts';
       IF posting."precision_version" IS DISTINCT FROM (CASE WHEN prep."snapshot"->'payout'->>'version'='3' THEN 2 ELSE 1 END) THEN
         RAISE EXCEPTION 'Reduced payment precision differs' USING ERRCODE='23514';
       END IF;$new$),
    ($old$(amounts->>'gross')::BIGINT$old$,$new$(amounts->>'gross')::BIGINT::NUMERIC*10000$new$),
    ($old$(a->>'amount')::BIGINT FROM jsonb_array_elements(amounts->'allocations') a$old$,
     $new$(a->>'amount')::BIGINT::NUMERIC*10000 + CASE WHEN prep."snapshot"->'payout'->>'version'='3' THEN (a->>'fractionalAtoms')::INTEGER ELSE 0 END FROM jsonb_array_elements(amounts->'allocations') a$new$),
    ($old$(amounts->>'fee')::BIGINT-(amounts->>'commission')::BIGINT$old$,
     $new$((amounts->>'fee')::BIGINT::NUMERIC-(amounts->>'commission')::BIGINT)*10000$new$),
    ($old$'CREDIT',(amounts->>'commission')::BIGINT WHERE$old$,
     $new$'CREDIT',(amounts->>'commission')::BIGINT::NUMERIC*10000 WHERE$new$),
    ($old$'CREDIT',(amounts->>'tax')::BIGINT WHERE$old$,
     $new$'CREDIT',(amounts->>'tax')::BIGINT::NUMERIC*10000 WHERE$new$),
    ($old$e."direction"::TEXT,e."amount" FROM "ledger_entries"$old$,
     $new$e."direction"::TEXT,e."amount"::NUMERIC*10000+e."fractional_atoms" FROM "ledger_entries"$new$)
  ) AS edits(old_text,new_text) LOOP
    IF strpos(original,change.old_text)=0 THEN RAISE EXCEPTION 'Unexpected reduced settlement guard version'; END IF;
    original := replace(original,change.old_text,change.new_text);
  END LOOP;
  EXECUTE original;
END;
$migration$;
-- PrismaUnsupportedEnd
