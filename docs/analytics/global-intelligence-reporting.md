# MANSA — Global Intelligence, Benchmarking & Reporting

Status: **SPECIFIED / DOCUMENTED** unless explicitly evidenced elsewhere as implemented. This document is the canonical target, not proof of production deployment.

## Canonical scope
MANSA MUST provide one governed intelligence layer across Group, country/region, legal entity, product, city/zone, channel, provider, merchant, Agent, TPE, campaign, app version/device and period, subject to RBAC/ABAC, privacy and residency. It MUST distinguish **TPV/GPV/GMV != MANSA gross revenue != net revenue != margin != profit != cash/treasury**.

## Global Intelligence & Benchmarking
Track registered/KYC/active users, DAU/WAU/MAU, new users, activation, retention, churn, reactivation, cohorts, time-to-first-transaction, transaction count/value/frequency, average/median basket, TPV/GPV/GMV, deposits, withdrawals, transfers, bill pay, cards, QR, TPE, Agent, Hub, Pro, Pay and activated modules. Compare absolute and normalized values such as transaction/active user, revenue/user, revenue/TPE, fraud/1,000 transactions, cases/1,000 users, KYC cost/validated user and infra cost/transaction.

## Revenue, Finance & KPI domains
Control MUST support gross/net revenue by country/legal entity/product/city/channel/partner/merchant/Agent/TPE when source data exists, with transaction fees, subscriptions, API/B2B, ads/sponsorship, Hub, Pro, Pay, partnerships, marketplace/digital content and only genuinely activated sources. Finance views include take rate, provider/network costs, Mobile Money, bank/card fees, KYC, SMS, AI, cloud, support, fraud/loss, gross/contribution margin and, where reliable, CAC, LTV, LTV:CAC, payback, ARPU, Country P&L, budget vs actual, cash flow, settlement, float/liquidity and forecasts.

Metric Catalog covers growth funnel impression->click->install->signup->KYC->activation->first transaction->recurrence; marketing CAC/CPC/CPM/CPI/CTR/ROAS/ROI; referral; Pro/merchant; Agent; TPE/Pay; Hub; marketplace/international; digital content/PPV when active; bills/services; subscriptions MRR/ARR/churn/dunning; fraud/risk; reconciliation; support/CX; product quality; Jini/AI; partners; OKRs/budget; geography; product affinity; lawful segmentation; cohorts; launch cohorts 30/90/365 days.

## Time & scorecards
Standard comparisons: today vs yesterday, week vs previous, month vs previous, same month N-1, YTD vs N-1, since launch and first 30/90/365 days across launches. Timezone/business-day and FX source/date MUST be explicit. Country/Group scorecards may summarize growth, engagement, profitability, payments, fraud, reliability, support and adoption only through transparent formulas; opaque AI scoring is prohibited.

## Anomaly, root cause & dashboards
Anomaly/Opportunity Engine uses real metric series, configurable thresholds/baselines and seasonality. Each signal stores scope, baseline, observed value, severity, owner, detectedAt, acknowledgement and resolution. Jini may explain, never fabricate. Authorized drill-down: KPI -> country/region -> city/zone -> product -> channel -> provider -> device/appVersion -> segment -> status -> transaction/case. Saved Views support CEO, Finance, Marketing, Operations and Security.

Executive Control exposes LIVE/ESTIMATED/FINALIZED active users, transactions, TPV, revenue, margin, countries live, merchants, Agents, TPE, success rate, fraud, reconciliation, uptime, incidents/providers, objectives and trends. Morning CEO Brief and `What changed since last login?` MUST come from calculated metrics/snapshots.

## Forecasts
Forecast revenue, TPV, users, treasury, costs, liquidity and capacity; scenarios for commission, growth, country launch, provider cost and infrastructure. Every result is clearly `FORECAST` or `SIMULATION`, with assumptions, model/version/date, and never overwrites actuals.

## Metric governance & data quality
Metric Catalog fields: metricId, canonical name, definition, formula, source, owner, refresh frequency, dimensions, timezone, currency rules, version, quality policy and lineage. Active User/Transaction/Active Merchant have one canonical version at a time. Comparability Engine records definition changes. State is LIVE, ESTIMATED or FINALIZED. Data quality tracks freshness, completeness, delay, estimation ratio, source health and anomalies. Sensitive automated decisions/publication MUST be blocked below configured quality thresholds. `Proof Behind the Number` exposes formula, period, sources, finalization and approvals.

## Period Insights & app-specific reports
Periods: DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY/CUSTOM.

- **Client**: payments, spend, sent/received, savings/vaults, bills, subscriptions, cashback/rewards when applicable, categories/evolution; private by default.
- **Pro**: revenue/sales, new/returning customers, basket, best day, product/service, appointments/orders/payments, expenses/stock, promotions and margin when calculable, M-1/N-1. Sector template engine combines universal KPIs with salon/coiffeur, restaurant, shop, hotel, independent and future sector KPIs.
- **Pay/TPE**: volume, count, basket, success rate, peaks, payment methods, refunds, commissions/fees, terminal activity/uptime and profitability where calculable.
- **Hub**: views/searches/favourites/follows, phone/site/social clicks, directions, bookings/orders, promotions, conversion, reviews and attributable revenue only with defensible attribution.
- **Agent**: deposits/withdrawals, clients, volume, commissions, active hours/days, float/liquidity, progress/incidents.
- **Control**: Group/country/legal entity revenue, TPV, margin, users, transactions, merchants, Agents, TPE, providers, fraud, support, infra, reconciliation, objectives, budget, forecast and comparisons.

Insights Engine generates deterministic facts; Jini only verbalizes them.

## Delivery, Wrapped & public reporting
Reports are archived and may be scheduled daily/weekly/monthly/quarterly/yearly with in-app/push and future opt-in email to authorized recipients. Mandatory/operational/marketing communications remain separate. Wrapped: Personal private/shareable only explicitly, Merchant, Agent, Partner private, Country and Group.

Public reporting supports Annual/Quarterly/Monthly reports and impact only when measured with defensible methodology. Public Metrics Registry classifications: INTERNAL_ONLY, CONFIDENTIAL, PARTNER_SHAREABLE, REGULATOR_SHAREABLE, PUBLIC_APPROVAL_REQUIRED, PUBLIC. Public website/social/app MUST consume a separate approved public-statistics API/cache, never internal dashboards; policies may round/delay/apply privacy thresholds and competitive-intelligence protection.

Publication flow: Analytics -> FINALIZED -> Data Quality -> owner/Finance -> Legal/Compliance/Communication when required -> maker-checker -> Public Metrics Registry -> publication. Support embargo calendar, scheduled publication, rollback/correction, immutable snapshots, Restatement Management and exact-internal vs approved-public twin. Claims like `leader`, `number 1`, `fastest` require evidence; partner names/logos require rights.

Distribution may include website/newsroom, future annual-report PDF, factsheet, social templates, events, press kit, QR/share cards, multilingual country publishing. Public Annual Story, history, Growth Timeline, verified coverage map, milestones, consented stories and Transparency Center consume only approved metrics. Investor, Partner and Government/Institutional Data Rooms are separate and contract/NDA scoped with audit/watermark where appropriate.

## Jini & Decision Log
Jini Natural-Language Analytics queries only authorized Metric Catalog/semantic data and MUST cite period, metric definition and freshness/finalization. Decision Log may store decision, metric snapshot, context, owner/date and later outcome, with governance for sensitive decisions.

## Acceptance tests
Must cover TPV vs revenue; LIVE vs FINALIZED; normalized country comparison; launch cohorts; explainable score; provider anomaly; scoped drill-down; forecast labeled simulation; data-quality publication block; monthly Client/Pro/Pay/Hub/Agent reports; sector KPI template; email permissions; Wrapped privacy; public approval/embargo/API isolation/rounding/restatement/snapshot; Jini scope and provenance.

## Administration
Control versions/previews/audits/rolls back authorized metric definitions, dashboards, scorecards, alerts/thresholds, schedules, public-metric policies, approval workflows, templates, period insights and sector KPI templates. Security, accounting integrity, regulatory publication and residency constraints remain hard gates.