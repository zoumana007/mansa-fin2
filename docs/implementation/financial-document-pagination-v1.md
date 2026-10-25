# Private document history pagination

## Delivered

`GET /v1/financial-documents/me/page?cursor=<document UUID>` returns at most 50
metadata records and `nextCursor` (null on the final page). The cursor is the last
returned document, not an offset or a download token. The existing `GET .../me`
array response and its 100-record limit remain unchanged for older clients.

The new route keeps authenticated-only access and private/no-store responses.
Both cursor lookup and page query are filtered by the authenticated user. Missing
and foreign cursors receive the same not-found result. Malformed, repeated-query
array, empty and oversized cursor values are refused before database access.
The metadata projection still excludes snapshots and storage keys.

Ordering is descending createdAt, then descending UUID for equal timestamps.
Prisma resolves the cursor row in PostgreSQL, preserving timestamptz(6) precision;
no millisecond-truncated JavaScript timestamp is used as a boundary. Queries fetch
51 records only to determine whether another 50-record page exists.

Mes documents now loads the first page and offers Charger plus using existing
components. Failures preserve loaded records and the next cursor for retry.
Refresh starts over; the existing request generation gate prevents a late page
from overwriting a newer refresh or account context. Same-frame duplicate page
requests are blocked. Page shape, size, identifiers and cursor progress are
validated before appending; overlapping identities/references require a refresh.
This does not redesign the screen or change document request/download/archive flows.

## Verification and limits

Unit tests traverse 137 records with identical timestamps, check foreign/malformed
cursors and metadata projection. Client tests cover authenticated requests,
multiple pages, invalid/looping responses, duplicates, preserved prior data and
network retry. Existing list/detail synchronization contracts remain tested.

`pnpm test:documents:postgres` starts and cleans an isolated PostgreSQL cluster;
it tests the actual Prisma cursor query across 137 records whose timestamp groups
differ only in microseconds, plus a foreign-owner record. It never consumes the
configured application DATABASE_URL. This is a focused query integration test,
not a full production-volume benchmark or full schema migration qualification.

Pages are a live metadata listing, not a frozen export snapshot. Newer records
appear on refresh; a deleted/unavailable cursor may require restarting the list.
No schema, monetary calculation, provider, artifact bytes or dependency changes.
The existing userId/createdAt index remains; very large histories and large sets
of equal timestamps still need production-scale query-plan/load qualification.
