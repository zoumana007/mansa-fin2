# 87 — Plan canonique de migration de la branche `dev` et modernisation MANSA

## 1. Objet

Ce document définit la méthode de reprise de l’existant développé sur `dev` ou dans tout dépôt/branche équivalent, sans destruction aveugle et sans réécriture inutile. Il ne fixe pas de priorité produit : il impose une méthode de comparaison, de conservation, de refactorisation, de déplacement, de fusion ou de retrait.

## 2. Règle de décision

Chaque élément existant doit être classé dans exactement une décision principale :

- **GARDER** : conforme fonctionnellement et techniquement, seulement raccordement/documentation/tests à compléter.
- **REFACTORISER** : valeur fonctionnelle correcte mais architecture, sécurité, qualité, observabilité ou contrat à corriger.
- **DÉPLACER** : bon composant mais mauvais package/app/service/domaine.
- **FUSIONNER** : doublon ou implémentation partielle à consolider avec un composant canonique.
- **RETIRER** : obsolète, dangereux, contradictoire ou remplacé ; retrait uniquement après preuve qu’aucun consommateur actif n’en dépend.

Aucun composant n’est supprimé uniquement parce qu’un nouveau nom, une nouvelle UI ou une nouvelle architecture existe.

## 3. Inventaire obligatoire

Pour chaque app/package/service/module : chemin, owner, langage/framework, dépendances, endpoints, modèles DB, événements, webhooks, secrets attendus, tests, CI, écrans, permissions, données manipulées, statut runtime, consommateurs, dette technique et couverture documentaire.

Le résultat est stocké dans `MigrationInventoryItem` : `id`, `repo`, `branch`, `path`, `domain`, `currentRole`, `targetRole`, `decision`, `risk`, `dataImpact`, `apiImpact`, `securityImpact`, `migrationNotes`, `owner`, `evidence`, `status`.

États : DISCOVERED, ASSESSED, APPROVED, IN_PROGRESS, VALIDATING, MIGRATED, RETIRED, BLOCKED.

## 4. Matrice de migration initiale

Cette matrice est une règle de travail à confirmer par audit du code réel ; elle ne doit jamais être utilisée pour supprimer sans inspection.

| Zone existante | Cible canonique | Décision par défaut | Vérifications obligatoires |
|---|---|---|---|
| App Client | MANSA Client | GARDER / REFACTORISER | navigation, auth, KYC, wallet, temps réel, erreurs, design system |
| App Commerce / Merchant | MANSA Pro — espace commerçant | FUSIONNER / DÉPLACER | rôles entreprise, caisse, stock, paiements, règlements |
| App Agent | MANSA Pro — espace agent | FUSIONNER / DÉPLACER | float, dépôts/retraits, commissions, offline, sécurité appareil |
| Admin Lite / Admin Web | MANSA Control | FUSIONNER / REFACTORISER | RBAC/ABAC, audit, séparation des rôles, actions sensibles |
| Hub / Annuaire | MANSA Hub | GARDER / REFACTORISER | recherche, géoloc, visibilité, mini-sites, droits |
| TPE / SoftPOS | MANSA Pay / TPE | GARDER / REFACTORISER | sécurité terminal, offline, certification, réconciliation |
| API Gateway | Edge/API Gateway MANSA | REFACTORISER si nécessaire | auth, rate limit, idempotence, observabilité, versioning |
| Identity/Auth | Identity Service | GARDER / REFACTORISER | MFA, sessions, recovery, device trust, audit |
| Wallet/Ledger | Wallet + Ledger Services | GARDER si double entrée correcte, sinon REFACTORISER | invariants, idempotence, reversals, rapprochement |
| Paiements/Transferts | Payment/Transfer Services | GARDER / REFACTORISER | state machine, retries, provider abstraction, webhooks |
| Pricing/Commissions | Pricing & Commission Engine | FUSIONNER | règles versionnées, date d’effet, audit, simulation |
| Notifications | Notification Engine | FUSIONNER | templates, préférences, retries, providers, observabilité |
| KYC/KYB/Fraude | Compliance/Risk | GARDER / REFACTORISER | case management, décisions, preuves, sanctions, RBAC |
| Jini | Jini AI Core | FUSIONNER | outils autorisés, mémoire contrôlée, audit IA |
| Jini Voice | module Jini Voice | GARDER / DÉPLACER | BYOT, multi-tenant, transcription, langues, usage metering |
| Jobs/queues | Async Platform | FUSIONNER | idempotence, DLQ, backpressure, observabilité |
| Config/feature flags | Configuration Platform | FUSIONNER | hiérarchie, version, date effet, rollback |
| Fichiers/documents | Document/File Service | REFACTORISER | chiffrement, malware scan, signed URLs, rétention |
| Reporting/exports | Reporting/Data Platform | FUSIONNER | async exports, permissions, lineage, coûts |

## 5. Processus par composant

1. Identifier le composant et ses consommateurs.
2. Capturer tests et comportement existant avant modification.
3. Comparer aux cahiers des charges canoniques.
4. Choisir GARDER/REFACTORISER/DÉPLACER/FUSIONNER/RETIRER avec preuve.
5. Définir contrat cible API/event/data.
6. Préparer migration backward-compatible.
7. Implémenter derrière feature flag si risque significatif.
8. Migrer données/configurations si nécessaire avec dry-run et rapport.
9. Exécuter tests unitaires, intégration, E2E, sécurité, performance selon impact.
10. Comparer métriques et erreurs avant/après.
11. Basculer progressivement.
12. Retirer l’ancien uniquement après période de compatibilité et preuve zéro consommateur.
13. Archiver ADR, décision, rollback et audit.

## 6. Base de données et ledger

Aucune migration `dev` ne doit réécrire directement l’historique ledger sans procédure financière dédiée. Toute évolution DB suit expand/contract, backfill idempotent, validation des contraintes, reconciliation avant/après et rollback logique documenté.

Les modèles financiers doivent préserver références, invariants double entrée, réservations, reversals, settlement et audit.

## 7. APIs, événements et webhooks

Tout contrat existant est inventorié. Les consommateurs actifs sont identifiés. Un breaking change impose versioning ou adaptateur temporaire. Les événements doivent disposer d’un schema versionné et d’une stratégie de compatibilité. Les webhooks conservent idempotence, signature et replay protection.

## 8. Sécurité

Pendant migration : aucun élargissement implicite des permissions ; secrets sortis du code ; tokens/credentials rotatables ; logs redacted ; endpoints internes non exposés ; toutes actions MANSA Control auditées ; scanners dépendances et secrets exécutés.

## 9. UX et design system

Les écrans existants utiles ne doivent pas être supprimés pour seule raison esthétique. Ils sont raccordés au design system canonique, aux composants partagés, aux états loading/empty/error/offline, à l’accessibilité, à la localisation et aux règles de navigation actuelles.

## 10. Observabilité et validation

Chaque migration reçoit correlation IDs, dashboards comparatifs, métriques erreurs/latence/volume, alertes de régression, logs structurés et traces. Les critères de sortie sont mesurables et enregistrés dans MANSA Control.

## 11. MANSA Control

MANSA Control doit exposer une vue `Migration Center` avec inventaire, décision, propriétaire, risque, état, blocages, liens commits/PR, tests, déploiement, rollback, métriques avant/après et preuve de retrait.

Actions sensibles : approbation de migration, bascule, rollback, retrait définitif. Elles exigent permission forte et audit.

## 12. Cas où la branche `dev` n’existe pas sur le dépôt documentaire

Si `dev` n’est pas présente dans `mansa-fin`/`mansa-fin2`, l’inventaire doit pointer vers le dépôt/branche de code réellement utilisé par Codex. Le plan reste canonique et la matrice est appliquée à ce code. L’absence locale de `dev` ne permet pas de conclure qu’il n’existe aucun code à migrer.

## 13. Critères d’acceptation

- 100 % des composants existants inventoriés avant retrait.
- Chaque composant possède une décision et une preuve.
- Aucun breaking change non versionné.
- Aucun historique financier altéré sans procédure approuvée.
- Les deux versions peuvent coexister pendant la fenêtre nécessaire.
- Rollback testé pour les changements critiques.
- Aucune baisse de contrôle sécurité/RBAC/audit.
- MANSA Control permet de suivre l’état de migration.
- Les anciennes implémentations retirées n’ont plus de consommateur actif.
