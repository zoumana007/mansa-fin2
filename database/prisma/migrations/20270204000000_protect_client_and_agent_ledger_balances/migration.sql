-- The balance is derived across rows, so PostgreSQL requires a constraint
-- trigger rather than an invalid cross-table CHECK expression. No history is rewritten.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '5s';

-- PrismaUnsupportedStart
CREATE FUNCTION assert_protected_ledger_balance(account_uuid UUID) RETURNS void AS $$
DECLARE account_type "LedgerAccountType";
        account_normal "LedgerNormalBalance";
        balance_atoms NUMERIC;
BEGIN
  -- Write, not just row-lock: a concurrent REPEATABLE READ/SERIALIZABLE writer
  -- must abort its stale snapshot. Also serialize attachment of a new wallet/float.
  UPDATE ledger_accounts SET status = status WHERE id = account_uuid
    RETURNING type, normal_balance INTO account_type, account_normal;
  IF NOT FOUND THEN RAISE EXCEPTION 'protected ledger account is missing'; END IF;
  IF EXISTS (SELECT 1 FROM wallets WHERE ledger_account_id = account_uuid AND owner_user_id IS NOT NULL)
    OR EXISTS (SELECT 1 FROM cash_agent_float_accounts WHERE ledger_account_id = account_uuid) THEN
    IF account_type <> 'LIABILITY' OR account_normal <> 'CREDIT' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'protected ledger accounts must be credit liabilities', CONSTRAINT = 'protected_ledger_account_shape';
    END IF;
    SELECT COALESCE(SUM((CASE WHEN e.direction = 'CREDIT' THEN 1 ELSE -1 END)
      * (e.amount::numeric * 10000 + e.fractional_atoms)), 0) INTO balance_atoms
    FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id
    WHERE e.account_id = account_uuid AND e.status = 'POSTED' AND t.status = 'POSTED';
    IF balance_atoms < 0 THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'protected ledger balance must not be negative', CONSTRAINT = 'protected_ledger_balance_nonnegative';
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION check_posted_protected_balances() RETURNS trigger AS $$
DECLARE affected UUID;
BEGIN
  FOR affected IN SELECT DISTINCT account_id FROM ledger_entries WHERE transaction_id = NEW.id ORDER BY account_id LOOP
    PERFORM assert_protected_ledger_balance(affected);
  END LOOP;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER ledger_protected_balance_commit
  AFTER UPDATE ON ledger_transactions DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.status = 'POSTED') EXECUTE FUNCTION check_posted_protected_balances();

CREATE FUNCTION check_protected_ledger_attachment() RETURNS trigger AS $$
BEGIN
  PERFORM assert_protected_ledger_balance(NEW.ledger_account_id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER wallet_protected_balance_commit
  AFTER INSERT OR UPDATE ON wallets DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_protected_ledger_attachment();
CREATE CONSTRAINT TRIGGER agent_float_protected_balance_commit
  AFTER INSERT OR UPDATE ON cash_agent_float_accounts DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_protected_ledger_attachment();

CREATE FUNCTION check_protected_ledger_shape() RETURNS trigger AS $$
BEGIN
  IF NEW.type IS DISTINCT FROM OLD.type OR NEW.normal_balance IS DISTINCT FROM OLD.normal_balance THEN
    PERFORM assert_protected_ledger_balance(NEW.id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER ledger_protected_account_shape AFTER UPDATE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION check_protected_ledger_shape();

-- Existing incompatible data must be reconciled, never silently clamped to zero.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM ledger_accounts a WHERE
    (EXISTS (SELECT 1 FROM wallets w WHERE w.ledger_account_id = a.id AND w.owner_user_id IS NOT NULL)
      OR EXISTS (SELECT 1 FROM cash_agent_float_accounts f WHERE f.ledger_account_id = a.id))
    AND (a.type <> 'LIABILITY' OR a.normal_balance <> 'CREDIT')) THEN
    RAISE EXCEPTION 'pre-existing protected ledger account shape requires reconciliation';
  END IF;
  IF EXISTS (
    SELECT e.account_id FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id
    WHERE e.status = 'POSTED' AND t.status = 'POSTED' AND
      (EXISTS (SELECT 1 FROM wallets w WHERE w.ledger_account_id = e.account_id AND w.owner_user_id IS NOT NULL)
       OR EXISTS (SELECT 1 FROM cash_agent_float_accounts f WHERE f.ledger_account_id = e.account_id))
    GROUP BY e.account_id HAVING SUM((CASE WHEN e.direction = 'CREDIT' THEN 1 ELSE -1 END) * (e.amount::numeric * 10000 + e.fractional_atoms)) < 0
  ) THEN RAISE EXCEPTION 'pre-existing negative protected ledger balance requires reconciliation'; END IF;
END $$;
-- PrismaUnsupportedEnd
COMMIT;
