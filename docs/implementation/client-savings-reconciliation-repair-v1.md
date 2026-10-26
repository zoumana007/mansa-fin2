# Savings — audited metadata-only repair

Reference: official document 91A §§10–13 and 23. Extends diagnostics and persistent
maker-checker reviews. No Client screen, provider, balance or posting is rewritten.

## API and roles

Inside `/v1/admin/savings/reconciliation`, with MFA and `private, no-store`:

- POST `reviews/:reviewId/repair`, body `{ reason }`: `ledger.audit.read` plus
  new critical permission `savings.reconciliation.execute`.
- GET `reviews/:reviewId/resolution`: `ledger.audit.read`.

UUIDs are validated; actor comes only from the session. Trimmed reasons require
5–1000 characters. The permission is seeded without automatic role grants.
Existing internal global Ledger authorization remains; no new country ABAC policy
or Control screen is claimed. The maker cannot execute. A distinct approved
checker is required and may execute if separately granted execution permission.

## Financial safety

One Serializable transaction recaptures the complete source fingerprint. It must
still match the approved review and have CONFIRMED actual Ledger proof. Any child
or related transaction blocks this repair scope. The service has no Ledger posting
dependency: it updates workflow metadata only, never debits or credits money.

Withdrawals must be PENDING/APPROVED/EXECUTED with no conflicting Ledger link.
Repair links the proven posting and sets EXECUTED. Existing timestamps/reason are
preserved. Missing execution time uses actual Ledger postedAt; missing decision
time uses the operator review approval, not an invented historical owner decision.

Rule repair requires PAUSED and a cursor exactly at the target occurrence. At
most 100 runs are inspected. All previous runs must precede this one, be COMPLETED
and have confirmed linked proof without related transactions. Their exact count
must equal completedOccurrences. Contract limits remain enforced. Unexplained or
already advanced counters are not guessed or overwritten.

The occurrence becomes COMPLETED, its proof is linked and failure fields cleared.
The count advances once with the existing calendar function and earliest persisted
anchor. The rule stays PAUSED, or becomes COMPLETED if its calendar is exhausted.
It never resumes or catches up missed instalments. Owner resume still needs a
future date. Diagnostics recognize contractual exhaustion with a retained cursor,
without inferring aggregate count correctness from a single occurrence.

Operation updates, resolution receipt and AccessAudit commit together. Audit,
receipt or conditional claim failure rolls everything back. Serialization/unique
conflicts return conflict for explicit reload; no hidden retry. Review ID is the
stable intent: same-actor/same-reason retries return the existing receipt without
touching subsequent state. Changed actor/reason conflicts. Concurrent execution
cannot increment twice. Approval stays immutable; completion is a separate receipt.

## SQL and rollout

Additive migration `20270109000000_add_savings_reconciliation_resolutions` adds
one-per-review immutable receipts, restricted FKs, hash/reason checks and the
execution permission. SQL requires an approved independent review, the original
approved fingerprint, POSTED evidence and an already linked final target before
accepting a receipt. Updates/deletes of receipts are forbidden. Deploy the
migration before enabling routes. Development tests use isolated temporary bases;
no production migration, role assignment, simulator or preview is performed.

## Verification and limits

Tests cover permissions/MFA and session forwarding, input guards, real PostgreSQL
repairs/retries, immutable receipts, concurrency, audit rollback, unchanged Ledger
rows/entries, January 31 -> February 28 -> March 31, terminal calendars, absent
proof, stale approvals, unproven counts, active rules and related transactions.

Rejected/cancelled withdrawals with postings, conflicting references, reversals,
advanced counters, histories above the bounded limit, absent/mismatched evidence,
external settlement and monetary corrections remain blocked for investigation.
There is no generic balance correction or blanket incident close action. Control
UI and broader investigation remain separate work; savings is not globally complete.

Validation on 26 October 2026: complete API suite 998 passed/one optional test
skipped; targeted proof/diagnostic/review/repair suite 19 passed (including an
additional terminal-calendar regression added after the full run); root invariants
16 passed. The final isolated savings lifecycle test passes with real Ledger
evidence. Full migration history deploys twice, both Prisma comparisons pass,
and real Ledger/Tontine plus HTTP integration pass. A prior test-only metadata
typing error was corrected without changing review behavior.
