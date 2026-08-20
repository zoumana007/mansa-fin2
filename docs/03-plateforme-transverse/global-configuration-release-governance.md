# MANSA — Gouvernance des releases de configuration globale

**Statut : ARCHITECTURE / SPECIFICATION.** Ce document complète `global-multi-country-multi-device-platform.md` et `global-platform-policy-contract.md`. Il ne remplace pas ces documents et ne constitue pas une preuve d’implémentation ou de déploiement.

## 1. Objectif

MANSA étant multi-pays, multi-régions, multi-entités juridiques, multi-produits et multi-device, une modification de configuration peut avoir un blast radius supérieur à celui d’une release applicative. Toute publication de policy/configuration critique doit donc être traitée comme une **Configuration Release** gouvernée, reproductible, explicable et rollbackable.

Une release de configuration ne doit jamais être un ensemble d’édition ad hoc sans identité commune.

## 2. ConfigurationReleaseManifest

Chaque publication cohérente produit un `ConfigurationReleaseManifest` immutable contenant au minimum :

- `releaseId`, `version`, `createdAt`, `effectiveAt`, `expiresAt` éventuel ;
- environment cible ;
- scopes affectés : `GLOBAL`, régions, pays, legal entities, produits, organisations/partenaires, locations, segments, devices/app versions ;
- objets/version modifiés : policies, capabilities, providers, residency rules, localization packs, FX sources, calendars, rollouts, min app versions, offline policies, notification policies, Control access policies ;
- dépendances et références résolues ;
- owner, maker, checker/approvers ;
- reason/change ticket/reference ;
- risk classification ;
- expected blast radius ;
- activation strategy ;
- rollback target ;
- proof bundle associé.

Le manifest référence des versions immuables. Il ne dépend jamais du concept ambigu de « dernière configuration ».

## 3. Stable IDs et intégrité référentielle

Les concepts globaux (`Region`, `Country`, `LegalEntity`, `Product`, `Capability`, `Provider`, `LocalizationPack`, `DataResidencyPolicy`, `CompatibilityRule`, etc.) utilisent des IDs stables et non recyclés.

Règles obligatoires :

- renommer un objet ne change pas son identité ;
- supprimer logiquement un objet produit un tombstone/version terminale lorsque son historique doit rester référençable ;
- aucune référence cassée n’est promue en Production ;
- une legal entity/provider/capability désactivée reste résoluble dans les snapshots historiques ;
- les migrations d’ID sont explicites, versionnées et auditables ;
- les aliases sont temporaires et ne deviennent pas une deuxième source de vérité.

## 4. Policy & Configuration Schema Registry

Chaque type de configuration possède un schéma versionné dans un `PolicySchemaRegistry` ou équivalent :

- version de schéma ;
- types/champs requis ;
- contraintes ;
- valeurs autorisées ;
- compatibilité backward/forward ;
- règles de migration ;
- champs sensibles ;
- scopes autorisés ;
- override policy ;
- hard-gate classification ;
- validation sémantique additionnelle.

Une configuration inconnue, invalide ou incompatible ne doit pas être interprétée « au mieux » par un client/service critique.

## 5. Preflight / Proof Bundle

Avant promotion Production, MANSA génère un `ConfigurationProofBundle` contenant les résultats de :

1. schema validation ;
2. referential integrity ;
3. scope-resolution simulation ;
4. hard-gate evaluation ;
5. policy conflict detection ;
6. data residency/sovereignty validation ;
7. regulatory/license evidence freshness ;
8. legal entity compatibility ;
9. provider capability/contract scope ;
10. device/OS/app-version compatibility ;
11. localization completeness minimale requise ;
12. FX/calendar dependencies si concernées ;
13. offline/sync safety si concernée ;
14. access-control impact ;
15. blast-radius calculation ;
16. rollback validation ;
17. contract tests applicables ;
18. synthetic test sur scopes représentatifs.

Le bundle stocke les versions exactes testées et leurs résultats. Une preuve générée pour une révision ne valide pas une autre révision modifiée ensuite.

## 6. Blast Radius Inspector

Avant activation, MANSA Control doit pouvoir répondre :

- quels pays/régions/legal entities sont affectés ?
- quels produits/capabilities/providers ?
- combien d’organisations/utilisateurs/devices potentiellement concernés ?
- quelles versions d’app ?
- quelles partitions de données ?
- quelles obligations réglementaires/licences ?
- quelles files/settlements/opérations en cours peuvent être touchées ?
- quels fallbacks existent réellement ?

L’inspecteur distingue impact direct, impact hérité et impact transitif via dépendances.

## 7. Activation Strategy

Une `ConfigurationRelease` critique choisit explicitement une stratégie :

- immediate uniquement pour changement faible risque ou emergency action autorisée ;
- scheduled/effective-date ;
- canary par pays/legal entity/provider/device/segment ;
- percentage rollout ;
- pilot/limited rollout ;
- staged activation par scope ;
- shadow/evaluation-only lorsqu’aucun effet métier n’est produit.

Une activation progressive ne contourne jamais un hard gate. Un canary financier ne doit jamais dupliquer une opération réelle pour tester deux providers.

## 8. Rollback comme primitive de premier rang

Chaque release critique possède un rollback target vérifié avant activation. Le rollback doit restaurer une configuration cohérente, pas uniquement annuler le dernier champ modifié.

Le système conserve :

- release précédente ;
- dépendances compatibles ;
- état de migration éventuel ;
- raisons empêchant un rollback automatique ;
- opérations déjà engagées qui doivent terminer sous ancien contexte ;
- policy pour nouvelles opérations après rollback.

Les écritures financières historiques et `ContextSnapshot` ne sont jamais réinterprétés après rollback.

## 9. Emergency Change / Kill Switch

Les kill switches et changements d’urgence sont pré-définis, fortement scoppés et testés. Ils disposent de :

- rôles autorisés ;
- MFA/step-up/PAM si requis ;
- reason obligatoire ;
- scope explicite ;
- durée/expiry lorsque possible ;
- audit immédiat ;
- notification des owners ;
- post-incident review ;
- retour vers une release normale versionnée.

L’urgence ne permet jamais d’écrire directement en base pour contourner les Security/Regulatory Hard Gates.

## 10. Configuration Drift Detection

MANSA compare périodiquement et à chaque changement :

`desired declared state` vs `effective runtime state`.

Détecter au minimum :

- service utilisant ancienne policy version ;
- cache non invalidé ;
- provider credential/config incohérent entre scopes ;
- environnement Production divergeant du manifest approuvé ;
- pays héritant d’une règle non prévue ;
- min app version/rollout incompatible ;
- data residency route différente de la policy ;
- localisation ou contract/consent version manquante.

Le drift critique crée alert/case et peut bloquer nouvelles opérations selon policy ; il ne doit pas être silencieusement normalisé comme état valide.

## 11. Scope Explosion & Cardinality Safety

La hiérarchie globale peut produire un très grand nombre de combinaisons. MANSA ne doit pas matérialiser naïvement toutes les permutations `Country x LegalEntity x Product x Capability x Provider x Device x OS x AppVersion x User`.

Principes :

- héritage sparse + overrides ;
- indexes par scopes réellement utilisés ;
- évaluation paresseuse/cachée avec version connue ;
- limites de cardinalité pour règles utilisateur/segment massives ;
- simulation sur populations représentatives ;
- détection de règles mortes, contradictoires ou jamais atteintes ;
- aucun if/else produit dispersé pour contourner le moteur.

## 12. Runtime Compatibility Handshake

Chaque service/app consommant la configuration annonce les versions de contrat qu’il comprend. Avant activation d’une nouvelle schema/policy revision, la plateforme vérifie que les consommateurs critiques sont compatibles.

Si un client trop ancien ne comprend pas une règle nécessaire :

- utiliser un fallback explicitement compatible si autorisé ;
- retourner `UPGRADE_REQUIRED` pour la capability concernée ;
- ne jamais ignorer un champ de sécurité/réglementation critique.

Cette règle complète le Minimum App Version Engine sans imposer une mise à jour globale inutile.

## 13. Effective State Snapshot

Pour chaque release et scope critique, MANSA peut produire un `EffectiveStateSnapshot` :

- valeurs effectives ;
- provenance/héritage ;
- policy versions ;
- hard gates ;
- providers/capabilities actifs ;
- data residency route ;
- compatibility/app-version state ;
- legal/regulatory evidence refs ;
- checksum/hash du snapshot.

Il permet de comparer `before/after`, reproduire un incident et prouver ce qui était effectivement actif à une date donnée.

## 14. Audit, conservation et preuves

Les manifests, proof bundles, approvals, effective snapshots et rollback records suivent une politique de conservation adaptée à leur criticité et juridiction. Les logs d’audit sont append-only/immutables selon le Security Master Plan.

Aucun secret brut n’est contenu dans ces artefacts ; ils référencent des IDs/fingerprints Vault/KMS lorsque nécessaire.

## 15. MANSA Control — UX de release

Control expose au minimum :

`Draft -> Validate -> Simulate -> Review -> Approve -> Schedule/Canary -> Activate -> Observe -> Complete/Rollback`

Pour une release :

- diff humain + machine ;
- `why effective?` par scope ;
- blast radius ;
- blockers ;
- evidence expiry ;
- compatibility warnings ;
- approbations ;
- activation progress ;
- runtime drift ;
- rollback action selon permissions.

Les rôles ne voient et ne modifient que leurs scopes. Les menus cachés ne remplacent jamais les contrôles serveur.

## 16. Events et observabilité

Events de référence :

- `ConfigurationReleaseCreated` ;
- `ConfigurationReleaseValidated` ;
- `ConfigurationReleaseApproved` ;
- `ConfigurationReleaseActivated` ;
- `ConfigurationReleaseRolledBack` ;
- `ConfigurationDriftDetected` ;
- `ConfigurationCompatibilityBlocked` ;
- `EmergencyConfigurationActivated`.

Mesures : activation latency, propagation lag, drift rate, stale consumers, rollback rate, failed preflight, scope conflicts, emergency changes et hard-gate blocks.

## 17. Tests d’acceptation supplémentaires

- un override `USER` ne peut pas être publié s’il contredit un hard gate non-overridable ;
- une référence vers provider/legal entity inexistante bloque preflight ;
- une schema revision incompatible avec un client critique bloque activation ou déclenche le fallback prévu ;
- un canary CI n’active pas ML par héritage régional involontaire ;
- un changement Residency interdit produit blocker avant Production ;
- un changement de provider calcule le blast radius par pays/legal entity/capability ;
- rollback restaure exactement l’ancien effective state pour les nouvelles décisions ;
- transactions historiques conservent leur ancien `ContextSnapshot` ;
- un cache/service en retard est détecté comme drift ;
- kill switch expire/revient selon policy ;
- release avec evidence expirée ne passe pas ;
- IDs renommés restent résolus historiquement ;
- tombstone ne casse pas les snapshots historiques ;
- comparaison des deux mêmes manifests produit le même effective checksum ;
- tenant/country/legalEntity isolation reste valide pendant rollout et rollback.

## 18. Règle d’adoption

Cette gouvernance s’applique transversalement aux changements de configuration capables d’affecter plusieurs produits, pays, legal entities, providers, appareils ou hard gates. Les petits paramètres non critiques peuvent utiliser un workflow allégé, mais restent versionnés et audités.

Le statut reste `SPECIFIED/DOCUMENTED` tant que code, tests, observabilité et déploiement ne prouvent pas un état supérieur.
