# Téléchargement documentaire : intention figée

Correction préventive du transport Client partagé des copies privées PDF/CSV.
Aucun écran, parcours métier, modèle documentaire, fournisseur ou schéma ne change.

## Défaut corrigé

Le transport validait l'URL, puis relisait l'objet fourni par l'appelant après
plusieurs attentes asynchrones. Un objet modifié pendant ces attentes pouvait
changer l'adresse effectivement téléchargée, le nom de fichier, le format ou le
titre de partage. La session et le dossier pouvaient aussi être relus avec des
valeurs différentes. Aucun incident réel ni fuite observée n'est établi ici.

Les champs connus sont désormais copiés et figés avant le premier `await`.
L'autorisation et le dossier initial sont capturés au même moment. Validation,
téléchargement, contrôle du format et partage utilisent ces mêmes valeurs.
L'adaptateur natif fige aussi le format utilisé pour le MIME/UTI du partage.
Aucun token n'est ajouté au stockage ou à l'URL.

Les contrôles existants de destination, statut, taille maximale, longueur et
préfixe sont conservés. Un échec nettoie uniquement le dossier capturé pour cette
tentative. Une réussite conserve le fichier et son URI, conformément au contrat
de téléchargement existant : ce lot ne supprime pas les documents de l'utilisateur
et n'introduit aucune nouvelle politique de rétention ou d'annulation de session.

## Vérification

- 406 tests Client réussis, dont quatre nouveaux tests.
- Mutations à cinq étapes pour PDF et CSV : disponibilité du partage, création du
  dossier, téléchargement, contrôle de taille et lecture du préfixe.
- Tentative de substitution PDF/CSV refusée ; nettoyage après échec et nouvelle
  tentative saine ; raccordement MIME/UTI natif contrôlé.
- TypeScript Client, ESLint ciblé, 16 contrôles racine/sécurité et revue du diff réussis.

Les tests utilisent un adaptateur appareil synthétique : pas d'essai natif tactile,
de nouvel export Expo, de simulateur ou de déploiement pour ce lot. Les dépendances
installées pour vérifier le code sont retirées après livraison ; les fichiers
locaux préexistants sont préservés.
