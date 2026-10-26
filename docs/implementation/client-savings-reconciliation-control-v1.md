# Savings reconciliation — Mansa Control workspace

Reference: official document 91A §§10–13 and 23 and the three existing backend
diagnostic/review/repair implementation documents. No Client screen or official
specification changes. No migration, provider or dependency is added.

## Operator flow

The existing authenticated Control shell exposes “Réconciliation épargne” only
with MFA and `ledger.audit.read`. The workspace reuses existing Control styles.
It is remounted per API origin/access token so a previous session cannot display
a late response in the next session. Requests start only after an explicit action.

1. Select shared withdrawal or automatic occurrence and provide its UUID.
2. Read the exact server diagnosis; amounts are decimal strings explicitly
   labelled in minor units, not rounded through JavaScript Number.
3. Supply an audit reason and confirm the displayed reference/evidence before
   proposing a review. Preserve/share its UUID through the operator procedure.
4. A separate operator loads the review and its optional immutable resolution
   receipt. Approve/reject requires the dedicated decision permission.
5. After approval, explicitly reload review plus receipt before repair. A fresh
   checkbox confirmation and reason are required for the execution permission.
6. Display the validated historical receipt, not a claim that new money moved.

The browser never sends a maker/checker/executor ID. Those come from the server
session. Local permissions are only UI guards: server MFA/RBAC, maker-checker,
stale proof, SQL immutability and safe repair limits remain authoritative. Control
does not infer actor identity by decoding a token or invent operator names.

## Failure and data safety

- Bearer-authenticated, no-store fetches, with cookies omitted. HTTPS API origins
  only, except loopback HTTP for development. Credentials, query, fragment and
  path-prefixed API origins are refused before any token is sent. Redirects fail
  closed instead of changing the configured destination.
- UUIDs, exact money, proof/boolean values, review target/status/checker and
  successful metadata-only receipt outcomes are validated. Substituted references
  and false money-movement claims cannot display success. Raw hashes/evidence
  are not projected into the UI; no audit data is stored in browser storage.
- A synchronous in-flight gate prevents duplicate actions. Confirmation resets
  for each action and reason/reference edit. Unmount suppresses late updates.
- Decision/repair uncertainty blocks further mutations until explicit review and
  receipt reload. Only a real receipt 404 means “no receipt”; 403/network/parse
  failures never do. No automatic mutation retry is introduced.
- A proposal timeout is explained as unconfirmed. The operator can explicitly
  reload its operation and reuse the same reason; backend evidence-key
  idempotence retrieves an identical proposal rather than duplicating it.
- Loading another reference clears the old diagnosis/review/receipt. A successful
  mutation response must match its requested operation/review and audit reason.

Dates use a French civil display with explicit UTC. Labels, field associations,
busy/disabled states and a live status region support keyboard/screen-reader use.

## Verification and limits

Control tests cover denied access before fetch, exact amounts above Number's safe
range, endpoint/body/auth/no-store contracts, HTTPS origin policy, separate action
permissions, UUID binding, malformed proof/receipt, self-approval responses,
conflict without retry, 404-vs-forbidden receipt lookup and server-rendered markup.
These are contract and static-render tests, not browser interaction or visual
qualification. No preview/simulator is launched or screenshot presented as verified.

This initial workspace deliberately uses exact UUID lookup: no unbounded queue,
automatic discovery, provider settlement, generic investigation closure or forced
balance correction is added. Maker exclusion is enforced by the server, since
the current Control session contract does not expose a trusted actor ID. The
broader exception-investigation workflow and durable recovery of other Client
intentions remain separate. Apply the previously delivered backend migrations
before operating the workspace; they are not applied to production by this lot.

Validation on 26 October 2026: Control suite 93 passed; root invariants 16 passed;
Control TypeScript, touched-file ESLint, formatting and optimized Next.js build
passed. No backend implementation or database changed in this delivery. Static
rendering does not replace pending native/browser interaction and visual QA.
