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

| Exigence                                | État                                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Somme exactement égale au débit analysé | Validation et tests unitaires locaux                                                                                                                |
| Devise identique, catégories uniques    | Validation et tests unitaires locaux                                                                                                                |
| Propriétaire et débits postés           | Service local et tests avec doubles de base                                                                                                         |
| Remplacement atomique                   | Transaction Serializable implémentée ; test PostgreSQL restant                                                                                      |
| Corrections versionnées                 | Migration exécutée sur PostgreSQL temporaire : reprise, unicité et immutabilité vérifiées ; chaîne complète et concurrence réelles restant à tester |
| Lecture et remplacement authentifiés    | GET/PUT locaux                                                                                                                                      |
| Recalcul budgétaire                     | Lecture des répartitions raccordée, test anti-double comptage passant ; notifications à terminer                                                    |
| Provenance utilisateur affichée         | Affichée dans l’éditeur analytique |
| Éditeur et validation visuelle          | Éditeur implémenté et tests automatiques passants ; validation visuelle sur appareil restante |

Limite explicite : les nouvelles répartitions sur plusieurs wallets sont refusées avant écriture.
Les budgets par catégorie refusent également les répartitions multi-wallet existantes ambiguës.
Une ventilation par wallet nécessite un contrat de données dédié ; aucune règle proportionnelle n’a été inventée.
La base PostgreSQL temporaire utilisée pour le test a été arrêtée et supprimée après validation.

## Vérification de régression

### Lot activité et répartition — 17 septembre 2026

- `main` local vérifié contre GitHub : `619a3b930abeeb73e8608a8e80d3b74a7990321c`.
- Éditeur analytique dédié : première création, modification, catégories uniques, saisie dans la devise, total autoritatif, reste et dépassement, retour avec confirmation d’abandon.
- Contexte GET authentifié : total des débits et révision lus dans un même snapshot PostgreSQL ; garde de capacité Control réutilisée.
- Les réponses périmées sont ignorées après fermeture ; un enregistrement non confirmé impose une relecture avant nouvelle écriture.
- Synthèses : regroupement des débits par transaction/devise, précision entière, exclusion des répartitions négatives.
- Notes et tags : panneaux distincts du menu, déduplication des tags, erreurs visibles, refus des doubles soumissions et contrôle d’appartenance au wallet, y compris les transactions reçues.
- Snapshot isolé du contenu retenu pour le commit : 69 tests client et 320 tests backend passants. TypeScript client/backend validés ; client Prisma généré réutilisé depuis le workspace, dont le schéma est inchangé.
- Validation visuelle sur appareil non effectuée. Les tests automatiques ne prouvent pas la conformité visuelle complète.
- Exports Expo Android et iOS compilés depuis le snapshot isolé (un worker, sans aperçu). Il ne s’agit pas de builds natifs signés ni de tests sur appareil.
- ESLint validé sur les fichiers TypeScript du lot. Le contrôle global des migrations est ignoré localement sans `SHADOW_DATABASE_URL` : il n’est pas présenté comme validé dans cette reprise.
- Restent hors de ce lot : audit immuable des modifications de notes, justificatifs importés, parcours visuel complet du partage entre personnes, son/haptique d’activité et notifications budgétaires après répartition.

- Référence avant ce lot : 63 tests client et 311 tests backend passants.
- TypeScript client et backend : validés sur les projets concernés.
- Aucun aperçu graphique n’a été lancé.

## Points à reprendre sur les lots antérieurs

- Notes : les timestamps ne constituent pas un audit immuable ; vérifier les contrôles et le parcours de modification.
- Tags : déduplication UI et erreurs de suppression traitées dans ce lot ; recherche par tag à vérifier de bout en bout.
- Partages : le reste affiché en mode pourcentage utilise actuellement des valeurs comme des montants ; correction nécessaire.
- L’inventaire global reste incomplet : aucun pourcentage d’achèvement fiable n’est établi.

## Synchronisation

Le fetch général avait échoué sur la référence locale `refs/remotes/origin/dev 2`.
La fraîcheur de main a depuis été confirmée par `git ls-remote` : la tête distante correspond au commit local indiqué ci-dessus. Aucune modification de main dans ce lot.
