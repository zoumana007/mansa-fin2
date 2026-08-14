# Module 20 — Pricing & Commission Engine central MANSA

## 1. Objet

Ce document définit le moteur central de tarification, frais, commissions, taxes, gratuités, promotions et rentabilité de MANSA. Il est la source de vérité tarifaire transversale pour les paiements, retraits, dépôts, transferts, Mobile Money, cartes, agents, commerçants, TPE, API partenaires, services publics, abonnements, change, crédit, assurance et futurs produits.

Le moteur doit être configurable depuis l’administration sans modification du code applicatif. Les règles historiques ne sont jamais réécrites : chaque transaction conserve un snapshot complet du calcul appliqué.

## 2. Principes non négociables

- Aucun montant de frais ou commission critique ne doit être codé en dur dans les applications clientes.
- Toute règle publiée est versionnée, datée, auditable et immuable après utilisation financier.
- Une transaction conserve `pricingRuleVersionId`, `pricingSnapshot`, devise, assiette, taux, montants, bénéficiaires, taxes et arrondis.
- Le moteur retourne un devis avant confirmation lorsque le parcours le permet.
- Les règles peuvent être simulées avant publication.
- Les changements sensibles utilisent maker-checker.
- Les calculs sont déterministes et rejouables.
- Les montants monétaires utilisent des entiers dans l’unité minimale de la devise, jamais des flottants binaires.
- Les taxes sont séparées des revenus MANSA et des commissions partenaires.
- Les opérations déjà comptabilisées ne sont jamais recalculées avec une règle nouvelle.

## 3. Couverture fonctionnelle

Le moteur doit supporter : montant fixe ; pourcentage ; fixe + pourcentage ; minimum ; maximum ; paliers ; seuils ; gratuité totale ; N premières opérations gratuites ; quota gratuit quotidien/mensuel ; tarification par volume ; promotion temporaire ; prix contractuel partenaire ; override approuvé ; coût différent par canal ; coût différent par pays, devise, segment, niveau KYC, type de compte, moyen de paiement, fournisseur, agent, commerçant ou API client.

Il doit répartir un montant entre : MANSA, agent, commerçant, banque, opérateur Mobile Money, réseau carte, acquéreur, processeur, partenaire public, apporteur d’affaires, programme de fidélité, taxes et autres bénéficiaires configurés.

## 4. Architecture logique

Services recommandés :

- `PricingCatalogService` : catalogues, plans et produits tarifaires.
- `PricingRuleService` : règles et conditions.
- `PricingQuoteService` : calcul de devis.
- `CommissionAllocationService` : ventilation des commissions.
- `TaxCalculationService` : taxes configurées par juridiction.
- `PromotionService` : gratuités, coupons et campagnes.
- `PricingApprovalService` : workflow maker-checker.
- `PricingSnapshotService` : création du snapshot immuable.
- `ProfitabilityService` : marge par transaction.
- `PricingAuditService` : journalisation des changements.

Le moteur est appelé par le Transaction Engine avant toute écriture financière définitive. Le résultat accepté est transmis au Ledger sous forme de lignes financières déterministes.

## 5. Modèle de données minimal

### PricingPlan
`id`, `code`, `name`, `countryCode`, `currency`, `status`, `effectiveFrom`, `effectiveTo`, `version`, `createdBy`, `approvedBy`, `publishedAt`.

### PricingRule
`id`, `planId`, `operationType`, `channel`, `customerSegment`, `kycLevel`, `partnerType`, `partnerId?`, `providerId?`, `merchantCategory?`, `minAmount?`, `maxAmount?`, `fixedFee?`, `percentageBps?`, `minimumFee?`, `maximumFee?`, `priority`, `conditionsJson`, `status`.

### PricingTier
`id`, `ruleId`, `fromAmount`, `toAmount`, `fixedFee`, `percentageBps`, `order`.

### CommissionShare
`id`, `ruleId`, `beneficiaryType`, `beneficiaryId?`, `calculationBase`, `fixedAmount?`, `percentageBps?`, `cap?`, `floor?`.

### TaxRule
`id`, `countryCode`, `taxCode`, `rateBps`, `calculationBase`, `inclusive`, `effectiveFrom`, `effectiveTo`.

### PricingQuote
`id`, `requestId`, `transactionDraftId`, `ruleVersionId`, `grossAmount`, `customerFee`, `taxAmount`, `netAmount`, `commissionBreakdownJson`, `providerCost`, `estimatedMargin`, `currency`, `expiresAt`, `hash`.

### PricingSnapshot
Snapshot immuable copié sur la transaction : règles sélectionnées, version, paramètres, inputs, outputs, arrondis, taxes, commissions, coûts et marge connue au moment du calcul.

## 6. Ordre de résolution des règles

Le moteur applique une résolution explicite et stable :

1. validation pays/devise/opération ;
2. règles interdites ou plafonds réglementaires ;
3. contrat spécifique partenaire/client ;
4. segment/type de compte/niveau KYC ;
5. canal/fournisseur/moyen de paiement ;
6. montant et paliers ;
7. promotions/gratuités autorisées ;
8. taxes ;
9. commissions ;
10. minimum/maximum global ;
11. arrondi ;
12. snapshot et signature logique du résultat.

En cas de deux règles de même priorité et même périmètre, la publication doit être refusée avant production.

## 7. Rentabilité par transaction

Le moteur calcule au minimum :

`revenueGross = customerFee + merchantFee + otherRevenue`

`partnerCosts = mobileMoneyCost + bankCost + cardCost + processorCost + agentCommission + merchantCommission + referralCommission + otherPartnerCosts`

`taxCosts = taxesSupporteesParMansa`

`netMargin = revenueGross - partnerCosts - taxCosts`

Le coût technique estimé peut être ajouté au reporting mais ne doit pas modifier le Ledger réglementaire sauf décision comptable explicite.

Chaque transaction doit permettre de distinguer revenu facturé, revenu acquis, coût partenaire attendu, coût partenaire confirmé, marge estimée et marge finale après rapprochement.

## 8. Administration

La console Finance/Pricing doit permettre : création d’un plan, clonage d’une version, simulation sur jeux d’essai, comparaison avant/après, publication planifiée, rollback vers une nouvelle version équivalente, visualisation des transactions affectées, export, recherche et audit.

Une règle utilisée ne se supprime pas. Elle peut devenir `RETIRED`.

Statuts : `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `SCHEDULED`, `ACTIVE`, `SUSPENDED`, `RETIRED`, `REJECTED`.

## 9. Maker-checker et RBAC/ABAC

Rôles indicatifs : `PRICING_VIEWER`, `PRICING_EDITOR`, `PRICING_APPROVER`, `FINANCE_ADMIN`, `TAX_ADMIN`, `AUDITOR`.

Le créateur d’une modification sensible ne peut pas l’approuver lui-même. Sont sensibles : hausse de prix, changement de commission, taxe, règle à impact massif, override manuel, activation nationale, modification rétroactive demandée — cette dernière doit normalement être interdite et remplacée par une correction comptable explicite.

ABAC : pays, entité juridique, produit, environnement, portefeuille de partenaires, montant d’impact estimé.

## 10. API

Endpoints internes indicatifs :

- `POST /internal/pricing/quote`
- `POST /internal/pricing/simulate`
- `GET /internal/pricing/plans/:id`
- `POST /admin/pricing/plans`
- `POST /admin/pricing/plans/:id/submit`
- `POST /admin/pricing/plans/:id/approve`
- `POST /admin/pricing/plans/:id/publish`
- `GET /admin/pricing/audit`
- `GET /admin/pricing/profitability`

Chaque `quote` prend une clé d’idempotence et un contexte transactionnel complet. Le moteur renvoie aussi la durée de validité du devis.

## 11. Événements et webhooks internes

Événements : `pricing.plan.created`, `pricing.plan.approved`, `pricing.plan.activated`, `pricing.rule.retired`, `pricing.quote.created`, `pricing.snapshot.bound`, `pricing.margin.updated`.

Les événements contenant des données tarifaires sensibles restent internes sauf contrat spécifique.

## 12. Réconciliation avec les modules 1–19

Tous les modules existants doivent cesser d’être source de vérité tarifaire. Ils peuvent contenir des exemples ou des hypothèses UX, mais à l’exécution ils interrogent le Pricing Engine.

Priorités de raccordement : paiements et recharges ; tontines ; investissements ; crypto ; Pass Control ; Jini Voice si facturable ; factures ; abonnements ; crédit ; assurance ; Open Banking ; API développeurs ; change ; B2B ; État ; partenaires ; reporting ; conformité/risque ; Jini AI.

Le reporting lit le snapshot historique ; le moteur de risque peut utiliser le montant des frais et la marge comme signaux mais ne les modifie pas directement ; le Ledger comptabilise les lignes issues du snapshot ; la réconciliation remplace les coûts estimés par les coûts confirmés via écritures de régularisation, jamais par mutation historique.

## 13. Multi-pays et multi-devises

Chaque règle est attachée à une juridiction et une devise ou à un périmètre explicitement compatible. Les conversions FX utilisent un taux snapshoté distinct. Interdiction de mélanger la logique de tarification et la source de taux de change.

Les taxes, plafonds réglementaires et obligations d’affichage sont configurables par pays. Une activation de pays peut être protégée par feature flag.

## 14. Sécurité et audit

- Journal immuable pour chaque création, édition, soumission, approbation, publication et suspension.
- Aucun secret fournisseur dans les règles.
- Contrôle d’accès fort et MFA pour approbateurs.
- Hash logique du snapshot tarifaire pour détecter toute altération.
- Alertes sur variation anormale de frais moyens, commissions ou marge.
- Export d’audit signé logiquement.

## 15. Faible réseau et hors ligne

Pour TPE/agents autorisés au hors ligne, une grille tarifaire signée et à durée de vie limitée peut être mise en cache. Elle doit inclure version, pays, devise, périmètre, date d’expiration et signature. Au retour réseau, le serveur vérifie que la version était valide au moment de l’opération. Aucune règle expirée ne doit être prolongée silencieusement.

## 16. Tests obligatoires

- tests unitaires de toutes les formules ;
- tests de paliers aux bornes ;
- tests min/max ;
- tests taxes incluses/exclues ;
- tests promotions concurrentes ;
- tests priorité de règles ;
- property-based tests sur arrondis ;
- tests d’idempotence ;
- tests de reproductibilité historique ;
- tests RBAC/maker-checker ;
- tests de charge sur calcul de devis ;
- tests multi-pays/multi-devises ;
- tests de cache hors ligne ;
- tests de réconciliation marge estimée/finale.

## 17. Observabilité

Métriques : latence p50/p95/p99, taux d’erreur, règles sans match, conflits bloqués, quotes expirées, frais moyen par type d’opération, marge estimée, marge finale, écarts de coût fournisseur, utilisation promotions et nombre d’overrides.

Alertes : absence de règle pour flux critique, chute brutale de marge, frais négatif non autorisé, commission > frais encaissé, taux de taxe incohérent, hausse tarifaire massive non planifiée.

## 18. Critères d’acceptation

Le module est accepté lorsque :

1. aucune application critique ne dépend d’un frais codé en dur ;
2. toutes les formules demandées sont supportées ;
3. une modification tarifaire est simulable et soumise à approbation ;
4. chaque transaction possède un snapshot immuable et rejouable ;
5. commissions et taxes sont ventilées séparément ;
6. la marge par transaction est calculable ;
7. les règles historiques restent consultables ;
8. les API sont idempotentes ;
9. les droits sont testés ;
10. la tarification multi-pays/multi-devises fonctionne ;
11. le Ledger reçoit des lignes financières déterministes ;
12. le rapprochement peut régulariser les coûts sans réécrire l’historique.

## 19. Ordre de développement conseillé

1. schéma de données et versioning ;
2. moteur de résolution et formules ;
3. quote + snapshot ;
4. commissions/taxes ;
5. API internes ;
6. administration et simulation ;
7. maker-checker ;
8. raccordement Transaction Engine/Ledger ;
9. raccordement modules 1–19 ;
10. profitabilité ;
11. cache hors ligne ;
12. observabilité et hardening.

Ce module constitue la référence centrale de tarification MANSA. Toute divergence future dans un module produit doit être résolue en faveur de ce moteur ou par une évolution versionnée de celui-ci.