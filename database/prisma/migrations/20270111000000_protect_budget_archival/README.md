# Terminal Budget archival

This additive trigger prevents any SQL writer from moving an ARCHIVED budget back
to ACTIVE or PAUSED. Existing rows, limits, dates, replay metadata and Ledger data
are unchanged. Editing non-status metadata on an archived row remains subject to
the existing constraints; this trigger does not silently delete or recreate it.

The API uses an owner-scoped conditional status update against the status it
actually read. A conflicting concurrent state is reported rather than overwritten.
Rechecking an already achieved status returns its public projection without writing.
That is state verification, not replay of a historical command: if another device
has changed the state since then, the current state and current permissions apply.

Apply the migration before rolling out the revised API. Legacy API instances must
not be relied upon for safe optimistic responses: the database still refuses any
attempt to reopen an archived row, but an old API may surface that rejection as a
generic error. No production database is changed by the isolated test harness.
