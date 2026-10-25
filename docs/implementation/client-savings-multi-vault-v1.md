# Client savings — multiple independent vaults

## Scope and authority

Implements the existing multiple-vault requirement in
`money-management/budgets-coffres-et-objectifs.md` and documents 91/91A. No official
specification or screen is changed. Main/dev were fetched and unchanged from the
prior delivery before implementation. This supersedes only the single-SAVINGS-wallet
limitation recorded in `client-savings-recovery-closure-v1.md`.

## Correction

The former Wallet unique index covered owner type, owner ID, wallet type, currency
and environment. It unintentionally limited SAVINGS to one wallet for that entire
context, even though each vault already has a unique wallet and Ledger account.

Migration `20270107000000_allow_multiple_savings_wallets` creates:

- a SQL partial unique index on the same five columns for `type <> SAVINGS`;
- a regular five-column lookup index, declared in Prisma.

Only then does it remove the old global unique index, within one transaction and
under a wallet table write lock. No row, owner, identifier, balance, transaction,
audit, FK or existing historical migration is edited/deleted. The original country
independence of the singleton key is unchanged. Non-SAVINGS uniqueness still covers
all statuses, including closed wallets, just as before.

The existing SQL-owned partial-index pattern is preserved rather than introducing
a global preview feature. Prisma's [index documentation](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/indexes#configuring-partial-indexes-with-where)
describes partial indexes; the migration and PostgreSQL catalog are authoritative
for this SQL guard. The project's actual pinned Prisma engine is checked by both
database-to-schema and complete-history-to-schema diffs, not assumed compatible.

`ClientSavingsVault.walletId`, `Wallet.ledgerAccountId`, public references and the
owner/creation-idempotency key remain unique. Existing savings routes, authorization,
exact money, transactional creation and Client listing already accept independent
vault IDs and require no functional rewrite. Generic SAVINGS wallet creation is
also no longer globally singleton; this does not give access to another owner's wallet.

Concurrent creation may still lose a Serializable race. It now maps both Prisma
P2034 and the adapter's PostgreSQL 40001 rollback to HTTP 409 via the existing shared
serialization detector, rather than exposing a driver error. There is no new
automatic retry: replay uses the same explicit creation input/key. The same detector
keeps other savings transactions/workers consistent for these known rollback errors.

## Verification

`pnpm test:savings:postgres` includes:

- upgrading a populated old-style wallet table and comparing every original row
  and vault relation byte-for-byte;
- multiple same-context SAVINGS inserts, while all six other current WalletType
  variants still reject duplicates, including closed-status cases;
- keeping distinct owner/type-of-owner/currency/environment contexts independent;
- retaining one wallet per vault and one Ledger account per wallet;
- forcing a replacement-index failure and verifying rollback preserves the old
  index and data;
- creating several same-owner/same-currency vaults with the real SavingsService,
  Prisma and Ledger after deploying the **complete migration history**;
- independent balances, funding and withdrawal; archiving one vault without
  closing another; creating another vault after archival;
- replayed/conflicting creation keys and concurrent creation without duplicate
  initial funding or orphaned wallets/accounts;
- existing replay, atomic worker, closure and financial audit regressions.

The lifecycle fixture now uses `prisma migrate deploy`, not `db push`: partial
indexes and financial SQL triggers must participate in the test. The seeded GENERAL
journal is reused rather than duplicated. Test databases/shadow databases are
disposable, never the user's configured database.

The existing full-history PostgreSQL test also deploys twice, verifies both Prisma
diffs, runs real Tontine/Ledger integration and its existing HTTP integration. Static
migration tests, project/tool TypeScript checks, API build and touched-file lint are
run separately. No native UI/visual verification is claimed; no preview is launched.

## Rollout and remaining work

No application/production database is migrated in this task. Deployment must apply
the migration before advertising multi-vault readiness. `db push` is not a deployment
substitute: it cannot reproduce the project's custom SQL guards under this schema.
On a large wallet table, rehearse index build time and disk usage; the migration's
five-second lock acquisition timeout fails safely rather than waiting indefinitely.
Creating the indexes still requires a controlled write-maintenance window. Follow
the existing API/worker draining requirements from the preceding savings lots.

Rollback must not reinstate the old singleton index after multiple wallets exist
by deleting or merging wallets. Preserve all financial history and plan a reviewed
forward correction; no destructive down migration is supplied.

This does not complete operator reconciliation, persistent creation/shared-request
recovery, contributor discovery, full MFA/Control/limits/KYC or native accessibility
qualification. Those previously recorded gaps remain; no provider or interest is invented.

Verification on 26 October 2026: 4 isolated savings PostgreSQL tests passed;
full migration-history/diff/integration test passed; 16 root invariants passed;
backend full suite 981 passed / 1 optional test skipped, plus final targeted
savings suite 20 passed. Prisma validate/generate, API build, API/tool TypeScript,
touched-file ESLint and formatting/diff checks also passed. No Client screen was
modified, so no new visual or simulator claim is made.
