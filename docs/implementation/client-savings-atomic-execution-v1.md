# Savings — atomic decisions and scheduled execution

This implementation extends the existing savings domain and Client details panel.
Functional references remain money-management/budgets-coffres-et-objectifs and
transverse document 91. No official specification, architecture, provider or
five-space navigation is changed. This delivery supersedes items 2–3 of the
earlier `client-savings-management-v1.md` only for the scope described below.

## Transaction boundaries

- A shared withdrawal uses one Serializable transaction for the pending-state
  claim, active vault lock, destination ownership/context check, Ledger posting,
  executed status and audit. Rejection claims and audits without posting money.
- A final decision cannot be overwritten. Concurrent/lost claims return conflict;
  the Client reloads the pending queue and does not infer success from disappearance.
- An old pending request with a Ledger posting or stored Ledger identifier is
  blocked for reconciliation on both approval and rejection. No history is rewritten.
- Each automated occurrence claims the rule row, locks the active vault, checks
  the owned active funding wallet, posts, completes its run and advances its cursor
  in one Serializable transaction. The occurrence instant is its stable effectiveAt.
- A known serialization rollback is left for a later scheduler tick. No blind
  automatic network retry is introduced. Other failures can pause only the same
  still-active occurrence; an advanced cursor or concurrent user pause is preserved.
- Historical Ledger evidence or a completed run with an unadvanced cursor cannot
  be posted again. Completed run evidence is never replaced by a failed run.
- Pausing a rule shares its row lock with the worker. A committed pause prevents
  subsequent execution; an occurrence already claimed may finish before that pause.
- Resume requires a future instant and an active vault, checks legacy evidence,
  and does not replay missed instalments. The existing first-run monthly anchor
  remains unchanged. Completed rules cannot restart. Resume and execution cannot
  exceed the contractual end date or an already exhausted occurrence count.
- Capability checks use the actual wallet environment, not a hardcoded development
  environment. Rejection/pause remain defensive actions without a new-money gate.

## Client and API

- Authenticated owner-only GET `:vaultId/withdrawal-requests`, private/no-store,
  oldest-first pending queue bounded to 100. No claim of full history/pagination.
- Authenticated owner-only POST `:vaultId/rules/:ruleId/status`.
- The existing withdrawal decision route now returns projected decision metadata,
  not destination accounts, request hashes, replay keys or Ledger identifiers.
- The existing details panel exposes pause/resume with native date selection and
  pending withdrawal review with an optional reason and a separate final confirmation.
  Opening review does not move money. An approval is confirmed only by an EXECUTED
  response for the same request, with decision/execution timestamps.
- Exact integer money and response validation are preserved. A synchronous action
  gate prevents double taps; request epochs suppress obsolete read/action feedback.
  Unknown outcomes remain errors, followed by a queue refresh, not a success toast.

## Verification and limits

Unit tests cover owner boundaries, exact large amounts, rejection, final decisions,
legacy postings, failed claims/audits, unposted responses, future resume dates and
historical run ambiguity. Client tests cover authenticated routes, projections,
bounded queues, confirmation and malformed monetary/timestamp responses.

`RUN_SAVINGS_ATOMIC_POSTGRES_TEST=1 node --test tests/savings-atomic-postgres.test.mjs`
starts and removes its own PostgreSQL cluster, without reading application DATABASE_URL.
It exercises actual Prisma model updates and Serializable transactions with concurrent
decisions/workers, audit failure rollback, failure between posting and cursor update,
pause-versus-worker and pause-before-worker. Its Ledger seam writes a test posting
inside the transaction: it does **not** qualify the full real Ledger, FK schema,
provider execution or production financial end-to-end flow.

No schema migration or production deployment is performed. Before deploying this
change, drain old scheduler/API instances: their former non-atomic completion must
not overlap the new worker. Review historical inconsistencies before enabling resume.

Still outstanding: persistent mobile recovery after restart, operator reconciliation
workflow, safe funded-vault closure/archive, contributor discovery, execution history UI,
complete dedicated permissions/MFA/Control and native visual/accessibility validation.
The pre-existing Expo dependency security alert is not resolved by this delivery.
No simulator, provider or mock customer balance is launched/created.

Validation on 25 October 2026: full Client suite 438 passed; full API suite
977 passed/1 optional test skipped, followed by the updated savings suite
16 passed; isolated PostgreSQL test passed; root invariant suite 16 passed.
Both TypeScript projects, API build, touched-file ESLint and iOS/Android offline
exports are checked separately. Three pre-existing PDF test typing issues were
corrected (literal inference and checked array access), without changing PDF code.
