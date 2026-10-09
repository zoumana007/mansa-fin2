# Tontine Client — rotation initiale par parts et vote

Lot du 9 octobre 2026. Aucun document officiel modifié, aucune migration nouvelle et aucun changement des cinq espaces.

## Parcours raccordé

L’onglet Parts ouvre une page dédiée « Ordre des tours et votes ». Le créateur peut ordonner les parts via les commandes Monter/Descendre, choisir une expiration dans le calendrier natif, relire puis soumettre la proposition. Cette fonction concerne les méthodes de rotation soumises à approbation, avant le démarrage.

Chaque part non annulée doit être active et figurer exactement une fois dans l’ordre. Les codétenteurs et leurs pourcentages restent associés à leur part. Le nombre de tours dépend des parts ; le nombre de votes requis dépend des membres actifs, pas du nombre de parts.

Les membres consultent l’ordre proposé, la fin du vote, l’avancement des approbations et leur propre vote. Approbation, refus ou abstention nécessitent une confirmation distincte. Le serveur conserve l’autorité sur l’éligibilité, le quorum unanime, les changements de l’électorat et des parts, l’expiration et l’exécution atomique de la décision. Une abstention ou un refus empêche l’unanimité lorsque tous les membres ont voté.

Une décision exécutée valide l’ordre ; elle ne démarre pas la tontine et ne débite aucun compte. Le démarrage reste dans son parcours distinct, avec ses contrôles KYC, consentements, parts et tarifs.

## Robustesse

- Chargement parallèle du détail, des parts et des décisions authentifiées ; échec d’une ressource bloquant les actions.
- Ordre incomplet, dupliqué, étranger, obsolète ou comportant une part en attente refusé.
- Nouvelle lecture serveur avant chaque soumission/vote ; confirmation affichée seulement après resynchronisation.
- Verrou mono-vol et désactivation hors ligne ; après réponse ambiguë, actualisation obligatoire avant une nouvelle action.
- Le serveur ajoute `myVote`, calculé uniquement à partir de l’utilisateur authentifié, au contrat existant de liste des décisions.
- Proposition dans une transaction sérialisable avec réessais bornés. Un ancien vote dont l’expiration est dépassée ne bloque plus indéfiniment une nouvelle proposition ; il n’est pas pour autant approuvé ou exécuté.
- Aucun nouveau système de majorité, vote pondéré ou contournement de gouvernance.

## Vérification et limites

Tests des ordres complets par parts, déplacements sans mutation, états et expirations, payloads invalides, chargement authentifié, comptage par membres, proposition serveur, contrôle du créateur et des parts, réessais de sérialisation et vote personnel. Régressions Tontine backend et mobile, TypeScript, ESLint, build API et exports Android/iOS.

La revue React a guidé les chargements parallèles et les protections des actions. Composants Tontine existants réutilisés ; pas de refonte d’autres écrans, pas de simulateur lancé ni de validation visuelle sur appareil. La concurrence réelle PostgreSQL multi-processus et le parcours multi-comptes sur appareil ne sont pas revendiqués comme validés ici.

Le parcours historique sans parts explicites et les permutations de tours après démarrage ne sont pas implémentés par cette page. Les autres décisions de gouvernance restent dans leurs lots propres ; ce lot ne termine pas toute la Tontine.
