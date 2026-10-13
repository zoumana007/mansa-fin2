# Plan du tour après remboursement — consentement v1

Décision produit validée : l'opérateur Mansa Control propose soit un report, soit
un montant réduit ; le groupe doit consentir et une nouvelle validation financière
est requise. Cette note ne remplace pas le cahier des charges officiel.

## Périmètre livré

Control affiche une position rapprochée : brut initial, principal effectivement
remboursé, brut restant et devise. La proposition est persistée séparément dans
une décision `REFUND_ROUND_REPLAN`. Elle ne modifie aucune cotisation historique,
écriture Ledger, ancienne préparation de distribution ni calendrier.

La conformité, MFA, l'indépendance de l'opérateur, son rôle GLOBAL courant et le
contexte pays/environnement protègent la proposition. Seuls les tours intégralement
collectés puis remboursés avec preuves PAID valides entrent dans ce parcours.
Une réserve orpheline, des fonds insuffisants pour les autres tours, un litige,
un incident, un bénéficiaire inéligible ou un tour payé bloque la proposition.
La réduction ne change pas la date ; le report exige une date future postérieure
à la date d'origine. Aucune dette supplémentaire ni avance Mansa n'est créée.

Le Client présente les deux montants, le remboursement, le choix et le motif dans
« Décisions du groupe », avec les composants existants. Le vote utilise une route
dédiée, MFA et l'empreinte du plan affiché. L'unanimité et l'électorat actif sont
figés ; les preuves financières sont revérifiées avant la dernière approbation.
Proposition, votes et résultat sont auditables ; les membres sont notifiés.
Une relecture Control rapproche une proposition incertaine sans la répéter.

## API

Sous `/v1/tontines/:reference` :

- `GET rounds/:number/refund-replan-preview` : position financière, conformité/MFA ;
- `GET rounds/:number/refund-replan` : dernier plan persistant, conformité/MFA ;
- `POST rounds/:number/refund-replans` : choix, motif, expiration et empreinte affichée ;
- `POST refund-replans/:decisionReference/votes` : vote propre d'un membre actif.

Les consultations privées ne sont pas mises en cache. Les transactions sont
sérialisables avec retry borné ; l'unicité SQL empêche deux propositions ouvertes
pour le même tour. L'API refuse d'activer ce parcours avant la migration additive
`20261220000000_protect_tontine_round_replans`. Celle-ci protège l'immutabilité
du plan et de l'électorat, les montants, l'unanimité et les votes terminaux.
Les anciens votes génériques ne peuvent approuver ce type de décision.

## Limite importante : consentement, pas application ni paiement

Mise à jour : la branche DEFER dispose désormais de son application contrôlée,
décrite dans [le lot report](tontine-deferred-round-v1.md). Après de nouvelles
revues, le plan passe en EXECUTED et le Client indique « Report appliqué — aucun
paiement ». Les paragraphes suivants décrivent l'étape de consentement initiale ;
la branche REDUCED_PAYOUT dispose maintenant d’une préparation persistante et
de deux nouvelles revues, décrites dans
[le lot préparation réduite](tontine-reduced-payout-preparation-v1.md).
Son [règlement Ledger et ses reçus](tontine-reduced-payout-settlement-v1.md) sont
désormais livrés, ainsi que son [panneau Control](tontine-reduced-payout-control-v1.md).

`APPROVED` signifie uniquement que le plan a obtenu l'accord unanime.
`executionAvailable: false`, `requiresNewPayoutReviews: true` : aucun report
effectif ni paiement réduit n'est encore exécuté. L'ancien gel de distribution
reste en place. La prochaine étape doit conserver/versionner la préparation
ancienne, recalculer le pricing sur le brut retenu, obtenir deux nouvelles revues
indépendantes, puis appliquer le plan et exécuter le Ledger atomiquement.
Réutiliser les anciens reviewers ou modifier leur snapshot serait incorrect.

Les tests applicatifs utilisent des doubles transactionnels ; les protections
SQL sont testées sur PostgreSQL temporaire isolé. Cela ne vaut pas validation
API/Prisma/Ledger ou native iOS/Android de bout en bout. Aucun aperçu, aucune
migration utilisateur/production et aucun mouvement de fonds réel n'est lancé.
Avant déploiement, drainer les anciennes instances : elles ne connaissent pas
encore ce nouveau type de décision et ses protections.
