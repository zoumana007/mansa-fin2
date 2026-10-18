# Client Wallet statement request adapter

Adds `prepareWalletStatementRequest` and `requestWalletStatement` for the existing
authenticated POST statement endpoint. No new screen or visual layout is added.

The immutable intent contains wallet UUID, canonical UTC start/end and caller's
UUID v4 idempotency key. Retry the **same intent** after an uncertain failure;
neither helper generates a new key, retries automatically, or changes the period.
Only the three server DTO fields are serialized: dates and key, never balances,
amounts, user identity or extra client fields. The explicit wallet is server-checked
for ownership; it need not be the session's default payment wallet.

Validation mirrors the synchronous server's current technical bound (366 days,
past half-open UTC interval). It does not establish country calendar, retention,
or timezone policy. HTTPS is required except local loopback development, using
the same destination guard as PDF downloads.

Responses must match the requested wallet and period, current snapshot kind and
version, private/unarchived lifecycle, and bounded reference/hash formats. The
adapter returns identity metadata only, not raw monetary fields. Checking the
hash format is not cryptographic snapshot verification; integrity and financial
calculations remain server responsibilities, as does MFA/permission enforcement.
Errors never display raw backend response bodies.

This is an API integration foundation, **not a complete Client creation journey**.
The validated generation screen, durable pending-request recovery across app
restarts, timezone-aware period selection and official archival issuance remain
to be integrated. No authorization grants, database migration, app preview or
production deployment is performed here.
