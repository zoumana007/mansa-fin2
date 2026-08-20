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

Le portail global peut exposer, selon RBAC/ABAC, contrat, pays et capabilities :

- MANSA Control / Admin ;
- Partner ;
- Government ;
- Financial Institution ;
- Merchant / Business ;
- Developer ;
- Support ;
- futurs workspaces autorisés.

Une organisation conserve **un seul compte organisation** même si elle cumule plusieurs rôles : banque + provider cartes + crédit, hôtel + travel provider, administration + collectivité, etc.

## 3. Principe capability-driven

Le menu, les écrans, les actions et les données visibles dépendent de :

- organisation ;
- type de partenaire ;
- pays ;
- entité légale ;
- contrat ;
- environnement ;
- rôles ;
- permissions ;
- capabilities activées ;
- obligations réglementaires ;
- état de certification ;
- feature flags.

Un hôtel ne voit pas les modules d'une banque. Une banque n'obtient pas implicitement les capabilities d'un provider crypto. Aucun partenaire n'obtient un accès global.

## 4. Types de partenaires couverts

Le portail doit supporter au minimum :

- État, administrations, collectivités, services publics ;
- banques, établissements financiers, Mobile Money ;
- SGI, brokers, investment providers ;
- assureurs, crédit, fintechs ;
- providers crypto lorsqu'ils sont légalement autorisés ;
- eau, électricité, télécoms et utilities ;
- transporteurs, compagnies de bus, rail, mobilité ;
- hôtels, hébergements, agences et travel providers ;
- commerçants, entreprises, marques ;
- fournisseurs de contenus et services ;
- développeurs et intégrateurs.

## 5. Partner Change Request

Toute modification proposée par un partenaire crée un objet `PartnerChangeRequest` versionné et auditable.

Champs minimum :

- `id` ;
- `organizationId` ;
- `requestedBy` ;
- `changeType` ;
- `country` ;
- `serviceId` / `productId` ;
- `beforeSnapshot` ;
- `afterSnapshot` ;
- `justification` ;
- `attachments` ;
- `requestedEffectiveAt` ;
- `impactAssessment` ;
- `riskClass` ;
- `reviewers` ;
- `approvers` ;
- `comments` ;
- `createdAt`, `reviewedAt`, `approvedAt`, `publishedAt` ;
- `version` ;
- `auditRef`.

Cycle minimum :

`DRAFT -> SUBMITTED -> REVIEW -> APPROVED | CHANGES_REQUESTED | REJECTED | ESCALATED -> SCHEDULED -> PUBLISHED`

avec possibilité de `PAUSED`, `REVOKED`, `ROLLED_BACK`, `EXPIRED` selon le type.

## 6. Approbation adaptative

Le même moteur de workflow gère plusieurs niveaux de risque.

Validation légère ou auto-publication seulement si policy explicite :

- photo ;
- texte descriptif non sensible ;
- certains horaires ;
- contenu éditorial à faible risque.

Maker-checker obligatoire pour les changements sensibles, notamment :

- taxes et tarifs réglementés ;
- règles KYC/KYB/AML ;
- coordonnées bancaires ou settlement ;
- commissions et pricing critique ;
- contrat ;
- changement API/credential/certificat ;
- services gouvernementaux sensibles ;
- provider financier/investissement/crypto ;
- paramètres de sécurité ;
- contenu légal.

Le workflow peut exiger Legal, Compliance, Security, Finance, Tech et Business selon la policy. Aucun workflow métier ne peut contourner un hard gate.

## 7. Demandes bidirectionnelles

MANSA peut créer une demande à destination du partenaire :

- renouvellement documentaire ;
- certificat ou clé expirant ;
- contrat/signature ;
- information manquante ;
- remboursement ;
- incident ;
- break de reconciliation ;
- changement de coordonnées ;
- action technique ou conformité.

Chaque demande possède `owner`, `deadline`, `priority`, `SLA`, `status`, `evidence`, `attachments`, `timeline` et `escalationPolicy`.

## 8. Inbox et Notification Center partenaire

Catégories minimum :

- `ACTION_REQUIRED` ;
- `INFORMATION` ;
- `URGENT` ;
- `CONTRACT` ;
- `TECHNICAL` ;
- `PAYMENT` ;
- `COMPLIANCE` ;
- `INCIDENT` ;
- `PROMOTION` ;
- `CONTENT`.

Fonctions : unread count, acknowledgement, recherche, filtres, email/push/in-app selon préférences et policy, quiet hours pour le non-urgent, escalade en cas de non-réponse.

Une demande opérationnelle ne doit pas dépendre d'une boîte mail personnelle.

## 9. Support intégré et Case Management

Depuis le portail, le partenaire peut :

- envoyer un message MANSA ;
- ouvrir ou suivre un ticket ;
- utiliser un canal email relié au case ;
- appeler un numéro officiel/Jini Voice si disponible ;
- demander un rappel ;
- contacter son Account Manager lorsque le contrat le prévoit.

Toute interaction doit créer ou enrichir un `Case` avec owner, SLA, historique, pièces jointes, catégorie, priorité et audit.

## 10. Partner Change History

L'historique doit conserver :

- qui a demandé quoi ;
- before/after ;
- motifs ;
- approbateurs ;
- refus et commentaires ;
- pièces ;
- dates effectives ;
- publication ;
- rollback ;
- liens vers incidents/cases.

L'audit suit les règles globales MANSA de journalisation tamper-evident/immutabilité logique.

## 11. Dashboard partenaire

Selon permissions et minimisation des données, le partenaire peut voir :

- utilisateurs/clients apportés ;
- transactions ou réservations ;
- taux de succès ;
- demandes en attente ;
- documents expirants ;
- commissions/revenus contractuels ;
- settlements ;
- incidents ;
- prochain settlement ;
- performance des services.

## 12. Partner Health Score

Control peut calculer un score explicable basé sur des facteurs pertinents :

- API uptime ;
- latency ;
- success rate ;
- retards de settlement ;
- annulations/remboursements ;
- SLA support ;
- documents expirés ;
- incidents ;
- disputes ;
- reconciliation breaks ;
- signaux de qualité client.

Le score doit afficher ses facteurs et ne doit jamais être l'unique base opaque d'une décision critique.

## 13. Promotions, réductions et nouveautés

Le partenaire peut soumettre :

- promotion ;
- réduction ;
- cashback sponsorisé ;
- code promo ;
- nouvelle ligne/route ;
- nouvel hôtel ;
- nouveau service/produit ;
- nouvelle offre ;
- campagne de lancement.

Champs minimum :

- partenaire ;
- service/produit ;
- pays ;
- audience ;
- dates ;
- type et valeur de réduction ;
- conditions ;
- financeur ;
- budget/cap ;
- assets ;
- copy ;
- code promo ;
- inventory/limits ;
- placements demandés ;
- legal terms ;
- deep link ;
- locales.

Cycle :

`DRAFT -> SUBMITTED -> REVIEW -> APPROVED | CHANGES_REQUESTED | REJECTED -> SCHEDULED -> ACTIVE -> EXPIRED | PAUSED | REVOKED`

## 14. Funding et économie des promotions

Chaque promotion doit déclarer explicitement :

- qui finance la réduction/cashback ;
- budget ;
- cap ;
- commission/revenue share ;
- impact taxes/frais ;
- règles d'éligibilité ;
- limites de redemption ;
- anti-abuse ;
- effets ledger ;
- reconciliation.

**MANSA ne finance jamais implicitement une promotion partenaire.**

## 15. Placement demandé vs placement autorisé

Le partenaire peut demander :

- Accueil ;
- Services ;
- Bus/Travel ;
- Hub ;
- Search ;
- Banner ;
- Push ;
- Email ;
- site public ;
- autres surfaces supportées.

MANSA décide les placements effectifs. Aucun partenaire ne peut imposer `show_everywhere`.

## 16. Content Distribution Engine

Objet canonique `ContentDistributionItem` :

```text
contentId
partnerId
campaignId
contentType
countries
audience
placements
startAt
endAt
status
version
deepLink
assets
locales
priority
fundingRef
approvalRef
createdAt
updatedAt
```

Le moteur distribue dynamiquement les contenus approuvés vers les surfaces compatibles.

Si le schéma d'UI et le type de contenu sont déjà supportés, une modification de contenu **ne nécessite pas de nouvelle release App Store**. Un nouveau type d'expérience complexe peut nécessiter développement et version applicative.

## 17. Scheduling, expiry, pause et rollback

Règles :

- activation à `startAt` ;
- désactivation à `endAt` ;
- awareness timezone/pays ;
- pause/revoke rapide ;
- historique versionné ;
- rollback ;
- protection contre contenu expiré encore visible ;
- cache invalidation contrôlée.

## 18. Preview before publish

Avant approbation, preview des surfaces pertinentes :

- mobile ;
- tablette ;
- web ;
- Hub ;
- banner ;
- push/email lorsque applicable.

Vérifier responsive, accessibilité, copy, assets, deep links, pays, audience, dates et conditions.

## 19. Distribution de nouveaux services

Si un type de service est déjà supporté par les modèles, capabilities et UI schema MANSA, Control peut configurer :

- logo/assets ;
- pays ;
- audience ;
- catégorie Services ;
- placement ;
- banner ;
- deep link ;
- rollout.

Cela ne signifie pas qu'un nouveau métier arbitraire peut être ajouté sans développement. Les expériences non supportées nécessitent conception, tests et release.

## 20. Sécurité

Minimum obligatoire :

- isolation stricte des organisations ;
- RBAC + ABAC ;
- MFA/passkeys pour actions sensibles ;
- contrôles session/device ;
- least privilege ;
- secrets hors browser/client ;
- Vault/KMS pour credentials ;
- maker-checker ;
- audit ;
- scanning des pièces jointes ;
- safe links/anti-phishing ;
- rate limiting ;
- alerting sécurité.

## 21. Acceptance tests

Doivent être couverts :

- partenaire soumet promo -> Control reçoit alerte -> approbation -> contenu visible uniquement aux surfaces/pays/audiences autorisés ;
- rejet -> jamais publié ;
- request changes round-trip ;
- start/end scheduling ;
- expiry retire le contenu ;
- pause/revoke ;
- partenaire ne peut pas auto-approuver un changement critique ;
- changement tarifaire État suit les approbations requises ;
- photo d'hôtel simple peut suivre une policy plus légère ;
- message partenaire crée un case/SLA ;
- demande urgente sans réponse escalade ;
- organisation multi-rôle voit uniquement les bons modules ;
- aucune fuite cross-tenant ;
- nouveau contenu supporté ne nécessite pas de release applicative ;
- nouveau type d'expérience non supporté est bloqué et marqué `DEVELOPMENT_REQUIRED`.

## 22. Statuts de réalisation

- **SPECIFIED/DOCUMENTED** : ce document et les règles fonctionnelles.
- **PARTIAL** : seulement si des composants déjà présents couvrent réellement une partie des règles.
- **IMPLEMENTED** : uniquement après preuve de code, tests et comportement observable.
- **DEPLOYMENT_VERIFICATION_REQUIRED** : toute affirmation de disponibilité Production exige preuve de déploiement et vérification runtime.

Aucune présence dans ce document ne doit être interprétée comme une disponibilité Production.