# Alertes de dépendances — contrôle du 10 octobre 2026

Audit initial avant correction : `pnpm audit --prod` échouait avec 31 alertes rapportées (5 critiques, 17 élevées, 7 modérées, 2 faibles ; deux exceptions élevées préexistantes). Ce résultat n'était pas un feu vert de sécurité ni une autorisation de production.

L'ajout mobile est limité à `expo-document-picker@57.0.3`, qui dépend de la version Expo déjà présente. Aucune alerte retournée ne vise ce nouveau paquet. Aucune exception de sécurité n'a été ajoutée. Les corrections des autres composants nécessitent un lot transversal avec leurs propres tests ; elles ne sont pas dissimulées dans le raccordement des preuves Tontine.

Priorités révélées par l'audit :

- Next.js du portail Control : plusieurs alertes RCE, puis SSRF/cache poisoning ; la version corrigée la plus élevée citée est 16.3.8. Sources : [RCE](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j), [SSRF](https://github.com/advisories/GHSA-cjq9-62q9-8jv4).
- `proxy-addr` : alerte critique de falsification d'adresse IP ; correctif annoncé en 2.0.8. [Avis](https://github.com/advisories/GHSA-jqcg-44mw-7w3h).
- `shell-quote` : alerte critique d'injection de commande ; correctif annoncé en 1.11.0. [Avis](https://github.com/advisories/GHSA-pqg4-j6r4-53mv).
- Autres paquets à examiner : sharp, multer, js-yaml, fast-uri, brace-expansion, node-forge, braces, source-map-js et compression. Les chemins et conditions d'exploitation doivent être évalués avant de choisir les mises à jour ; ne pas appliquer automatiquement `audit fix --force`.

Avant production : refaire l'audit, mettre à jour les dépendances concernées sans contournement des politiques du dépôt, exécuter les tests API/mobile/Control et vérifier le lockfile final. Les versions citées sont celles du rapport à cette date, pas une garantie permanente.

## Correction ciblée

Versions effectivement publiées et installées : Next.js 16.3.8, proxy-addr 2.0.8, shell-quote 1.11.0, sharp 0.35.5, multer 2.4.0, fast-uri 3.1.8, js-yaml 4.3.2 et 5.4.1, brace-expansion 5.0.12 (sans forcer la branche 1 vers la branche 5), source-map-js 1.2.2 et compression 1.8.2.

Les overrides restent limités aux lignes de versions compatibles. La quarantaine de sept jours, les contrôles de confiance et les exceptions d'audit préexistantes sont conservés. Aucune nouvelle exception n'est ajoutée. Des tests intégrés à `pnpm test` protègent les versions minimales corrigées et vérifient les comportements corrigés de proxy-addr et shell-quote sans exécuter de commande injectée.

Nouvel audit après résolution du lockfile : **0 critique, 4 élevées, 0 modérée, 0 faible** dans les métadonnées. Deux alertes élevées sont actives :

- [node-forge](https://github.com/advisories/GHSA-86w9-cpqp-85rv) : correctif annoncé en 1.4.1, mais version non publiée dans le registre consulté ; `latest` reste 1.4.0.
- [braces](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) : correctif annoncé en 3.0.4, mais version introuvable dans le registre consulté.

Les deux autres alertes élevées correspondent aux exceptions historiques image-size de l'outillage Expo. Elles ne sont pas résolues par ce lot et restent à revoir. Le gate CI `pnpm audit --prod --audit-level high` reste donc bloquant : **aucune validation globale de sécurité ou de production n'est annoncée**. Réexaminer les versions publiées avant chaque livraison ; ne pas inventer une version corrigée ni masquer ces alertes pour obtenir un gate vert.

Vérifications réalisées : réinstallation frozen du lockfile ; génération/validation Prisma ; TypeScript API, Control, Client, Agent, Commerce et outils ; builds NestJS et Next.js ; exports Android/iOS des trois applications mobiles ; tests des cinq applications. L'API termine avec 692 réussites, zéro échec et un test ignoré, sur 693 tests. Les cinq tests racine de structure/sécurité passent. Un ancien test de documents financiers a été aligné sur la référence publique de facture déjà sélectionnée par le service, sans retirer sa protection des clés de stockage. Les fichiers non suivis de l'utilisateur n'ont pas été inclus dans ces suites ni dans le commit. Les vérifications ne constituent pas une validation de déploiement, de providers réels ou d'appareil physique.
