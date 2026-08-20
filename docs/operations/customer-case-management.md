# MANSA — Customer Operations, Action Center & Case Management

Status: **SPECIFIED / DOCUMENTED** unless implementation is explicitly evidenced elsewhere. This document defines canonical behavior, not proof of deployment.

## Purpose
Any problem requiring action from a user, MANSA staff or a partner SHOULD become a traceable event/action/case rather than remain hidden in logs or spreadsheets. Domains include KYC/KYB/documents, identity, cards, payment/transfer/refund, reconciliation, disputes/chargebacks, fraud, active credit/insurance/subscription/mandate, merchant/Agent/TPE, partner certificate/API key/contract/SLA, bills, Hub order/delivery/appointment, support/complaint, consent/terms and regulatory actions.

## Obligation & Expiry Engine
Support document, identity credential, business registration, contract, certificate, consent, licence, insurance, mandate, API credential and other regulated/operational expirations. Rules are scoped by country, legal entity, type, product and plan/contract. Timelines such as J-90/J-60/J-30/J-7/expired are configurable. Each obligation stores subject, type, source, issuedAt if known, expiresAt/deadline, reminder policy, severity, status, evidence and resolution event. Restrictions apply only when policy/regulation requires. Valid replacement evidence SHOULD resolve automatically where safe.

## Action Center
Four classes MUST remain distinct: `REQUIRED`, `IMPORTANT`, `RECOMMENDED`, `OFFER`. Regulatory/security/contractual obligations MUST NOT be mixed with advertising. Appropriate actions may surface on home/inbox/banner with deadline, clear reason and secure deep link. Placement, priority, dedup, escalation and notification policy are configurable in Control subject to hard gates.

## Customer / Business 360
Authorized Control users get a scoped 360 view of identity/KYC, accounts, cards, transactions, devices, products, subscriptions, tickets, disputes, documents, notifications, risk, cases, consents and relevant history. The header summarizes state and required actions. Sensitive sections are hidden/redacted by RBAC/ABAC, country/legal entity, purpose and residency. Group executives may see aggregates without raw customer documents.

## Case Model
Case categories: `AUTO_RESOLVABLE`, `USER_ACTION`, `MANSA_REVIEW`, `PARTNER_ACTION`, `MAKER_CHECKER`, `REGULATORY_REVIEW`.

Each case records at minimum caseId, subject/entity, country/legalEntity/product, type/structured reason, priority/severity, SLA policy/version, deadline, owner/team, status, evidence refs, immutable timeline/events, internal comments, customer communications, partner dependency, resolution code/outcome and audit metadata.

Lifecycle SHOULD support OPEN, ASSIGNED, IN_PROGRESS, WAITING_ON_USER, WAITING_ON_PARTNER, PENDING_APPROVAL, RESOLVED, CLOSED, REOPENED plus domain substates.

## Work Queues & Routing
Routing considers country, legal entity, product, language, skill, priority, type and operating hours. Senegal KYC routes to authorized Senegal scope unless explicit cross-country policy/residency allows otherwise. Standard queues: critical, due today, SLA at risk, partner blocked, unassigned, escalated. Bulk actions require strict permissions/preview; sensitive KYC/funds/restriction actions require maker-checker or specialist review as applicable.

## SLA Engine
Support first-response and resolution targets, waiting-on-user/partner, pause/resume, breach prediction, escalation and owner/manager notifications. SLA is versioned by case type, country, product, plan/contract and legal obligations. Metrics: backlog, aging, first response, MTTR, breach rate, at-risk cases, reopen rate and workload. Pauses record reason, policy/actor and timestamps. Partner blocking cannot hide aging.

## Customer Health
Customer Health is an explainable domain summary, never an opaque discriminatory score. Example states: `Identity OK`, `Security OK`, `Payments ISSUE`, `Documents ACTION_REQUIRED`, `Support OPEN_CASE`, `Compliance REVIEW`. Every non-OK state exposes cause, source, freshness and next permitted action. It cannot make hidden adverse financial/regulatory decisions.

## Next Best Action
Prioritize useful actions such as completing KYC, enabling passkey, verifying email, updating business documents, Pro onboarding, recovering a failed payment or responding to support. Always classify obligation vs security vs recommendation vs offer. No financial/regulatory action executes solely because AI suggested it.

## Automation / reminders
Support configurable channels, preferences, dedup, retry, quiet hours where appropriate and escalation. Auto-close/resolve only after reliable proof events such as validated replacement document, confirmed settled refund or trusted partner resolution event. Sensitive cases remain human reviewed when policy requires.

## Notifications & privacy
Push/email minimize PII, never attach sensitive identity documents in clear text and use authenticated deep links. Delivery is logged; templates are versioned/localized. Mandatory/security/operational communication stays separate from marketing/unsubscribe preferences.

## Jini
Jini may summarize authorized timelines, extract open questions, draft a response or propose a next step. It MUST NOT approve/reject KYC, move funds, waive material fees, change restrictions, close regulated cases or perform sensitive actions without deterministic workflow and authorization.

## Case Analytics
Global Intelligence consumes normalized case metrics: open cases by country/product/type, cases/1,000 users, backlog, aging, MTTR, SLA breaches, auto-resolution, reopen rate, root causes, responsible provider, waiting-on-user delay, partner delay and workload. Cross-country comparisons preserve metric definitions and normalization.

## Control Visibility
Actionable document/KYC/payment/partner issues surface automatically in Control via alerts, work queues, Customer 360 case badge and Global Operations aggregates. Executives receive aggregate visibility; raw identity/document evidence requires explicit scope/purpose.

## Security / Multi-country
Integrate with Security Master Plan and Multi-Country/Multi-Device governance: server-side RBAC/ABAC, maker-checker, audit, tenant/legal-entity isolation, data residency, retention, encryption, purpose limitation and least privilege. Routing/evidence/customer search MUST NOT rely only on UI filters.

## Administration
Control may version/preview/rollback/audit obligation timelines, case types/reasons, routing rules, queues, SLA policies, Action Center placement/priority, notification templates/channels, Customer Health mappings, Next Best Action rules and related operational analytics. Security/regulatory constraints remain hard gates.

## Acceptance criteria
Must cover: expired ID -> REQUIRED action + case + queue; replacement upload -> review -> obligation/case resolution; Senegal KYC -> Senegal-authorized queue; unauthorized employee cannot see evidence; SLA at-risk/breach escalation; partner-blocked aging; explainable health; Jini summary without sensitive action; notification dedup; cross-country residency enforcement; maker-checker audit; reopened case preserves history.