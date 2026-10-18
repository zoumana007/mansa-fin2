# Private PDF device download validation

The existing native downloader shared by Wallet statements, subscription invoices
and Tontine receipts now checks the API destination before filesystem operations
or bearer-token transmission. HTTPS is required except local loopback development;
embedded credentials, query strings, fragments and cross-origin destinations are
rejected. The destination guard is reused, not duplicated.

The adapter obtains the actual local file size through Expo FileSystem. Non-safe,
empty/header-only, or over-32-MiB files are refused before sharing. This technical
device bound is not a server generation or retention policy and is checked after
native download, not a streaming network limit.

For uncompressed responses, a supplied Content-Length must be a valid integer
matching local bytes. Compressed wire lengths are not compared to decoded local
bytes. Existing HTTP status, destination URI, MIME and PDF-header checks remain.
These checks do not parse the full PDF or cryptographically verify it: a response
without a usable uncompressed length still has that explicit limitation.

Failed attempts continue to attempt cleanup only of their own directory. Completed
downloads remain preserved under the existing behavior; no retention policy or
deletion of saved user documents is introduced here. No permissions, accounting,
screen layout, provider, database migration or production deployment changes.

Tests cover blocked destinations, local development, size inspection failure,
bad sizes, length mismatch, compressed responses and existing PDF sharing/error
cases. No native simulator or device sharing test was launched.
