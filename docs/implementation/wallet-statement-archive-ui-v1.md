# Archivage privé dans Mes documents — intégration validée

Ajout visuel autorisé par l'utilisateur le 19 octobre 2026 : action d'archivage
près des téléchargements PDF/CSV, sans refonte de la disposition ni des styles.

## Comportement

- Dans la confirmation d'une demande, le bouton utilise le flux persistant
  existant. Une erreur conserve le relevé et sa clé de demande.
- Dans le détail documentaire, une confirmation locale correspondante est
  réutilisée. Sinon, une lecture authentifiée vérifie d'abord référence, identité,
  période, pays, devise et cycle de vie du document sélectionné. Les lignes
  financières de cette réponse ne sont pas transmises aux composants.
- L'archivage ne part qu'après appui. Aucun lancement au montage, à la restauration
  ou lors de l'ouverture d'un document.
- Pendant l'opération, les actions concurrentes sont bloquées. Les réponses
  devenues périmées après changement de contexte ne remplacent pas la sélection.
- Après confirmation serveur, les métadonnées et la liste sont actualisées ; un
  message précise que la copie reste privée, non signée et non officielle.
- Une version privée déjà archivée propose « Vérifier l'archive privée » et repasse
  par la vérification serveur, sans déduire la disponibilité du seul état local.

Les composants ActionButton et les styles existants sont conservés. La revue React
a guidé les gardes d'événement, l'exclusion des doubles appuis, l'invalidation des
réponses périmées et l'annonce accessible du résultat.

## Vérifications

- 376 tests Client réussis, dont cinq nouveaux tests de sélection/archivage et de
  contrat d'intégration UI. Ces tests ne sont pas une exécution visuelle native.
- TypeScript Client, ESLint ciblé et contrôle du diff validés.
- 16 contrôles du dépôt et de sécurité réussis.
- Export de production iOS Expo réussi : 1 238 modules, bundle Hermes produit dans
  un répertoire temporaire de qualification. Ce n'est pas une compilation Xcode,
  une installation sur appareil ni une validation visuelle.

Aucun simulateur, aperçu, fournisseur réel, migration utilisateur ou déploiement
lancé. Le serveur doit disposer de sa migration et de son stockage privé configuré
pour confirmer l'archivage ; leur absence produit une erreur réelle, pas un faux
succès. Les dépendances et le bundle temporaires sont nettoyés après vérification.
