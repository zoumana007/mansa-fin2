# Finalisation documentaire et handoff Codex

Date de référence initiale : 2026-08-10. Mise à jour de gouvernance produit : 2026-08-19.

## Statut

La phase de documentation fonctionnelle extensive de Mansa est considérée suffisamment complète pour ne plus bloquer le développement. Les nouveaux besoins découverts pendant l’implémentation doivent désormais être traités comme des évolutions ciblées des cahiers des charges, et non comme une raison de retarder le code.

Les contrôles de recherche effectués au moment de cette finalisation n’ont pas identifié de marqueurs génériques `TODO`, `À compléter depuis l’export DeepSeek` ou `Hypothèse à valider` dans les dépôts concernés. Cela ne constitue pas une preuve formelle qu’aucune précision métier ne sera nécessaire pendant l’implémentation.

## Autorité de taxonomie produit

Avant toute lecture ou implémentation basée sur les anciens documents d’applications/portails, Codex doit lire `docs/00-gouvernance/PRODUCT-TAXONOMY-AUTHORITY.md`.

Cette autorité prévaut pour la **hiérarchie produit** sur toute ancienne cartographie contradictoire. La structure actuelle est :

- `MANSA` — App Client ;
- `MANSA Pro` — plateforme professionnelle commune, avec Espace Agent conditionné par `agent.access` ;
- `MANSA Pay` — TPE/POS/SoftPOS/Tap to Pay/QR et encaissement autorisé ;
- `MANSA Hub` — annuaire, découverte, recherche locale, réservations et marketplace locale selon capabilities ;
- `MANSA Control` — administration MANSA, surfaces web/mobile et workspaces internes ;
- `MANSA Services` — portail web multi-espace Gouvernement, institutions, banques, écoles, entreprises, développeurs et partenaires ;
- `Site public MANSA` — surface publique de marque distincte des portails internes.

Les anciennes appellations `Application Commerce`, `Application Agent`, `Application TPE`, `Admin Lite`, `Portail Admin Web`, consoles Finance/Fraude/Data/Security/Support et portails sectoriels restent utiles comme cahiers des charges détaillés, mais doivent être interprétées comme surfaces/workspaces/modules de leurs produits parents canoniques et non comme produits autonomes actuels.

## Domaines couverts par la documentation

La documentation existante couvre notamment :

- identité, authentification, sessions, KYC/KYB, rôles et permissions ;
- comptes, wallets, Ledger, transferts, paiements, QR, NFC et cartes ;
- cash-in, cash-out, distributeurs, réseau Agent, float et caisse ;
- frais, commissions, tarification, plafonds, vélocité et partage de revenus ;
- remboursements, reversals, mandats, prélèvements, payouts et paiements de masse ;
- MANSA Pro : commerce, entreprise, facturation, reçus, commandes, stocks, fidélité, agents et services professionnels ;
- MANSA Pay : TPE/POS, SoftPOS, Tap to Pay et autres surfaces d’encaissement autorisées ;
- MANSA Hub : annuaire, découverte, recherche locale, marketplace, réservation, commande et disponibilité ;
- MANSA Control : administration, supervision et workspaces internes ;
- MANSA Services : espaces Gouvernement/institutions, banques, écoles, entreprises, développeurs/API et partenaires ;
- site public MANSA ;
- API partenaires, webhooks, sandbox et plateforme développeur ;
- flotte de terminaux et équipements ;
- support, litiges, fraude, risque, conformité et audit ;
- données, rétention, suppression, export et gouvernance ;
- observabilité, incidents et continuité opérationnelle ;
- État : taxes, amendes, bourses, cartes étudiantes/multiservices, transports, péages et services publics ;
- péages : barrières, RFID, ANPR, QR, EMV/NFC, espèces XOF, rendu de monnaie, bornes multi-constructeurs et fonctionnement dégradé ;
- Jini et Jini Voice ;
- analytics, IA et fonctions transverses documentées.

## Règle de priorité à partir de maintenant

Le développement doit primer sur l’ajout continu de nouveaux documents génériques.

Avant de créer un nouveau cahier des charges :

1. lire l’autorité de taxonomie produit ;
2. rechercher si le besoin est déjà documenté ;
3. compléter le document existant lorsqu’il s’agit du même domaine ;
4. rattacher explicitement toute nouvelle surface à son produit parent ;
5. créer un nouveau document uniquement si le besoin constitue réellement un nouveau sous-domaine ;
6. ne jamais recréer sous un autre nom une fonction déjà couverte ;
7. ne jamais ressusciter une ancienne app/console/portail comme produit autonome uniquement parce qu’un fichier historique le présente ainsi.

## Source de vérité et branches

`mansa-fin` et `mansa-fin2/main` portent la documentation de référence synchronisée.

Le développement applicatif déjà commencé dans `mansa-fin2` doit être poursuivi sur la branche de développement prévue à cet effet. La documentation de `main` doit être intégrée proprement sans écraser le code existant.

## Ordre de reprise recommandé

1. synchroniser proprement la documentation récente et `PRODUCT-TAXONOMY-AUTHORITY.md` avec la branche de développement ;
2. exécuter installation, qualité, tests et build ;
3. auditer le code réellement existant avant de créer un module ;
4. aligner les anciennes surfaces Commerce/Agent/TPE/Admin/portails sur MANSA Pro/MANSA Pay/MANSA Control/MANSA Services ;
5. terminer les écarts du réseau Agent/Cash Network dans l’Espace Agent de MANSA Pro ;
6. terminer QR et identification commerçant ;
7. terminer tarification, frais, commissions, capabilities et entitlements configurables ;
8. construire progressivement les parcours mobiles/web réels ;
9. compléter MANSA Control ;
10. poursuivre cartes, paiements externes et intégrations via interfaces/mocks ;
11. poursuivre conformité, support, fraude, État, Hub et Jini par lots testables.

## Définition de terminé pour un lot de code

Un lot n’est pas terminé parce que l’interface existe. Il doit, selon sa nature, inclure :

- produit parent et type de surface explicites ;
- contrats et validation des entrées ;
- autorisation et isolation multi-tenant ;
- migrations ;
- logique métier serveur ;
- Capability/Entitlement/Pricing gates lorsque pertinents ;
- Ledger et idempotence pour les flux financiers ;
- audit ;
- erreurs et états dégradés ;
- tests positifs et négatifs ;
- UI réelle si le lot possède une interface ;
- documentation mise à jour ;
- aucune donnée sensible ou secret dans Git.

## Sécurité

Le développement doit conserver les contrôles indépendants : GitGuardian, Snyk, Semgrep, audit des dépendances, revue approfondie lorsqu’elle est disponible et OWASP ZAP sur staging. Aucun agent ne doit supprimer un test, désactiver une règle ou ignorer une vulnérabilité critique/élevée uniquement pour rendre la CI verte.

## Dépendances externes

Les partenaires bancaires, acquéreurs, réseaux cartes, Mobile Money, fournisseurs KYC, SMS/e-mail/push, matériels TPE, bornes, RFID, ANPR, téléphonie et HSM/KMS ne doivent pas bloquer le développement. Utiliser des interfaces, adaptateurs, mocks et environnements sandbox jusqu’à fourniture des accès réels.

Une capability dépendante d’un partenaire ne doit jamais être présentée comme disponible en production sans `country/provider/legal/compliance/risk` readiness réelle.

## Décision de handoff

Codex peut poursuivre immédiatement le développement à partir du code existant. La documentation doit accompagner le code et évoluer avec lui, mais il n’est plus nécessaire d’attendre la création de nouveaux cahiers des charges génériques avant de commencer un lot déjà spécifié.

Toutefois, la cartographie produit historique ne doit plus être utilisée comme source de vérité : la taxonomie canonique définie le 2026-08-19 doit être appliquée à toutes les nouvelles implémentations et migrations.
