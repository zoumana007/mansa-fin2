# Tontine Client — création d’un brouillon

## Parcours raccordé

Finances → Tontine → Créer une tontine. Six étapes : groupe, cotisation, calendrier, participation, protection et récapitulatif. Le parcours conserve les cinq espaces principaux et ne modifie pas leurs autres écrans.

Nom, description, type et effectifs sont renseignés avant la cotisation par part. Pays, devise et environnement viennent du portefeuille authentifié, actif et vérifié par l’API.

Le calendrier utilise les sélecteurs natifs de date et d’heure, avec une échéance UTC explicitement indiquée. Délai de grâce et ordre de passage précèdent les politiques de parts multiples/partagées, de décès et de gouvernance. Le récapitulatif expose ces choix avant confirmation. Toute édition invalide cette confirmation.

La version initiale `group-rules-v1` désigne les règles du groupe, pas une acceptation des conditions générales Mansa. Le créateur reste membre en attente d’acceptation. Aucun débit, démarrage, vote ou consentement d’un autre membre n’est simulé.

Tours et montant brut définitifs dépendent des parts actives, pas du nombre de membres visé. Aucun tarif nul ou montant collecté fictif n’est affiché. Les frais sont résolus par les parcours tarifaires existants avant activation et paiement. Calendrier et règles personnalisés ne sont pas proposés sans moteur serveur correspondant.

## Reprise et sécurité

Le client envoie une clé aléatoire stable et fige le contenu d’une tentative. Une erreur réseau, une réponse incomplète ou une synchronisation échouée conserve cette demande pour un nouvel essai. Un rejet explicite de validation 400/422 autorise la correction des champs. La navigation vers le détail attend que la référence créée soit retrouvée dans la liste personnelle du serveur.

Le serveur dérive une référence unique du créateur et de la clé ; il conserve une empreinte canonique des règles dans l’audit existant, jamais la clé brute. Même clé et mêmes règles retrouvent la même ressource, y compris après la date de début. Une règle différente avec la même clé est refusée. Les conflits de concurrence sont réconciliés avec contrôle de l’empreinte. La contrainte unique existante est réutilisée : aucune migration ni modification du Ledger.

Les appels historiques sans clé restent compatibles et ne bénéficient pas de cette reprise. La clé du formulaire courant reste en mémoire : fermer complètement l’assistant ou l’application n’est pas une reprise persistante locale. Après une réponse incertaine, le client est invité à synchroniser la même demande, pas à créer un autre groupe.

## Qualité et limites

Surfaces graphite compactes, CTA blanc, accent Finance discret, champs nommés, clavier adapté, commandes natives et respect de la réduction des animations. La revue React a guidé la remise à zéro lors d’un changement de session/portefeuille et le refus de naviguer sur une réponse tardive hors contexte.

Tests : validation, précision monétaire, dates invalides, politiques, contexte portefeuille, rejeu, concurrence simulée, changement de règles et séparation des créateurs. TypeScript, ESLint, build API et exports Android/iOS complètent ces tests. Ce n’est pas un test E2E sur appareil ni une preuve de concurrence contre une base de production. La validation visuelle sur appareil reste nécessaire.

Restent notamment l’édition des participants/parts, les invitations émises, la préparation et l’activation depuis le mobile, ainsi que gouvernance, succession, sorties et litiges. Les autorisations réglementaires et feature flags pays doivent être validés globalement avant production.

Références de conception : [saisie guidée Apple](https://developer.apple.com/design/human-interface-guidelines/entering-data), [groupes Revolut](https://help.revolut.com/en-IE/help/transfers/group-bills/question-group-bills/). Group Bills est un outil de dépenses partagées, pas une tontine : les règles Mansa restent la référence fonctionnelle.
