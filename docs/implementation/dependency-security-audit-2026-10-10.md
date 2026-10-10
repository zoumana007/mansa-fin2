# Alertes de dépendances — contrôle du 10 octobre 2026

`pnpm audit --prod` échoue : 31 alertes rapportées (5 critiques, 17 élevées, 7 modérées, 2 faibles ; deux exceptions élevées préexistantes). Ce résultat n'est pas un feu vert de sécurité ni une autorisation de production.

L'ajout mobile est limité à `expo-document-picker@57.0.3`, qui dépend de la version Expo déjà présente. Aucune alerte retournée ne vise ce nouveau paquet. Aucune exception de sécurité n'a été ajoutée. Les corrections des autres composants nécessitent un lot transversal avec leurs propres tests ; elles ne sont pas dissimulées dans le raccordement des preuves Tontine.

Priorités révélées par l'audit :

- Next.js du portail Control : plusieurs alertes RCE, puis SSRF/cache poisoning ; la version corrigée la plus élevée citée est 16.3.8. Sources : [RCE](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j), [SSRF](https://github.com/advisories/GHSA-cjq9-62q9-8jv4).
- `proxy-addr` : alerte critique de falsification d'adresse IP ; correctif annoncé en 2.0.8. [Avis](https://github.com/advisories/GHSA-jqcg-44mw-7w3h).
- `shell-quote` : alerte critique d'injection de commande ; correctif annoncé en 1.11.0. [Avis](https://github.com/advisories/GHSA-pqg4-j6r4-53mv).
- Autres paquets à examiner : sharp, multer, js-yaml, fast-uri, brace-expansion, node-forge, braces, source-map-js et compression. Les chemins et conditions d'exploitation doivent être évalués avant de choisir les mises à jour ; ne pas appliquer automatiquement `audit fix --force`.

Avant production : refaire l'audit, mettre à jour les dépendances concernées sans contournement des politiques du dépôt, exécuter les tests API/mobile/Control et vérifier le lockfile final. Les versions citées sont celles du rapport à cette date, pas une garantie permanente.
