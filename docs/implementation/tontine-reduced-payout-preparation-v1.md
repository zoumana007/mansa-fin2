# Versement réduit après remboursement — préparation et revues v1

Cette note d’implémentation complète la décision produit validée et ne remplace
aucun document officiel. Ce lot couvre la préparation persistante et ses nouvelles
revues, **pas l’exécution financière**.

Mise à jour : le règlement interne atomique et ses reçus sont maintenant décrits
dans [le lot règlement réduit](tontine-reduced-payout-settlement-v1.md). Les états
du dossier restent distincts de sa preuve de paiement.

## Préparation distincte et versionnée

`TontineReducedPayoutPreparation` conserve une nouvelle référence `tnrp_`, un
snapshot v1 et une empreinte SHA-256. Le consentement `REFUND_ROUND_REPLAN`, son
électorat unanime, les remboursements rapprochés et le dossier initial restent
inchangés. La nouvelle préparation conserve la référence, l’empreinte et le statut
du dossier initial lorsqu’il existe ; elle ne copie pas ses approbations.

Le brut retenu est celui du plan consenti, calculé à partir du principal réellement
remboursé. Les frais, taxes, commissions et allocations du net sont recalculés via
les mêmes contrôles tarifaires et bénéficiaires que la distribution interne
existante. Aucun tarif gratuit, destinataire, compte ni arrondi n’est inventé.
Une répartition impossible dans l’unité monétaire est refusée. Les montants sont
bornés à la capacité BIGINT signée du Ledger PostgreSQL.

La préparation utilise la transaction sérialisable de son appelant : les preuves
de collecte, remboursements, protection des autres tours, KYC, wallets, règles et
pricing sont lues dans cette transaction. Un groupe suspendu, un tour non arrivé
à échéance, un litige ou un incident non résolu bloque ce parcours standard.

## Deux nouvelles revues

La conformité puis la fraude examinent ce dossier, avec permissions GLOBAL
courantes, pays/environnement, utilisateur actif et MFA. Le préparateur, le
proposant et les membres ne peuvent pas approuver. Les deux reviewers sont
distincts. Un agent ayant revu le dossier ancien n’est pas automatiquement exclu,
mais **son ancienne approbation ne vaut jamais nouvelle approbation**.

Chaque approbation recontrôle le consentement et la position financière, puis
recalcule le devis. Un changement de bénéficiaire, wallet, comptes de frais,
version tarifaire, montant ou dossier initial bloque l’approbation. Avant la
revue fraude, le rôle conformité doit toujours être valide et l’audit de sa
nouvelle approbation doit lier la référence et l’empreinte de ce dossier.
Le refus reste possible lorsque les preuves financières sont devenues obsolètes ;
il est terminal et ne déplace aucun fonds.

Les CAS, la sérialisation et l’unicité par décision empêchent deux créations ou
deux revues concurrentes. Un rejeu du même préparateur et du même consentement
retourne le dossier existant sans le recalculer ni remplacer le snapshot. Une
consultation par décision permet de rapprocher un POST dont la réponse a été
perdue. Les réponses excluent les identifiants de wallets, utilisateurs et comptes
Ledger ; les allocations publiques conservent seulement membre, pourcentage et
montant.

## API privée

Sous `/v1/tontines/:reference` :

- `GET/POST refund-replans/:decision/reduced-preparation` : consultation/préparation,
  permission conformité ;
- `GET reduced-preparations/:preparation/compliance` : lecture conformité ;
- `GET reduced-preparations/:preparation/fraud` : lecture fraude ;
- `POST reduced-preparations/:preparation/compliance-review` : nouvelle revue conformité ;
- `POST reduced-preparations/:preparation/fraud-review` : nouvelle revue fraude.

Les POST exigent le contexte, un motif et l’empreinte affichée ; les revues ajoutent
`approve`. Les routes sont authentifiées, MFA et `private, no-store`.
`APPROVED` signifie ici « dossier revu », non « payé » : `executionAvailable: false`
et `moneyMoved: false`. Aucune route d’exécution n’est introduite.

## Migration et preuves

La migration additive `20261222000000_add_tontine_reduced_payout_preparations`
ajoute le modèle, les clés étrangères, l’unicité et les protections SQL : création
sans reviewers, revues séquentielles, indépendance, snapshot immuable, sommes et
parts équilibrées, liaison au plan approuvé et dossier initial inchangé. Les
dossiers approuvés/refusés ne peuvent être réécrits ni supprimés. Le service
refuse de fonctionner avant la présence du guard SQL.

Les tests applicatifs utilisent des doubles transactionnels ; les tests SQL
appliquent les migrations concernées à un PostgreSQL temporaire privé avec tables
parentes minimales. Cela **ne valide pas** toute la chaîne historique des
migrations ni un parcours API/Prisma/Ledger ou iOS/Android de bout en bout.
Aucune migration utilisateur/production, aucun aperçu et aucun fonds réel ne sont
utilisés. Le cahier des charges officiel et les écrans ne sont pas modifiés.

## Travail restant

Le règlement réduit atomique, son contrôle anti-double paiement avec le dossier
initial, la consommation du consentement et les reçus réduits sont livrés dans
le lot complémentaire ci-dessus.
Le gel existant de la distribution initiale après remboursement reste actif.
Le [panneau Mansa Control](tontine-reduced-payout-control-v1.md) est désormais raccordé, avec préparation, nouvelles revues et exécution séparées. Un dossier dont
le devis est devenu obsolète est bloqué : ce lot n’introduit pas de réouverture
ou de substitution automatique d’une préparation approuvée.
