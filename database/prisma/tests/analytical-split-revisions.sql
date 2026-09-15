-- Focused migration test; run only against a disposable PostgreSQL database.
-- This fixture checks the revision migration, not the entire migration history.
\set ON_ERROR_STOP on
BEGIN;
CREATE SCHEMA analytical_revision_test;
SET LOCAL search_path TO analytical_revision_test;
CREATE TABLE client_transaction_category_splits (
  id UUID PRIMARY KEY, owner_user_id UUID NOT NULL, transaction_id UUID NOT NULL,
  category TEXT NOT NULL, amount BIGINT NOT NULL, currency_code CHAR(3) NOT NULL
);
INSERT INTO client_transaction_category_splits VALUES
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'Maison', 60, 'XOF'),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'Loisirs', 40, 'XOF');
\ir ../migrations/20260927000000_version_analytical_splits/migration.sql
DO $$
DECLARE total BIGINT;
BEGIN
  IF (SELECT count(*) FROM analytical_split_revisions) <> 1 THEN
    RAISE EXCEPTION 'Backfill must create one revision per owner and transaction';
  END IF;
  SELECT sum((line->>'amount')::BIGINT) INTO total
  FROM analytical_split_revisions, jsonb_array_elements(allocations) AS line;
  IF total <> 100 THEN RAISE EXCEPTION 'Backfill changed allocated amounts'; END IF;
  BEGIN
    UPDATE analytical_split_revisions SET version = 2;
    RAISE EXCEPTION 'Update unexpectedly succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Analytical split revisions are immutable' THEN RAISE; END IF;
  END;
  BEGIN
    DELETE FROM analytical_split_revisions;
    RAISE EXCEPTION 'Delete unexpectedly succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Analytical split revisions are immutable' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO analytical_split_revisions
      SELECT '00000000-0000-0000-0000-000000000005', owner_user_id, transaction_id, version, currency_code, allocations, created_at
      FROM analytical_split_revisions;
    RAISE EXCEPTION 'Duplicate version unexpectedly succeeded';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END;
$$;
ROLLBACK;
