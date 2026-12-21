# MANSA — dossier de travail de référence

Le propriétaire a demandé de consolider le travail réellement développé dans
`/Users/zoumanacamara/Documents/finn`, branche `dev`. C'est le dossier de référence
pour les prochaines interventions sur ce Mac, pas un ancien worktree Codex.

- Avant toute modification : vérifier le dossier courant, la branche, `git status`
  et les écarts avec `origin/dev`. Si ce chat s'ouvre dans un autre worktree,
  signaler le décalage et utiliser le dossier de référence avec les autorisations
  nécessaires ; ne pas créer une nouvelle variante silencieusement.
- Ne pas supprimer les autres copies, les sauvegardes ni leurs changements locaux.
  La consolidation de décembre 2026 est décrite dans
  `docs/development/canonical-workspace.md`.
- Pour le simulateur, lancer `pnpm client:ios` depuis la racine de référence.
  `node scripts/start-client-local.mjs --check` vérifie le dossier sans démarrer Expo.
  Ne pas contourner ce contrôle avec MANSA_WORKSPACE sans demande explicite du propriétaire.
- Une idée discutée n'est pas une fonctionnalité livrée. Distinguer code présent,
  parcours accessible, intégration simulée et fonctionnalité seulement prévue.
  Ne pas activer un fournisseur d'identité ou un rail financier réel pour embellir une démo.
- Présenter un plan court et les fichiers avant de modifier. Obtenir une validation
  avant tout nouveau changement du ledger, de l'authentification ou des autorisations.
  Les corrections ont leurs tests ; les montants restent exacts et les mutations
  financières idempotentes et transactionnelles.
- Ne jamais annoncer un push, un déploiement, un test ou une version de simulateur
  sans preuve. Aucun push automatique à chaque message : commiter/pousser seulement
  dans le périmètre explicitement autorisé et après vérification des fichiers/secrets.
- Terminer par les fichiers modifiés, les tests/commandes et les limites restantes.
