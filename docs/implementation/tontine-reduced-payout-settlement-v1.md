# Versement réduit — règlement interne atomique v1

Cette note décrit la suite du dossier réduit et ne modifie pas le cahier des
charges officiel. Le lot ajoute le règlement Ledger, ses preuves persistantes et
ses reçus ; son [panneau Mansa Control](tontine-reduced-payout-control-v1.md) est désormais raccordé.

## Parcours financier

Un agent disposant de `tontine.payout.reduced.execute`, avec MFA, rôle GLOBAL
courant et contexte pays/environnement, confirme l’empreinte affichée du dossier.
Cette permission critique est enregistrée par migration, jamais attribuée
automatiquement. Le préparateur, le proposant, les membres et les deux reviewers
ne peuvent pas exécuter ce nouveau paiement.

Dans une seule transaction sérialisable avec retry borné :

1. vérifier le dossier approuvé et l’empreinte confirmée ;
2. vérifier le consentement unanime et les remboursements effectivement réglés ;
3. recontrôler les fonds et préserver les engagements des autres tours ;
4. recalculer le devis et les destinations, sans modifier le snapshot ;
5. revalider les permissions des reviewers et leurs nouvelles approbations liées
   à ce dossier et cette empreinte ;
6. prendre le tour par CAS, puis comptabiliser le brut réduit : débit de collecte,
   crédits des parts du net, frais, commission et taxe ;
7. marquer le tour payé, créer la preuve `TontineReducedPayoutSettlement` et passer
   le consentement en `EXECUTED` ;
8. préserver le premier `receivedTurnAt`, créer les reçus privés, leurs audits et
   les notifications des bénéficiaires ;
9. relire et rapprocher les écritures POSTED avant de répondre.

La clé d’idempotence dépend de la référence du dossier. Un rejeu confirmé relit
la preuve payée sans reprendre le pricing, sans nouveau débit ni nouveau reçu.
Tout échec du Ledger, du CAS, du consentement, du membre, du document, de l’audit
ou de la notification annule l’ensemble. Il n’existe pas de paiement externe,
d’avance Mansa ou de règlement successoral dans ce parcours.

## Conservation et anti-double paiement

Le dossier initial et ses approbations restent historiques. Le dossier réduit
reste lui aussi un snapshot approuvé immuable : le règlement payé est un objet
distinct, unique par dossier, tour et transaction Ledger. Les montants historiques
`expectedGrossAmount` et `confirmedGrossAmount` ne sont pas réduits en base.

La migration additive `20261223000000_add_tontine_reduced_payout_settlements`
protège ces liens et rapproche réellement les écritures : référence, acteur,
type, statut POSTED, date effective, contexte et ensemble exact des débits/crédits.
Les contrôles différés exigent que preuve payée, tour PAID et consentement EXECUTED
soient présents au même commit ; un statut PROCESSING/PAID isolé est refusé.
Le chemin initial verrouille le même tour et refuse un nouveau paiement après
l’approbation de sa préparation réduite. Après règlement, le tour et l’ancienne
préparation ne peuvent plus être réécrits ou supprimés via ces objets.

La projection des engagements conserve les remboursements historiques d’un tour
réduit payé **uniquement** avec une préparation immuable, un consentement exécuté,
un total de principal rapproché et un versement réduit Ledger réellement vérifié.
Les remboursements encore RESERVED, les preuves absentes ou les écritures
divergentes restent bloquants. Cette projection ne modifie aucune cotisation et
ne recrée aucun solde ; elle évite de bloquer artificiellement les tours suivants.

## Consultation et reçus

Les routes existantes `GET payouts`, `GET rounds/:number/payout-receipt` et leur
variante `/pdf` incluent maintenant les versements réduits confirmés. L’historique
conserve le dossier initial et le nouveau règlement, triés ensemble et bornés à
100 ; seuls les membres autorisés peuvent le consulter. Le reçu reste propre à
son bénéficiaire, même si les parts du tour sont partagées.

Le snapshot du reçu conserve brut réduit, frais, taxes, net, pourcentage, montant
reçu, transaction/date, dossier/empreinte, brut initial et principal remboursé.
Il est rapproché du règlement et de la part authentifiée avant restitution.
Le PDF utilise le rendu existant : aucun nouveau modèle visuel ni numéro fiscal
n’est inventé. Le document JSON reste `GENERATING` tant qu’un artefact documentaire
versionné n’est pas effectivement stocké ; le PDF à la demande ne le transforme
pas artificiellement en `AVAILABLE`.

Les consultations historiques des anciennes distributions restent compatibles
si la nouvelle migration n’est pas encore présente. Le nouveau règlement, lui,
refuse de démarrer sans sa protection SQL.

## API supplémentaire

Sous `/v1/tontines/:reference/reduced-preparations/:preparation` :

- `GET execution` : preuve de paiement ou état du dossier, permission d’exécution ;
- `POST execute` : empreinte, motif et contexte, permission d’exécution + MFA ;
- `GET receipt` et `GET receipt/pdf` : justificatif propre au bénéficiaire connecté.

Toutes les réponses sont privées et non mises en cache ; le PDF est une pièce
jointe binaire `application/pdf` avec `nosniff`. Le Client distingue désormais
« Versement réduit effectué » et « Report appliqué — aucun paiement ». Aucune
disposition, couleur, animation ou navigation d’écran n’est modifiée.

## Vérifications et limites

Les tests applicatifs emploient des doubles transactionnels et contrôlent les
rejeux, montants/parts, permissions, audits, documents et rollbacks. PostgreSQL
temporaire vérifie les contraintes et l’atomicité SQL sur les migrations ciblées
avec tables parentes minimales. Cela ne remplace pas la validation de toute la
chaîne historique des migrations ni un test API/Prisma/Ledger ou natif de bout
en bout. Aucun fonds réel, aperçu, migration utilisateur ou déploiement n’est lancé.

Avant déploiement, appliquer les migrations dans l’environnement prévu avec les
anciennes instances drainées et les droits opérateurs explicitement attribués.
Restent notamment la validation E2E réelle, la validation native des parcours, les
rails externes et les cas financiers complexes/successoraux déjà identifiés.
