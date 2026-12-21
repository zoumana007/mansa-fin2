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
Le client natif installé doit aussi être compatible avec les dépendances natives
du projet ; si nécessaire, reconstruire le client depuis ce même dossier, sans
effacer les comptes ou données du simulateur.

## Périmètre

Cette consolidation publie le code existant et ses tests. Elle n'implémente pas
automatiquement les idées uniquement décrites dans les conversations. En particulier,
les autorisations KYC, les fournisseurs et l'isolation d'un vrai bac à sable de démo
restent distincts de la présence visuelle d'un écran. Voir les rapports 10.4 et le
document mansa-environnement-demonstration.md pour les limites déjà constatées.

Test du garde-fou : `node --test tests/canonical-workspace.test.mjs`.
