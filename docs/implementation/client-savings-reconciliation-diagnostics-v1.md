# Savings — read-only reconciliation diagnostics

Reference: official document 91A, sections 10–13 and 23. This delivery does not
change the official specifications, Client screens, financial entries or balances.

## Operator API

- `GET /v1/admin/savings/reconciliation/withdrawals/:requestId`
- `GET /v1/admin/savings/reconciliation/rule-runs/:runId`

Both routes require the existing `ledger.audit.read` permission and MFA through
the shared security guards. UUID route parameters are validated. Responses use
`Cache-Control: private, no-store`. There is no customer endpoint, unbounded scan,
new permission grant, mutation endpoint or automatic retry.

The service reads each diagnosis in one Repeatable Read snapshot. It looks up
the deterministic historical key with the vault environment and owner. Proof
uses the original posting hash and actual double-entry accounts, directions,
amounts, currency, status, precision and zero fractional atoms. Wallet ownership
and country/currency/environment must match. Historical closed wallets remain
inspectable; an active wallet is not required to inspect past money movements.

`proof` is `ABSENT`, `MISMATCH` or `CONFIRMED`. `CONFIRMED` proves the inspected
posting contract, not the consistency of the business workflow or authorization
to repair it. The withdrawal diagnosis separately checks its final state, stored
Ledger linkage and decision/execution timestamps. A rule run additionally checks
its exact occurrence effectiveAt, completion, cursor advancement and nonzero
completed occurrence count. A confirmed orphan posting still requires review.

Amounts are decimal strings, including amounts above JavaScript's safe integer
range. Responses omit request hashes, replay keys, destination account IDs,
participants, raw failure messages and Ledger entry payloads.

## Deliberate safety limits

`canRepairAutomatically` is always false. Reads do not post money, attach a
transaction, advance a cursor, change a status, resume a rule or close a case.
Database/technical failures propagate instead of being reported as absent proof.

This is the diagnostic part of operator reconciliation, **not a complete
resolution workflow**. Persistent maker-checker reviews are now described in
`client-savings-reconciliation-reviews-v1.md`. Supported metadata-only repairs are
described in `client-savings-reconciliation-repair-v1.md`; Control remains separate.
Existing blocks on ambiguous approval, rejection, resume and closure stay intact.

The rule diagnosis deliberately cannot certify aggregate occurrence counts from
one inspected run. It does not prove provider settlement or determine policy for
external transactions. Historical changes to amount/source that no longer match
the posting fail closed as a mismatch. Terminal rules retaining their last cursor
are now checked for contractual exhaustion, without certifying aggregate counts.
No production migration runs.

## Verification

Unit tests cover MFA/permission metadata, absent/corrupt/orphan/linked evidence,
foreign wallet ownership, exact large amounts, timestamp/cursor disagreement,
missing resources, safe projections and absence of mutation methods on the seam.
The isolated PostgreSQL lifecycle test additionally reconstructs historical split
commits with real migrated tables and the real Ledger service, inspects them
repeatedly, and checks that reads do not create postings or update workflow state.

Validation on 26 October 2026: full API suite 989 passed, one optional test
skipped; isolated PostgreSQL lifecycle test passed; root invariant suite 16 passed.
API and tooling TypeScript, touched-file ESLint, formatting and API build passed.
Two additional technical-error propagation cases were then added and checked in
the targeted diagnostic suite. No native preview or production database was used.
