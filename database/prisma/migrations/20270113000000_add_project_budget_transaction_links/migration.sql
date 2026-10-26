CREATE TABLE "client_budget_transaction_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "budget_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "linked_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_budget_transaction_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_budget_transaction_links_budget_id_fkey" FOREIGN KEY ("budget_id") REFERENCES "client_budgets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_budget_transaction_links_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_budget_transaction_links_linked_by_user_id_fkey" FOREIGN KEY ("linked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "client_budget_transaction_links_budget_id_transaction_id_key"
  ON "client_budget_transaction_links"("budget_id", "transaction_id");
CREATE INDEX "client_budget_transaction_links_transaction_id_idx"
  ON "client_budget_transaction_links"("transaction_id");
CREATE FUNCTION preserve_client_budget_transaction_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Budget transaction link identity is immutable; use an audited detach/attach';
END;
$$;
CREATE TRIGGER "client_budget_transaction_link_immutable"
  BEFORE UPDATE ON "client_budget_transaction_links"
  FOR EACH ROW EXECUTE FUNCTION preserve_client_budget_transaction_link();
