# Open the confirmed statement without a list search

The existing Wallet statement response now includes its FinancialDocument UUID.
It is identity metadata already readable through the owner's document list, not
a public access grant or storage key. Snapshot content and financial hashes do
not change. No new endpoint, permission, schema, provider or service is created.

The Client validates and persists this optional field. Existing stored
confirmations and older API responses without it remain accepted. Invalid UUIDs
are refused both on the API boundary and when recovering a saved confirmation.

After a confirmed request the existing documents list refreshes, then the existing
document detail is opened by ID when available. Its public reference must match
the confirmation. This no longer depends on finding the statement among the
100 most recent documents. Old confirmations fall back to the existing refresh
and download actions. Session cleanup invalidates a delayed post-confirmation
navigation; the document screen continues to enforce owner-scoped reads.

HTTP coverage in the isolated PostgreSQL pilot verifies the ID is stable across
concurrent retries, resolves to the same owner document, and is inaccessible to
another user. Client tests cover validation, persistence, old-contract support
and callback wiring. No simulator or device UI was opened, and no user database
migration or production deployment was performed. Official signed/archived
issuance remains outside this private-copy flow.
