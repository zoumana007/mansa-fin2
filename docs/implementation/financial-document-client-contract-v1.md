# Client document metadata validation

The shared document list/detail API now validates metadata before returning it
to Mes documents or Tontine evidence/support consumers. Required text, ISO dates,
country/currency codes and version records are checked. Lists retain the server's
100-document bound; duplicate identities/references and duplicate version numbers
are refused. New document/status enum strings remain supported when structurally
valid. This is not cryptographic document verification.

Only the declared metadata fields are projected; extra backend snapshot or other
raw fields are not passed to screens. Detail identity must match the requested ID.
Invalid, non-JSON, unauthorized and unavailable responses yield localized errors,
not arbitrary backend messages or native stack details.

The existing HTTPS/loopback destination validator is reused before sending the
bearer token. Metadata fetch requests use redirect:error. No new dependency,
provider, screen, authorization grant, schema or financial calculation is added.
Label lookup also excludes inherited JavaScript object keys.

Tests cover metadata bounds/projection, date/version/identity failures, forward
compatibility, error privacy, destination checks and redirect configuration. The
Tontine fixture now represents the actual shared API contract rather than a
reference-only mock. Native transport behavior and visual device qualification
remain separate; no simulator or production deployment was started.
