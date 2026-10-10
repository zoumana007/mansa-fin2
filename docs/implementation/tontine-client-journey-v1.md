# Tontine — parcours Client initial

Entrée dédiée dans Finances, sans ajouter de sixième espace ni modifier les autres écrans. Surfaces graphite compactes, accent Finance discret, commandes accessibles et composants de pression respectant la réduction des animations.

Le parcours couvre la liste réelle et les invitations, le calendrier persistant, les parts et leurs répartitions, les cotisations personnelles, les règles et leur acceptation, la préparation des distributions, leur confirmation et le reçu personnel avec téléchargement PDF. Les six ressources du détail sont chargées en parallèle. Les données ne sont pas remplacées par des montants fictifs.

Une cotisation est préparée avec une clé d’idempotence, puis ses frais enregistrés sont présentés avant une confirmation distincte du débit. Les réponses de succès sont contrôlées ; une réponse incomplète ne devient pas un paiement affiché comme réussi. Les actions sont verrouillées contre les doubles appuis et désactivées hors connexion. Les contrôles indépendants de conformité et de fraude restent côté serveur, sans bouton d’approbation client.

Le calendrier et les pourcentages viennent du backend existant. Le reçu est privé et téléchargé par le service existant. Seul le portefeuille source de la cotisation du membre connecté est ajouté à sa réponse personnelle ; aucune migration n’est nécessaire.

## Limites explicites

Ce document décrit le parcours initial, et non toute l’interface Tontine. Les lots suivants ont raccordé la création guidée, les invitations/démarrage, la proposition de parts, l’ordre initial par parts, les permutations et la gouvernance collective ; leurs périmètres et vérifications sont décrits dans les documents d’implémentation dédiés. Succession, litiges et sorties/remplacements restent des parcours distincts à raccorder côté Client. Les validations automatiques ne remplacent pas la validation visuelle sur appareil. Aucun simulateur ni déploiement de production n’est lancé dans ce lot. La documentation officielle reste inchangée.

## Vérifications

TypeScript mobile et API, ESLint des fichiers du parcours, build NestJS et exports Expo Android/iOS. Suite Tontine backend : 202 tests existants, plus un test du périmètre personnel du portefeuille source. Suite mobile ciblée : 29 tests, dont chargement parallèle, refus des succès incomplets, double appui, montants entiers et téléchargement privé du PDF. Ces tests ne sont pas un test E2E sur appareil avec une base de production.
