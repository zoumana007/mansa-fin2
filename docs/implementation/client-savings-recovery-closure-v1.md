# Client savings — durable manual movements and empty-vault closure

## Basis and scope

Extends the existing NestJS/Prisma/Ledger and Client savings screen, without new
providers, tables, migrations or navigation spaces. Functional references:
`money-management/budgets-coffres-et-objectifs.md` (14–15, 18, 23), document 91
(36–37, 45–46, 58–61), and 91A (10–14, 27–30). Official specs are unchanged.
The backend checklist guided transaction boundaries; the React checklist guided
account-scoped state, explicit actions and obsolete-response guards.

## Durable Client intent

- Manual funding and free withdrawals persist their exact amount, account, vault,
  currency, direction and replay key **before** POST. No access/refresh token,
  account balance or Ledger entries are stored. SecureStore keys are scoped by
  SHA-256 of the API destination and payer wallet, reusing existing native patterns.
- One pending intent per account/origin. Storage errors prevent sending; corrupt
  or cross-scope records block replacement. Two native instances share a lock.
- Restore reads only. A user action explicitly repeats the same frozen request;
  it may finish an operation that never reached the server. It does not generate
  a new key or assume that timeout meant failure. No background retry is added.
- POSTED responses are checked before saving confirmation. If saving confirmation
  fails, the original pending key survives. Unknown requests cannot be discarded
  or overwritten through this flow. Only a matching confirmed ID can be acknowledged.
- The existing screen exposes this recovery state and disables new manual movements
  until it is resolved. The details panel exposes an explicit archival confirmation,
  disabled while local recovery is unavailable or an intent remains unresolved.
- Monetary intents on another device are not coordinated by local storage; the
  backend key and transaction checks remain authoritative. This is not an offline
  money-transfer capability or a promise of SecureStore availability on every host.

## Server replay proof

Manual fund/withdraw keeps the established Ledger keys. When a key already exists,
the service checks the original request hash rebuilt with its frozen effectiveAt,
the actor/context/type/business reference and the two actual POSTED entries:
accounts, directions, sequence, exact whole amount, zero fractional atoms and currency.
It returns only the committed ID/POSTED status. Another amount/account/contract with
the same key conflicts; incomplete, reversed or mismatched evidence is not confirmed.

An authenticated authorized owner/contributor can recover already committed evidence
even if the vault or wallet has since paused/closed, or new operations are disabled.
That read does not bypass an account ownership check or initiate money movement.
New postings still require the active vault, current active owned source/destination,
matching context and capability decision. Concurrent/unique-key conflicts are explicit;
the next deliberate retry can read the committed evidence. No second debit is invented.

## Closure transaction

The existing ARCHIVED transition is terminal and idempotent. In one Serializable
transaction it locks/claims the vault, requires exact net Ledger balance **zero atoms**
(positive or negative residuals both refuse), no active savings rules, no pending or
approved withdrawal request, no pending Ledger entry and no draft/prepared transaction
affecting the vault, nor a processing/reconciliation-required rule run. It closes the dedicated active SAVINGS wallet and its matching
active WALLET_SAVINGS Ledger account, timestamps/versions them, and writes Wallet,
Ledger and access audits. Any failed check/audit rolls back all of these writes.

Manual movements, new rules, requests and participant changes now share the active
vault lock; the existing worker and shared approval already lock that row. History,
participants, old rules, statements and Ledger entries are never deleted. No automatic
return of funds, shared-fund allocation, forgiveness or rounding is introduced.
The user must withdraw through the applicable existing policy before empty closure.

An unconfirmed local intention which cannot be completed (for example a vault closed
from another device before the original POST arrived) remains retained for assistance;
this lot does not invent a safe-discard/absence-of-execution proof workflow.

## Verification

`pnpm test:savings:postgres` runs disposable clusters with explicit isolated URLs.
The new lifecycle test materializes the Prisma schema only in its temporary database,
then uses the **real LedgerService and PrismaClient** for funding, withdrawal,
replay, closure, fractional-residue refusal, owner restrictions, frozen wallet checks,
pending entries/transactions, active rules, requests, all-or-nothing audit failure,
double submissions and races with fund/rule/request/participant changes.
The shadow database is distinct and temporary. Both databases are removed with the
cluster. This does not replace migration-history/SQL-trigger qualification or HTTP,
device, provider and production financial end-to-end testing.

Client tests cover persistence-before-POST, process restart, immutable retry keys,
storage/confirmation failures, corruption/scope isolation, shared locks and unposted
responses. Existing savings worker/concurrency tests remain separate regressions.
No simulator or screenshot validation is launched in this lot.

## Explicit remaining limits

- Operator reconciliation for legacy inconsistent requests/runs remains to implement;
  the existing safety conflict is not an operational resolution workflow.
- Persistent recovery here covers manual funding/free withdrawal only, not vault
  creation with initial funding, shared withdrawal requests/decisions or rule creation.
- Fractional residues are preserved and block closure; the current manual rail accepts
  whole minor units only. No silent write-off or rounded final transfer is permitted.
- Existing archived-but-funded legacy vaults are not reopened or silently repaired.
- Existing schema still constrains a single SAVINGS wallet per owner/currency/environment;
  general multi-vault qualification requires a separately reviewed additive migration.
- Dedicated permissions/MFA/Control, full holds/limits/KYC qualification, contributor
  discovery and complete execution history UI remain separate requirements.
- No production deployment. Drain old API/worker versions before rollout: they do not
  share all new transaction boundaries. The pre-existing Expo security alert remains open.

Validation on 25 October 2026: Client full suite 445 passed; API full suite 980
passed and one optional test skipped; root invariants 16 passed. Both isolated
PostgreSQL suites, project TypeScript checks, touched-file ESLint, API build and
offline iOS/Android bundles are verified separately. Native visual QA is not claimed.
