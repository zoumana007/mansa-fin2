# Savings — persistent maker-checker evidence reviews

Extends the read-only diagnostics under official document 91A §§10–13, 23 and 29.
Official specifications, Client navigation, screens and money movement remain unchanged.
The subscription-specific reconciliation case cannot represent savings targets;
this extension therefore adds one savings review model, not another Ledger.

## Scope and meaning

A review freezes the safe diagnosis and a private SHA-256 fingerprint of the
complete source snapshot (operation, vault/wallet context and actual Ledger
evidence). Exact BigInts and dates survive canonical hashing. Object key order
does not change the hash. Raw financial evidence is not stored in the diagnosis.

States: `OPEN -> APPROVED | REJECTED`. Approval means **the evidence review was
accepted**, not that the financial incident is resolved. It never posts money,
links a Ledger transaction to a withdrawal, advances a rule, changes the operation
status, resumes an automation or releases any existing ambiguity block.

## API and authorization

All routes are inside `/v1/admin/savings/reconciliation`, require MFA and return
`Cache-Control: private, no-store`:

- `GET reviews/:reviewId`: existing `ledger.audit.read`.
- `POST reviews`: audit permission plus `savings.reconciliation.propose`.
  Input: `kind` (`WITHDRAWAL` or `RULE_RUN`), UUID `operationId`, `reason`.
- `POST reviews/:reviewId/decision`: audit permission plus
  `savings.reconciliation.decide`. Input: explicit boolean `approved`, `reason`.

Actor IDs come only from the authenticated session, never from the request body.
Reasons require 5–1000 nonblank trimmed characters. UUIDs and enums are validated.
New critical permissions are seeded but **not automatically assigned to any role**.
No customer endpoint or unbounded scan is added. Existing internal global Ledger
audit authorization applies; this does not claim a new country-scoped ABAC policy.

## Transactional guarantees

- Only operations requiring review can generate a proposal.
- One review per target and evidence hash; identical same-maker/same-reason
  replays return the existing review, without creating another audit.
- A different maker/reason cannot overwrite that frozen proposal.
- Maker and checker must differ, even if one user has both permissions.
- Approval recaptures all evidence in the same Serializable transaction and
  refuses a changed snapshot or an operation no longer requiring review.
- An independent checker may reject an obsolete proposal; rejection does not
  certify the current evidence. Changed evidence can have a new proposal.
- Conditional state claims allow only one concurrent final decision.
- Proposal/decision and AccessAudit commit together. Audit failure rolls back.
- Serialization/unique conflicts return conflict for explicit reload; no hidden retry.
- A later source change can invalidate an earlier approved snapshot. Any future
  repair executor must recapture/revalidate it, not treat APPROVED as a standing grant.

## SQL protection and rollout

Additive migration `20270108000000_add_savings_reconciliation_reviews` creates the
table, restricted foreign keys, unique evidence indexes, critical permissions and
guards. Exactly one target is required. The maker, reason, diagnosis, fingerprint
and target are immutable. New rows must start OPEN. Final decisions cannot change
or be deleted. The database also enforces maker/checker separation, valid final
status, reasons and timestamps. No existing migration or financial row is rewritten.

Deploy the migration before enabling these routes. No application/production
database is migrated by the development tests. Existing diagnosis GET routes keep
their previous response shape: private fingerprints are not added to them.

## Verification and remaining work

Unit tests cover dedicated permission metadata/MFA, DTO validation, reason guards
and stable exact fingerprints. Real isolated PostgreSQL tests cover persistent
proposal replay, SQL immutability, competing decisions, maker exclusion, stale
approval refusal, rejection/reproposal, audit rollback and unchanged financial state.

This is the persistent review component. Supported metadata-only repairs and
immutable resolution receipts are now described in
`client-savings-reconciliation-repair-v1.md`. Control UI and broader investigation
remain separate. Approval alone is not financial resolution.

Validation on 26 October 2026: API suite 995 passed/one optional test skipped;
root invariants 16 passed; targeted diagnostic/review/proof suite 15 passed.
The complete migration history deploys twice and both Prisma comparisons pass,
followed by real Ledger/Tontine and HTTP integration. Its first run timed out
during integration compilation while checks overlapped; the separate rerun passed.
The isolated savings lifecycle test exercises the actual review service and SQL
guards. No production migration, automatic permission grant or preview was run.
