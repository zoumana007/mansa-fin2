-- Version 1 remains exact. Version 2 uses largest remainders, JSON array order breaks ties.
-- No historical row, hash, receipt, contribution or accepted calendar is rewritten.
CREATE FUNCTION "tontine_largest_remainder_valid"(net NUMERIC, allocations JSONB)
RETURNS BOOLEAN LANGUAGE SQL IMMUTABLE STRICT AS $$
  WITH raw AS (
    SELECT value, ordinality AS position,
      (value->>'allocationBps')::INTEGER AS bps,
      floor(net * (value->>'allocationBps')::NUMERIC / 10000) AS base,
      mod(net * (value->>'allocationBps')::NUMERIC, 10000) AS remainder
    FROM jsonb_array_elements(allocations) WITH ORDINALITY
  ), ranked AS (
    SELECT *, row_number() OVER (ORDER BY remainder DESC, position ASC) AS priority,
      net - sum(base) OVER () AS remaining FROM raw
  )
  SELECT COALESCE(net > 0 AND net <= 9223372036854775807 AND count(*) BETWEEN 1 AND 10000
    AND sum(bps) = 10000 AND bool_and(bps BETWEEN 1 AND 10000)
    AND bool_and((value->>'amount')::NUMERIC > 0
      AND (value->>'amount')::NUMERIC = base + CASE WHEN priority <= remaining THEN 1 ELSE 0 END), FALSE)
  FROM ranked;
$$;

-- Preserve the full existing immutable-history / consent / independent-review guard.
-- Amend only the nested payout version and allocation equality checks, failing closed
-- if the installed historical definition is not the expected one.
DO $$
DECLARE original TEXT; revised TEXT;
BEGIN
  SELECT pg_get_functiondef('protect_tontine_reduced_preparation()'::regprocedure) INTO original;
  revised := replace(original,
    'NEW."snapshot"->''payout''->>''version'' IS DISTINCT FROM ''1''',
    'COALESCE(NEW."snapshot"->''payout''->>''version'', '''') NOT IN (''1'',''2'')');
  IF revised = original THEN RAISE EXCEPTION 'Unexpected reduced payout version guard'; END IF;
  original := revised;
  revised := replace(original,
    '(allocation->>''amount'')::NUMERIC*10000<>net::NUMERIC*(allocation->>''allocationBps'')::INTEGER',
    '(NEW."snapshot"->''payout''->>''version'' = ''1'' AND (allocation->>''amount'')::NUMERIC*10000<>net::NUMERIC*(allocation->>''allocationBps'')::INTEGER)');
  IF revised = original THEN RAISE EXCEPTION 'Unexpected reduced payout allocation guard'; END IF;
  original := revised;
  revised := replace(original, E'\n  RETURN NEW;\nEND;',
    '  IF NEW."snapshot"->''payout''->>''version'' = ''2'' AND NOT tontine_largest_remainder_valid(net::NUMERIC, amounts->''allocations'') THEN
    RAISE EXCEPTION ''Invalid largest remainder distribution'' USING ERRCODE=''23514'';
  END IF;
  RETURN NEW;
END;');
  IF revised = original THEN RAISE EXCEPTION 'Unexpected reduced payout return guard'; END IF;
  EXECUTE revised;
END;
$$;
