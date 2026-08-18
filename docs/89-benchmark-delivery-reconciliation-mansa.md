# 89 — Réconciliation delivery du Benchmark Master MANSA

> Document canonique compagnon de `88-benchmark-master-canonique-mansa.md`.
>
> Objet : empêcher qu’une exigence benchmark soit considérée comme « couverte » parce qu’une brique voisine existe. Ce document distingue explicitement couverture documentaire, couverture UX, backend, dépendance partenaire/réglementaire et état de delivery. Il ne remplace ni le référentiel 82, ni Production Readiness 83, ni la matrice opérationnelle 84, ni les documents applicatifs/financiers spécialisés.

## 1. Taxonomie obligatoire

Chaque capability benchmark doit utiliser l’un des statuts suivants pour l’état réellement audité :

- `PRESENT_EXPLICIT` — exigence explicitement documentée avec parcours, règles, dépendances et critères d’acceptation suffisants ;
- `PARTIAL` — couverture réelle mais incomplète ;
- `ABSENT` — pas de couverture suffisante ;
- `BACKEND_ONLY` — backend/modèle présent mais expérience utilisateur ou exploitation insuffisante ;
- `UX_INSUFFICIENT` — fonction théorique présente mais écrans, états, erreurs, transparence ou contrôles insuffisants ;
- `PARTNER_OR_REGULATION_DEPENDENT` — activation interdite tant qu’un partenaire, contrat, certification, rail, pays ou cadre légal ne l’autorise pas.

`PRESENT_EXPLICIT` désigne la couverture documentaire et ne signifie jamais `LIVE` en production.

## 2. Exclusion de sécurité irrévocable

Le lot suivant reste `ABSENT` volontaire et ne doit être réintroduit sous aucun autre nom :

- Nubank-style `Mode Rue` ;
- Safe Places / Safe Contexts ;
- Trusted Wi-Fi / Trusted Networks utilisés pour modifier automatiquement limites ou permissions ;
- limites automatiques fondées sur lieu/GPS/proximité/réseau ;
- profils de sécurité géographiques intrusifs ;
- score/checklist visible de « posture sécurité » utilisateur.

Restent obligatoires : appareils/sessions, passkeys/MFA, récupération, téléphone/SIM perdu, freeze carte, anti-arnaque, recipient verification lorsque disponible, bénéficiaires de confiance, alertes et limites non fondées sur la surveillance de localisation.

## 3. Matrice de réconciliation — MANSA Pro / Qonto-like

| Capability | Couverture documentaire | Delivery par défaut | Contrôle de complétude |
|---|---|---|---|
| Création d’entreprise end-to-end | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | formes juridiques, pièces, KYB, transmission, suivi, preuves, activation conditionnelle |
| Dépôt de capital | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | acteur habilité, compte/flux dédié, attestation, rejet/remboursement, audit |
| Sous-comptes professionnels | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | ownership légal, permissions, coordonnées dédiées si permises, relevés, clôture |
| Prélèvements / mandats | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | mandat versionné, consentement, échéances, retry, révocation, dispute, recon |
| EBICS / Corporate Bank Connectivity | `PRESENT_EXPLICIT` | `PARTIAL` | API/Open Banking/SFTP/protocoles locaux, certificats, fichiers, monitoring |
| Notes de frais + reçus/OCR | `PRESENT_EXPLICIT` | `PARTIAL` | photo/email/fichier, extraction, matching, doublons, validation, export |
| Politiques dépenses employés | `PRESENT_EXPLICIT` | `PARTIAL` | limites, MCC/catégories, budgets, approvals, justificatifs, audit |
| Synchronisation RH→finance | `PRESENT_EXPLICIT` | `PARTIAL` | joiner/mover/leaver, équipe, centre coût, révocation accès/cartes |
| Mass payments | `PRESENT_EXPLICIT` | `PARTIAL` | batch, simulation, duplicate control, idempotence, statuts ligne, reprise |
| Payroll orchestration | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | partenaire habilité, calendrier, approbations, preuves, recon |
| Advanced Bill Pay | `PRESENT_EXPLICIT` | `PARTIAL` | facture→contrôle→approval→paiement→preuve→recon |
| Mini-boutique / online store | `PRESENT_EXPLICIT` | `PARTIAL` | catalogue, stock, commande, checkout, retrait/livraison, refund |
| Virtual Terminal | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | acquiring/PCI, permissions, risk, limits, logs |
| Invoice→POS/TPE | `PRESENT_EXPLICIT` | `PARTIAL` | identifiant facture conservé jusqu’à paiement/refund/recon |
| Checkout de marque configurable | `PRESENT_EXPLICIT` | `PARTIAL` | branding sûr, langues, rails, reçu, legal, redirects, pas JS arbitraire |
| Fallback moyens de paiement | `PRESENT_EXPLICIT` | `PARTIAL` | consentement préservé, coût/disponibilité revalidés, pas de switch opaque |
| Merchant balance distinct | `PRESENT_EXPLICIT` | `PARTIAL` | brut, refunds, disputes, frais, réserve, pending, available, settlement |
| Abonnements marchands | `PRESENT_EXPLICIT` | `PARTIAL` | cycle, trial, retry/dunning, consentement changement tarif, invoices |
| Multi-devises par équipes | `PRESENT_EXPLICIT` | `PARTIAL` | devise par espace/équipe, droits, budgets, FX, consolidated exposure |
| Business savings / réserves | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | yield uniquement partenaire habilité |
| Working capital activité | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | prêteur, coût total, échéancier, consentement, absence promesse |

## 4. Matrice de réconciliation — Client

| Capability | Couverture documentaire | Delivery par défaut | Contrôle de complétude |
|---|---|---|---|
| Joint/shared accounts | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | titulaires, ownership, retrait membre, décès, litiges, fermeture |
| Income/Salary Sorter | `PRESENT_EXPLICIT` | `PARTIAL` | détection revenu, règles consenties, pause/modification, audit |
| Card-to-budget/coffre | `PRESENT_EXPLICIT` | `PARTIAL` | source visible, fallback configurable et OFF par défaut |
| Split Bill | `PRESENT_EXPLICIT` | `PARTIAL` | equal/custom, partial, reminders, expiry, deep-link |
| Cagnottes contextuelles | `PRESENT_EXPLICIT` | `PARTIAL` | transaction/voyage/événement, objectif, participants, fermeture/refund |
| Junior/Kids & Teens | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | tuteur/co-parent, MCC, allowance, rewards, graduation, âge/pays |
| Multi-wallets / logical accounts | `PRESENT_EXPLICIT` | `PARTIAL` | source ledger unique, ownership, balances séparés |
| Recipient Verification | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | identité vérifiée uniquement si donnée rail réelle |
| Bénéficiaire sans MANSA/smartphone | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | code/voucher/agent/SMS/USSD, TTL, one-time, refund non retiré |
| Mini Apps / Embedded Services | `PRESENT_EXPLICIT` | `PARTIAL` | scopes, sandbox, isolation, consentement, kill-switch, pas accès ledger |
| Factures personnelles | `PRESENT_EXPLICIT` | `PARTIAL` | à payer/en retard/payé/partiel/échec/annulé, échéance, preuve |
| Net worth consolidé | `PRESENT_EXPLICIT` | `PARTIAL` | actifs/passifs, estimation vs réel, données retardées |
| Financial Health Score | `PRESENT_EXPLICIT` | `PARTIAL` | pédagogique, facteurs, limites, distinct bureau crédit |
| Jini éducation financière | `PRESENT_EXPLICIT` | `PARTIAL` | explication contextuelle, jamais autorité d’exécution |
| Pay-now / Pay-later | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | prêteur/merchant, coût total, échéancier, consentement |
| Rewards stacking | `PRESENT_EXPLICIT` | `PARTIAL` | compatibilité, caps, ordre, expiry, financement |
| Suivi commande/colis | `PRESENT_EXPLICIT` | `PARTIAL` | événements réels uniquement, aucune invention de statut |
| Travel Hub | `PRESENT_EXPLICIT` | `PARTIAL` | cartes, FX, budget, pass, assurance/eSIM partenaires |
| Fonds à finalité restreinte | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | règles d’usage juridiquement permises |
| USSD/SMS/agent/faible réseau | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | TTL, anti-replay, signature, idempotence, aucun secret SMS |

## 5. Matrice de réconciliation — Commerce / POS / Omnicanal

| Capability | Couverture documentaire | Delivery par défaut | Contrôle de complétude |
|---|---|---|---|
| Omnicanal réel | `PRESENT_EXPLICIT` | `PARTIAL` | client, stock, order, payment, refund cohérents cross-channel |
| BOPIS / return cross-store | `PRESENT_EXPLICIT` | `PARTIAL` | reservation stock, exceptions, refund, reversement |
| Endless aisle | `PRESENT_EXPLICIT` | `PARTIAL` | stock distant réel, ETA, fulfilment |
| Send cart | `PRESENT_EXPLICIT` | `PARTIAL` | cart link/deep-link, revalidation prix/stock |
| Draft carts/orders multi-device | `PRESENT_EXPLICIT` | `PARTIAL` | version, merge/conflit, expiry, ownership |
| Inventory states | `PRESENT_EXPLICIT` | `PARTIAL` | ON_HAND/RESERVED/AVAILABLE/IN_TRANSIT/DAMAGED/QUARANTINED/etc. |
| Stock balancing/forecast | `PRESENT_EXPLICIT` | `PARTIAL` | suggestions, lead time, saisonnalité, confirmation humaine |
| Clienteling / profil unifié | `PRESENT_EXPLICIT` | `PARTIAL` | consentements, achats, retours, fidélité, privacy |
| Checkout validations | `PRESENT_EXPLICIT` | `PARTIAL` | prix, stock, taxes, promos, terminal, limits avant capture |
| Smart Grid POS | `PRESENT_EXPLICIT` | `UX_INSUFFICIENT` | grille par rôle/site, sync config, offline, accessibilité |
| Split payment | `PRESENT_EXPLICIT` | `PARTIAL` | tender-level state/refund |
| Parked cart | `PRESENT_EXPLICIT` | `PARTIAL` | ID, terminal, vendeur, TTL, reprise |
| Custom sale | `PRESENT_EXPLICIT` | `PARTIAL` | libellé, prix, taxes, permission, audit |
| Digital receipt linked customer | `PRESENT_EXPLICIT` | `PARTIAL` | transaction/order/refund/warranty, minimisation données |
| Customer display | `PRESENT_EXPLICIT` | `PARTIAL` | panier, total, paiement, consentements sans fuite interne |
| Seller attribution/commissions | `PRESENT_EXPLICIT` | `PARTIAL` | fixed/%/tiers, maturation, reversal refund |
| Employee PIN / shift | `PRESENT_EXPLICIT` | `PARTIAL` | identité individuelle, timeout, manager override, audit |
| Cash drawer | `PRESENT_EXPLICIT` | `PARTIAL` | float, paid-in/out, comptage, écarts, close, recon |
| Acomptes/no-show | `PRESENT_EXPLICIT` | `PARTIAL` | politique visible, refund/no-show configurable |
| Client/reservation contracts/files | `PRESENT_EXPLICIT` | `PARTIAL` | versioning, access, retention |
| Customer notes privacy | `PRESENT_EXPLICIT` | `PARTIAL` | finalité, accès, modération, droits |
| Marketing depuis Commerce | `PRESENT_EXPLICIT` | `PARTIAL` | consent, opt-out, purpose separation, frequency |
| Shipping/fulfillment/local delivery | `PRESENT_EXPLICIT` | `PARTIAL` | pick-pack-ship, tracking, exceptions, proof, returns |
| Stock store/warehouse/vehicle | `PRESENT_EXPLICIT` | `PARTIAL` | location ledger stock + movements |
| Unified payment orchestration | `PRESENT_EXPLICIT` | `PARTIAL` | routing/fallback, idempotence, consentement |
| Merchant financing | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | prêteur, coût, échéances, droit |
| Employee issuing/cards | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | issuer, limits, teams, receipts |
| Quote→invoice→payment→recon | `PRESENT_EXPLICIT` | `PARTIAL` | identifiant stable et état complet |
| Cash-flow par canal | `PRESENT_EXPLICIT` | `PARTIAL` | ventes vs cash réel vs receivables vs transit |

## 6. Matrice — capacités graduées, famille, protection, Super-App

| Capability | Couverture documentaire | Delivery par défaut |
|---|---|---|
| Account tiers / capability ladder | `PRESENT_EXPLICIT` | `PARTIAL` |
| Embedded scam/purchase protection | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Assurance marketplace | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Savings Marketplace | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Investment Marketplace | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Lifestyle/Super-App Services | `PRESENT_EXPLICIT` | `PARTIAL` |
| Ship & Deliver | `PRESENT_EXPLICIT` | `PARTIAL` |
| Jobs/opportunités | `PRESENT_EXPLICIT` | `PARTIAL` |
| Mobility / MANSA Pass | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Family Accounts | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Approved/Trusted Contacts mineurs | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Automatic allowance | `PRESENT_EXPLICIT` | `PARTIAL` |
| Junior→Teen→Adult | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Round-ups | `PRESENT_EXPLICIT` | `PARTIAL` |
| Statuts/benefit tiers | `PRESENT_EXPLICIT` | `PARTIAL` |
| Solde disponible/coffres/épargne/investissements/bloqué | `PRESENT_EXPLICIT` | `PARTIAL` |
| Yield-bearing balance | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Salary portability/domiciliation | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Ligne de crédit sans carte | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Purchase Protection Case | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Lost Phone/SIM + Recovery | `PRESENT_EXPLICIT` | `PARTIAL` |
| Increase Limits | `PRESENT_EXPLICIT` | `PARTIAL` |
| Unlock Account/Recovery Center | `PRESENT_EXPLICIT` | `PARTIAL` |
| Availability/Maintenance contextualisée | `PRESENT_EXPLICIT` | `PARTIAL` |
| Mes avantages | `PRESENT_EXPLICIT` | `PARTIAL` |
| Personal/Business connection sans mélange fonds | `PRESENT_EXPLICIT` | `PARTIAL` |

## 7. Matrice — Money Spaces / Universal Pay / Jini

| Capability | Couverture documentaire | Delivery par défaut |
|---|---|---|
| Money Space universel | `PRESENT_EXPLICIT` | `PARTIAL` |
| Card-to-Space routing | `PRESENT_EXPLICIT` | `PARTIAL` |
| Direct Debit from Space | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Standing Orders between Spaces | `PRESENT_EXPLICIT` | `PARTIAL` |
| Trusted Participants/Beneficiaries | `PRESENT_EXPLICIT` | `PARTIAL` |
| Secured Credit/Collateralized Limit | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Credit Building Journey | `PRESENT_EXPLICIT` | `PARTIAL` |
| Limit Center | `PRESENT_EXPLICIT` | `PARTIAL` |
| Universal Pay Sheet | `PRESENT_EXPLICIT` | `UX_INSUFFICIENT` |
| Funding Source Engine | `PRESENT_EXPLICIT` | `PARTIAL` |
| Quick actions Payer/Recevoir/Scanner/Envoyer | `PRESENT_EXPLICIT` | `UX_INSUFFICIENT` |
| Jini Conversational Financial Action Layer | `PRESENT_EXPLICIT` | `PARTIAL` |
| Asset-backed capabilities | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |

Règle Jini : le LLM peut expliquer, suggérer et préparer. Il n’est jamais l’autorité de paiement, de ledger, de crédit, d’investissement, d’assurance, de limite ou de conformité. Toute exécution passe par moteurs déterministes, policy/risk, permissions et consentement utilisateur.

## 8. Matrice — Rewards / Travel / Privacy / Protection

| Capability | Couverture documentaire | Delivery par défaut |
|---|---|---|
| Rewards Wallet transversal | `PRESENT_EXPLICIT` | `PARTIAL` |
| Travel Setup Wizard | `PRESENT_EXPLICIT` | `PARTIAL` |
| Junior MCC/co-parent/rewards | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Privacy Preferences Center | `PRESENT_EXPLICIT` | `PARTIAL` |
| Financial Trends Engine | `PRESENT_EXPLICIT` | `PARTIAL` |
| Financial Health vs Credit Bureau | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` pour bureau externe |
| Notification Preferences | `PRESENT_EXPLICIT` | `PARTIAL` |
| Protection Hub | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Claim Launcher contextuel | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Avantages contextuels de plan | `PRESENT_EXPLICIT` | `PARTIAL` |

## 9. Matrice — Cartes / Checkout

| Capability | Couverture documentaire | Delivery par défaut |
|---|---|---|
| Card Control Center | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Multi-cartes / noms personnalisables | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Carte jetable lifecycle automatique | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Carte virtuelle immédiate | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Carte liée budget/coffre, fallback OFF | `PRESENT_EXPLICIT` | `PARTIAL` |
| MANSA Checkout/deep-link | `PRESENT_EXPLICIT` | `PARTIAL` |
| Universal Checkout Funding | `PRESENT_EXPLICIT` | `PARTIAL` |
| Installments Engine | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Promotions/financement merchant/partner-funded | `PRESENT_EXPLICIT` | `PARTIAL` |
| Advantages Hub | `PRESENT_EXPLICIT` | `PARTIAL` |
| Offer Wallet lifecycle | `PRESENT_EXPLICIT` | `PARTIAL` |
| Auto-apply Benefits transparent | `PRESENT_EXPLICIT` | `PARTIAL` |
| Jini best payment suggestion | `PRESENT_EXPLICIT` | `PARTIAL` |
| Card Replacement Continuity | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |
| Refund Routing indépendant carte | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` |

## 10. Invariants transverses pour toutes les lignes

Une ligne ne peut jamais être déclarée réellement prête si l’un des points applicables manque :

1. parcours UX complet et accessible ;
2. loading/empty/pending/success/failure/reversed/refunded/offline/maintenance selon besoin ;
3. modèle de données et ownership légal ;
4. API/events/webhooks versionnés ;
5. idempotence, timeout, retry, deduplication et compensation ;
6. ledger double entrée si financier ;
7. settlement/reconciliation si mouvement externe ;
8. pricing/frais/commissions/FX versionnés, simulables, audités et visibles avant confirmation ;
9. RBAC/ABAC, maker-checker/multi-signature si sensible ;
10. fraude/AML/sanctions/risk ;
11. privacy, consentement, rétention, droits ;
12. capability/feature flags, pays, plan, KYC/KYB, âge et partenaire ;
13. observabilité, alertes, dashboards, audit immuable ;
14. support, disputes/claims et runbook ;
15. rollback/kill-switch ;
16. tests unitaires, intégration, contract, E2E, sécurité, résilience ;
17. faible réseau/offline explicitement évalué ;
18. aucune capacité réglementée présentée comme disponible sans autorisation réelle ;
19. aucun mécanisme refusé de surveillance géographique intrusive réintroduit ;
20. cohérence avec MANSA Control et la matrice globale.

## 11. MANSA Control — exigences de pilotage du benchmark

Pour chaque capability benchmark, MANSA Control doit pouvoir connaître ou configurer selon périmètre :

- capability code et owner ;
- pays, segment, plan, âge, KYC/KYB ;
- partenaire et contrat ;
- environnement demo/sandbox/recette/prod ;
- statut `DESIGNED/PARTNER_PENDING/COMPLIANCE_REVIEW/TECH_READY/OPS_READY/PILOT/LIVE/PAUSED/RETIRED` ;
- feature flag / rollout / kill-switch ;
- pricing, commissions, limites, FX et dates d’effet ;
- conditions/disclosures et version d’acceptation ;
- SLA, incidents, support, reconciliation ;
- métriques adoption/succès/erreurs/coût/marge ;
- dépendances techniques et métier ;
- readiness evidence et approbateurs.

## 12. Réconciliation documentaire avec les autres canons

Cette matrice doit rester cohérente au minimum avec :

- `82-referentiel-final-et-matrice-globale-mansa.md` — architecture globale et ownership ;
- `83-production-readiness-canonique-mansa.md` — go/no-go et readiness ;
- `84-matrice-globale-operationnelle-mansa.md` — capability opérationnelle ;
- `85-partner-commissions-settlement-reconciliation-canonique.md` — commissions, payout, settlement, reconciliation ;
- `86-socle-infrastructure-exploitation-gouvernance-canonique-mansa.md` — exploitation/résilience/configuration ;
- `88-benchmark-master-canonique-mansa.md` — source fonctionnelle du benchmark ;
- documents `06-applications` — UX/surfaces Client, Commerce, Agent, TPE, Pro, Services, Control, etc. ;
- documents sécurité/fraude/compliance/privacy, pricing/ledger et partenaires existants.

Les canons ne doivent pas dupliquer les mêmes règles de calcul : ils doivent référencer une source de vérité unique et expliciter leurs responsabilités.

## 13. Audit de delivery à chaque nouvelle vague

À chaque ajout benchmark ou audit de dépôt :

1. rechercher la capability exacte et ses synonymes ;
2. vérifier le modèle backend et non seulement le nom d’un module ;
3. vérifier l’UX et tous les états ;
4. vérifier Admin/Control ;
5. vérifier pricing/ledger/recon ;
6. vérifier sécurité/privacy/AML ;
7. vérifier dépendance partenaire/pays ;
8. attribuer un des six statuts obligatoires ;
9. créer/compléter le document canonique concerné au lieu de multiplier les fichiers ;
10. vérifier que `mansa-fin` et `mansa-fin2` portent le même contenu fonctionnel.

Une capability ne doit jamais passer automatiquement de `PARTIAL` à `PRESENT_EXPLICIT`, ni de `PRESENT_EXPLICIT` documentaire à `LIVE`, sans preuves distinctes.
