# Budget creation replay

Additive migration: historical budgets retain NULL replay metadata. Existing
Clients may continue creating without a key; those requests do not acquire
cross-restart guarantees retroactively. No budget, balance or Ledger entry is
deleted, rewritten or migrated into a financial instruction.

New Clients use an owner-scoped key and a server-computed canonical request hash.
The unique index arbitrates concurrent inserts. The check constraint requires a
complete valid metadata pair; the trigger prevents reassignment of owner/key/hash
after creation. Pausing or archiving remains possible without altering this proof.

Release order: apply the migration, deploy the API supporting optional creation
keys, then deploy the Client with persistent requests. Do not deploy the new
Client against an API that rejects the key. Older Clients remain compatible,
but retain their previous lack of persistent creation recovery. All runtime API
instances must use the migrated schema before using the new Prisma client.

Verification uses a disposable PostgreSQL instance, applies the full migration
history, compares its structural schema with Prisma, and exercises concurrent
creation, payload conflicts, archived replay, owner isolation, immutability,
legacy NULL metadata and the absence of Budget Ledger postings.

No production deployment or migration is performed by those tests. Removing the
columns would destroy replay evidence: do not roll back by dropping them after
new keyed creations have been accepted.
