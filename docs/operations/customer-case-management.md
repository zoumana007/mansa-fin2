# MANSA — Customer Operations, Action Center & Case Management

Status: **SPECIFIED / DOCUMENTED** unless implementation is explicitly evidenced elsewhere. This document defines canonical product/operations behavior and MUST NOT be interpreted as proof of production deployment.

## 1. Purpose

Any problem requiring action from the user, MANSA staff or a partner SHOULD become a traceable event, action or case rather than remain hidden in logs or manual spreadsheets.

Supported domains include KYC/KYB/documents, identity, cards, payment/transfer/refund, reconciliation, dispute/chargeback, fraud, credit/insurance/subscription/mandate when active, merchant/Agent/TPE, partner certificate/API key/contract/SLA, bills, Hub delivery/order/appointment, support/complaint, consent/terms, regulatory action and future extensible domains.

## 2. Obligation & Expiry Engine

MANSA MUST support obligations for document, identity credential, business registration, contract, certificate, consent, license, insurance, mandate, API credential and other regulated/operational expirations.

Rules are scoped by country, legal entity, type, product and plan/contract where applicable. Timeline defaults such as J-90/J-60/J-30/J-7/expired are configurable rather than hardcoded.

Each obligation records subject, obligationType, source, issuedAt when known, expiresAt/deadline, reminder policy, severity, current status, evidence and resolution event. Restrictions may be applied only when policy/regulation requires them. Successful validation of replacement evidence SHOULD automatically resolve the obligation where safe.

## 3. Action Center

Action Center separates four classes:

- `REQUIRED`: regulatory/security/contractual/user-blocking action.
- `IMPORTANT`: significant but not necessarily blocking.
- `RECOMMENDED`: beneficial operational/security/product recommendation.
- `OFFER`: commercial/marketing proposition.

Required actions MUST never be visually or analytically mixed with advertising. Appropriate actions may appear on home, inbox or banner with deadline, plain-language reason and secure deep link to the exact remediation flow.

Action Center placement, priority, deduplication, escalation and notification policy are configurable in Control subject to hard gates.

## 4. Customer / Business 360

Authorized Control users receive a scoped 360 view combining identity/KYC, accounts, cards, transactions, devices, products, subscriptions, tickets, disputes, documents, notifications, risk, cases, consent and relevant history.

Header MUST summarize current operational state and required actions. Sensitive sections are hidden or redacted by RBAC/ABAC, country/legal-entity scope, purpose and residency policy. Group executives may see aggregates without automatically receiving access to raw customer documents.

## 5. Case Model

Canonical case categories include:

`AUTO_RESOLVABLE`, `USER_ACTION`, `MANSA_REVIEW`, `PARTNER_ACTION`, `MAKER_CHECKER`, `REGULATORY_REVIEW`.

A case MUST contain at least:

- `caseId`
- subject/entity reference
- country and legal entity
- product/domain
- type and structured reason code
- priority/severity
- SLA policy/version
- deadline
- owner/team
- status
- evidence references
- immutable timeline/events
- internal comments
- customer communication history
- partner dependency if any
- resolution code/outcome
- audit metadata

Case lifecycle SHOULD include states such as OPEN, ASSIGNED, IN_PROGRESS, WAITING_ON_USER, WAITING_ON_PARTNER, PENDING_APPROVAL, RESOLVED, CLOSED and REOPENED, with domain-specific substates allowed.

## 6. Work Queues & Routing

Routing MUST consider country, legal entity, product, language, skill, priority, case type and operating hours. Example: Senegal KYC routes to an authorized Senegal-scoped team unless cross-country handling is explicitly permitted by policy and residency rules.

Standard queues include critical, due today, SLA at risk, partner blocked, unassigned and escalated. Bulk actions MUST be permissioned, previewed and tightly controlled; sensitive KYC/funds/restriction actions require appropriate maker-checker or specialist review.

## 7. SLA Engine

SLA supports first-response and resolution targets, `WAITING_ON_USER`, `WAITING_ON_PARTNER`, pause/resume rules, breach prediction, escalation and owner/manager notification.

SLA policies are versioned by case type, country, product, plan/contract and legal obligations. Metrics include backlog, age, first-response time, MTTR, breach rate, at-risk cases, reopen rate and team workload.

A paused SLA MUST record why, by whom/policy, startedAt and resumedAt. Partner blocking cannot silently hide aged cases.

## 8. Customer Health

Customer Health is an explainable domain summary, not an opaque discriminatory score. Example statuses:

- `Identity: OK`
- `Security: OK`
- `Payments: ISSUE`
- `Documents: ACTION_REQUIRED`
- `Support: OPEN_CASE`
- `Compliance: REVIEW`

Every non-OK state MUST expose cause, source, freshness and next permitted action. Health MAY support prioritization but MUST NOT make hidden adverse financial/regulatory decisions.

## 9. Next Best Action

Next Best Action prioritizes useful actions such as completing KYC, enabling passkey, verifying email, updating business document, completing Pro onboarding, recovering a failed payment or responding to support.

The engine MUST classify the recommendation as obligation, security, operational recommendation or offer. Financial/regulatory actions cannot be executed solely because an AI model suggested them.

## 10. Automation & Reminders

Reminder orchestration supports configurable channel preferences, push/in-app/email/SMS where allowed, deduplication, retry, quiet hours when appropriate and escalation.

Auto-close/auto-resolve is allowed only after reliable proof events (for example a validated replacement document, confirmed settled refund or partner resolution event). Sensitive cases remain human-reviewed when policy requires.

## 11. Notifications & Privacy

Push/email MUST minimize PII, never attach sensitive identity documents in clear text and use authenticated/deep-linked remediation flows. Delivery status is logged. Templates are versioned and localized.

Mandatory/security/operational messages remain separate from marketing preferences. Unsubscribe applies only where legally/operationally appropriate.

## 12. Jini for Case Management

Jini may summarize an authorized case timeline, extract open questions, suggest a response draft or propose a next step. It MUST respect exactly the same data scopes as the employee.

Jini MUST NOT approve/reject KYC, move funds, waive material fees, change restrictions, close regulated cases or perform other sensitive actions without the required deterministic workflow and authorization.

## 13. Case Analytics

Global Intelligence consumes normalized case metrics: open cases by country/product/type, cases per 1,000 users, backlog, aging, MTTR, SLA breaches, auto-resolution rate, reopen rate, top root causes, provider responsible, waiting-on-user delay, partner delay and workload.

Comparisons across countries MUST normalize for population/transaction/user volumes where appropriate and MUST retain the underlying metric definition/version.

## 14. Control Visibility

Document/KYC/payment/partner and other actionable problems MUST surface automatically in Control via alerts, queue entries, case badge on Customer 360 and Global Operations aggregates.

Executives receive aggregate visibility. Raw customer documents, detailed identity information and sensitive case evidence require explicit scope and purpose.

## 15. Security & Multi-country Hard Gates

This engine integrates with the canonical Security Master Plan and Multi-Country/Multi-Device platform. Required controls include server-side RBAC/ABAC, maker-checker, audit, tenant/legal-entity isolation, residency, retention, encryption, purpose limitation and least privilege.

Case routing, evidence access, customer search and public/private separation MUST NOT rely only on UI filtering.

## 16. Administration

Control may administer, with versioning/preview/rollback/audit:

- obligation timelines and reminder policies
- case types/reasons
- routing rules and queue definitions
- SLA policies
- Action Center placement/priority
- notification templates and channel policy
- Customer Health mappings
- allowed Next Best Action rules
- report/analytics definitions related to operations

Security/regulatory constraints remain immutable hard gates for ordinary admins.

## 17. Acceptance Criteria

At minimum automated/integration acceptance scenarios MUST cover:

1. expired ID -> Action Center REQUIRED + case + correct Control queue;
2. new document upload -> validation/review -> case/obligation resolution;
3. Senegal KYC -> Senegal-authorized queue unless explicit cross-country policy;
4. unauthorized employee cannot view document/evidence;
5. SLA at-risk -> escalation, then breach metrics if unresolved;
6. partner-blocked case preserves age/status and escalates by policy;
7. Customer Health explains its source and action;
8. Jini summarizes within scope but cannot take sensitive action;
9. notification dedup prevents repeated spam;
10. cross-country residency rules block prohibited access;
11. maker-checker actions produce complete audit trail;
12. case reopen preserves historical resolution and creates new timeline event.

## 18. Canonical operational event and action records

Every operational signal SHOULD be normalized into an immutable event envelope containing `eventId`, occurredAt, source system/provider, subject/entity, country, legalEntity, product/domain, eventType, severity, correlationId, causationId, evidence references and processing state. Reprocessing MUST be idempotent and MUST NOT create duplicate obligations/cases/actions for the same deduplication key.

An Action Center item SHOULD persist `actionId`, subject, class (`REQUIRED`/`IMPORTANT`/`RECOMMENDED`/`OFFER`), reason code, source obligation/case/event, createdAt, dueAt when applicable, priority, display surfaces, secure deep-link target, notification policy, completion evidence and resolvedAt. Marketing offers MUST never satisfy or suppress a regulatory/operational obligation.

## 19. Case ownership, escalation and evidence integrity

Case assignment history MUST be retained with previous owner/team, new owner/team, reason, actor/policy and timestamp. Escalations MUST create explicit timeline events rather than silently changing priority. SLA timers MUST use auditable pause reasons and cannot be paused solely to improve metrics.

Evidence references MUST be immutable pointers/versioned references with classification, source, uploaded/receivedAt, integrity metadata where applicable, retention policy and access policy. Case comments MUST distinguish internal notes from customer-visible communication. Deleting or redacting evidence must follow retention/privacy policy and preserve an audit event.

## 20. Partner and dependency handling

A case waiting on an external provider/partner MUST record partner, dependency type, external reference, last outbound request, last inbound update, expected response/SLA, retry/escalation policy and blocker status. External timeout or silence MUST NOT automatically mark the customer at fault.

Where a provider incident creates many related cases, MANSA SHOULD support controlled parent/incident linkage so Operations can communicate and resolve at scale without losing individual customer traceability. Bulk closure is allowed only when a reliable incident-resolution event proves the condition is fixed and each child case passes its closure policy.

## 21. Customer Health derivation

Customer Health statuses MUST be derived from explicit rules over current obligations, open cases, recent trusted events and domain states. Each displayed status MUST expose rule/version, source references, freshness and next permitted action. Conflicting source states MUST surface as `REVIEW`/`UNKNOWN` rather than being hidden by an arbitrary score.

## 22. Cross-domain linkage

Customer Operations MUST publish governed case/obligation/SLA metrics into the Global Intelligence Metric Catalog so Group, country and product comparisons use identical definitions. Global Intelligence may aggregate operations outcomes, but detailed case/document access remains independently permissioned and cannot be inferred from dashboard access.

## 23. Concurrency, idempotency and authoritative state

All case/action mutations MUST support command idempotency for retried requests and events. A duplicate user upload callback, provider webhook or worker retry MUST NOT create duplicate cases, duplicate restrictions, repeated notifications or repeated financial side effects.

Case updates SHOULD use optimistic concurrency/version checks or an equivalent conflict-control mechanism. If two employees or automations act on the same case, stale writes MUST be rejected or reconciled explicitly rather than silently overwriting newer evidence, ownership or resolution.

Before executing a sensitive action, the workflow MUST revalidate current prerequisites and authoritative state. A provider callback received after a case was superseded, cancelled or manually resolved MUST NOT reopen/close the case blindly; source timestamp, correlation and current state are checked first.

## 24. SLA business calendars and workload fairness

SLA measurement MUST support policy-specific business calendars, country/legal-entity timezone, business hours, weekends and public holidays where contract/regulation requires them. Calendar/version used for a case MUST remain auditable even if future holidays or schedules change.

Queue routing SHOULD consider team capacity, skill eligibility and controlled workload balancing in addition to priority. Fairness rules MUST NOT override hard jurisdiction, residency, maker-checker or competence requirements. Manual reassignment and queue bypass require reason and audit.

Pause intervals, waiting-on-user/partner periods and deadline extensions MUST retain original target, revised target, reason, authorizing rule/actor and elapsed service time so SLA performance cannot be cosmetically rewritten.

## 25. Complaints, disputes and challenge/correction flows

Customer complaints and disputes MUST preserve a clear relationship to underlying transactions, KYC decisions, partner cases or prior support cases without erasing the original record. Cases MAY have parent/child, related-to, duplicate-of and incident relationships with cycle prevention and auditable linking.

Where policy allows a customer/business to challenge or correct data or an operational outcome, MANSA MUST expose a governed correction/appeal path with evidence intake, acknowledgement, owner, SLA and outcome communication. Sensitive/regulatory decisions require the appropriate human or maker-checker review and cannot be overturned by Jini alone.

## 26. Legal hold, retention and privileged access

Case/evidence retention MUST be governed by country, legal entity, case type and legal/contractual requirements. Legal hold MUST prevent deletion/anonymization of covered records while recording hold scope, authority, start/end and release evidence.

Exceptional `break-glass` access to highly sensitive cases/documents requires explicit authorization, purpose, expiry and enhanced audit/alerting. Break-glass access MUST NOT become a normal substitute for correct RBAC/ABAC scope.

Customer 360 MUST expose freshness/source timestamps for important domain states so staff can distinguish authoritative current status from stale replicated data.

## 27. Operational continuity and recovery

Case state, obligation state, deadlines, ownership, evidence references and durable workflow progress MUST survive service restarts and failover. Recovery procedures MUST support replay from durable events/queues with idempotency and preserve original SLA timing rather than resetting timers after an outage.

If a dependent system is unavailable, MANSA MUST use an explicit degraded state such as `PENDING_DEPENDENCY`/`UNKNOWN` rather than fabricating success. After recovery, reconciliation MUST identify commands/events whose final state is unknown and resolve them against authoritative providers before closing cases or removing restrictions.

A case MUST NOT auto-close solely because a retry job completed; closure requires the domain's trusted proof condition. Disaster-recovery tests SHOULD verify no loss of timeline, ownership, evidence, notification deduplication or SLA history.

## 28. Additional acceptance criteria

Acceptance tests MUST additionally cover: duplicate webhook idempotency; stale concurrent employee update; stale partner callback; prerequisite changed before sensitive action; country holiday/business-calendar SLA; pause/resume duration integrity; capacity routing without residency bypass; complaint linked to original case; customer correction/challenge path; legal hold blocking deletion; audited break-glass access; stale Customer 360 source warning; service restart preserving SLA/owner; replay without duplicate case/action; degraded dependency state; unknown provider outcome reconciliation; and prevention of auto-close without trusted proof.