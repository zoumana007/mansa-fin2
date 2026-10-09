# Tontine Client — invitations et démarrage

Implémentation du 9 octobre 2026. Note technique, sans modification du cahier des charges officiel.

## Parcours raccordés

- Le créateur accède à une page dédiée d’invitations depuis le détail de sa tontine, uniquement dans les états autorisés par le serveur.
- Identifiant Mansa normalisé, expiration future choisie dans le calendrier natif, récapitulatif avant envoi. Le serveur reste responsable de l’identité du destinataire, des permissions et de la réutilisation d’une invitation en attente.
- Liste des invitations en attente issue de l’API authentifiée. Révocation avec confirmation explicite, puis resynchronisation serveur. Aucun consentement ni KYC simulé.
- Page dédiée de préparation au démarrage : membres actifs, parts configurées/actives, date, tours estimés, montant brut et huit prérequis serveur.
- Le champ `executable: false` identifie un préflight non-mutant, et ne bloque pas à lui seul une activation réellement éligible.
- Confirmation distincte et volontaire. Nouvelle lecture des prérequis avant POST, refus si la configuration ou les tarifs visibles ont changé. Le serveur revalide les permissions et toutes les conditions dans sa transaction.
- Après une réponse ambiguë, aucune activation locale n’est inventée : actualisation obligatoire. La protection transactionnelle du serveur interdit une seconde activation d’une tontine déjà active.
- Retour au détail et rechargement du calendrier après confirmation serveur valide.

## Sécurité et ergonomie

Requêtes avec session authentifiée, références de groupe conservées, aucun secret dans les URL. Actions mono-vol, désactivation hors ligne et pendant chargement/action, réponses tardives de chargement ignorées après démontage. Les créations et débits restent séparés.

Écrans sombres compacts utilisant les composants Tontine existants ; pas de nouvel espace ni de refonte des autres écrans. La revue React a guidé les chargements et protections des actions. Pas de lancement du simulateur ni de validation visuelle sur appareil pour ce lot.

## Vérification et limites

Tests unitaires : normalisation/expiration des invitations, chaque prérequis absent ou faux, changement de configuration/tarif, ordre des appels, réponse invalide et échec réseau. Les tests de contrat existants couvrent les routes authentifiées et la séparation création/activation. TypeScript, ESLint et exports Android/iOS vérifiés.

Ce lot ne termine pas toute la Tontine : la création des parts individuelles/partagées et la proposition/vote de rotation initiale doivent encore être raccordées à des écrans dédiés. Une rotation soumise au vote reste bloquée tant que son workflow serveur n’est pas exécuté. Les parcours complets multi-comptes sur API/PostgreSQL et appareil ne sont pas revendiqués comme testés ici.
