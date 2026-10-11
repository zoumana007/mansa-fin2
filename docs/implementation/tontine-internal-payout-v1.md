# Distribution interne des tours de tontine — v1

Cette note décrit l'implémentation, sans remplacer le cahier des charges officiel.
Les règles validées sont : frais déduits du brut du tour, puis répartition du net
selon les parts gelées ; deux validations internes distinctes avant distribution.

## Parcours et garanties

1. Avant activation, un agent autorisé configure explicitement une règle du
   Pricing Engine sur la version des règles (`payoutPolicyRef`). Aucun tarif
   gratuit ou compte de destination n'est inventé. Un changement nécessite une
   nouvelle version de règles et le parcours de consentement correspondant.
2. La demande de revue existante vérifie la collecte. Le créateur prépare ensuite
   une distribution persistante : montants, destinations, justificatifs de
   collecte et règles sont liés par une empreinte canonique SHA-256.
3. Un agent conformité, puis un agent fraude distinct approuvent. Le créateur,
   le préparateur et les bénéficiaires ne peuvent pas approuver leur distribution.
   Les permissions serveur et la MFA protègent ces opérations. Un refus bloque
   le tour ; aucun mécanisme automatique ne contourne ce refus.
4. Le créateur peut exécuter la distribution approuvée. Le serveur revérifie
   éligibilité, KYC, consentements, contexte de paiement, collecte Ledger réelle,
   solde disponible, indépendance des agents et preuves d'approbation.
5. Une seule transaction sérialisable comptabilise le débit de collecte, les
   crédits des bénéficiaires, frais, commissions et taxes ; elle persiste aussi
   confirmations, preuves documentaires, audits et notifications. Tout échec
   annule l'ensemble. Les conflits de sérialisation sont retentés au plus trois fois.

La clé d'idempotence et l'unicité par tour empêchent une seconde distribution.
Les montants utilisent des entiers exacts ; une répartition indivisible est refusée
plutôt qu'arrondie selon une politique non validée. Le premier `receivedTurnAt`
est conservé lorsqu'un membre reçoit plusieurs parts. Une incidentologie décès
non rejetée bloque cette distribution standard : la succession exige son propre
workflow, elle n'est pas simulée par un paiement au membre décédé.

## API

Sous `/v1/tontines/:publicReference` :

- `POST payout-pricing` : configuration interne conformité + MFA.
- `POST rounds/:number/payout-prepare` : préparation par le créateur + MFA.
- `POST rounds/:number/payout-compliance-review` : conformité + MFA.
- `POST rounds/:number/payout-fraud-review` : fraude + MFA.
- `POST rounds/:number/payout-execute` : exécution par le créateur + MFA.
- `GET payouts` : historique compact réservé aux membres autorisés, maximum 100.
- `GET rounds/:number/payout-receipt` : preuve propre au bénéficiaire authentifié.
- `GET rounds/:number/payout-receipt/pdf` : reçu PDF privé, vérifié contre la
  distribution payée, servi en pièce jointe avec cache désactivé.

Les réponses publiques ne divulguent pas les comptes Ledger des autres personnes.
Le client ne soumet aucun montant ni destination pour cette distribution.
Les fonctions API mobiles sont ajoutées ; aucun écran mobile n'est modifié dans ce lot.

## Migration et limites de livraison

`20261213000000_add_tontine_payout_execution` ajoute la préparation persistante,
les références uniques, les contraintes de double validation et le verrouillage
SQL du snapshot ainsi que des distributions payées. Ne pas appliquer à une base
utilisateur/production pour réaliser des tests. Une base PostgreSQL dédiée doit
valider les migrations, triggers, contraintes et courses concurrentes réelles.

Les tests applicatifs utilisent des doubles transactionnels. Un test complémentaire
exécute désormais la migration de distribution sur une instance PostgreSQL privée
temporaire : contraintes de double approbation et de preuve de paiement, immutabilité
du snapshot et des distributions payées, rollback, deux demandes concurrentes,
unicité du tour et clés étrangères. Il utilise des tables référencées minimales :
il ne valide pas toute la chaîne de migrations Prisma ni le service Ledger complet.
Aucun déploiement ni mouvement de fonds réel n'est effectué.

Depuis la racine, avec `initdb`, `pg_ctl` et `psql` disponibles :

```sh
RUN_TONTINE_POSTGRES_TEST=1 node --test tests/tontine-payout-postgres.test.mjs
```

Le test ne lit pas `DATABASE_URL`, n'utilise aucune base existante et n'écoute pas
sur TCP. Son répertoire privé, son socket et son cluster sont nettoyés à la fin.
Sans activation explicite, il est ignoré plutôt que de lancer PostgreSQL en arrière-plan.

Les reçus persistés sont des preuves JSON consultables. Un rendu PDF à la demande
est disponible pour leur bénéficiaire, sans réécrire le snapshot ni inventer une
facture fiscale. Le contrôle vérifie empreintes, Ledger, date de paiement, contexte,
brut/frais/taxes/net et part reçue contre la préparation payée. Les documents retirés,
remplacés, expirés ou invalides ne peuvent pas être téléchargés.

Le service mobile de téléchargement/partage est prêt et mutualisé avec celui des
factures d'abonnement : stockage privé, Bearer en en-tête, contrôle HTTP/type/signature
PDF et nettoyage du seul essai échoué. Son raccordement au bouton dans l'écran
Tontine reste à valider lors du lot UI : aucun écran n'est modifié ici.
La persistance d'un artefact dans le stockage documentaire/versionné n'est pas
implémentée par ce rendu à la demande ; le statut historique `GENERATING` n'est pas
abusivement transformé en `AVAILABLE`. Aucun test natif iOS/Android réel n'est revendiqué.
Cette version couvre uniquement les wallets Mansa internes, pas les rails externes,
les versements successoraux ni la résolution/réouverture d'une distribution bloquée.
Les groupes déjà actifs sans politique tarifaire configurée restent bloqués jusqu'à
un parcours versionné et consenti ; aucune modification directe en base n'est proposée.
