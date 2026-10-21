-- Drain old API instances before applying: new statement inserts require a decision.
CREATE TABLE wallet_statement_decisions (
  public_reference VARCHAR(50) NOT NULL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  request_hash CHAR(64) NOT NULL,
  outcome VARCHAR(12) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX wallet_statement_decisions_wallet_id_created_at_idx ON wallet_statement_decisions(wallet_id,created_at);

-- PrismaUnsupportedStart
ALTER TABLE wallet_statement_decisions ADD CONSTRAINT wallet_statement_decision_shape CHECK (
  public_reference ~ '^fnd_[a-f0-9]{40}$' AND request_hash ~ '^[a-f0-9]{64}$'
  AND outcome IN ('CREATED','ABANDONED')
);
CREATE FUNCTION protect_wallet_statement_decision() RETURNS trigger AS $$
BEGIN
  IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Wallet statement decisions are immutable'; END IF;
  IF NOT EXISTS (SELECT 1 FROM wallets WHERE id=NEW.wallet_id AND owner_user_id=NEW.user_id) THEN
    RAISE EXCEPTION 'Wallet statement decision owner differs';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER wallet_statement_decision_guard BEFORE INSERT OR UPDATE OR DELETE ON wallet_statement_decisions
  FOR EACH ROW EXECUTE FUNCTION protect_wallet_statement_decision();

-- CREATED is reserved before document insertion, and becomes terminal only at commit.
CREATE FUNCTION validate_wallet_statement_decision() RETURNS trigger AS $$
DECLARE d RECORD;
BEGIN
  SELECT user_id,wallet_id,source_snapshot INTO d FROM financial_documents WHERE public_reference=NEW.public_reference;
  IF NEW.outcome='ABANDONED' THEN
    IF FOUND THEN RAISE EXCEPTION 'An existing document cannot be abandoned'; END IF;
  ELSIF NOT FOUND OR d.user_id IS DISTINCT FROM NEW.user_id OR d.wallet_id IS DISTINCT FROM NEW.wallet_id
    OR d.source_snapshot->>'kind' IS DISTINCT FROM 'WALLET_LEDGER_STATEMENT_V1'
    OR d.source_snapshot->>'requestHash' IS DISTINCT FROM NEW.request_hash THEN
    RAISE EXCEPTION 'Created decision must match a committed statement';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER wallet_statement_decision_terminal AFTER INSERT ON wallet_statement_decisions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_wallet_statement_decision();

CREATE FUNCTION require_wallet_statement_creation_decision() RETURNS trigger AS $$
BEGIN
  IF NEW.source_snapshot->>'kind'='WALLET_LEDGER_STATEMENT_V1' AND NOT EXISTS (
    SELECT 1 FROM wallet_statement_decisions WHERE public_reference=NEW.public_reference AND outcome='CREATED'
      AND user_id=NEW.user_id AND wallet_id=NEW.wallet_id AND request_hash=NEW.source_snapshot->>'requestHash'
  ) THEN RAISE EXCEPTION 'Wallet statement creation requires its terminal decision'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER wallet_statement_creation_decision BEFORE INSERT ON financial_documents
  FOR EACH ROW EXECUTE FUNCTION require_wallet_statement_creation_decision();
-- PrismaUnsupportedEnd
