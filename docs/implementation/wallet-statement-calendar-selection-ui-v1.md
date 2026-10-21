# Mes documents : sélection des périodes du compte

> Suite : les [nouveaux modèles d'export](wallet-calendar-exports-v1.md) ajoutent
> la période locale ; les horaires de mouvements restent UTC et les archives historiques inchangées.

Lot visuel validé par l'utilisateur, limité au panneau de création existant.
Aucun autre écran, fournisseur, rôle ou schéma n'est modifié.

## Parcours

Six choix compacts : Jour, Semaine, Mois, Trimestre, Année et Dates personnalisées.
Les presets utilisent une date comprise dans la période ; le mode personnalisé
demande deux dates, avec fin exclue. La semaine est ISO, du lundi au lundi.

1. Choix du type et des dates via le calendrier natif existant.
2. « Vérifier la période » appelle la résolution propriétaire sur le serveur.
   L'écran affiche les dates civiles et le fuseau effectivement retournés. Cette
   étape ne crée ni relevé, ni clé d'idempotence, ni intention persistante.
3. Un second appui, « Créer la copie privée », conserve l'intention calendaire,
   sa révision et les bornes UTC dans le flux durable avant l'appel de création.

Le téléphone fournit uniquement les dates civiles affichées par son calendrier :
il ne calcule pas les décalages du fuseau du compte. Le fuseau n'est pas déduit du
pays, de la langue ou du téléphone. Une période en cours n'est pas tronquée ; le
serveur impose une période terminée et la limite de 366 × 24 heures.

Modifier la sélection invalide la vérification précédente. Les entrées sont
bloquées pendant une opération et les réponses d'une ancienne session sont
ignorées. Une demande persistée ne réaffiche pas les choix modifiables : sa reprise
réutilise les mêmes bornes, fuseau, révision et clé, sans nouvelle résolution.
Les anciennes demandes sans contexte restent présentées explicitement comme UTC.
Un conflit de politique conserve la demande et les actions de reprise/abandon
explicites du lot précédent.

## Présentation et limites

Composants et tokens Mansa existants, sélection sobre, boutons radio accessibles,
cibles de 48 points et annonce du résultat. La revue React a guidé les gardes
synchrones et l'invalidation des résultats ; aucune nouvelle bibliothèque UI.
Les modèles PDF/CSV historiques restent en UTC, ce que le panneau indique.
Aucune émission officielle ni personnalisation Control n'est introduite.

## Vérification

411 tests Client réussis, dont cinq nouveaux tests : six mappings civils, bornes
personnalisées, résumé historique, vérification sans clé puis reprise d'une journée
de 23 heures, et raccordement accessible sans résolution automatique. TypeScript,
ESLint ciblé, 16 contrôles racine/sécurité et revue du diff réussis.
Export Expo iOS réussi sans simulateur : 1 242 modules. Les tests de raccordement
inspectent le code et les tests de flux utilisent des réponses synthétiques ; ils
ne remplacent pas une validation tactile/VoiceOver et visuelle sur appareil.

Pas de nouvelle campagne PostgreSQL : serveur et migrations inchangés, qualifiés
dans les lots antérieurs. Pas de déploiement. Dépendances et export de vérification
nettoyés après livraison, fichiers locaux préexistants conservés.
