# Private Wallet CSV export in Client

Both existing document details and the confirmed request panel now offer CSV
alongside PDF for private Wallet statements. Subscription invoices keep their PDF
only. No new screen, navigation space, design token or backend endpoint is added.

The existing authenticated `/wallet-statements/:reference/csv` route is used.
References/filenames and API destinations reuse existing validators. Owner, MFA,
permission and lifecycle enforcement remains on the server. Private-copy wording
is retained; no official archival issuance is claimed.

The prior PDF downloader is minimally generalized to a private PDF/CSV downloader;
existing PDF wrappers remain compatible. Destination checks, real byte size,
uncompressed Content-Length comparison, 32-MiB technical bound and failed-attempt
cleanup are shared rather than duplicated. CSV requires text/csv plus the existing
server's `schem` prefix, not a JSON, HTML or PDF error payload. This is a transport
format check, not full CSV validation or cryptographic verification.

The native share dialog receives the CSV MIME/UTI and original downloaded file.
No rows or monetary strings are parsed, reformatted or recomputed on the phone.
The server retains responsibility for exact arithmetic, snapshot consistency and
CSV formula neutralization. Completed files retain existing preservation behavior.

The React review preserves shared synchronous action locks and stale-response
guards. Tests cover routes, filenames, native handoff, format confusion, cleanup,
scope safety, screen wiring and existing PDF regressions. No simulator, real-device
spreadsheet save, visual approval, migration or production deployment occurred.
