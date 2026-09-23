# 93 — Budget intelligent et planification financière Mansa : catégories, enveloppes, prévisions, automatisations, Jini, sécurité, administration et reporting

## 1. Objet du document

Ce document définit le cahier des charges complet du module **Budget intelligent et planification financière Mansa**.

Le module doit aider les particuliers, commerçants et entreprises à comprendre, prévoir et piloter leurs finances sans modifier directement les soldes comptables.

Il couvre notamment : budgets, catégories, enveloppes, objectifs, prévisions, dépenses récurrentes, alertes, recommandations Jini, règles automatiques, multi-comptes, multi-devises, reporting et administration.

---

## 2. Principe général

```text
Connexion des sources financières
→ Catégorisation
→ Définition d’un budget
→ Suivi temps réel
→ Prévisions
→ Alertes
→ Ajustements
→ Bilan de période
```

Le Ledger reste la source financière de vérité.

---

## 3. Positionnement dans Mansa

Le module doit s’intégrer avec Identity, KYC/KYB, Wallet, Ledger, Paiements, Cartes, Mobile Money, Épargne, Abonnements, Notifications, Jini, RBAC, Audit, Reporting et Feature Flags.

---

## 4. Utilisateurs cibles

- particuliers ;
- familles ;
- commerçants ;
- indépendants ;
- PME ;
- grandes entreprises ;
- organisations autorisées.

---

## 5. Entité Budget

Un budget doit contenir : propriétaire, périmètre, période, devise de référence, catégories, montants prévus, montants consommés, règles, seuils, statut et historique.

---

## 6. Types de budgets

- mensuel ;
- hebdomadaire ;
- annuel ;
- événement ;
- projet ;
- commerce ;
- département ;
- familial ;
- personnalisé.

---

## 7. Statuts

```text
DRAFT
ACTIVE
PAUSED
CLOSED
ARCHIVED
UNDER_REVIEW
```

---

## 8. Catégories

Les catégories doivent être hiérarchiques, personnalisables et administrables par pays : logement, alimentation, transport, santé, études, loisirs, taxes, salaires, stock, fournisseurs, énergie et autres.

---

## 9. Catégorisation automatique

Le moteur peut utiliser libellé, MCC, commerçant, historique, règles utilisateur et modèles IA. Toute correction utilisateur doit pouvoir améliorer les propositions futures.

---

## 10. Catégorisation manuelle

L’utilisateur doit pouvoir modifier une catégorie, scinder une opération et appliquer une règle aux opérations similaires.

---

## 11. Enveloppes budgétaires

Chaque catégorie peut avoir une enveloppe fixe ou dynamique avec plafond, période, report éventuel et seuil d’alerte.

---

## 12. Reports

Le reliquat peut être : perdu, reporté intégralement, reporté partiellement ou transféré vers un objectif d’épargne selon configuration.

---

## 13. Budgets partagés

Un budget partagé doit gérer propriétaires, contributeurs, lecteurs, approbateurs et auditeurs via RBAC/ABAC.

---

## 14. Sources de données

- Wallet Mansa ;
- comptes partenaires ;
- cartes ;
- Mobile Money ;
- caisse Commerce ;
- virements ;
- factures ;
- imports autorisés.

---

## 15. Solde disponible

Le module ne doit jamais inventer un solde. Il doit distinguer solde Ledger, fonds réservés, engagements futurs et budget restant.

---

## 16. Dépenses récurrentes

Le système doit détecter abonnements, loyers, salaires, factures, remboursements et autres récurrences avec niveau de confiance.

---

## 17. Revenus récurrents

Le système peut détecter salaires, ventes, allocations, paiements clients et autres entrées répétitives.

---

## 18. Prévision de trésorerie personnelle

La projection doit utiliser revenus attendus, dépenses connues, échéances, historique et marges de sécurité.

---

## 19. Prévision Commerce

Elle doit intégrer ventes, fournisseurs, taxes, salaires, loyer, stock, remboursements, saisonnalité et échéances.

---

## 20. Horizon de prévision

- 7 jours ;
- 30 jours ;
- 90 jours ;
- 12 mois ;
- horizon personnalisé selon produit.

---

## 21. Scénarios

L’utilisateur peut simuler scénario prudent, central, optimiste et personnalisé sans générer d’écriture financière.

---

## 22. Dépenses exceptionnelles

Une dépense exceptionnelle peut être intégrée aux prévisions avec date, montant, probabilité et catégorie.

---

## 23. Alertes de dépassement

Des alertes configurables doivent être émises à 50 %, 75 %, 90 %, 100 % ou seuil personnalisé.

---

## 24. Alertes de risque de solde

Le système peut prévenir d’un risque d’insuffisance future sans présenter la prévision comme certaine.

---

## 25. Règles automatiques

Exemple : si une catégorie atteint 90 %, réduire une enveloppe secondaire ou proposer un transfert, sans déplacer d’argent sans confirmation.

---

## 26. Limites automatiques

Les règles ne doivent jamais bloquer un paiement essentiel sans politique explicite et consentement approprié.

---

## 27. Objectifs

Un budget peut être relié à un objectif d’épargne, une facture, un projet ou un plan d’investissement autorisé.

---

## 28. Budgets famille

Le module doit permettre plafonds par membre, catégories privées, dépenses communes et visibilité configurable.

---

## 29. Budgets mineurs

Les comptes de mineurs doivent respecter les règles du représentant légal, les limites locales et la confidentialité appropriée.

---

## 30. Budgets Commerce

Le commerçant peut définir enveloppes stock, taxes, publicité, livraison, salaires, loyer, maintenance et réserve.

---

## 31. Budgets Entreprise

Les entreprises peuvent gérer centres de coût, départements, projets, responsables et circuits d’approbation.

---

## 32. Multi-devises

Les montants sources restent dans leur devise d’origine. La devise de reporting doit utiliser des taux horodatés et explicites.

---

## 33. Conversion indicative

Toute conversion budgétaire non exécutée doit être marquée indicative et distincte d’une opération FX réelle.

---

## 34. Jini

Jini peut expliquer les tendances, proposer des ajustements et simuler des scénarios. Il ne doit jamais déplacer des fonds sans confirmation requise.

---

## 35. Insights intelligents

Exemples : hausse inhabituelle d’une catégorie, abonnement oublié, baisse des ventes, dépense saisonnière, économie potentielle.

---

## 36. Explicabilité

Tout insight doit pouvoir indiquer les données principales ayant conduit à la recommandation.

---

## 37. Confidentialité

Les analyses doivent respecter minimisation, finalité, consentement, durée de conservation et isolement des organisations.

---

## 38. Données sensibles

Aucune donnée de budget ne doit être utilisée pour une décision de crédit ou d’assurance sans base légale, consentement et politique spécifique.

---

## 39. Notifications

Push, SMS, e-mail et in-app selon préférences, urgence, pays et coût du canal.

---

## 40. Résumé périodique

Le système peut produire bilan hebdomadaire, mensuel et annuel avec dépenses, revenus, écarts, objectifs et recommandations.

---

## 41. Exports

Formats possibles : CSV, PDF, XLSX, API et formats comptables autorisés selon profil.

---

## 42. API

```text
POST /budgets
GET /budgets/:id
PATCH /budgets/:id
POST /budgets/:id/categories
POST /budgets/:id/rules
GET /budgets/:id/forecast
GET /budgets/:id/insights
```

---

## 43. Webhooks

Événements : budget.created, budget.threshold_reached, budget.exceeded, forecast.risk_detected, category.updated, insight.created.

---

## 44. Idempotence

Les imports, catégorisations en lot et événements doivent être déduplicables.

---

## 45. Synchronisation

Les calculs doivent tolérer données retardées, événements hors ordre et reconnexions réseau.

---

## 46. Offline

L’application peut afficher le dernier état connu, clairement marqué, sans présenter des données obsolètes comme temps réel.

---

## 47. Administration

L’administration peut gérer catégories globales, règles, seuils par défaut, pays, feature flags et modèles de recommandations.

---

## 48. RBAC

Rôles : Owner, Budget Admin, Contributor, Approver, Auditor, Support Read Only et Super Admin selon contexte.

---

## 49. Audit

Création, modification de règles, changement de seuil, export sensible et action admin doivent être journalisés.

---

## 50. Anti-fraude

Le module doit détecter imports falsifiés, règles abusives, accès inhabituels et manipulations de catégorisation liées à des avantages.

---

## 51. Reporting produit

KPI : adoption, budgets actifs, taux de catégorisation, dépassements, précision prévisions, interaction insights et rétention.

---

## 52. Reporting utilisateur

Le reporting doit distinguer prévu, réel, engagé, disponible, projeté et écart.

---

## 53. Performance

Le moteur doit supporter millions d’opérations, recalcul incrémental et agrégations sans rescanner inutilement tout l’historique.

---

## 54. Observabilité

Métriques : latence de catégorisation, retard d’événements, erreurs, précision des jobs, files d’attente et anomalies.

---

## 55. Résilience

Le système doit reprendre après panne sans double comptage ni perte de règles utilisateur.

---

## 56. Feature Flags

Activation par pays, segment, version d’application, catégorie de client et organisation.

---

## 57. Multi-pays

Catégories, devises, fiscalité, formats et textes légaux doivent être configurables localement.

---

## 58. Accessibilité

Graphiques et indicateurs doivent rester compréhensibles sans couleur seule et supporter lecteurs d’écran.

---

## 59. Sécurité

Chiffrement, contrôle d’accès, rate limiting, protection API, journalisation et gestion des secrets sont obligatoires.

---

## 60. Tests fonctionnels, sécurité, performance et résilience

Tester création, catégories, récurrences, prévisions, multi-devises, budgets partagés, offline, concurrence, permissions, imports massifs et reprise après panne.

---

## 61. Règles métier

1. Le Ledger reste la source de vérité.
2. Un budget ne crée pas de solde parallèle.
3. Les prévisions doivent être identifiées comme estimations.
4. Toute conversion indicative doit être horodatée.
5. Les règles automatiques doivent être désactivables.
6. Aucun mouvement de fonds ne doit être exécuté par Jini sans confirmation requise.
7. Les données privées doivent être isolées.
8. Les imports doivent être déduplicables.
9. Les corrections doivent être auditables.
10. Les budgets partagés appliquent RBAC/ABAC.
11. Les mineurs bénéficient de protections spécifiques.
12. Les seuils sont configurables.
13. Les notifications respectent les préférences.
14. Les modèles doivent être monitorés.
15. Les données retardées doivent être signalées.
16. Les exports sensibles sont contrôlés.
17. Les recommandations doivent être explicables.
18. Les feature flags sont obligatoires.
19. Les audits critiques sont immuables.
20. Le module doit être désactivable par pays.

---

## 62. Ordre de développement recommandé

```text
P1-BUD-01 — Modèles Budget, Catégorie et Enveloppe
P1-BUD-02 — Agrégation Ledger et catégorisation
P1-BUD-03 — Suivi et seuils
P1-BUD-04 — Détection des récurrences
P1-BUD-05 — Prévisions et scénarios
P1-BUD-06 — Budgets partagés
P1-BUD-07 — Commerce et Entreprise
P1-BUD-08 — Multi-devises
P1-BUD-09 — Jini et insights
P1-BUD-10 — API, Webhooks et notifications
P1-BUD-11 — Administration, sécurité et reporting
P1-BUD-12 — Tests de bout en bout
```

---

## 63. Critères d’acceptation finaux

Le module est validé lorsque : un budget peut être créé ; les opérations sont catégorisées ; les catégories sont corrigibles ; les enveloppes fonctionnent ; les seuils déclenchent des alertes ; les récurrences sont détectées ; les prévisions sont calculées ; les scénarios sont simulables ; les budgets partagés respectent les permissions ; Commerce et Entreprise sont supportés ; le multi-devises est explicite ; Jini conseille sans exécuter seul ; les exports fonctionnent ; API et Webhooks sont définis ; l’offline signale l’obsolescence ; les audits sont présents ; les tests fonctionnels, sécurité, performance et résilience réussissent ; le Ledger reste la source financière de vérité.

---

## 64. Vue client `Accueil > Analyse`

Le module alimente l’écran `Accueil > Analyse` sans modifier la navigation des cinq espaces. La surface client doit pouvoir afficher, selon disponibilité des données et droits :

- dépenses et revenus sur une période choisie ;
- comparaison avec la période précédente ;
- série temporelle ;
- catégories et sous-catégories ;
- commerçants/bénéficiaires principaux ;
- récurrences détectées ;
- budget consommé, restant et rythme de consommation ;
- objectifs/coffres impactés ;
- dépenses inhabituelles ou variations notables ;
- ventilation par wallet/compte/carte ;
- ventilation géographique lorsque la qualité des données le permet ;
- drill-down jusqu’aux transactions sources.

Les vues analytiques ne doivent jamais modifier une transaction, sauf action explicite de recatégorisation ou annotation qui reste séparée de l’écriture financière.

---

## 65. Périodes, comparaison et filtres

Périodes minimum : semaine, mois, trimestre, année et période personnalisée. Les comparaisons doivent préciser la base : période précédente, même période de l’année précédente ou période choisie.

Filtres possibles :

```text
accountIds
walletIds
cardIds
transactionTypes
categories
merchants
countries
cities
currencies
statuses
channels
```

Le système doit conserver les filtres lors du drill-down et du retour arrière. Un filtre incompatible avec une métrique doit être désactivé ou expliqué plutôt qu’ignoré silencieusement.

---

## 66. Agrégats personnels et réconciliation

Chaque agrégat client doit être calculé à partir des transactions autorisées du propriétaire et être réconciliable avec la source de vérité.

Un résultat doit pouvoir exposer :

```text
metricKey
metricVersion
periodStart
periodEnd
sourceWatermark
calculatedAt
includedStates
excludedTypes
sourceCurrencyBreakdown
displayCurrency?
fxRateSetId?
```

Les opérations `PENDING`, `REVERSED`, `REFUNDED`, transferts internes ou frais peuvent nécessiter des règles distinctes. La règle d’inclusion doit être versionnée et testable.

---

## 67. Carte du monde analytique

La carte du monde constitue une vue analytique des transactions et non un élément décoratif.

Elle peut agréger par :

```text
COUNTRY
REGION
CITY
MERCHANT
```

Le drill-down doit être possible uniquement si la donnée source est suffisamment fiable. Le système doit distinguer :

- pays du commerçant ;
- pays de l’acquéreur ou du prestataire de paiement ;
- pays issu du terminal/point de vente ;
- géolocalisation utilisateur, qui ne doit pas être utilisée comme substitut automatique à la localisation du paiement.

Si l’information manque, la transaction reste dans `Localisation inconnue` ou un groupe équivalent. Aucun point précis ne doit être inventé.

La surface doit afficher la couverture des données, par exemple `82 % des dépenses de cette période disposent d’un pays exploitable`, lorsque l’agrégat est partiel.

---

## 68. Multi-devise analytique

Le montant et la devise d’origine restent intacts. Une vue consolidée peut utiliser une devise d’affichage choisie.

Pour chaque conversion analytique :

- taux FX identifié ;
- source/référence du taux ;
- timestamp ;
- sens de conversion ;
- politique d’arrondi ;
- indication `conversion d’affichage`.

Le taux d’affichage n’est pas nécessairement le taux historique réellement exécuté dans une transaction FX. Lorsque le coût réel de la transaction est disponible, il doit être distingué de la conversion analytique actuelle.

---

## 69. Marchands et enrichissement

Les regroupements marchands doivent utiliser un identifiant canonique lorsque possible afin d’éviter de présenter plusieurs libellés techniques comme des commerçants différents.

Le système peut associer : nom normalisé, logo autorisé, MCC/catégorie, pays, ville et groupe marchand. Les corrections manuelles doivent être traçables et ne doivent jamais permettre à un utilisateur de modifier les données financières d’un tiers.

---

## 70. Dépenses récurrentes et abonnements

Chaque récurrence détectée doit inclure un niveau de confiance et les transactions sources ayant conduit à la détection.

États possibles :

```text
CANDIDATE
LIKELY
CONFIRMED_BY_USER
DISMISSED
ENDED
```

Le client peut confirmer ou ignorer une suggestion. Une récurrence ne doit pas être transformée automatiquement en mandat de paiement, abonnement contractuel ou blocage carte.

---

## 71. États partiels, hors ligne et faible réseau

Les vues analytiques doivent traiter indépendamment les erreurs par widget.

```text
LOADING_SKELETON
READY
EMPTY
PARTIAL
OFFLINE_CACHED
STALE
ERROR_RETRYABLE
UNAVAILABLE_DATA
```

`PARTIAL` doit indiquer les sources manquantes. `STALE` et `OFFLINE_CACHED` doivent afficher `lastUpdatedAt` ou un équivalent compréhensible. Une carte ou un graphique lourd peut être chargé après les KPI essentiels afin de préserver le temps d’affichage sur réseau lent.

---

## 72. Confidentialité et contrôle d’accès analytique

Les routes analytiques client doivent toujours dériver le propriétaire depuis la session authentifiée. Les identifiants de wallet, carte, transaction ou agrégat reçus du client sont des filtres, jamais une preuve d’autorisation.

Contrôles obligatoires :

- protection anti-BOLA/IDOR ;
- isolation multi-tenant ;
- ABAC sur comptes partagés/famille/entreprise ;
- limitation des champs sensibles ;
- pagination et limites de période ;
- rate limiting ;
- audit des exports et changements de catégorie sensibles ;
- aucune donnée PAN/CVV/PIN/OTP dans les analytics ;
- aucun emplacement précis inutile dans télémétrie produit.

---

## 73. Contrats API client complémentaires

```text
GET /client/analytics/summary
GET /client/analytics/timeseries
GET /client/analytics/categories
GET /client/analytics/merchants
GET /client/analytics/geography
GET /client/analytics/recurring
GET /client/analytics/drilldown
PATCH /client/transactions/:id/category
```

Les endpoints de liste utilisent pagination/cursor. Les réponses doivent inclure `calculatedAt` et/ou `sourceWatermark` lorsque la fraîcheur n’est pas temps réel.

---

## 74. Cache et invalidation

Les agrégats personnels peuvent être mis en cache par utilisateur, période, métrique et filtre. Le cache ne devient jamais source de vérité.

Invalidation ou recalcul requis notamment après :

- nouvelle transaction finalisée ;
- remboursement/reversal ;
- recatégorisation ;
- ajout/retrait d’une source Open Banking ;
- correction de marchand ;
- correction d’un événement retardé ;
- mise à jour d’une définition de métrique.

Le cache doit empêcher les fuites entre utilisateurs/tenants.

---

## 75. UX graphique et accessibilité

Les graphiques doivent proposer :

- valeur exacte au focus/tap ;
- alternative textuelle ;
- labels compréhensibles ;
- contraste suffisant ;
- aucune information reposant uniquement sur la couleur ;
- support lecteur d’écran ;
- respect du réglage de réduction des animations ;
- transitions courtes ;
- skeletons stables ;
- conservation de la période et des filtres après drill-down.

Les filtres et sélecteurs complexes peuvent utiliser une bottom sheet mobile. Le header peut devenir compact/sticky lors du scroll sans masquer l’accès Retour ni la période courante.

---

## 76. Tests complémentaires d’acceptation Analyse

Tester au minimum :

1. somme dépenses/revenus réconciliée avec les transactions incluses ;
2. exclusion correcte des statuts non comptabilisables ;
3. drill-down catégorie -> transactions ;
4. drill-down pays -> ville -> marchand lorsque données disponibles ;
5. comportement `Localisation inconnue` ;
6. affichage `PARTIAL` avec taux de couverture ;
7. multi-devise avec taux source + timestamp ;
8. changement de devise d’affichage sans modification Ledger ;
9. détection et confirmation d’une récurrence ;
10. correction de catégorie auditée ;
11. utilisateur A incapable d’accéder aux agrégats de B via modification d’ID ;
12. tenant A incapable d’accéder aux données du tenant B ;
13. données cached/stale clairement identifiées ;
14. faible réseau avec chargement progressif ;
15. erreur d’un widget sans échec de tout l’écran ;
16. export/partage respectant les règles de confidentialité ;
17. graphiques utilisables au lecteur d’écran ;
18. reduced motion respecté ;
19. événements retardés recalculés sans double comptage ;
20. écart de réconciliation détecté et observable.

---

## 77. Statut d’implémentation

Les sections 64 à 76 décrivent des exigences **SPECIFIED/DOCUMENTED**. Elles ne doivent pas être présentées comme implémentées tant que le code, les migrations, pipelines, tests et intégrations correspondants ne sont pas réellement livrés et validés.
