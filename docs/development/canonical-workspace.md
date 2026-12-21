# MANSA — consolidation locale et reprise des conversations

Dossier de référence sur le Mac du propriétaire : `/Users/zoumanacamara/Documents/finn`.
Branche de travail : `dev`. Dépôt distant : `zoumana007/mansa-fin2`.

## Inventaire du 21 décembre 2026

Les huit copies enregistrées par `git worktree list` ont été examinées : dossier
principal, worktrees Codex 083c, 5946, 6294, 679f, 6ca2, ccce et angry-shadow.
Leurs HEAD sont tous ancêtres du commit distant 27ce117 du 15 décembre.
Il n'y a pas de branche de fonctionnalités oubliée parmi ces huit HEAD.

- Le worktree 6ca2 contient 46 fichiers suivis modifiés et les nouveaux fichiers
  des contrôles d'accès, de l'idempotence financière, des migrations/tests et du mobile.
- Les trois changements DateField, MarketDemo et ServicesWorkspace de 6294 sont
  déjà inclus dans 6ca2, avec les ajustements compacts supplémentaires conservés.
- Le changement de guillemets de security.yml dans angry-shadow est déjà présent
  dans le HEAD récent ; il ne faut pas réintroduire sa version ancienne.
- Les versions du Podfile.lock et des déclarations d'assets du dossier principal
  sont plus anciennes : la version récente inclut notamment les assets audio.
- Les 190 fichiers suffixés « 2 » de 6ca2 sont 106 doublons identiques et 84 variantes
  dont le contenu existe déjà comme objet Git. Ce ne sont pas 190 fonctionnalités
  inédites. Ils ne sont pas ajoutés comme des modules concurrents.

Une sauvegarde locale vérifiée SHA-256 des modifications et fichiers non suivis
des huit copies est conservée hors dépôt dans
`/Users/zoumanacamara/Documents/MANSA-sauvegardes/2026-12-21-consolidation-01`.
Son manifest.json détaille les sources, HEAD, chemins et empreintes. Les autres
copies ne sont pas supprimées. Les caches, dépendances, secrets ignorés et bases
locales ne sont ni publiés ni assimilés au code source.

## Reprise et simulateur

Ouvrir ce même dossier dans les prochaines conversations. AGENTS.md donne les
consignes de reprise, mais un chat créé ailleurs ne se déplace pas automatiquement.
Vérifier le chemin affiché avant toute modification.

```sh
cd /Users/zoumanacamara/Documents/finn
git status --short
node scripts/start-client-local.mjs --check
pnpm client:ios
```

Le lanceur refuse une autre copie, puis démarre Expo dans apps/client-mobile sur
localhost:8081 (deux workers), attend sa disponibilité puis ouvre le client iOS
installé com.mansa.client, pas Expo Go. Un simulateur doit être démarré et le
client natif installé. Un push GitHub ne recharge pas le simulateur.
Le CLI Expo est appelé directement avec Node, sans seconde initialisation pnpm.
Le délai de démarrage à froid est borné à deux minutes ; il ne valide pas à lui
seul le chargement du bundle, qui doit être contrôlé dans le simulateur.
Le client natif déjà installé demandait /index.bundle et recevait une 404 depuis
la racine du monorepo. index.js importe uniquement apps/client-mobile/index.ts.
metro.config.mjs ajoute cette racine aux dossiers surveillés pour que HTTP et
HMR résolvent la même entrée. Les réécritures Expo sont conservées sans alias
HTTP divergent ; .kilo et .git sont exclus de la collecte. Aucun compte n'est
réinitialisé et aucune seconde application n'est créée. Le point d'entrée et
la surveillance sont testés dans client-native-entry.test.mjs.
Le client natif installé doit aussi être compatible avec les dépendances natives
du projet ; si nécessaire, reconstruire le client depuis ce même dossier, sans
effacer les comptes ou données du simulateur.

Le diagnostic du 21 décembre a confirmé un deuxième blocage : le journal natif
signale React Native 0.72.6 dans l'application installée, contre 0.86.0 dans le
bundle du dépôt. Une réponse HTTP 200 de Metro ne corrige pas cette incompatibilité.
Le rendu ne peut donc pas être déclaré vérifié avant reconstruction et installation
du client natif compatible. Xcode local 16.4 satisfait le minimum 16.1 déclaré
par les scripts React Native installés. CocoaPods est réaligné depuis le dossier
de référence ; aucune désinstallation ni remise à zéro des données n'est utilisée.
`pod install --no-repo-update` est terminé avec 103 pods. Le diff du verrou
ne change aucune version : seules les empreintes des podspecs ExpoModulesCore et
hermes-engine sont réalignées. Podfile.lock et Pods/Manifest.lock sont identiques.

Contrôles de reprise : 12 tests ciblés (entrée native, lanceur et politiques API),
5 tests de structure/dépendances, TypeScript outils et ESLint des fichiers de
lancement réussis. Ces contrôles ne constituent pas une validation visuelle de
tous les parcours ni une preuve de connexion des API métier.

La reconstruction iOS est bloquée avant installation : ExpoModulesJSI 57.0.4
déclare `swift-tools-version: 6.2` dans apple/Package.swift. Xcode 16.4 fournit
Swift 6.1.2 et sa résolution SwiftPM échoue avec « using Swift tools version
6.2.0 but the installed version is 6.1.0 ». Le minimum Xcode déclaré par React
Native seul ne couvre donc pas toutes les dépendances Expo. Le journal de la
reprise incrémentale est `/private/tmp/mansa-canonical-build.log` (non versionné).
Il faut une chaîne Xcode/Swift compatible avant de reconstruire, installer le
même bundle et vérifier le rendu ; aucune dépendance n'a été rétrogradée et
aucun contournement du prérequis Swift n'a été introduit.

## Périmètre

Cette consolidation publie le code existant et ses tests. Elle n'implémente pas
automatiquement les idées uniquement décrites dans les conversations. En particulier,
les autorisations KYC, les fournisseurs et l'isolation d'un vrai bac à sable de démo
restent distincts de la présence visuelle d'un écran. Voir les rapports 10.4 et le
document mansa-environnement-demonstration.md pour les limites déjà constatées.

Test du garde-fou : `node --test tests/canonical-workspace.test.mjs`.
