# Tontine Client — proposition des parts

Lot du 9 octobre 2026, sans modification des documents fonctionnels officiels ni de l’architecture.

## Parcours

Depuis l’onglet **Parts**, le créateur accède à une page dédiée dans les états de configuration autorisés. Les membres et parts sont chargés en parallèle depuis les routes authentifiées ; une erreur de synchronisation interdit la proposition.

- Part individuelle : un détenteur, répartition de 100 %.
- Part partagée : deux ou trois détenteurs distincts appartenant à la tontine, seulement si ses règles l’autorisent.
- Répartition libre, deux décimales maximum, somme exacte de 10 000 points de base.
- Cotisation calculée en unités monétaires entières avec BigInt ; aucune approximation flottante des montants. Une fraction de la plus petite unité monétaire est refusée.
- Limites de parts par détenteur contrôlées sur les parts non annulées, y compris les propositions en attente.
- Récapitulatif des montants hors frais et pourcentages avant confirmation. Les frais réels restent résolus par le serveur avant les opérations financières.
- La proposition n’accepte aucune règle au nom d’un membre, ne génère aucun débit et n’active pas automatiquement la part. Les parcours de consentement existants restent nécessaires.

## Réessais sûrs

Le contrat de création accepte une clé d’idempotence optionnelle, compatible avec les anciens clients. Sa référence unique dérive du créateur, de la tontine et de cette clé. L’empreinte du mode, des détenteurs dans leur ordre et de leurs répartitions est conservée dans l’audit existant, sans nouvelle migration.

Une nouvelle tentative identique retourne la part existante, même si la configuration a depuis été figée. Une clé utilisée avec une autre proposition ou dont la preuve d’audit manque est refusée. Les conflits de sérialisation suivent le mécanisme existant ; un conflit d’unicité avec clé provoque une nouvelle lecture bornée.

Le mobile fige la proposition après l’envoi et réutilise sa clé lors d’un réessai. Un refus explicite de validation peut rendre le formulaire modifiable ; une erreur réseau ne débloque pas silencieusement une nouvelle proposition. **La clé de cette version reste en mémoire dans la page** : après fermeture de la page ou de l’application, vérifier la liste des parts avant de créer à nouveau. Aucune reprise persistante sur disque n’est revendiquée.

## Vérifications et limites

Tests des modes individuel/partagé, deux/trois détenteurs, précision, grandes valeurs, limites, membres exclus, répartition incomplète, requête authentifiée, réessais, empreinte incompatible, audit absent et conflit d’unicité simulé. Régression des tests Tontine backend/mobile, TypeScript, ESLint, build API et exports Android/iOS.

La revue React a guidé le chargement parallèle, le verrou mono-vol des actions et l’ignorance des réponses de chargement après démontage. Les composants Tontine existants sont réutilisés, sans refonte des autres espaces. Pas de simulateur lancé ni de validation visuelle sur appareil ; pas de validation PostgreSQL multi-processus réelle pour la concurrence.

La proposition/vote de rotation initiale reste le prochain raccordement mobile. Ce lot ne signifie pas que toute la Tontine est terminée.
