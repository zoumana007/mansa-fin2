# MANSA — Global Partner Portal & Content Distribution Canon

**Statut de ce document : SPECIFIED / DOCUMENTED**  
**Portée : architecture fonctionnelle et règles de gouvernance.**  
Ce document ne constitue pas une preuve d'implémentation ni de déploiement.

## 1. Autorité et objectif

Ce document devient le canon transversal pour le **portail web global sécurisé MANSA**, les espaces partenaires, les demandes de changement, les promotions/nouveautés, les validations et la distribution omnicanale.

Il ne remplace pas les documents métier existants : il les fédère. Les anciens documents décrivant des « portails » séparés doivent être compris comme des **workspaces/capabilities du même portail global**, sauf décision architecturale ultérieure explicitement approuvée.

Références fonctionnelles à relier : portail admin/Control, partenaires/développeurs, institutions publiques, banques/Mobile Money, commerçants/entreprises, notifications, marketing/promotions, API/Developer Portal, Case Management, sécurité, audit, settlement/reconciliation, multi-pays et configuration centrale.

## 2. Empreinte web minimale

MANSA conserve deux surfaces web principales :

1. **Site web public MANSA** : marque, produits, sécurité, tarifs, partenaires, presse, rapports publics, recrutement et liens vers les applications.
2. **Une seule Web App globale authentifiée** : portail multi-workspace pour MANSA Control/Admin et l'écosystème professionnel.

Le portail global peut exposer, selon RBAC/ABAC, contrat, pays et capabilities : MANSA Control/Admin, Partner, Government, Financial Institution, Merchant/Business, Developer, Support et futurs workspaces autorisés.

Une organisation conserve **un seul compte organisation** même si elle cumule plusieurs rôles.

## 3. Capability-driven

Menus, écrans, actions et données visibles dépendent de l'organisation, du type de partenaire, du pays, de l'entité légale, du contrat, de l'environnement, des rôles, permissions, capabilities, obligations réglementaires, certification et feature flags. Un hôtel ne voit pas les modules d'une banque et aucun partenaire n'obtient un accès global.

## 4. Partenaires couverts

État/administrations/collectivités/services publics, banques/finance/Mobile Money, SGI/brokers/investment providers, assureurs/crédit/fintech, crypto légalement autorisée, utilities, transporteurs/bus/rail/mobilité, hôtels/travel providers, commerçants/entreprises/marques, fournisseurs de contenus/services, développeurs/intégrateurs.

## 5. Partner Change Request

Toute modification partenaire crée un `PartnerChangeRequest` versionné/auditable : `id`, `organizationId`, `requestedBy`, `changeType`, pays, service/produit, `beforeSnapshot`, `afterSnapshot`, justification, pièces, date effective demandée, impact, risque, reviewers/approvers, commentaires, timestamps, version et auditRef.

Cycle : `DRAFT -> SUBMITTED -> REVIEW -> APPROVED | CHANGES_REQUESTED | REJECTED | ESCALATED -> SCHEDULED -> PUBLISHED`, puis `PAUSED`, `REVOKED`, `ROLLED_BACK`, `EXPIRED` si applicable.

## 6. Approbation adaptative

Validation légère/auto-publication seulement par policy pour contenu faible risque. Maker-checker obligatoire pour taxes/tarifs réglementés, KYC/KYB/AML, settlement/banking coordinates, commissions/pricing critique, contrat, API/credentials/certificats, services gouvernementaux sensibles, providers financiers/investissement/crypto, sécurité et contenu légal. Legal/Compliance/Security/Finance/Tech/Business peuvent être requis. Aucun hard gate ne peut être contourné.

## 7. Demandes bidirectionnelles

MANSA peut demander renouvellement documentaire, certificat/clé expirant, contrat/signature, information manquante, remboursement, incident, reconciliation break, changement coordonnées ou action technique/conformité. Chaque demande possède owner, deadline, priority, SLA, status, evidence, attachments, timeline et escalationPolicy.

## 8. Inbox / Notification Center

Catégories : `ACTION_REQUIRED`, `INFORMATION`, `URGENT`, `CONTRACT`, `TECHNICAL`, `PAYMENT`, `COMPLIANCE`, `INCIDENT`, `PROMOTION`, `CONTENT`. Unread count, acknowledgement, recherche, filtres, email/push/in-app selon policy, quiet hours non-urgent, escalade si non-réponse. Les opérations ne doivent pas dépendre d'une boîte mail personnelle.

## 9. Support et Case Management

Message MANSA, ticket, email relié au case, appel officiel/Jini Voice si disponible, callback et Account Manager lorsque prévu. Toute interaction crée/enrichit un `Case` avec owner, SLA, timeline, pièces, catégorie, priorité et audit.

## 10. Change History

Conserver qui a demandé quoi, before/after, motifs, approbateurs, refus, commentaires, pièces, dates effectives, publication, rollback et liens incidents/cases, selon les règles d'audit tamper-evident MANSA.

## 11. Dashboard partenaire

Selon permissions/minimisation : clients apportés, transactions/réservations, taux de succès, demandes en attente, documents expirants, commissions/revenus contractuels, settlements, incidents, prochain settlement et performance service.

## 12. Partner Health Score

Control peut mesurer API uptime, latency, success rate, settlement delays, cancellation/refund, support SLA, documents expirés, incidents, disputes, reconciliation breaks et signaux qualité. Score explicable, jamais décision opaque unique.

## 13. Promotions, réductions, nouveautés

Le partenaire peut soumettre promotion, réduction, cashback sponsorisé, code promo, nouvelle ligne/route, nouvel hôtel, nouveau service/produit/offre ou campagne. Champs : partenaire, service/produit, pays, audience, dates, type/valeur réduction, conditions, financeur, budget/cap, assets, copy, code, inventory/limits, placements demandés, legal terms, deep link, locales.

Cycle : `DRAFT -> SUBMITTED -> REVIEW -> APPROVED | CHANGES_REQUESTED | REJECTED -> SCHEDULED -> ACTIVE -> EXPIRED | PAUSED | REVOKED`.

## 14. Funding et économie promotionnelle

Toujours déclarer qui finance, budget/cap, commission/revenue share, taxes/frais, eligibility, redemption limits, anti-abuse, impacts ledger et reconciliation. **MANSA ne finance jamais implicitement une promotion partenaire.**

## 15. Placement demandé vs autorisé

Le partenaire peut demander Accueil, Services, Bus/Travel, Hub, Search, Banner, Push, Email, site public et surfaces supportées. MANSA décide. Aucun `show_everywhere` imposé.

## 16. Content Distribution Engine

Objet `ContentDistributionItem` : `contentId`, `partnerId`, `campaignId`, `contentType`, countries, audience, placements, `startAt`, `endAt`, status, version, deepLink, assets, locales, priority, fundingRef, approvalRef, timestamps.

Le moteur distribue dynamiquement le contenu approuvé vers les surfaces compatibles. Si le type/schema UI est déjà supporté, une modification de contenu ne nécessite pas de release App Store. Une nouvelle expérience complexe peut nécessiter développement/version.

## 17. Scheduling / expiry / rollback

Activation `startAt`, désactivation `endAt`, awareness timezone/pays, pause/revoke, historique versions, rollback, protection contre contenu expiré et cache invalidation contrôlée.

## 18. Preview before publish

Preview mobile, tablette, web, Hub, banner, push/email si applicable. Vérifier responsive, accessibilité, copy, assets, deep links, pays, audience, dates et conditions.

## 19. Nouveaux services

Si le type est déjà supporté par modèles/capabilities/UI schema, Control configure logo/assets, pays, audience, catégorie Services, placement, banner, deep link, rollout. Un métier arbitraire non supporté reste `DEVELOPMENT_REQUIRED`.

## 20. Sécurité

Isolation organisations, RBAC+ABAC, MFA/passkeys pour actions sensibles, session/device controls, least privilege, secrets hors browser/client, Vault/KMS, maker-checker, audit, scanning pièces jointes, safe links/anti-phishing, rate limiting et alerting.

## 21. Acceptance tests

Promo partenaire -> alerte Control -> approbation -> visible uniquement surfaces/pays/audiences autorisés ; rejet jamais publié ; request changes ; scheduling ; expiry ; pause/revoke ; pas d'auto-approbation critique ; tarif État avec approbations requises ; photo hôtel policy légère ; message partenaire -> case/SLA ; non-réponse urgente -> escalade ; multi-rôle -> bons modules ; no cross-tenant leakage ; contenu supporté sans release ; expérience non supportée -> `DEVELOPMENT_REQUIRED`.

## 22. Statuts de réalisation

- **SPECIFIED/DOCUMENTED** : ce document.
- **PARTIAL** : uniquement avec composants réels reliés.
- **IMPLEMENTED** : code + tests + comportement observable.
- **DEPLOYMENT_VERIFICATION_REQUIRED** : disponibilité Production seulement après preuve runtime.

La présence dans ce document ne prouve jamais la Production.