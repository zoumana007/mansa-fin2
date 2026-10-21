# Mes documents : reprise et abandon explicites

Raccordement visuel validé par l'utilisateur, limité au panneau existant de
création de relevé dans Mes documents. Pas de refonte, nouvel espace ou modification
d'un autre écran. Composants, styles, téléchargements et archivage sont conservés.

## Comportement

- Sans demande : choix des dates et création habituels.
- Demande non confirmée : « Réessayer » reprend uniquement l'intention persistée,
  sans nouvelle clé ni nouvelle période. Si le stockage ne contient aucune demande,
  le formulaire revient à la saisie sans création automatique.
- « Abandonner la demande » ouvre une alerte native avec conservation/abandon.
  Annuler ou fermer l'alerte n'appelle pas le serveur.
- Après acceptation, le [contrat terminal](wallet-statement-abandonment-v1.md)
  arbitre la demande. Un relevé déjà créé est conservé, sa confirmation est
  enregistrée et la liste/détail sont actualisés par le raccordement existant.
  Un abandon confirmé libère le formulaire ; une erreur conserve la demande.
- L'alerte précise qu'aucun mouvement d'argent n'est annulé. Le relevé reste une
  copie privée non signée, pas une attestation officielle.

Les boutons sont bloqués pendant une opération ou une confirmation ouverte. Les
callbacks natifs sont à usage unique, liés à la session et au montage courants.
Une ancienne acceptation/fermeture ne peut agir sur une nouvelle session ou
fermer une autre confirmation. Aucun abandon/rejeu n'est lancé par un effet.
Les messages de résultat utilisent l'annonce accessible existante.

## Vérification

402 tests Client réussis : quatre nouveaux tests de confirmation/raccordement,
plus les tests existants du transport et de la persistance. Annulation, fermeture,
double acceptation, invalidation de session et conservation du document sont
couverts. TypeScript, ESLint ciblé et 16 contrôles racine/sécurité réussis.

La revue React a guidé les gardes synchrones par références et l'invalidation des
callbacks ; aucun changement de bibliothèque UI. La qualification inclut une
compilation Expo iOS sans ouverture de simulateur. Elle ne remplace pas un essai
tactile/VoiceOver sur téléphone. Aucun déploiement ni migration utilisateur.
Les dépendances et l'export temporaires sont nettoyés après livraison.
