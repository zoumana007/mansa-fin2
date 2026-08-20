# MANSA — Global Intelligence, Benchmarking & Reporting

Status: **SPECIFIED / DOCUMENTED** unless a capability is explicitly evidenced elsewhere as implemented. This document defines the canonical target behavior; it does not by itself prove production implementation.

## 1. Purpose

MANSA MUST provide one governed intelligence layer across Group, country, legal entity, product, channel, provider, city/zone and period. It MUST distinguish transactional volume from MANSA revenue and financial performance: **TPV/GPV/GMV != MANSA gross revenue != net revenue != margin != profit != cash/treasury**.

The intelligence layer covers Client, Pro, Pay/TPE, Hub, Agent, Control, partner/API and future activated products. Metrics for inactive products such as credit, insurance or investing MUST NOT be presented as if live.

## 2. Global Intelligence & Benchmarking

Supported dimensions include country, region, legal entity, product, channel, provider, merchant, Agent, TPE, campaign, app version, device class, customer segment and time period, subject to RBAC/ABAC, residency and privacy policy.

Core measures include registered/KYC/active users, DAU/WAU/MAU, activation, retention, churn, reactivation, cohorts, time-to-first-transaction, transaction count/value/frequency, average and median basket, TPV/GPV/GMV, deposits, withdrawals, transfers, bill pay, cards, QR, TPE, Agent, Hub, Pro and Pay adoption.

Comparisons MUST expose both absolute and normalized metrics where meaningful: transactions per active user, revenue per active user, revenue per TPE, fraud per 1,000 transactions, support cases per 1,000 users, KYC cost per validated user, infrastructure cost per transaction, success rate per provider and similar ratios.

## 3. Revenue, Finance & Unit Economics

Control MUST support gross/net revenue by country, legal entity, product, city, channel, partner, merchant, Agent and TPE when source data exists. Revenue sources are transaction fees, subscriptions, API/B2B, advertising/sponsorship, Hub, Pro, Pay, partnerships, marketplace/digital content and any future activated source.

Finance views MUST model take rate, provider/network cost, Mobile Money, bank/card fees, KYC, SMS, AI, cloud, support, fraud/loss, gross margin and contribution margin. Where data is reliable, expose CAC, LTV, LTV:CAC, payback, ARPU, budget versus actual, Country P&L, cash flow, settlement, float/liquidity and forecasts.

Every financial KPI MUST state source, formula, period, currency, FX rule, finalization state and lineage. No forecast or estimate may be displayed as finalized actual.

## 4. KPI Domains

The Metric Catalog MUST cover: growth funnel (impression -> click -> install -> signup -> KYC -> activation -> first transaction -> recurrence), marketing (CAC/CPC/CPM/CPI/CTR/ROAS/ROI), referral/virality, merchants/Pro, Agents, TPE/Pay, Hub, marketplace/international, digital content/PPV when active, bills/services, subscriptions (MRR/ARR/churn/dunning), fraud/risk, reconciliation, support/CX, product quality, Jini/AI, partners, OKRs, budgets, geography, product affinity, lawful segmentation, cohort intelligence and 30/90/365-day launch cohorts.

## 5. Time Comparisons

Standard comparisons: today vs yesterday, week vs previous week, month vs previous month, same month prior year, YTD vs prior-year YTD, since launch, and first 30/90/365 days across country launches. Timezone and business-day boundaries MUST be explicit. FX conversions MUST preserve source currency and reporting currency with rate source/date.

## 6. Scorecards, Anomalies & Opportunities

Country/Group scorecards may summarize growth, engagement, profitability, payments, fraud, reliability, support and adoption only through transparent formulas. Opaque AI scoring is prohibited for operational decisions.

Anomaly & Opportunity Engine MUST use actual metric series, configurable thresholds/baselines and seasonality where available. Each alert records metric, scope, baseline, observed value, severity, owner, detectedAt, acknowledgement and resolution. Jini may explain an anomaly but MUST NOT invent values.

## 7. Drill-down & Root Cause

Authorized users can drill KPI -> region/country -> city/zone -> product -> channel -> provider -> device/appVersion -> segment -> status -> transaction/case where permitted. Saved Views support CEO, Finance, Marketing, Operations and Security contexts. Every drill-through MUST enforce permissions and residency server-side.

## 8. Executive Dashboard

MANSA Group Control MUST expose live/estimated/finalized states for active users, transactions, TPV, revenue, margin, countries live, merchants, Agents, TPE, success rate, fraud, reconciliation, uptime, incidents/providers, targets and trends. Country drill-down is mandatory.

Morning CEO Brief and `What changed since last login?` MUST be generated from computed metrics and recorded snapshots, not free-form guesses.

## 9. Forecast & Scenario Planning

Forecasts may cover revenue, TPV, users, treasury, costs, liquidity and capacity. Scenario planning may change commission, growth assumptions, launch country, provider cost or infrastructure demand. Every result is labeled `FORECAST` or `SIMULATION`, with assumptions, model/version and generatedAt. Forecasts never overwrite actuals.

## 10. Metric Governance & Data Quality

Metric Catalog fields: metricId, canonical name, definition, formula, source, owner, refresh frequency, dimensions, timezone, currency rules, version, data-quality policy and lineage. Definitions such as Active User, Transaction and Active Merchant MUST have one canonical version at a time.

Comparability Engine records definition changes and whether historical periods remain comparable. Metric state is `LIVE`, `ESTIMATED` or `FINALIZED`. FINALIZED generally requires ledger/settlement/reconciliation conditions defined by metric policy.

Data quality tracks freshness, completeness, delay, estimation ratio, source health and anomalies. Sensitive automated decisions/publication MUST be blocked when quality is below configured threshold. `Proof Behind the Number` exposes formula, period, source, finalization and approvals.

## 11. Period Insights & App-Specific Reports

Common periods: DAILY, WEEKLY, MONTHLY, QUARTERLY, YEARLY, CUSTOM.

**MANSA Client**: payments, spend, sent/received, savings/vaults, bills, subscriptions, cashback/rewards when applicable, categories and period evolution. Private by default.

**MANSA Pro**: revenue/sales, customers new/returning, basket, best day, product/service, appointments/orders/payments, expenses/stock, promotions and margin when calculable, M-1/N-1. Sector templates combine universal KPIs with configurable KPIs for salon/coiffeur, restaurant, shop, hotel, independent and future sectors.

**MANSA Pay/TPE**: collected volume, transaction count, basket, success rate, peaks, payment methods, refunds, fees/commissions, terminal activity/uptime and terminal profitability when calculable.

**MANSA Hub**: views, searches, favourites/follows, phone/site/social clicks, directions, bookings/orders, promotions, conversion, reviews and attributable revenue only with defensible attribution.

**Agent**: deposits/withdrawals, customers, volume, commissions, active hours/days, float/liquidity, progress and incidents.

**Control**: Group/country/legal entity revenue, TPV, margin, users, transactions, merchants, Agents, TPE, providers, fraud, support, infrastructure, reconciliation, objectives, budget, forecast and comparisons.

Insights Engine generates deterministic facts such as period growth, strongest day, basket change, lapsed customers and promotion-attributed revenue. Jini may verbalize those facts only.

## 12. Report Delivery & Wrapped

Scheduled reports may run daily/weekly/monthly/quarterly/yearly. Archive under `Reports`, notify in-app/push and support future opt-in email delivery to authorized business recipients such as owner/accountant. Mandatory/operational/marketing communications MUST remain separated.

Wrapped variants: Personal MANSA Wrapped (private, shareable only by explicit user action), Merchant Wrapped, Agent Wrapped, Partner Wrapped private, Country Wrapped and Group Wrapped. No personal financial data is ever published automatically.

## 13. Public Impact & Annual Reporting

Public Annual/Quarterly/Monthly reporting may include approved users, countries/cities, transaction volume, merchants, Agents, TPE, partners, services, uptime, launches, growth and economic/social impact only when measured with defensible methodology.

Public Metrics Registry classifications: `INTERNAL_ONLY`, `CONFIDENTIAL`, `PARTNER_SHAREABLE`, `REGULATOR_SHAREABLE`, `PUBLIC_APPROVAL_REQUIRED`, `PUBLIC`.

Public website/social/app surfaces MUST consume a separate approved public-statistics API/cache, never internal dashboards. Policies may round, delay and apply privacy thresholds or competitive-intelligence protection.

## 14. Publication Workflow

Canonical flow: Analytics -> FINALIZED -> Data Quality -> metric owner/Finance -> Legal/Compliance/Communication when policy requires -> maker-checker approval -> Public Metrics Registry -> publication.

Support embargo/disclosure calendar, scheduled publication, rollback/correction, immutable report snapshots and Restatement Management containing old value, new value, reason, date and approvers. Internal exact value and public approved/rounded twin MUST be tracked separately.

Methodology notes define comparability, sources, rounding and publication delay. Claims such as `leader`, `number 1` or `fastest` require documented evidence. Partner names/logos require contractual publication rights.

## 15. Public Distribution & Data Rooms

Approved output channels may include public website/newsroom, future annual-report PDF, factsheet, social templates, events, press kit, QR, share cards and multilingual/country-specific publishing. Templates are brand-governed and final publication requires policy approvals.

Public website may expose Annual Story, historical yearly pages, Growth Timeline, verified coverage map, milestones, consented impact stories and Transparency Center. Live counters consume only Public Metrics Registry.

Investor, Partner and Government/Institutional Data Rooms MUST be separate, scoped by contract/NDA, permissions, watermark/audit where appropriate. Partner Impact Reports contain only authorized scope.

## 16. Jini Natural-Language Analytics & Decision Log

Jini in Control can answer questions such as comparing revenue ML/CI over 90 days by querying the authorized semantic/Metric Catalog layer. Responses MUST cite period, metric definition and freshness/finalization state. It cannot bypass scopes or invent data.

Decision Log may store a decision, metric snapshot, context, owner and date, then compare subsequent outcome. Sensitive decisions require governance and are never auto-recorded as approvals.

## 17. Acceptance Criteria

Tests MUST cover: TPV vs revenue separation; LIVE vs FINALIZED; normalized country comparison; launch cohort; explainable score; provider anomaly; scoped drill-down; forecast labeled simulation; data-quality publication block; Client/Pro/Pay/Hub/Agent monthly reports; sector KPI templates; report-email permissions; Wrapped privacy; public metric approval/embargo/public API isolation/rounding/restatement/annual snapshot; Jini scope enforcement and metric provenance.

## 18. Administration

MANSA Control MUST version, preview, audit and roll back authorized metric definitions, dashboards, scorecards, thresholds, schedules, public-metric policies, approval workflows, templates, insight periods and sector KPI templates. Security, accounting integrity, regulatory publication and residency constraints remain hard gates.

## 19. Canonical report and public-metric records

A generated report SHOULD persist a stable `reportId`, report type, subject scope, period start/end, timezone, reporting currency, metric-definition versions, data-finalization state, quality state, generatedAt, generatedBy/system version, approval state and immutable snapshot reference. Regenerating a historical report MUST create a new version rather than silently mutate the approved snapshot.

A Public Metrics Registry record SHOULD persist `metricId`, internal exact snapshot reference, approved public value, rounding/transformation policy, privacy threshold, publication delay, methodology reference, approvers, embargoAt/publishAt, channels, correction/restatement linkage and status. Public consumers MUST never infer an unpublished exact value from the internal twin.

## 20. Reporting reliability and delivery controls

Scheduled reporting MUST be idempotent per report/scope/period/version so retries do not create duplicate official reports. Delivery attempts are tracked separately from report generation and include channel, recipient scope, template/version, attemptedAt, delivered/failed state and retry policy. Email delivery remains future/optional and MUST require the appropriate business authorization and communication policy.

If upstream data is delayed, incomplete or below the configured quality threshold, the report MUST either remain `PENDING_DATA_QUALITY`, be clearly marked `ESTIMATED`, or fail closed according to report policy; it MUST NOT silently publish stale numbers as finalized. Annual/public publication requires explicit snapshot finalization and approval evidence.

## 21. Cross-domain linkage

Global Intelligence MUST consume Customer Operations metrics through governed definitions, including cases per 1,000 users, backlog, SLA breach rate, MTTR, reopen rate, auto-resolution rate, partner delay and root-cause dimensions. It SHOULD also expose provider, reconciliation, settlement, fraud and infrastructure metrics using the same Metric Catalog/versioning rules so executive comparisons are semantically consistent across finance and operations.

No dashboard, report, Jini answer or public claim may bypass the canonical metric definition, scope, data-quality and authorization layers.

## 22. Deterministic metric computation contracts

Each governed metric MUST define numerator, denominator, inclusion/exclusion rules, event-time field, aggregation grain, late-event policy, null handling, deduplication key, timezone/calendar, source-system priority and rounding. A result MUST be reproducible from a metric version plus an immutable source snapshot or a versioned query/semantic contract.

Normalized comparisons MUST expose denominator size and confidence/quality context. MANSA MUST suppress, bucket or clearly qualify ratios based on tiny populations, zero/near-zero denominators or privacy-sensitive segments; percentage changes from zero MUST NOT be rendered as ordinary finite growth.

Cohort membership and marketing attribution MUST be deterministic and versioned. Attribution windows, first/last/multi-touch rules, organic treatment and cross-device identity policy MUST be explicit so ROAS, CAC and campaign revenue can be reproduced.

## 23. Finance close, revenue recognition and FX controls

Financial reporting MUST distinguish transaction occurrence, authorization, settlement, accounting recognition and cash movement dates. Finalized revenue/CA requires the applicable ledger, fee, refund/chargeback, provider settlement and reconciliation conditions defined by Finance policy; TPV MUST NOT be counted as MANSA revenue.

Revenue recognition rules MUST prevent double counting when one economic event appears in multiple product/provider feeds. Reversals, refunds, chargebacks, rebates, taxes collected on behalf of authorities, pass-through provider fees and intercompany flows MUST have explicit treatment.

For multi-currency reporting, retain original amount/currency, functional/reporting currency, FX source, rate timestamp/date, conversion method and any realized/unrealized FX distinction required by Finance. Re-running a closed period under a new FX policy MUST produce a restatement/version rather than silently rewriting the original approved report.

## 24. Event time, lateness, backfills and schema drift

Analytics MUST distinguish `occurredAt/eventTime` from `ingestedAt/processedAt`. Pipelines SHOULD define watermarks and acceptable lateness per source. Late-arriving events MAY update LIVE/ESTIMATED views, but FINALIZED periods require controlled reopen/restatement policy.

Backfills, replays and source corrections MUST be idempotent, scoped, auditable and tagged with reason/operator/system version. They MUST NOT duplicate revenue, users, transactions, cases or public metrics. Schema drift or semantic source changes MUST trigger validation/quarantine rather than silently corrupting canonical metrics.

## 25. Publication privacy and inference resistance

Public/partner/regulator outputs MUST apply audience-specific minimum aggregation thresholds, suppression/bucketing where needed and controls against differencing attacks or repeated narrow queries that could infer protected internal/customer data. Public dimensions and filters are allowlisted separately from internal analytics dimensions.

Recipient authorization MUST be re-evaluated at delivery/export time for scheduled reports, data-room access and share links. Revoked recipients MUST NOT continue receiving future reports merely because an old schedule exists. Export/share links SHOULD expire, be revocable and be audited.

## 26. Data lifecycle and reproducibility

Metric sources, report snapshots, exports and public evidence MUST have retention policies aligned with accounting, regulatory, contractual and privacy requirements. Deletion/anonymization requests MUST be executed where applicable without destroying records that MANSA is legally required to retain or silently altering finalized aggregate financial/statutory evidence.

A reproducible report package SHOULD identify metric versions, query/semantic-layer version, source snapshot/watermark, timezone, FX policy, quality state, approval state and generatedAt. This is the minimum evidence needed to explain why a historical number was displayed.

## 27. Additional acceptance criteria

Acceptance tests MUST additionally cover: tiny-denominator normalization; division-by-zero growth; deterministic cohort membership; deterministic attribution; finance close before FINALIZED revenue; refund/chargeback restatement; duplicate provider event does not double-count CA; original/reporting currency preservation; late event behavior; idempotent backfill; schema drift quarantine; public small-segment suppression; revoked report recipient; expired share link; and reproduction of an approved historical report from its recorded contract and snapshot.