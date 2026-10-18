# Bounded Client document JSON requests

Document metadata list/detail and Wallet statement creation now share a 30-second
technical deadline. It covers the asynchronous fetch and JSON body read, not
just response headers. Each operation gets its own AbortController; successful
or failed operations clear their timers. A Promise race also settles the caller
when a native/mock transport ignores abort.

On timeout the caller receives a localized DocumentRequestTimeoutError. This is
not proof that the server cancelled or rolled back its work. The persistent
request flow keeps the original intent/key, releases its busy lock and requires
an explicit retry. No automatic retry, new key or new financial mutation is added.
An eventual late response cannot turn that already-failed caller into success.

The POST also uses redirect:error like document metadata reads. No UI, permission,
schema, provider, archival issuance or production deployment changes. This helper
does not add deadlines to native PDF/CSV file transfers or change server timeouts.

Tests exercise an unresponsive transport, stalled JSON after successful headers,
invalid durations, normal success and persistent retry after restart with the
identical key. These are controlled transport tests, not real-device network or
visual qualification. TypeScript, targeted ESLint and the full Client suite are
checked independently of backend/database integration performed in prior lots.
