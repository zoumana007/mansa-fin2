# Suivi de réalisation Mansa Client

Document de travail, distinct du cahier des charges officiel de `main`.
Un élément n’est terminé qu’après vérification fonctionnelle et visuelle du parcours complet.

## Décisions utilisateur à conserver

- Cinq espaces : Accueil, Virements, Finances, Mansa+, Services.
- Crédit & Projets dans Finances.
- Identité visuelle propre à chaque espace, composants glass arrondis cohérents.
- Jini accessible par traction depuis le haut : « Relâchez pour ouvrir Jini » au seuil ; contexte conservé.
- Aucune prévisualisation lancée sans demande.
- Intégration des contrôles de chaque application à Mansa Control.

## Ordre de reprise

1. Terminer la répartition analytique : API, révisions, validation PostgreSQL, budgets et interface.
2. Vérifier le détail d’activité complet : structure, menu compact, notes, tags, reçu, assistance, partage.
3. Corriger le partage entre personnes : saisie visuelle, reste exact en pourcentage, changements de mode, erreurs et retours.
4. Inventorier chaque exigence de main, écran par écran, pour les cinq espaces.
5. Réaliser les parcours restants selon cet inventaire, puis vérifier leur intégration Control.
6. Valider les parcours sur appareils, accessibilité et visuel avant clôture.

## État vérifié de la répartition analytique

Référence : document 42-6, section 8 de main.

| Exigence | État |
| --- | --- |
| Somme exactement égale au débit analysé | Validation et tests unitaires locaux |
| Devise identique, catégories uniques | Validation et tests unitaires locaux |
| Propriétaire et débits postés | Service local et tests avec doubles de base |
| Remplacement atomique | Transaction Serializable implémentée ; test PostgreSQL restant |
| Corrections versionnées | Migration exécutée sur PostgreSQL temporaire : reprise, unicité et immutabilité vérifiées ; chaîne complète et concurrence réelles restant à tester |
| Lecture et remplacement authentifiés | GET/PUT locaux |
| Recalcul budgétaire | Lecture des répartitions raccordée, test anti-double comptage passant ; notifications à terminer |
| Provenance utilisateur affichée | À réaliser dans l’interface |
| Éditeur et validation visuelle | À réaliser |

Limite explicite : les nouvelles répartitions sur plusieurs wallets sont refusées avant écriture.
Les budgets par catégorie refusent également les répartitions multi-wallet existantes ambiguës.
Une ventilation par wallet nécessite un contrat de données dédié ; aucune règle proportionnelle n’a été inventée.
La base PostgreSQL temporaire utilisée pour le test a été arrêtée et supprimée après validation.

## Vérification de régression

- Suite `client-mobile` : 63 tests passants.
- Suite `api-gateway` : 311 tests passants.
- TypeScript client et backend : validés sur les projets concernés.
- Aucun aperçu graphique n’a été lancé.

## Points à reprendre sur les lots antérieurs

- Notes : les timestamps ne constituent pas un audit immuable ; vérifier les contrôles et le parcours de modification.
- Tags : vérifier déduplication UI, erreurs de suppression et recherche par tag.
- Partages : le reste affiché en mode pourcentage utilise actuellement des valeurs comme des montants ; correction nécessaire.
- L’inventaire global reste incomplet : aucun pourcentage d’achèvement fiable n’est établi.

## Synchronisation

La tentative de fetch de cette reprise échoue sur la référence locale `refs/remotes/origin/dev 2`.
Les sources main consultées sont locales ; leur fraîcheur distante n’est pas confirmée.
