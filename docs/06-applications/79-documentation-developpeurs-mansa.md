# 79 — Documentation Développeurs Mansa : API, SDK, Sandbox, Webhooks, Authentification, Intégrations, Guides, Références et Administration

## 1. Objet du document

Ce document définit le cahier des charges complet de la **Documentation Développeurs Mansa**.

Cette plateforme est destinée aux développeurs, intégrateurs, partenaires techniques, entreprises et éditeurs de logiciels souhaitant intégrer les services Mansa.

Elle doit permettre notamment :

- découvrir les API ;
- tester les API ;
- accéder au Sandbox ;
- créer des clés API ;
- consulter la documentation ;
- comprendre les flux d'intégration ;
- tester les webhooks ;
- télécharger les SDK ;
- consulter les exemples ;
- suivre les changements d'API ;
- gérer les environnements ;
- consulter les limites ;
- signaler un problème ;
- suivre le statut des API ;
- administrer toute la documentation.

---

# 2. Principes fondamentaux

## 2.1 Documentation unique

Toute la documentation officielle doit être centralisée.

Aucune documentation parallèle ne doit être considérée comme officielle.

---

## 2.2 Documentation versionnée

Chaque version d'API doit posséder :

- son historique ;
- ses changements ;
- sa date ;
- son statut ;
- ses exemples ;
- ses modèles.

---

## 2.3 Les exemples doivent fonctionner

Tous les exemples doivent être :

- testés ;
- cohérents ;
- reproductibles ;
- mis à jour.

---

## 2.4 Séparation Sandbox / Production

Les environnements doivent être totalement séparés.

Aucune clé Sandbox ne doit fonctionner en Production.

---

## 2.5 Documentation administrable

Tous les contenus doivent être modifiables depuis l'administration :

- guides ;
- références ;
- exemples ;
- SDK ;
- FAQ ;
- erreurs ;
- schémas ;
- images ;
- vidéos ;
- annonces ;
- changelog.

---

# 3. Public cible

La plateforme s'adresse notamment :

- développeurs indépendants ;
- startups ;
- entreprises ;
- ERP ;
- éditeurs ;
- banques ;
- partenaires ;
- intégrateurs ;
- universités ;
- équipes internes.

---

# 4. Structure générale

```text
Documentation Développeurs
├── Accueil
├── Commencer
├── Authentification
├── API Référence
├── Paiements
├── Mobile Money
├── QR
├── Cartes
├── Commerce
├── Facturation
├── Clients
├── Webhooks
├── SDK
├── Sandbox
├── Changelog
├── FAQ
├── Support
└── Statut API
```

---

# 5. Accueil

La page d'accueil peut présenter :

- présentation ;
- API principales ;
- nouveautés ;
- guides rapides ;
- accès Sandbox ;
- documentation populaire ;
- statut des API ;
- bouton Créer un compte développeur.

---

# 6. Commencer

Le guide « Commencer » doit expliquer :

- création d'un compte ;
- création d'une application ;
- récupération des clés ;
- premier appel API ;
- réception d'un webhook ;
- passage en production.

---

# 7. Authentification

La documentation doit couvrir :

- API Keys ;
- Bearer Token ;
- OAuth si activé ;
- signature ;
- rotation ;
- expiration ;
- permissions.

---

# 8. Environnements

Environnements disponibles :

- Sandbox ;
- Test ;
- Production.

Chaque environnement possède :

- URL ;
- clés ;
- webhooks ;
- données ;
- limites.

---

# 9. Clés API

Chaque clé possède :

- identifiant ;
- nom ;
- environnement ;
- permissions ;
- date ;
- expiration ;
- statut ;
- dernière utilisation.

---

# 10. Référence API

Chaque endpoint doit documenter :

- URL ;
- méthode ;
- description ;
- paramètres ;
- corps ;
- réponses ;
- erreurs ;
- permissions ;
- exemples ;
- webhooks associés.

---

# 11. Formats supportés

Les API utilisent principalement :

- JSON ;
- HTTPS ;
- UTF-8.

---

# 12. Méthodes HTTP

Supportées :

- GET ;
- POST ;
- PATCH ;
- PUT ;
- DELETE.

---

# 13. Codes HTTP

Documenter notamment :

- 200 ;
- 201 ;
- 202 ;
- 204 ;
- 400 ;
- 401 ;
- 403 ;
- 404 ;
- 409 ;
- 422 ;
- 429 ;
- 500 ;
- 503.

---

# 14. Gestion des erreurs

Chaque erreur doit posséder :

- code ;
- message ;
- description ;
- solution ;
- documentation.

---

# 15. Idempotence

Les appels critiques doivent documenter :

- clé d'idempotence ;
- durée ;
- comportement ;
- erreurs.

---

# 16. Rate Limiting

La documentation doit expliquer :

- limites ;
- fenêtres ;
- quotas ;
- dépassements ;
- headers de réponse.

---

# 17. Pagination

Support :

- page ;
- limit ;
- cursor ;
- next ;
- previous.

---

# 18. Filtres

Filtres possibles :

- date ;
- statut ;
- montant ;
- client ;
- devise ;
- référence.

---

# 19. Tri

Tri par :

- date ;
- montant ;
- nom ;
- statut.

---

# 20. Recherche

Recherche par :

- identifiant ;
- référence ;
- client ;
- facture ;
- téléphone masqué.

---

# 21. API Paiement

Doit documenter :

- création ;
- consultation ;
- annulation ;
- remboursement ;
- statut ;
- notifications.

---

# 22. API QR

Documentation de :

- QR statique ;
- QR dynamique ;
- expiration ;
- paiement ;
- validation.

---

# 23. API Mobile Money

Documentation de :

- création ;
- validation ;
- statut ;
- annulation.

---

# 24. API Cartes

Documentation de :

- paiement ;
- tokenisation ;
- préautorisation ;
- remboursement.

---

# 25. API Commerce

Documentation de :

- catalogue ;
- produits ;
- commandes ;
- factures ;
- stocks.

---

# 26. API Clients

Documentation de :

- création ;
- consultation ;
- mise à jour ;
- segmentation.

---

# 27. API Webhooks

Chaque webhook doit documenter :

- événement ;
- payload ;
- signature ;
- retries ;
- sécurité.

---

# 28. Signature Webhooks

La documentation explique :

- génération ;
- validation ;
- horodatage ;
- protection contre le rejeu.

---

# 29. Sandbox

Le Sandbox doit permettre :

- créer des données de test ;
- simuler un paiement ;
- simuler un remboursement ;
- simuler un échec ;
- simuler un webhook.

---

# 30. Données de test

Le Sandbox fournit :

- comptes fictifs ;
- cartes de test ;
- QR de test ;
- commerçants fictifs ;
- clients fictifs.

---

# 31. SDK

SDK disponibles selon la feuille de route :

- JavaScript ;
- TypeScript ;
- Java ;
- Kotlin ;
- Swift ;
- Python ;
- PHP ;
- Go ;
- .NET.

---

# 32. Exemples

Chaque API possède des exemples dans plusieurs langages lorsque disponibles.

---

# 33. OpenAPI

La documentation peut publier une spécification OpenAPI versionnée.

---

# 34. Changelog

Chaque changement contient :

- version ;
- date ;
- impact ;
- migration ;
- statut.

---

# 35. Dépréciation

Une API dépréciée doit préciser :

- date ;
- remplacement ;
- fin de support.

---

# 36. FAQ Développeur

Questions fréquentes :

- authentification ;
- erreurs ;
- Sandbox ;
- webhooks ;
- quotas ;
- Production.

---

# 37. Support Développeur

Le portail permet :

- ticket ;
- FAQ ;
- statut API ;
- documentation ;
- signalement de bug.

---

# 38. Statut API

Affiche :

- disponibilité ;
- incidents ;
- maintenance ;
- historique.

---

# 39. Analytics

Le portail peut mesurer :

- pages vues ;
- recherches ;
- endpoints consultés ;
- téléchargements SDK ;
- erreurs fréquentes.

Aucune donnée sensible ne doit être collectée.

---

# 40. Administration

L'administration doit gérer :

- versions ;
- guides ;
- API ;
- SDK ;
- changelog ;
- FAQ ;
- annonces ;
- utilisateurs ;
- rôles ;
- audits.

---

# 41. Rôles

Exemples :

```text
DOC_SUPER_ADMIN
DOC_EDITOR
DOC_REVIEWER
DOC_TRANSLATOR
DOC_PUBLISHER
AUDITOR
VIEWER
```

---

# 42. Permissions

Exemples :

```text
documentation.read
documentation.write
documentation.publish
documentation.archive
documentation.sdk.manage
documentation.api.manage
documentation.audit.read
```

---

# 43. Workflow

```text
DRAFT
→ REVIEW
→ APPROVED
→ PUBLISHED
→ ARCHIVED
```

---

# 44. Versionnement

Chaque modification conserve :

- auteur ;
- date ;
- ancienne version ;
- nouvelle version ;
- motif ;
- approbateur.

---

# 45. API Documentation

Exemples :

```http
GET /developer/docs
GET /developer/apis
GET /developer/changelog
GET /developer/sdk
POST /developer/support
```

---

# 46. Webhooks internes

```text
documentation.published
documentation.updated
sdk.updated
api.version.created
developer.ticket.created
```

---

# 47. Modèles principaux

- DeveloperAccount
- DeveloperApplication
- DeveloperAPIKey
- DeveloperWebhook
- DeveloperGuide
- DeveloperArticle
- DeveloperSDK
- DeveloperVersion
- DeveloperChangelog
- DeveloperFAQ
- DeveloperSupportTicket
- DeveloperAudit

---

# 48. Reporting

Rapports possibles :

- développeurs inscrits ;
- applications créées ;
- clés API ;
- téléchargements SDK ;
- tickets ;
- recherches.

---

# 49. Règles métier

1. Chaque API est versionnée.
2. Sandbox et Production sont séparés.
3. Les clés API sont liées à un environnement.
4. Les exemples sont testés.
5. Les webhooks sont signés.
6. Les guides sont versionnés.
7. Les audits sont immuables.
8. Les contenus critiques nécessitent une approbation.
9. Les secrets ne sont jamais affichés en clair après création.
10. Les changements sont historisés.

---

# 50. Critères d'acceptation

La Documentation Développeurs est validée lorsque :

- les guides sont disponibles ;
- les API sont documentées ;
- les SDK sont téléchargeables ;
- le Sandbox est expliqué ;
- les webhooks sont documentés ;
- les exemples sont disponibles ;
- les versions sont historisées ;
- le changelog est publié ;
- les FAQ sont accessibles ;
- le support fonctionne ;
- les statuts API sont visibles ;
- les rôles et permissions sont appliqués ;
- les audits sont immuables.

---

# 51. Conditions API, contrats développeur et identité juridique

Le Developer Portal doit intégrer le `MANSA Legal & Compliance Center` comme source de vérité juridique. Les documents applicables à une organisation développeur ou partenaire peuvent inclure :

- conditions d'utilisation du Developer Portal ;
- API Agreement / Developer Terms ;
- Data Processing Agreement lorsque pertinent ;
- conditions MANSA Pay/Checkout ;
- conditions webhooks et sécurité ;
- conditions Sandbox ;
- conditions tarifaires et commissions ;
- conditions de settlement/payout lorsque l'intégration le prévoit ;
- avenants partenaires, pays ou produits ;
- clauses de disponibilité/SLA et support ;
- restrictions de marque, propriété intellectuelle et usage des SDK/assets.

Chaque document doit identifier juridiquement les parties, le rôle réel de MANSA, les partenaires réglementés impliqués et les territoires couverts. La documentation ne doit jamais laisser croire que MANSA est banque, émetteur, assureur, prêteur, dépositaire ou autre statut si ce n'est pas exact.

---

# 52. Acceptance Gate avant Production

Le passage Sandbox/Test vers Production ne repose pas uniquement sur la réussite technique. Le portail doit vérifier, selon produit, pays, partenaire et niveau de risque :

- organisation/KYB et autorité du signataire ;
- contrat et version applicables acceptés/signés ;
- pricing et commissions validés ;
- partner readiness ;
- Legal/Compliance/Privacy/Security readiness ;
- disclosures et notices privacy nécessaires ;
- rétention et responsabilités data définies ;
- processus de réclamation/support applicable ;
- scopes API approuvés ;
- tests de sécurité et d'intégration requis.

Le `Legal Readiness Gate` et les contrôles non-waivable doivent bloquer `PRODUCTION_ACTIVE` lorsqu'ils ne sont pas satisfaits. Une simple activation Admin ne contourne pas ces hard gates.

---

# 53. Preuve d'acceptation et pouvoir du signataire B2B

Toute acceptation contractuelle importante doit produire une preuve immuable contenant au minimum : organisation, signataire, rôle, document, version, hash, langue, pays/juridiction, date/heure, méthode, application/environnement et références probatoires nécessaires.

Le portail doit supporter `Authority Verification` et `Delegation of Authority`. Une personne disposant d'un accès technique au Developer Portal n'est pas automatiquement autorisée à engager juridiquement l'entreprise. Les changements sensibles peuvent imposer maker-checker ou signature par un représentant habilité.

Les secrets API, clés et signatures techniques ne doivent jamais être confondus avec la preuve juridique d'acceptation d'un contrat.

---

# 54. Privacy, données et consentements développeur

Le Developer Portal doit fournir des notices privacy adaptées aux données réellement traitées : compte développeur, KYB, logs API, sécurité, support, facturation, analytics du portail et communications.

Les consentements marketing facultatifs restent séparés des acceptations contractuelles obligatoires. Le refus d'une communication marketing ne bloque pas un accès API nécessairement autorisé par contrat. Les préférences e-mail/push/SMS/WhatsApp suivent le Privacy Preferences Center et les règles de juridiction applicables.

Les intégrateurs doivent disposer d'une documentation claire sur minimisation, responsabilités controller/processor à valider par contrat, données interdites dans logs, secrets, rétention, droits des personnes, transferts et obligations de sécurité. Aucun exemple ne doit encourager l'envoi de PAN complet, CVV, PIN, secret ou données non nécessaires.

---

# 55. Tarification, contrat, settlement et cohérence

La tarification publiée dans le portail est issue du Pricing & Commission Engine et reste reliée au contrat actif. Toute grille négociée doit être versionnée par organisation/application/pays/produit/date d'effet.

Avant publication d'un changement commercial sensible, exécuter :

- `Contract-to-Pricing Consistency Check` ;
- `Contract-to-Settlement Consistency` lorsque le partenaire reçoit des settlements/payouts ;
- vérification de la PricingVersion, des taxes/retenues configurées et du territoire ;
- validation des disclosures tarifaires présentés au développeur.

La facturation/usage historique conserve le snapshot exact du tarif et de la règle appliqués. Un avenant futur ne réécrit jamais les transactions ni factures passées.

---

# 56. Legal Center et accès permanent aux accords

Le Developer Portal doit contenir une section permanente `Contrats & documents légaux` ou équivalent avec :

- documents actifs ;
- versions précédemment acceptées accessibles selon politique ;
- date et statut d'acceptation ;
- API Agreements ;
- DPA/Privacy ;
- pricing contractuel ;
- avenants ;
- SLA/support ;
- mandats/autorisations éventuels ;
- signataires et pouvoirs ;
- téléchargement des documents.

Les informations importantes restent aussi contextuelles près de l'action : prix, limites, scope, partenaire, disponibilité pays, conditions ou disclosure ne doivent pas être cachés uniquement dans cette section.

---

# 57. Changelog juridique et dépréciation API

Lorsqu'une évolution API entraîne un changement contractuel, privacy, pricing, sécurité ou responsabilité :

1. publier le changelog technique ;
2. publier un résumé juridique/commercial clair ;
3. indiquer date d'effet ;
4. fournir Legal Diff lorsque pertinent ;
5. notifier les organisations impactées ;
6. exiger réacceptation si juridiquement nécessaire ;
7. respecter période de grâce/dépréciation lorsque permise ;
8. conserver l'ancienne preuve/version.

Une dépréciation d'endpoint ne doit pas supprimer l'accès aux documents, factures, reçus ou obligations contractuelles historiques.

---

# 58. Tests juridiques du Developer Portal

Ajouter aux critères d'acceptation :

- création organisation avec signataire non autorisé ;
- Sandbox accessible mais Production bloquée par Legal Readiness ;
- API Agreement non accepté ;
- contrat expiré ;
- nouveau pricing non couvert par contrat ;
- settlement incompatible avec avenant ;
- refus marketing sans perte d'accès technique autorisé ;
- nouvelle version de conditions nécessitant réacceptation ;
- preuve d'acceptation exportable et immuable ;
- traduction non validée ;
- DPA/notice privacy applicable selon contexte ;
- tentative d'activer un scope ou produit non disponible dans le pays ;
- ancienne version API pendant période de dépréciation ;
- produit/partenaire arrêté avec obligations historiques toujours accessibles ;
- audit complet des publications, acceptations, signatures et changements de pricing.

La plateforme développeurs n'est pas prête pour la Production si elle peut délivrer un accès réglementé sans contrat, readiness, partenaire ou conditions applicables valides.