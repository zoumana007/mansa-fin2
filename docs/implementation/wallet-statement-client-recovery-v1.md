# Wallet statement Client request recovery

The request flow now has a native SecureStore adapter and a testable persistence
controller. This is **not yet mounted in a screen**: no new visual layout or
simulator was introduced. It builds on the existing validated API adapter.

Before POST, the controller saves a versioned intent containing the explicit
period, current payment-wallet UUID, API scope and idempotency key. A storage
failure prevents the POST. A timeout keeps the same intent for an explicit retry,
including after app restart or token refresh. There is no background replay.

After success, the minimal confirmed reference/hash and private lifecycle are
saved before returning success. If that write fails, the original intent remains
recoverable and the next POST uses the same key. A saved confirmation is returned
without a second POST, not represented as current server download authorization.
PDF access still requires server-side owner, MFA, permission and lifecycle checks.

The caller must explicitly acknowledge the confirmed reference before requesting
a new capture. A pending/uncertain record cannot be silently discarded or reused
with another period. Corrupt and cross-scope records fail closed without overwrite.

The native adapter partitions storage by SHA-256 of API scope and wallet UUID.
It stores no access token, statement lines or monetary values. Process-local locks
are shared across native flow instances for the same storage key, including a
session refresh. This is not a cross-process database lock; server idempotency
remains authoritative. Existing Expo Crypto and SecureStore dependencies are reused.

Remaining: visually validated generation form and period semantics in the account
timezone, real-device persistence qualification, logout/retention policy for these
minimal records, official archival issuance. No database migration, automatic role
grant, provider integration or production deployment occurred.
