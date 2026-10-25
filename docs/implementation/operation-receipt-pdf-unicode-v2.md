# Operation receipt copies — extended Latin v2

Payment and transfer PDF-copy routes now use `operation-receipt-copy-unicode-pdf-v2`.
The v1 renderer remains unchanged for historical reproducibility. Wallet statements
and official issuance/signature/archive workflows are not changed.

Noto Sans 2.008 (SIL OFL 1.1) is bundled locally, integrity checked and subset
through @pdf-lib/fontkit 1.1.1 (MIT). Names/messages are normalized to NFC;
unsupported glyphs and control/format characters cause an explicit conflict.
No transliteration, omitted characters or financial rounding is introduced.
The existing mobile text-sharing fallback remains available.

Coverage includes extended Latin, not every language or emoji. In particular,
Arabic, Hebrew and N'Ko need a separately verified font/shaping solution.
Owner-scoped authorization, private/no-store responses and exact integer
amount checks remain unchanged. These are still consultation copies, not
new legally issued or signed documents.

Security audit on 2026-10-25 reports existing Expo transitive alerts for
node-forge (GHSA-86w9-cpqp-85rv) and braces (GHSA-vfj7-8cjw-p6xm).
The latter advisory was withdrawn; the former has no published fixed version
in the checked registry. No advisory ignore or dependency quarantine was changed.
The production audit must not be described as clean; reassess before release.

Primary advisory references:

- https://github.com/advisories/GHSA-86w9-cpqp-85rv
- https://github.com/advisories/GHSA-vfj7-8cjw-p6xm
