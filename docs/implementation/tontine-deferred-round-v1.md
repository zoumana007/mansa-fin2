# Application contrôlée d'un report après remboursement

Ce lot applique uniquement la branche **report** du plan validé collectivement.
La branche montant réduit possède désormais sa propre préparation de distribution
versionnée, pricing, revues et règlement Ledger ; voir la qualification HTTP réduite.
Cette note ne modifie pas le
cahier des charges officiel et n'introduit aucune avance ni cotisation nouvelle.

## Fonctionnement livré

1. Un opérateur conformité indépendant relit le consentement DEFER approuvé.
2. Il prépare un dossier distinct de l'ancienne distribution, lié au plan et aux
   preuves financières. Les montants historiques ne changent pas.
3. Un autre agent conformité puis un agent fraude approuvent ce nouveau dossier.
   Maker, proposeur du plan et membres du groupe ne peuvent le revoir. Les anciens
   audits de distribution ne sont jamais utilisés comme approbations de ce report.
4. Un opérateur distinct, avec la permission critique `tontine.round.replan.apply`
   et MFA, confirme le dossier affiché. Le serveur revérifie preuves, fonds,
   unanimité, membres, droits courants, indépendance et nouvelle date future.
5. Une transaction sérialisable modifie date et fin de grâce en conservant la
   durée de grâce, maintient le tour BLOCKED, persiste APPLIED, consomme le plan
   en EXECUTED, audite et notifie les membres. Un échec annule tout.

Ce report ne poste aucune transaction Ledger, ne calcule aucun nouveau frais,
ne réduit pas le montant contractuel et ne réécrit ni snapshot de distribution
ni échéance de cotisation déjà collectée. La future distribution nécessite encore
un plan financier applicable ; l'ancienne préparation reste volontairement figée.
Les répétitions d'application relisent APPLIED sans déplacer à nouveau la date.
Le report respecte la chronologie des tours adjacents, comme le parcours existant
de changement d'échéance. Il ne permute pas implicitement les bénéficiaires.

## Control et API

Control conserve ses composants existants : consultation du plan, préparation,
revues indépendantes, confirmation de l'application et relecture serveur.
Une réponse incertaine bloque les mutations. La préparation peut être retrouvée
par référence de décision, sans connaître son identifiant après perte de réponse.
Un changement de session remonte le panneau et invalide son contenu.

Une intention de préparation, revue ou application est conservée en mémoire avant
le POST. Après une réponse incertaine, seules les lectures du dossier ou le lookup
par décision restent permis. Une absence, un état antérieur, un refus opposé à une
approbation demandée ou une preuve substituée ne libèrent pas cette quarantaine.
La relecture doit confirmer la même opération, référence, empreinte, dates et grâce.
La préparation est rapprochée de sa décision, de son tour et des dates consenties.
Cette protection est locale au panneau monté ; elle n'est pas une file persistante
sur disque et ne remplace pas les contrôles serveur après rechargement de page.

Sous `/v1/tontines/:reference` :

- GET/POST `refund-replans/:decision/deferred-application` : lookup/préparation conformité ;
- GET `deferred-applications/:reference/compliance|fraud|execution` : lecture selon rôle ;
- POST `deferred-applications/:reference/compliance-review|fraud-review` : nouvelles revues ;
- POST `deferred-applications/:reference/apply` : application du seul report.

Le Client distingue « Report appliqué — aucun paiement » du consentement.
Son calendrier existant lit la nouvelle date serveur après actualisation ; aucun
nouvel écran ni refonte visuelle n'est ajouté.
L'historique Client distingue la date proposée de la date appliquée, affiche un
consentement APPROVED comme non exécuté et ne demande plus de nouvelles validations
pour un report déjà EXECUTED. Le résumé rappelle alors l'absence de paiement et le
blocage de la distribution. Les dates du plan ne sont plus affichées deux fois dans
la même ligne de décision. Ces contrôles de présentation ne constituent pas une
validation interactive sur simulateur.
Lors de la confirmation d'un vote, une relecture peut déjà voir le plan EXECUTED
si les opérateurs ont appliqué la décision entre le POST et le GET. Le Client
accepte cette progression uniquement avec le même plan validé et son propre vote
persisté. Une empreinte substituée, un vote absent ou un état EXPIRED sont refusés.
Les tests de service relisent aussi les tours ; ils ne simulent pas les interactions
du calendrier natif ni un raccordement fournisseur.

## Migration et vérifications

La migration additive `20261221000000_add_tontine_deferred_round_applications`
crée le dossier avec preuves immuables, ordre et indépendance des revues,
unicité par décision et transition APPLIED liée à la modification réelle du tour.
Elle étend uniquement APPROVED → EXECUTED du consentement en exigeant une preuve
APPLIED correspondante ; les autres protections de consentement restent présentes.
La permission critique est enregistrée, jamais attribuée automatiquement.

Les tests couvrent moteur, rollback, reprise, contrats Control, MFA et protections
SQL sur un PostgreSQL temporaire privé. Les tests transactionnels unitaires
utilisent des doubles ; le parcours API/Prisma réel est désormais qualifié séparément
avec la chaîne complète des migrations, voir [la qualification HTTP du report](tontine-http-deferred-round-v1.md).
Les tests SQL ciblés utilisent toujours des tables parentes minimales. Ces preuves
ne remplacent pas une validation native. Aucun déploiement ni mouvement réel de fonds
n'est effectué ; aucune migration n'est appliquée à une base utilisateur.
Drainer les anciennes instances avant déploiement des nouvelles transitions.
