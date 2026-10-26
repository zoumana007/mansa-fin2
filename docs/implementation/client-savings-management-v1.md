# Client savings management integration

Historical scope: later blocks supersede several limitations below. See
`client-closure-plan.md` sections 4–6 for shared discovery, persistent recovery,
server replay and bounded savings requests. This historical report is not the
current remaining-work checklist.

## Delivered scope

References: money-management/budgets-coffres-et-objectifs and transverse document 91.
Existing savings screens/API are extended, not rebuilt. No partner or return is fabricated.

- Optional target date in vault creation, validated as a future instant; target date and exact remaining amount displayed.
- Existing weekly, monthly and custom-day rule creation exposed with explicit frequency, positive whole interval and future first date.
- Participant and rule reads connected to a dedicated existing-style FinanceActionSheet, with loading, retry and unmount guards.
- Existing pause and resume actions connected; archive is deliberately not exposed for funded vaults.
- Creation, movement, rule and participant actions share a synchronous gate; inputs are disabled during submission.
- Idempotency keys are retained per identical intent until confirmed during the mounted account view. Different accounts remount the view; no access token is included in the key.
- List and action completions are guarded against account changes/unmount. No silent automatic network retry is added.
- API origin/TLS validation and redirect refusal reused. Native/backend error bodies are not surfaced. Non-confirmed results retain the form and explain uncertainty.
- Read metadata is validated/projected before BigInt/date rendering. Funding/withdrawal cannot be presented as confirmed from an unposted or malformed Ledger response.

## Calendar correction

The previous monthly worker used Date.setUTCMonth directly and could skip February.
It now clamps to the next month's end and restores the original first-run day on
subsequent months. Only the earliest persisted rule-run date is read. Existing
history is not rewritten, and no schema migration is introduced. Calendar
validation happens before posting; invalid/overflowing dates pause the worker's
attempt without initiating a Ledger posting. Tests exercise leap years, year
rollover, UTC time preservation, limits and real worker/helper wiring with doubles.

## Explicit remaining work — not production-complete

This lot does not certify the full savings specification or simulate unbuilt workflows.
Native visual/save verification was not launched. The following backend work remains:

1. Persistent cross-restart recovery/reconciliation of uncertain financial requests. The new cache is in-memory only; do not claim replay recovery after closing the app.
2. Individual rule pause/resume, safe concurrent worker claiming/completion and execution history. Pausing the vault is not a substitute for that complete rule lifecycle.
3. Harden shared withdrawal decisions before exposing their new client UI: this lot now rejects non-boolean approval inputs in both DTO validation and direct service calls. The request decision and posted Ledger effect must still be atomically coordinated against concurrent approval/rejection. Existing backend code currently separates the final request update from the posting transaction.
4. Archive/closure guards against inaccessible remaining funds and concurrent funding, plus a fully verified request replay path. A repeated movement currently hits existing Ledger uniqueness; this lot does not claim a server replay is returned successfully.
5. Shared vault discovery for contributors, member-friendly recipient selection, full permissions/MFA policy, rule governance/Control, notifications and end-to-end PostgreSQL financial qualification.

These are concrete remaining requirements, not reasons to fabricate provider data.
No new approval or archival UI was enabled. The pre-existing Expo security alert remains open.
