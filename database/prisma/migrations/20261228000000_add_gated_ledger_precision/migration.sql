-- Additive precision: existing amount values and immutable posted history keep their unit.
-- No journal is enabled by this migration. Do not enable before all consumers are qualified.
ALTER TABLE "ledger_journals" ADD COLUMN "fractional_posting_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ledger_transactions" ADD COLUMN "precision_version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ledger_entries" ADD COLUMN "fractional_atoms" INTEGER NOT NULL DEFAULT 0;

-- PrismaUnsupportedStart
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_precision_version_valid"
  CHECK ("precision_version" IN (1, 2));
ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_amount_positive";
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_amount_positive"
  CHECK ("amount" >= 0 AND ("amount" > 0 OR "fractional_atoms" > 0));
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_fraction_valid"
  CHECK ("fractional_atoms" BETWEEN 0 AND 9999);

CREATE OR REPLACE FUNCTION validate_ledger_posting() RETURNS trigger AS $$
DECLARE
  debit_total NUMERIC;
  credit_total NUMERIC;
  entry_count INTEGER;
  invalid_count INTEGER;
  fractional_enabled BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'POSTED' THEN
    RAISE EXCEPTION 'ledger transaction must be prepared before posting';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = 'POSTED' AND OLD.status <> 'POSTED' THEN
    -- SHARE prevents disabling the journal concurrently with this posting.
    SELECT fractional_posting_enabled INTO fractional_enabled FROM ledger_journals
      WHERE id = NEW.journal_id FOR SHARE;
    IF NEW.precision_version = 2 AND fractional_enabled IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'fractional Ledger posting is not enabled for this journal';
    END IF;
    SELECT COUNT(*),
           COALESCE(SUM(e.amount::NUMERIC * 10000 + e.fractional_atoms) FILTER (WHERE e.direction = 'DEBIT'), 0),
           COALESCE(SUM(e.amount::NUMERIC * 10000 + e.fractional_atoms) FILTER (WHERE e.direction = 'CREDIT'), 0),
           COUNT(*) FILTER (WHERE e.status <> 'POSTED' OR e.currency_code <> NEW.currency_code
             OR (NEW.precision_version = 1 AND e.fractional_atoms <> 0)
             OR a.currency_code <> NEW.currency_code OR a.country_code <> NEW.country_code
             OR a.environment <> NEW.environment)
      INTO entry_count, debit_total, credit_total, invalid_count
      FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
      WHERE e.transaction_id = NEW.id;
    IF entry_count < 2 OR debit_total <> credit_total OR debit_total <= 0 OR invalid_count > 0 THEN
      RAISE EXCEPTION 'ledger transaction is not balanced or contains invalid entries';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Freeze the entry set once the parent is posted; the pre-existing entry trigger
-- already prevents updates/deletes of posted entries themselves.
CREATE FUNCTION protect_ledger_entry_parent() RETURNS trigger AS $$
DECLARE parent_status "LedgerTransactionStatus";
BEGIN
  SELECT status INTO parent_status FROM ledger_transactions
    WHERE id = NEW.transaction_id FOR UPDATE;
  IF parent_status = 'POSTED' THEN
    RAISE EXCEPTION 'posted Ledger entry set is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER ledger_entry_parent_guard BEFORE INSERT OR UPDATE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION protect_ledger_entry_parent();

-- An entry cannot expose a fractional balance without a completed parent posting.
-- Deferred because the service posts entries before their parent in one transaction.
CREATE FUNCTION validate_exact_ledger_entry_commit() RETURNS trigger AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id
    WHERE e.id = NEW.id AND e.status = 'POSTED' AND
      (t.status <> 'POSTED' OR (e.fractional_atoms <> 0 AND t.precision_version <> 2))
  ) THEN
    RAISE EXCEPTION 'posted Ledger entry requires a valid posted parent';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER ledger_entry_commit_check AFTER INSERT OR UPDATE ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_exact_ledger_entry_commit();
-- PrismaUnsupportedEnd
