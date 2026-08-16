# 84 — Matrice globale opérationnelle MANSA

> Cette matrice est la **source de vérité opérationnelle par capability**. Elle complète le référentiel 82 et le Production Readiness 83.
>
> Lecture : `Fonction -> App/Surface -> Backend/Service -> Admin/CMS -> Partenaire externe -> Pays/Disponibilité -> Entitlement/Plan -> Pricing/Commission -> Permissions/RBAC-ABAC -> Données sensibles -> Observabilité -> Tests -> Statut de disponibilité`.
>
> Règle : `Statut` vaut par défaut **BUILT_DISABLED / à activer seulement après validation réelle** pour toute capability réglementée ou partenaire. Le code ne suffit jamais à rendre la fonction disponible.

## Légende statut

- `NOT_BUILT` : non développé.
- `BUILT_DISABLED` : développé mais désactivé.
- `PILOT` : activé population limitée.
- `LIMITED` : disponible sous conditions.
- `GA` : disponibilité générale approuvée.
- `SUSPENDED` : désactivé temporairement.
- `RETIRED` : retiré.

---

## A. Identité, onboarding, sécurité

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Inscription client | Client | Identity + User | Config pays | SMS/e-mail éventuel | Par pays | Tous plans autorisés | Aucun ou config | Public->verified | téléphone, e-mail | signup success/fail | E2E, rate-limit | PILOT selon pays |
| Connexion | Toutes apps | Identity | Security config | aucun | Global | Tous | Aucun | user | credentials/session | auth latency/fail | bruteforce, session | GA technique |
| Passkeys/MFA | Toutes apps | Identity | Security | OS/provider | Par device/pays | Config | Aucun | user/admin | facteurs | MFA success/fail | recovery, lockout | LIMITED |
| Récupération compte | Client/Commerce/Agent | Identity | Support/Admin | SMS/e-mail | Pays actif | Tous | Config messaging | user + support limité | identité, device | recovery attempts | takeover tests | BUILT_DISABLED |
| Device trust | Client/Agent/TPE | Identity/Risk | Security/Risk | device attestation | Par plateforme | Selon risque | Aucun | user/system | device signals | device anomalies | spoof/replay | BUILT_DISABLED |
| Onboarding client | Client | Onboarding orchestration | Country config | KYC provider | Par pays validé | Tous | Aucun | user/compliance | identité | funnel | resume/network | PILOT |
| KYC | Client/Admin | KYC/Compliance | KYC rules | KYC vendor/registre | Pays validé | niveaux KYC | coût externe interne | compliance | documents/selfie | backlog/pass rate | fraud/doc expiry | PILOT |
| KYB | Commerce/Enterprise/Admin | KYB/Compliance | KYB rules | registres/vendor | Pays validé | business plans | config | compliance | UBO/docs | review SLA | UBO, expiry | PILOT |
| Sanctions/PEP | Back-office Compliance | Compliance | Rules | data provider | Pays validé | N/A | coût fournisseur | compliance only | identité | screening alerts | false-positive | BUILT_DISABLED |
| Gestion consentements | Client/Web/Admin | Consent/Document | Legal config | aucun | Par juridiction | Tous | Aucun | user/legal | consent history | consent rate | versioning | PILOT |
| Sessions/appareils | Client/Admin | Identity | Security | aucun | Global | Tous | Aucun | user/security | device/session | active sessions | revoke/replay | GA technique |

---

## B. Wallet, ledger, transferts, paiements

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Wallet | Client/Admin | Wallet + Ledger | Limits/Capabilities | banque/EME selon modèle | Pays licencié | KYC level | config | owner/support read | balances | balance mismatch | ledger invariants | BUILT_DISABLED |
| Solde | Client/Commerce/Agent | Wallet projection | aucun | aucun | capability wallet | Tous éligibles | Aucun | owner | balance | read latency | projection consistency | BUILT_DISABLED |
| Historique | Client/Commerce | Transaction/Reporting | content labels | aucun | global | Tous | Aucun | owner | transactions | query latency | pagination/privacy | BUILT_DISABLED |
| P2P MANSA | Client | Transfer + Ledger | Pricing/Limits | aucun ou holder funds | Pays actif | KYC/plan | Pricing Engine | user | beneficiary | success/pending | idempotence/double click | BUILT_DISABLED |
| Virement bancaire | Client | Transfer/Bank adapter | Partners/Pricing | banque/rail | Pays+contrat | KYC/plan | frais + FX config | user | account details | partner latency | timeout/retry/recon | BUILT_DISABLED |
| Mobile Money cash-in | Client/Agent | Payment/MM adapter | Partner/Pricing | opérateur MM | Pays+contrat | éligible | frais/commission config | user/agent | MSISDN | success/fail | callback dup/recon | BUILT_DISABLED |
| Mobile Money cash-out | Client/Agent | Payment/MM adapter | Partner/Pricing | opérateur MM | Pays+contrat | éligible | config | user/agent | MSISDN | pending/fail | timeout/reversal | BUILT_DISABLED |
| Paiement QR MANSA | Client/Commerce | Payment/Merchant/Ledger | Pricing | aucun/holder funds | Pays actif | client+merchant | MDR/fees config | payer/merchant | transaction | auth/success | replay/refund | BUILT_DISABLED |
| Paiement QR partenaire | Client/Commerce | Payment adapter | Partners/Pricing | externe | Pays+contrat | config | config | payer/merchant | external ref | partner error | recon/idempotence | BUILT_DISABLED |
| NFC/Tap to Pay | Client/TPE | Payment/TPE | Capability/Pricing | acquirer/processor | Device+pays+contrat | merchant entitlement | MDR config | merchant employee | card token | auth latency | certified flow | BUILT_DISABLED |
| Factures | Client | BillPay | Providers/Pricing | billers | par provider | plan | frais config | user | customer ref | provider status | duplicate/payment ref | BUILT_DISABLED |
| Salaires | Enterprise/Client | Payroll/Transfer | Enterprise config | bank/partner | Pays validé | Business | pricing config | employer roles | payroll | batch success | batch/idempotence | BUILT_DISABLED |
| Bourses/aides | Institution/Client | Disbursement | Institution config | Etat/partner bank | contrat public | target users | config | institution roles | beneficiary IDs | batch/recon | duplicate beneficiary | BUILT_DISABLED |
| Paiements publics | Client/Institution | PublicPayments | Pricing/Institution | administration | contrat/pays | eligible | config | citizen/agent | references | settlement | double payment | BUILT_DISABLED |

---

## C. Cartes

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Catalogue cartes | Client/Admin | Card Catalog | Card Builder | issuer/manufacturer optional | Par pays | config | argent/points/gratuit/etc configurable | user/admin | aucune critique | views/conversion | entitlement/config | BUILT_DISABLED |
| Carte virtuelle | Client | Card Service | Card Config | issuer/processor/network | contrat | plan/KYC | configurable par offre | user | PAN/token | issue success | provider failure | BUILT_DISABLED |
| Carte physique | Client/Admin/Ops | Card + Fulfillment | Card Builder/Logistics | issuer/manufacturer/courier | contrat+stock | plan/KYC | configurable par offre | user/ops | PAN, address | order funnel | stock/idempotence | BUILT_DISABLED |
| Carte éphémère/jetable | Client | Card Service | Capability | issuer/processor | si support réel | entitlement | configurable | user | token/PAN | issuance/use | concurrency | BUILT_DISABLED |
| Activation carte | Client | Card Service | none | processor | issued country | owner | none | owner | card ref | activation | replay | BUILT_DISABLED |
| PIN | Client | Card Service | security | processor/HSM | supporté | owner | none | owner | PIN protected | reset attempts | HSM/security | BUILT_DISABLED |
| Freeze/unfreeze | Client/Admin | Card Service | risk override | processor | supporté | owner | none | owner/risk | card id | state changes | race condition | BUILT_DISABLED |
| Limites carte | Client/Admin | Card/Limits | Limits | processor | supporté | plan | none | owner/admin | card id | decline reason | sync limits | BUILT_DISABLED |
| Remplacement | Client/Support | Card/Fulfillment | fee config | issuer/manufacturer | pays | entitlement | fee configurable | owner/support | address/card | replacement rate | lost/stolen | BUILT_DISABLED |
| Wallet Apple/Google | Client | Tokenization | Capability | token service/network | pays/device | eligible card | potential cost config | owner | payment token | provisioning | device/retry | BUILT_DISABLED |

---

## D. Agents, cash et liquidité

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Enrôlement agent | Agent/Admin | Agent/KYC-KYB | Agent config | KYC/bank | pays | agent program | onboarding cost internal | agent/compliance | identity/business | approval SLA | fraud/docs | BUILT_DISABLED |
| Ouverture caisse | Agent | Agent/Cash | Limits | aucun | agent active | agent | none | agent | cash/float | open sessions | concurrent session | BUILT_DISABLED |
| Dépôt espèces | Agent/Client | Agent/Payment/Ledger | Pricing/Limits | safeguarding bank optional | pays | KYC/agent | fee+commission config | agent+customer | cash txn | volume/fraud | double submit | BUILT_DISABLED |
| Retrait espèces | Agent/Client | Agent/Payment/Ledger | Pricing/Limits | partner optional | pays | KYC/agent | fee+commission config | agent+customer | cash txn | liquidity | offline/reversal | BUILT_DISABLED |
| Commission agent | Agent/Admin | Commission/Ledger | Commission Engine | none | agent program | agent tier | configurable | agent/finance | earnings | accrued/paid | reversal | BUILT_DISABLED |
| Réapprovisionnement | Agent/Admin | Liquidity/Treasury | Liquidity rules | bank/super-agent | zone active | agent | costs config | agent/ops | cash/float | low float | shortage | BUILT_DISABLED |
| Clôture caisse | Agent | Agent/Cash | none | none | active | agent | none | agent | cash declared | discrepancies | mismatch | BUILT_DISABLED |
| Forecast liquidité | Admin/Ops | Liquidity Analytics | thresholds | none | active areas | N/A | N/A | ops | aggregated | forecast error | backtest | BUILT_DISABLED |

---

## E. Commerce, TPE, entreprises

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Encaissement marchand | Commerce | Merchant/Payment | Pricing | acquirer/ledger | pays | merchant plan | MDR config | cashier | txn | payment success | refund/recon | BUILT_DISABLED |
| Catalogue/stock | Commerce/Web | Merchant Catalog | Merchant config | none | global | plan | subscription config | merchant roles | product data | sync | conflict | BUILT_DISABLED |
| Promotions | Commerce/Client | Promotion | Campaign CMS | partners optional | by country | entitlement | funding source config | merchant/admin | targeting | conversion | eligibility | BUILT_DISABLED |
| Fidélité | Client/Commerce | Loyalty | Loyalty Admin | none/partner | by country | plan | points rules | user/merchant | points history | earn/burn | double earn | BUILT_DISABLED |
| TPE enrollment | TPE/Admin | TPE/Device | Device Admin | manufacturer/acquirer | certified country | merchant | rental/fees config | ops/merchant | cert/device | online/offline | cloning | BUILT_DISABLED |
| Paiement carte TPE | TPE | Payment/TPE | Pricing | acquirer/processor/network | certified | merchant | MDR/interchange costs config | cashier | token/card data scoped | auth latency | EMV flow/recon | BUILT_DISABLED |
| Refund TPE | TPE/Commerce | Payment | Refund policy | acquirer | supported | merchant role | fee config | authorized staff | txn ref | refund rate | duplicate refund | BUILT_DISABLED |
| Offline TPE | TPE | TPE/Payment | Risk limits | acquirer if allowed | only contractually | specific merchant | risk pricing none | cashier | txn | offline queue | replay/cap | BUILT_DISABLED |
| Portail entreprise | Web | Enterprise | Plan Admin | bank/payroll partners | country | business plans | subscription/pricing | org roles | company data | active orgs | RBAC | BUILT_DISABLED |
| Cartes employés | Enterprise | Card/Enterprise | Card config | issuer | country | business plan | config | company admin | employee/card | issuance | spend controls | BUILT_DISABLED |
| Validation dépenses | Enterprise | Expense Workflow | Policy Admin | none | global | business | none | approver | receipts | approval SLA | role bypass | BUILT_DISABLED |

---

## F. Support, fraude, opérations

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Tickets support | Client/Admin | Support | SLA config | none | all active | all | support cost internal | user/support | case data | SLA | reopen/escalate | PILOT |
| Chat support | Client/Admin | Support/Messaging | Support config | provider optional | all active | config | messaging cost | user/support | messages | delivery | retention | BUILT_DISABLED |
| Jini support | Client/Jini | Jini/Support | AI policy | LLM/voice optional | capability | entitlement | AI cost config | user | conversation | latency/cost | safety/privacy | BUILT_DISABLED |
| Remboursement | Support/Admin | Payment/Ledger | Refund policy | payment partner | by rail | role based | config | support/finance | txn | refund failures | partial/retry | BUILT_DISABLED |
| Chargeback | Finance/Support | Dispute/Card | Dispute rules | acquirer/network | cards active | N/A | network fees config | dispute team | evidence | win/loss | deadlines | BUILT_DISABLED |
| Fraude temps réel | All txns | Fraud/Risk | Risk rules | data providers optional | by product | N/A | loss model | risk engine | device/txn | decision rate | false positive | BUILT_DISABLED |
| Case management fraude | Admin | Fraud Case | Risk Admin | none | active | N/A | N/A | fraud analyst | investigation | backlog | RBAC/audit | BUILT_DISABLED |
| Freeze compte | Admin/Risk | User/Wallet | Security policy | holder funds partner | applicable | N/A | N/A | restricted role | balances | freezes | maker-checker | BUILT_DISABLED |
| Incident management | Admin/Ops | Incident | Ops config | partners | global | N/A | N/A | ops | incident data | MTTD/MTTR | drills | PILOT |
| Status page | Public | Status | Ops | status provider optional | global | N/A | N/A | ops publish | none | component status | outage comms | BUILT_DISABLED |

---

## G. Finance, pricing, settlement, reconciliation

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Pricing Engine | Backend/Admin | Pricing | Pricing Admin | none | all | contextual | source of truth | finance/product approved | pricing rules | quote errors | version/date | BUILT_DISABLED |
| Commission Engine | Backend/Admin | Commission | Commission Admin | partner contracts | all relevant | contextual | source of truth | finance | partner economics | allocation mismatch | snapshots | BUILT_DISABLED |
| Ledger double entrée | Backend/Finance | Ledger | read-only + controlled ops | banks/rails indirect | all finance | N/A | posts outputs | finance system | balances | invariant breaches | debit=credit | BUILT_DISABLED |
| Settlement partenaires | Finance | Settlement | Partner Settlement | banks/partners | contracts | N/A | payable rules | finance approver | bank details | aging/failure | double payout | BUILT_DISABLED |
| Rapprochement | Finance | Reconciliation | Reconciliation Admin | all money partners | active rails | N/A | N/A | finance ops | statements | breaks | orphan/duplicate | BUILT_DISABLED |
| Suspense | Finance | Ledger/Reconciliation | Break Mgmt | none | global | N/A | N/A | finance restricted | amounts | aging | resolution audit | BUILT_DISABLED |
| Trésorerie | Finance | Treasury | Treasury Admin | banks | countries | N/A | funding costs | treasury | bank balances | liquidity | forecast | BUILT_DISABLED |
| Taxes/TVA | Finance | Tax/Accounting | Jurisdiction config | tax advisors/authority | validated country | N/A | tax config | finance/legal | invoices | tax totals | rounding | BUILT_DISABLED |
| Factures partenaires | Finance/Partner portal | Billing | Billing config | partners | contracts | N/A | contract terms | finance | billing data | issued/paid | credit note | BUILT_DISABLED |
| Unit economics | Admin/Data | Finance Analytics | Simulator | none | all | N/A | revenue-cost model | finance/product | aggregated | margin drift | scenario tests | BUILT_DISABLED |

---

## H. Admin, configuration, contenu, notifications

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Feature flags | Admin | Capability Registry | Capability Admin | none | all | contextual | none | product/ops | none | exposures | kill switch | PILOT |
| Country config | Admin | Configuration | Country Admin | regulators/partners as refs | all | N/A | country pricing refs | compliance/product | regulatory metadata | changes | maker-checker | PILOT |
| Limits | Admin | Limits | Limits Admin | partner constraints | contextual | KYC/plan | none | risk/product | thresholds | declines | boundary tests | BUILT_DISABLED |
| Entitlements | Admin | Entitlement | Plans Admin | none | contextual | plans | subscription link | product | plan mapping | access denies | downgrade/upgrade | BUILT_DISABLED |
| Banners | Admin/Client | Content/CMS | Banner Admin | none | contextual | targeting | campaign config | marketing | targeting | impressions | schedule | BUILT_DISABLED |
| Notifications | All | Notification | Template Admin | SMS/e-mail/push | country/channel | config | channel cost | system/marketing | contact info | delivery | fallback | BUILT_DISABLED |
| Documents légaux | Client/Web | Document | Legal CMS | legal counsel | country | all | none | legal | acceptance history | acceptance | version migration | PILOT |
| Card Catalog Builder | Admin | Card Catalog | Card Admin | issuer/manufacturer | supported countries | card entitlements | acquisition configurable | product/card ops | assets | conversion | stock/pricing | BUILT_DISABLED |
| Loyalty config | Admin | Loyalty | Loyalty Admin | partners optional | contextual | plan | earn/burn config | product | points rules | liability | expiry | BUILT_DISABLED |
| Maker-checker | Admin | Approval Workflow | Security/Admin | none | global | N/A | N/A | segregated roles | change payload | approvals | self-approval blocked | PILOT |
| Audit trail | Admin/Security | Audit | Audit search | none | global | N/A | N/A | restricted | sensitive metadata | audit ingestion | tamper tests | PILOT |

---

## I. Données, analytics, privacy

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Product analytics | Data | Event Platform | Taxonomy Admin | analytics vendor optional | consent/jurisdiction | N/A | vendor cost | data/product | minimized events | event loss | schema tests | BUILT_DISABLED |
| Business BI | Admin | Warehouse/BI | BI governance | none | internal | N/A | N/A | exec/finance | aggregated | freshness | reconciliation to source | BUILT_DISABLED |
| Data catalog/lineage | Data Admin | Data Governance | Data Admin | none | internal | N/A | N/A | data governance | metadata | lineage gaps | ownership | BUILT_DISABLED |
| Export données utilisateur | Client/Support | Privacy Export | Privacy Admin | none | law dependent | all eligible | none | user/privacy | personal data | export SLA | authorization | BUILT_DISABLED |
| Suppression/anonymisation | Privacy Admin | Privacy Orchestrator | Retention policy | none | law dependent | all eligible | none | privacy | personal data | deletion jobs | legal hold | BUILT_DISABLED |
| Marketing opt-in | Client | Consent | Campaign Admin | messaging vendors | jurisdiction | all | none | user/marketing | consent | opt-out rate | consent version | PILOT |

---

## J. Infrastructure, release, DR, sécurité plateforme

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Secrets management | Platform | Secrets/KMS | Security | cloud/KMS | global | N/A | infra cost | security/platform | secrets | access logs | rotation/revoke | PILOT |
| CI/CD | Engineering | Pipeline | Release controls | GitHub/store/cloud | global | N/A | infra cost | engineering/release | signing keys | pipeline health | rollback | PILOT |
| Mobile releases | Stores | Release | Release Admin | Apple/Google | store countries | users | none | release managers | signing | crash-free | staged rollout | BUILT_DISABLED |
| Backups | Platform | Backup | Ops | cloud/storage | global | N/A | storage cost | ops | DB backups | success/age | restore drill | PILOT |
| Disaster recovery | Platform | DR orchestration | Ops | cloud/partners | critical regions | N/A | infra cost | incident commander | configs/backups | RTO/RPO | failover drill | BUILT_DISABLED |
| Observability | Ops | Logs/Metrics/Tracing | Alert Admin | observability vendor | global | N/A | vendor cost | ops | sanitized logs | SLO | alert/runbook | PILOT |
| Privileged access | Admin/Platform | IAM/PAM | Security | IdP | global | N/A | provider cost | security | admin identity | privileged actions | JIT/MFA | PILOT |
| Vulnerability mgmt | Security | SecOps | Security | scanners | global | N/A | tool cost | security | findings | SLA closure | SAST/DAST | PILOT |
| Pentest | Security | process | Risk acceptance | external pentester | pre-prod | N/A | audit cost | security leadership | findings | remediation | retest | NOT_BUILT process |

---

## K. Partenaires, API, développeurs

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Partner Registry | Admin | Partner | Partner Admin | all partners | all | N/A | contract refs | legal/finance/ops | credentials refs | expiry/SLA | disable partner | PILOT |
| Connector abstraction | Backend | Integration Layer | Partner config | banks/MM/cards/etc | per connector | N/A | partner costs | service accounts | tokens | latency/errors | contract tests | PILOT |
| Webhooks entrants | Backend | Webhook Gateway | Partner config | external partners | per contract | N/A | N/A | signed systems | payload | dup/signature fail | replay/idempotence | PILOT |
| Webhooks sortants | Developer portal | Event Delivery | Webhook Admin | customer systems | enabled products | API plans | API pricing | org admin | event data | delivery retry | signing/DLQ | BUILT_DISABLED |
| API keys | Developer portal | API IAM | Developer Admin | none | countries allowed | API plan | subscription/usage | org admin | secrets | usage/abuse | rotate/revoke | BUILT_DISABLED |
| Sandbox | Developer portal | Sandbox | Sandbox config | sandbox partners | global | developer | plan config | developer | fake data only | usage | isolation | BUILT_DISABLED |
| Partner Portal | Web | Partner/Settlement/Reporting | Partner access | banks/partners | contracts | partner | N/A | partner RBAC | settlement data | logins/exports | tenant isolation | BUILT_DISABLED |

---

## L. Produits complémentaires

| Fonction | App/Surface | Backend/Service | Admin/CMS | Partenaire externe | Pays/Disponibilité | Entitlement/Plan | Pricing/Commission | Permissions | Données sensibles | Observabilité | Tests | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Budgets | Client | Budget | Product config | none | global | plan | subscription optional | user | spending categories | usage | recalculation | BUILT_DISABLED |
| Coffres/Objectifs | Client | Savings Goal | Product config | holder funds partner | regulated context | plan/KYC | config | user | balances | contribution | withdrawal | BUILT_DISABLED |
| Abonnements détectés | Client | Subscription Insights | Product config | transaction data | where lawful | plan | plan pricing | user | transaction metadata | detections | false positives | BUILT_DISABLED |
| Assurance | Client | Insurance adapter | Product/Partner | insurer/broker | licensed contract | entitlement | premium/commission config | user | policy/health only if needed | quote/bind | disclosure | BUILT_DISABLED |
| Crédit | Client | Credit adapter | Credit policy | lender | licensed contract | eligible users | APR/fees by lender config | user/risk | income/credit data | approval/default | affordability | BUILT_DISABLED |
| Investissement | Client | Investment adapter | Product/Partner | regulated provider | licensed market | entitlement | fees config | user | portfolio | orders | suitability | BUILT_DISABLED |
| Crypto | Client | Crypto adapter | Capability | regulated provider | only if legally approved | entitlement | fees/spread config | user | wallet/order data | trades | custody/compliance | BUILT_DISABLED |
| eSIM | Mansa+/Service | Marketplace | Partner/Catalog | eSIM provider | coverage | plan | price/margin config | user | device/contact | activation | provider failure | BUILT_DISABLED |
| Billetterie/transport | Service | Marketplace/Booking | Partner/Catalog | carriers | contract/coverage | plan | commission config | user | travel details | booking | cancellation | BUILT_DISABLED |
| Hôtels/loisirs | Service | Marketplace | Partner/Catalog | booking/merchant | contract | plan | affiliate/commission config | user | booking | conversion | refund | BUILT_DISABLED |
| Jini Voice B2B | Enterprise | Jini Voice integration | Org config | BYOT telephony | org+country | B2B plan | subscription/AI usage config | org admin | calls/transcripts | minute/AI usage | retention/provider down | BUILT_DISABLED |

---

# M. Matrice de disponibilité réelle par pays

Pour chaque pays, créer un enregistrement `CountryCapabilityProfile` contenant au minimum :

- `countryCode` ;
- `legalEntityId` ;
- `currency` ;
- `supportedLanguages` ;
- `kycProvider` ;
- `fundsHolder` ;
- `bankTransferProvider` ;
- `mobileMoneyProviders[]` ;
- `cardIssuer` ;
- `cardProcessor` ;
- `cardNetworks[]` ;
- `acquirer` ;
- `taxProfile` ;
- `supportHours` ;
- `legalDocumentsVersion` ;
- `capabilities{}` ;
- `limitsProfile` ;
- `pricingProfile` ;
- `fraudProfile` ;
- `settlementProfile` ;
- `dataPrivacyProfile` ;
- `goLiveStatus`.

## Mali-first

Le Mali doit être le premier `CountryCapabilityProfile` complet. Toute capability non accompagnée d’un partenaire, d’un contrat, d’une responsabilité réglementaire et de tests locaux reste `BUILT_DISABLED`.

---

# N. Règles d’implémentation Codex

Pour chaque ligne de cette matrice, Codex doit créer ou vérifier :

1. capability key ;
2. entitlement ;
3. API/service owner ;
4. config Admin ;
5. permission ;
6. audit event ;
7. observability event/metric ;
8. tests unitaires ;
9. tests d’intégration ;
10. E2E critique si parcours utilisateur ;
11. gestion erreur/retry/idempotence si externe/financier ;
12. migration et rollback ;
13. documentation ;
14. statut par pays/environnement.

Une ligne ne peut passer à `GA` qu’avec propriétaire métier, propriétaire technique et preuve de go/no-go.

---

# O. Invariants globaux à automatiser

- aucune transaction financière sans référence unique ;
- aucune écriture ledger non équilibrée ;
- aucune fonction partenaire active sans Partner Registry actif ;
- aucune capability pays active sans CountryCapabilityProfile valide ;
- aucune règle pricing active sans version/effective date ;
- aucune modification sensible Admin sans audit ;
- aucune donnée secrète dans analytics/logs ;
- aucun payout supérieur à l’obligation payable autorisée ;
- aucun remboursement dupliqué pour même idempotency key ;
- aucune carte physique commandable si SKU/stock/issuer/manufacturing capability indisponibles ;
- aucune feature mobile affichée comme disponible si capability backend inactive ;
- aucune release Prod si migrations, smoke tests ou rollback plan manquent.

---

# P. Statut de référence

Cette matrice ne déclare pas automatiquement que les services sont déjà disponibles commercialement. Elle définit **où chaque fonction doit vivre, comment elle doit être gouvernée et quelles dépendances doivent être satisfaites**. Les statuts réels doivent être tenus à jour dans le Capability Registry et le CountryCapabilityProfile de chaque environnement.
