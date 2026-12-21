# 10.4 — socle P2 additif

## État

La validation, l’empreinte, la table et l’exécuteur transactionnel sont préparés.
Les routes POST /v1/payments/internal, POST /v1/payments/qr et
POST /v1/transfers/mansa et l’acceptation client
POST /v1/transfers/payment-requests/:publicReference/accept sont raccordées,
ainsi que POST /v1/savings/:vaultId/fund et /withdraw.
Les routes de cotisation tontine initiate et settle sont également raccordées.
Les routes de dépôts et retraits agents sont raccordées au même registre.
L’envoi de collecte d’une part de dépense est également raccordé ; les onze
routes de l’inventaire initial utilisent maintenant le registre générique.
Pas de garantie globale à ce stade.

## Raccordement du transfert initial

createMansaIdempotent exige une clé d’en-tête égale à la clé métier. Le traitement
est extrait dans createMansaWithClient : paiement, écritures comptables, reçu,
audit et notifications utilisent la même transaction Serializable que le registre.
Les anciennes méthodes restent disponibles pour les appelants internes et la
reconfirmation en revue, qui n’est pas raccordée à ce nouveau contrat.

Le mobile transmet la clé sur la création initiale ; réconciliation et
reconfirmation gardent leurs routes existantes. Les champs optionnels absents
matérialisés en undefined par Nest sont exclus de l’empreinte au niveau du DTO,
sans rendre le canoniseur générique permissif.

Vérifications : tests d’en-tête et de DTO, atomicité/revue existantes, tests mobile,
puis pilote HTTP PostgreSQL réussi (400 sans en-tête, cinq rejeux identiques,
409 pour montant modifié et panne après écriture comptable avec rollback).
La charge de 100 transferts sur le service raccordé est vérifiée : devis
préalable autorisé sans frais dans la fixture, 100 clés distinctes tentant
chacune de dépenser tout le solde entier disponible, un seul transfert et
paiement complétés avec reçu, solde final non négatif, crédit bénéficiaire
unique et écritures équilibrées. Les autres appels sont refusés par conflit
ou insuffisance de solde. Le rejeu de la clé gagnante ne débite pas de nouveau.
Ce scénario PostgreSQL ne traverse pas le limiteur HTTP.
Les états de revue sont vérifiés en HTTP : création UNDER_REVIEW sans paiement,
cinq rejeux identiques sans second dossier ; refus d’approbation par le client,
puis approbation par une session de test habilitée avec MFA. La création rejouée
renvoie encore la réponse initiale UNDER_REVIEW, tandis que la réconciliation
retourne l’état courant PENDING_CONFIRMATION. Aucun mouvement de solde, paiement
ou reçu ; un audit de mise en revue et un audit d’approbation.
La règle P2P de la fixture est restaurée. Cela ne couvre pas la reconfirmation
financière après approbation.

La reprise HTTP après panne injectée du transfert est vérifiée : après exception
postérieure au posting Payment/Ledger, aucune réservation générique ne subsiste.
La requête initiale de 125 XOF et sa clé réussissent ensuite, cinq rejeux donnent
la même réponse, la réconciliation retrouve le même transfert complété, et la
base contient un seul transfert, paiement et posting pour cette clé. Les deux
soldes correspondent à un seul transfert. Ce test n’arrête pas le processus :
il ne remplace pas un essai de crash réel et de reprise après redémarrage.

## Raccordement QR

Le contrôleur QR exige la même clé dans le corps et l’en-tête. Le mobile
qr-payment.ts transmet cette clé ; sa réconciliation reste inchangée.
createQrWithClient partage la transaction Serializable du registre sans
transaction imbriquée. La recherche d’un paiement historique demeure disponible
dans ce client, avant le refus d’un QR expiré ou consommé.

Le pilote PostgreSQL HTTP a confirmé : 400 sans en-tête, deux clés concurrentes
sur le même QR donnant 201/409, cinq rejeux identiques de la réponse gagnante,
409 pour une description différente, un seul paiement et un seul reçu lié.
Tests ciblés : quatre serveur et huit mobile réussis.
La panne spécifique au QR est également vérifiée : exception lors de la
mémorisation de la réponse, solde inchangé, QR encore actif et non consommé,
aucun paiement, aucune transaction ledger et aucune réservation pour la clé.
Après retrait de l’injection, le même QR et la même clé réussissent ; reçu lié,
consommation du QR et débit unique sont confirmés. Un rejeu ne débite pas à nouveau.
Ce n’est pas un arrêt réel du processus.

Le pilote PostgreSQL confirme aussi 100 appels simultanés du service QR, même
QR à usage unique et clés distinctes : un seul succès, les autres en conflit,
un paiement complété avec reçu lié, QR consommé par ce paiement, débit exact
unique et écritures équilibrées. Le rejeu de la clé gagnante renvoie sa réponse
sans nouveau débit. Cette épreuve contourne uniquement le transport HTTP et
son limiteur, pas les transactions métier.

Un second scénario vérifié utilise 100 QR distincts du même marchand et le même
payeur. Chaque QR demande tout le solde entier disponible. Un paiement aboutit,
les autres sont refusés par conflit ou insuffisance de solde, 99 QR restent
actifs. Solde exact non négatif, crédit bénéficiaire unique, reçu lié et
équilibre des écritures sont confirmés. Ce scénario passe aussi par le service
et non par le transport HTTP.

Cette relance a révélé un conflit brut PostgreSQL 40001 non reconnu lors des
100 paiements internes. Le helper reconnaît désormais les erreurs Prisma P2010
portant ce code SQL (directement ou via driverAdapterError). Deux tests ciblés
ont échoué avant correction puis réussi ; ils vérifient les reprises bornées et
l’absence de reprise des erreurs SQL étrangères. Le pilote P0 complet a réussi
après correction.

## Premier raccordement — paiements internes

Le contrôleur exige Idempotency-Key identique à la clé métier du corps.
Le service utilise createInternalWithClient dans la même transaction que le
registre, avec isolation Serializable conservée et reprise bornée des conflits
de sérialisation reconnus. Le retour JSON initial est normalisé avant mémorisation.
Les autres appelants internes de createInternal ne changent pas.

Le pilote HTTP PostgreSQL a confirmé : 400 sans en-tête, succès initial, cinq
rejeux identiques, 409 avec un montant différent, un paiement complété lié au
ledger et un seul audit de complétion.

Le pilote a aussi lancé 100 demandes simultanées directement sur le service
raccordé, avec des clés différentes et chacune demandant tout le solde entier
disponible du même compte. Une seule a réussi ; toutes les autres ont reçu une
exception métier de refus ou de conflit. Le solde final exact est non négatif
et correspond au débit unique ; les écritures de cette transaction sont équilibrées.
Ce test PostgreSQL ne traverse pas le limiteur HTTP à 100 appels/minute.
Il vérifie le solde final, pas une observation continue de tous les soldes.

Le pilote a également injecté une exception PostgreSQL à la mémorisation de la
réponse, après traitement du paiement. Vérifications réussies : solde inchangé,
aucun paiement, aucune transaction ledger et aucune réservation d’idempotence
pour cette clé. Après retrait de l’injection, la même clé réussit puis se rejoue
sans débit supplémentaire. C’est une panne injectée avant commit et une reprise
de requête, pas un arrêt réel du processus ni un job de réconciliation.

Changement de contrat non déployé : les appelants externes doivent ajouter
l’en-tête avant activation. Aucun appel direct trouvé dans les sources examinées
de client-mobile, admin-web et packages. Cela ne prouve pas l’absence d’appelant
hors dépôt. Les autres routes ne sont pas encore raccordées.

La migration additive a été appliquée sur la base pilote isolée. Le pilote P0
a confirmé cinq appels simultanés sur une clé (une seule entrée d’audit témoin,
même réponse), le rejet d’un corps différent, le rollback après l’effet témoin
et la reprise avec la même clé. Ces assertions utilisent PostgreSQL réel, mais
pas un débit financier. Elles ne prouvent pas encore la réconciliation après
arrêt du processus, les délais de verrouillage ni toutes les contraintes CHECK.

Implémentation : apps/api-gateway/src/database/financial-idempotency.ts.
Le callback reçoit le client transactionnel ; les routes doivent être adaptées
pour ne pas ouvrir une transaction indépendante.

## Contrat à intégrer

Prérequis de l’acceptation : le service existant peut confirmer l’expiration en
base puis répondre 409. Le socle permet désormais ce résultat terminal uniquement
avec allowCommittedConflict explicite et un résultat retourné par le callback ;
les exceptions ne sont jamais transformées en réponses mémorisées. Les 5xx,
401 et 403 restent exclus. Seule l’acceptation client active cette option pour
confirmer l’expiration de la demande avant de répondre 409.

La migration 20270203000000 autorise le statut 409 dans la table dédiée sans
modifier la migration initiale. La modification de contrainte est transactionnelle,
avec délai maximal d’attente de verrou de deux secondes. Elle doit précéder les
callers qui optent pour ce comportement. Prévoir une fenêtre à faible activité
et surveiller les verrous ; le délai borne l’attente, pas toute la durée de validation.
Le pilote PostgreSQL confirme rollback sans option, validation et rejeu sans
second effet avec option.

## Raccordement de l’acceptation client

acceptClientPaymentRequestIdempotent utilise le client transactionnel partagé en
Serializable ; les paramètres de chemin et le corps sans champs optionnels
undefined participent à l’empreinte. La clé d’en-tête doit correspondre au corps.
L’appel mobile a été adapté ; la réconciliation existante reste distincte.

Le pilote PostgreSQL HTTP a confirmé 400 sans en-tête, une acceptation, cinq
rejeux identiques, refus 409 d’un montant total confirmé différent, un paiement
complété et des soldes correspondant à un seul débit/crédit de 10 XOF.
Sur une demande expirée : état EXPIRED conservé, 409 initial et rejoué identiques,
un audit d’expiration, aucun paiement lié et aucun débit.
Six tests serveur ciblés et dix-neuf tests mobile passent également.

La portée est aussi vérifiée en HTTP : réutiliser la clé réussie sur une autre
référence produit 409, sans accepter cette seconde demande ni créer de paiement.
Un tiers doté de transfer.self.create reçoit 403 sur la demande active et 409
sur le rejeu de la demande déjà acceptée, sans récupérer sa réponse mémorisée.
Ses tentatives ne laissent aucune réservation ; les soldes restent inchangés.

Le pilote PostgreSQL confirme 100 acceptations simultanées d’une même demande
avec 100 clés distinctes : un succès, les autres en conflit, un paiement
complété et un audit d’acceptation, débit/crédit uniques de 10 XOF et écritures
équilibrées. Cent rejeux simultanés de la clé gagnante donnent tous la réponse
mémorisée sans nouveau débit ni audit. Ces appels passent par le service
raccordé, pas par le transport HTTP et son limiteur.

Le lot regroupé 1/7 confirme aussi la panne d’acceptation à la mémorisation de
la réponse : la demande reste ACTIVE sans paiement lié, sans réservation,
sans audit d’acceptation, sans posting ledger et sans mouvement de solde.
Après retrait du déclencheur de panne, même clé et même demande réussissent ;
cinq rejeux conservent la réponse, avec un paiement, un posting et un audit.

Cent demandes distinctes sont ensuite confirmées simultanément, chacune pour
tout le solde entier restant du même payeur. Un succès, 99 demandes ACTIVE
sans paiement, un audit d’acceptation, solde final non négatif, crédit unique
du demandeur et équilibre comptable sont confirmés. Cette charge utilise
le service, pas le transport HTTP. Les exceptions injectées ne constituent
pas des arrêts réels du processus.

Le pilote P0 complet a réussi après ces ajouts ; trois suites facultatives
étaient ignorées. Aucune modification de production dans ce lot regroupé.

### Suite des lots regroupés

1. Vérifications d’acceptation ci-dessus terminées pour le périmètre annoncé.
2. Épargne : alimentation et retrait raccordés ; preuves décrites ci-dessous.
3. Tontines : initiation et règlement raccordés et vérifiés ci-dessous.
4. Agents : dépôts et retraits raccordés et vérifiés ci-dessous.
5. Collecte des parts de dépenses raccordée et vérifiée ci-dessous.
6. Vérifications transversales, contrainte native et panne/reprise réelle : voir le rapport dédié.
7. Vérification locale finale et plan de déploiement consolidés ; aucun déploiement.

Les sept lots d’implémentation/vérification locale de 10.4 sont terminés pour
les onze routes demandées, sous les limites du rapport transversal. Cela ne
signifie ni CI globale verte ni autorisation de mise en production.
Les fixtures créent directement les demandes ; ce lot ne valide pas leur création.

## Lot regroupé 2/7 — épargne

Le contrôleur exige Idempotency-Key identique au corps pour fund et withdraw.
Le mobile transmet ce même identifiant sans en générer un nouveau au rejeu.
movementIdempotent vérifie l’accès au coffre et au portefeuille avant toute
réponse mémorisée. Les routes ont des portées distinctes ; coffre, environnement,
portefeuille, montant exact et clé métier sont liés par l’empreinte.

Le posting et la réponse utilisent le même client Serializable ; seules les
transactions annulées pour conflit de sérialisation peuvent être retentées
(trois tentatives maximum). Les anciennes méthodes internes sont conservées et
partagent manualMovementWithClient. Un posting historique est vérifié à l’aide
du hash ledger et des écritures exactes avant adoption dans le registre.
Un résultat confirmé reste consultable après désactivation du servicing ;
aucun nouveau mouvement n’est permis. Un retrait direct ne contourne pas
OWNER_APPROVAL. Les lectures préalables de capacité et de propriété restent
hors transaction comme dans le service existant ; les verrous transactionnels
réévaluent l’état actif et l’accès contributeur lors d’un nouveau posting.

Tests ciblés : absence/incohérence de clé, refus de corps modifié au rejeu,
propriété vérifiée avant accès au cache, servicing désactivé, politique de
retrait, posting exact existant, transport mobile et délais de requête.
Le pilote ajoute des scénarios HTTP et PostgreSQL : cinq rejeux, montant
modifié, autre client refusé ; panne injectée après posting avant mémorisation
dans les deux sens puis reprise ; 100 clés distinctes tentant de dépenser tout
le solde disponible dans chaque sens, puis 100 rejeux de la clé gagnante.
Le pilote P0 complet a réussi avec ces assertions sur PostgreSQL réel :
un succès et 99 refus dans chaque course, soldes non négatifs, conservation
du total des deux portefeuilles, un seul posting équilibré, puis 100 réponses
identiques au rejeu. Les injections dans les deux sens n’ont laissé ni posting,
ni réservation, ni mouvement de solde ; la même clé a ensuite réussi, avec
cinq rejeux sans second débit. Les appels HTTP ont confirmé 400 sans en-tête,
409 pour montant modifié, 404 pour le client non propriétaire.
Trois suites facultatives sont ignorées ; ces pannes ne sont pas un crash réel.
Douze tests serveur ciblés et vingt-trois tests mobile ont réussi.

Le typecheck global est bloqué par une erreur dans un test non modifié :
test/transaction-category-service.spec.ts:144 (conversion vers currencyCode),
hors fichiers modifiés dans ce lot. La compilation du pilote (sources serveur
et test-pilot) est passée. Ne pas assimiler cela à un passage du CI complet.

Aucune migration supplémentaire pour ce lot : les deux migrations additives
du registre doivent précéder le raccordement. Les anciens clients mobiles sans
en-tête seront refusés ; déployer d’abord le client compatible et valider la
stratégie de transition avant toute activation en production. Rien n’est déployé.

## Lot regroupé 3/7 — cotisations de tontine

initiateContributionIdempotent et settleContributionIdempotent utilisent le
registre générique dans la même transaction Serializable que les mutations
métier. Le membre actif est vérifié avant toute réponse mémorisée et à nouveau
dans les traitements d’une nouvelle opération. Référence et environnement sont
liés à l’empreinte ; l’initiation lie aussi le portefeuille et la clé métier.
L’en-tête doit égaler le corps pour initiate. Settle exige un en-tête et un
corps vide : il ne reçoit ni montant, ni tarif, ni portefeuille de remplacement.

Les anciennes méthodes restent disponibles aux appelants internes. Elles et les
nouveaux chemins utilisent les mêmes helpers WithClient, sans transaction
imbriquée. La résolution tarifaire d’initiation reçoit désormais le client
transactionnel au lieu d’utiliser une seconde connexion indépendante. Le
règlement conserve le snapshot déjà accepté, même si le tarif courant change.
Les conflits de sérialisation annulés peuvent être retentés trois fois au total ;
les autres erreurs ne déclenchent pas de retry automatique.

Le mobile transmet la clé existante d’initiation. Pour settle, il utilise
tontine-settle:<contributionReference>, stable entre essais et distincte par
cotisation ; la portée serveur reste utilisateur + route + clé. La réponse
initiale comme ses rejeux représente les BigInt en chaînes et les dates en ISO.
La lecture de l’échéancier reste la source de l’état courant après règlement :
le cache d’initiation conserve intentionnellement sa réponse originale.

Tests ciblés : clés obligatoires, corps de règlement vide, membre actif revérifié
avant cache, montants exacts au-delà de Number.MAX_SAFE_INTEGER dans les réponses,
régressions sur tarification, solde, état, reçu et notification, transport mobile.
Le pilote PostgreSQL ajouté couvre HTTP/rejeu/portée, autre client et membre
retiré, changement de frais après initiation, panne avant mémorisation puis
reprise dans les deux phases, 100 initiations concurrentes d’une cotisation,
100 règlements de même clé et 100 cotisations différentes à solde limité.
Le pilote P0 complet a réussi après ces ajouts : une initiation sur 100 clés
distinctes avec un audit, puis 100 réponses identiques au règlement de même
clé avec un seul débit de 10 XOF, posting équilibré, audit de confirmation,
reçu, notification et incrément unique du total collecté. Pour 100 cotisations
distinctes tentant chacune tout le solde restant : un règlement, 99 cotisations
INITIATED sans posting, solde final non négatif et crédit unique de collecte.

En HTTP : 400 sans clé et pour un corps de règlement non vide, 409 pour clé
réutilisée avec un autre portefeuille ou une autre cotisation, 401 pour un
autre client ou un membre retiré. Les cinq rejeux de chaque phase restent
identiques. Une cotisation initiée avec 2 XOF de frais puis réglée après passage
du tarif courant à 3 XOF ne débite que les 12 XOF initialement confirmés.

Pour les deux phases, la panne au stockage de la réponse n’a laissé aucune
réservation ni effet métier confirmé. Reprise avec la même clé puis cinq rejeux
réussis, sans second posting, total collecté, reçu, notification ou audit.
Douze tests serveur de cotisation et deux tests d’inventaire passent, ainsi
que quarante tests mobile ciblés. La compilation du pilote et le pilote P0
passent ; trois suites facultatives sont ignorées. Les fixtures ne prouvent pas
la création/activation complète d’une tontine par son parcours utilisateur.

Aucune migration supplémentaire. Déployer d’abord les deux migrations du
registre et un client compatible ; l’obligation d’en-tête refuse les anciens
clients. Pas de déploiement ni d’arrêt réel du processus dans ce lot.

### Rejouer les tests ciblés du lot 3

Depuis la racine du dépôt :

```sh
pnpm --filter @mansa/api-gateway exec node --import tsx --test test/tontine-financial-idempotency.spec.ts test/tontine-contribution-safety.spec.ts test/financial-p2-inventory.spec.ts
pnpm --filter @mansa/client-mobile exec node --import tsx --test test/tontine-financial-idempotency.spec.ts test/tontines-api.spec.ts test/tontine-financial-confirmation.spec.ts test/tontine-journey.spec.ts
```

Le scénario PostgreSQL est appelé par test-pilot/p0-technical-pilot.spec.ts via
support/tontine-contribution-idempotency.ts. Il exige une base **jetable vide**
mansa_pilot sur le port 55432, les migrations appliquées et PILOT_ENVIRONMENT=test.
La commande exécutée est pnpm --filter @mansa/api-gateway test:pilot, précédée
de scripts/verify-pilot-database.mjs et pnpm prisma:deploy ; elle ne doit pas
être lancée avec une URL de production ou sur la base de prévisualisation.

- Authentifier et autoriser avant toute lecture de réponse mémorisée.
- Route : méthode + modèle de chemin défini par le serveur. Inclure les paramètres
  de chemin et le contexte d’environnement dans l’empreinte.
- Clé : en-tête obligatoire à terme, haché SHA-256 avant stockage.
- Empreinte v1 : JSON canonique, propriétés triées, tableaux ordonnés,
  montants sous forme de chaînes exactes, aucun nombre non sûr.
- Réserver la clé et effectuer la mutation métier dans UNE transaction.
  Ne pas appeler un service qui ouvre sa propre transaction.
- En cas de conflit, attendre la transaction concurrente et relire le résultat.
  Un corps différent doit produire 409.
- Mémoriser statut et réponse JSON de succès dans la transaction ; un résultat
  terminal 409 ne peut être confirmé qu’avec l’option explicite décrite ci-dessus.
  Ne pas mémoriser les exceptions, jetons ou en-têtes de session.
- Coupure après commit : retrouver la réponse. Avant commit : annuler la
  réservation avec la mutation.
- Ne pas purger les preuves sans politique de rétention approuvée.

## Lot regroupé 4/7 — dépôts et retraits agents

Les contrôleurs appellent createCashDepositIdempotent et
executeCashWithdrawalIdempotent avec une clé d’en-tête obligatoire égale au
corps. Aucun appelant HTTP direct de ces deux routes n’a été trouvé dans les
interfaces du dépôt ; cela ne prouve pas l’absence d’intégrations externes.
Les méthodes internes antérieures restent disponibles et partagent les mêmes
helpers WithClient, sans transaction indépendante dans le registre.

Le registre et les effets métier utilisent une transaction Serializable avec
trois tentatives au maximum sur conflit de sérialisation annulé. En dépôt :
contrôle agent actif et contexte avant cache, tarification, plafond journalier,
float, ledger, caisse, dépôt confirmé, reçu, audits et notification partagent
la transaction. En retrait : contrôle du token haché et de son agent actif
avant cache ; consommation conditionnelle de l’autorisation, compteur, ledger,
caisse, retrait confirmé, reçu, audits et notification partagent la transaction.
Le token brut n’est stocké ni dans la réponse mémorisée ni dans la requête du
registre : l’empreinte porte sur l’identifiant d’autorisation et son contexte.

Les tables métier historiques gardent leur contrainte environnement + clé.
Pour les nouvelles écritures, une clé de stockage cash-p2:<sha256> est dérivée
de l’acteur, du sens et de la clé externe : deux agents peuvent donc employer
la même clé externe sans collision ni lecture du résultat de l’autre. Ce
préfixe est réservé et refusé comme clé externe pour empêcher les alias.
La réponse HTTP initiale et ses rejeux conservent la clé externe fournie.
Les lectures de transactions métier peuvent encore exposer la clé interne ;
les clients ne doivent pas la réutiliser comme nouvelle clé d’opération.

Avant toute nouvelle écriture, un dépôt historique du même auteur et de même
empreinte est reconnu sans second débit. Une reprise interne ne peut plus
renvoyer un dépôt d’un autre auteur, un état non COMPLETED ou une opération
sans lien ledger. Le retrait historique vérifie aussi auteur, empreinte liée
à l’autorisation/description et état confirmé avant rejeu. Une description
modifiée ne peut plus être acceptée en changeant simplement de clé HTTP.
Une clé historique déjà liée à une autre autorisation est refusée avant toute
consommation du nouveau token. Le lecteur interne de dépôt reconnaît aussi les
clés de stockage nouvelles, sans second posting lors d’un rejeu interne.

Tests ciblés : clés obligatoires, préfixe réservé, ancien dépôt d’un autre
auteur refusé, état incomplet refusé, description de retrait liée, propriété et
statut actif revérifiés avant cache. Le pilote ajoute les rejeux HTTP, collisions
de clés entre agents, tarification de retrait figée, adoption historique,
injection de panne à la mémorisation avec vérification des soldes/caisse/
compteurs/reçus/audits/notifications, courses à 100 dépôts sur un float limité,
100 règlements de même token et 100 autorisations différentes à fonds limités.
Le pilote P0 complet a réussi après ces ajouts. Dix-sept tests ciblés passent,
ainsi que lint, formatage et compilation du pilote. Trois suites facultatives
sont ignorées ; le CI complet n’est pas validé et son blocage TypeScript
précédemment décrit n’est pas corrigé ici.

Résultats PostgreSQL : 100 dépôts distincts tentant chacun tout le float
disponible donnent un succès, sans solde négatif, avec incrément unique de
caisse et de compteur journalier, un reçu et deux audits (confirmation et
émission du reçu). Cent rejeux de la clé gagnante conservent la même réponse.
Cent retraits de même clé/token produisent un retrait, une consommation, un
reçu et un seul incrément journalier. Cent autorisations différentes à fonds
limités produisent un retrait, un token CONSUMED et 99 ACTIVE sans retrait,
avec soldes wallet/float et position de caisse non négatifs.

Les pannes injectées à la mémorisation n’ont laissé ni réservation, ni mouvement
de solde ou caisse, ni consommation journalière, ni reçu, audit ou notification
supplémentaire ; le token de retrait est resté ACTIVE. La même clé réussit
ensuite et cinq rejeux donnent la même réponse sans second effet.

En HTTP : 400 sans clé, 409 pour corps modifié, 403 pour client sans habilitation
et agent suspendu, 400 pour token d’un autre agent ou expiré. Les mêmes clés
externes donnent des opérations différentes pour deux agents, y compris face
à une collision historique de dépôt, sans fuite de réponse. Les reprises
historiques et le rejeu interne après dépôt nouveau ne changent pas les soldes.
Le retrait autorisé avec 2 XOF de frais conserve ce montant après publication
d’une nouvelle version à 3 XOF, sans modifier la règle approuvée d’origine.

Les fixtures activent explicitement les utilisateurs de test et publient des
versions distinctes de tarifs ; aucun contrôle de statut ni d’immutabilité de
production n’a été assoupli pour obtenir ces résultats.

Aucune migration supplémentaire ni suppression de contrainte. Les deux
migrations additives du registre restent prérequises. Déployer d’abord toutes
les instances serveur compatibles avant activation des nouveaux appelants ;
ne pas faire cohabiter durablement le nouveau stockage avec des serveurs qui
ignorent ses règles de reprise. L’en-tête obligatoire exige l’inventaire et la
mise à jour des intégrations externes avant production. Les retours arrière
doivent conserver ce lecteur compatible, pas remettre une ancienne version
incapable de reconnaître les clés de stockage. Aucune mise en production.

Commandes ciblées depuis la racine :

```sh
pnpm --filter @mansa/api-gateway exec node --import tsx --test test/agent-financial-idempotency.spec.ts test/cash-fee-policy.spec.ts test/cash-limit-policy.spec.ts test/cash-notification.spec.ts test/cash-receipt.spec.ts test/financial-p2-inventory.spec.ts
```

Le pilote PostgreSQL appelle support/agent-financial-idempotency.ts depuis P0,
dans la même base jetable que les lots précédents. Un essai ne remplace ni un
crash réel ni la validation de la remise physique d’espèces : le consommateur
doit traiter un identifiant d’opération confirmé une seule fois.

Fichiers du lot :

- apps/api-gateway/src/agent/agent.service.ts
- apps/api-gateway/src/agent/agent.controller.ts
- apps/api-gateway/test/agent-financial-idempotency.spec.ts
- apps/api-gateway/test-pilot/support/agent-financial-idempotency.ts
- apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts
- docs/security/financial-p2-inventory.md
- docs/security/financial-idempotency-p2.md

## Lot regroupé 5/7 — collecte des parts de dépenses

La route send appelle sendExpenseShareParticipantRequestIdempotent. Elle exige
Idempotency-Key et un corps vide : ni montant ni destinataire ne sont acceptés
depuis cette action. Le mobile transmet expense-send:<participantId>, stable
entre essais, via son transport privé existant et ses délais d’incertitude.
Référence du partage, identifiant du participant et environnement sont liés
par l’empreinte utilisateur + route + clé.

Avant accès au cache, le service exige le créateur du partage OPEN et son
participant PENDING associé à un autre compte Mansa. Les invités et le créateur
lui-même ne peuvent pas recevoir cette collecte. Une fermeture ou un paiement
qui retire ces conditions interdit le rejeu de cette action ; l’état courant
doit être lu par les parcours de suivi, pas déduit d’une réponse historique.

createClientPaymentRequestWithClient contient désormais le traitement partagé
avec la création de demande existante. Le nouvel envoi l’appelle dans la même
transaction Serializable que le registre, sans transaction indépendante.
Le montant entier, l’échéance et le destinataire proviennent du partage ; les
contrôles KYC sont conservés. Le verrou logique sur le partage OPEN est partagé
avec fermeture/annulation, et le lien est réservé conditionnellement à la part
PENDING sans demande avant confirmation de la transaction.

Un lien préexistant est vérifié : auteur, destinataire, montant BigInt, devise,
pays, environnement, référence du partage, clé métier et empreinte doivent
correspondre. Il n’est pas assimilé à une nouvelle demande et ne redéclenche
ni audit de création ni notification. Une demande métier existante sans lien
valide est refusée pour réconciliation, jamais dupliquée ou réparée implicitement.
Les anciennes méthodes restent disponibles, notamment l’émission automatique
après création de partage ; leur comportement d’expiration n’est pas remplacé.
Un rejeu de l’envoi ne réactive pas une demande expirée ou annulée.

Le registre confirme la demande, le lien, l’audit et la notification ensemble.
Seuls les conflits de sérialisation annulés peuvent être retentés, trois fois
au maximum ; un conflit métier ne produit pas de réservation durable.
L’envoi n’effectue aucun débit : l’acceptation du paiement demeure une opération
séparée, déjà raccordée dans le lot 1.

Tests ciblés : absence de clé, corps non vide, propriété et états vérifiés avant
cache ; transport mobile et régressions demandes/échéances/relances/finalisation.
Le pilote ajoute cinq rejeux HTTP, portée des paramètres et de l’utilisateur,
montant exact 9007199254740993, adoption d’un lien historique, lien étranger
refusé, panne avant stockage de réponse puis reprise, 100 envois de clés
différentes sur une part, 100 rejeux de la clé gagnante et courses contre
CLOSED/CANCELLED. Le nombre de paiements et d’écritures comptables doit rester
inchangé sur tout le scénario.

Le pilote P0 complet a réussi avec ces scénarios : une seule demande, un seul
lien, un audit de création et une notification malgré les 100 envois concurrents
de clés différentes ; les refus de sérialisation bornés éventuels sont admis,
et toutes les réponses réussies désignent la même demande. Cent rejeux de la
clé gagnante donnent la même réponse. La panne au stockage de réponse ne laisse
ni lien, ni demande, ni audit, ni notification, ni réservation ; la même clé
réussit ensuite, suivie de cinq rejeux identiques.

HTTP confirme 400 sans clé et pour un corps non vide, 404 pour l’autre client
ou un participant d’un autre partage, 409 pour clé réutilisée sur une autre
part, invité ou lien étranger. Deux propriétaires peuvent employer la même
clé sans partager leurs réponses. L’ancien lien est repris sans nouvel effet.
Les courses CLOSED/CANCELLED ne laissent aucune demande ACTIVE ; l’action send
rejouée après finalisation est refusée 404. Le nombre de paiements, postings et
écritures ledger reste identique avant et après tous ces envois.

Quarante-cinq tests serveur ciblés et trente tests mobile passent, ainsi que
la compilation du pilote et son exécution PostgreSQL. Trois suites facultatives
sont ignorées ; le CI complet et son blocage précédemment décrit ne sont pas
validés par ces tests.

Aucune migration supplémentaire. L’inventaire couvre maintenant les onze
routes demandées, pas tous les effets financiers du dépôt. Les lots 6 et 7
restent nécessaires : crash réel, contraintes et invariants transversaux,
exactitude monétaire complète et validation du déploiement. Aucun déploiement.
L’obligation d’en-tête nécessite la mise à jour des autres appelants éventuels
avant activation en production ; aucun ancien client ne doit être présumé compatible.

Tests à rejouer depuis la racine :

```sh
pnpm --filter @mansa/api-gateway exec node --import tsx --test test/expense-share-financial-idempotency.spec.ts test/expense-share-finalization.spec.ts test/financial-p2-inventory.spec.ts
pnpm --filter @mansa/client-mobile exec node --import tsx --test test/expense-share-actions.spec.ts test/expense-share-source.spec.ts test/transfers.spec.ts
```

Le pilote appelle support/expense-share-idempotency.ts depuis P0, sur la base
PostgreSQL jetable déjà décrite. Une exception injectée n’est pas un crash réel.

Fichiers du lot : service/contrôleur transfer, API mobile transfers.ts,
test/expense-share-financial-idempotency.spec.ts, test mobile
expense-share-actions.spec.ts, support/expense-share-idempotency.ts,
test-pilot/p0-technical-pilot.spec.ts et les deux documents de suivi P2.

## Déploiement sans interruption

Le [plan final des lots 6–7](financial-p2-verification.md) remplace le plan
initial : registre additif, compatibilité des clés historiques/nouvelles sur
toutes les instances, transition explicite des clients et contrainte native
wallets/floats. Aucun déploiement sans qualification des volumes, des verrous
DDL et de la restauration. Le rollback doit conserver les lecteurs compatibles,
les opérations et leurs preuves ; revenir à un ancien lecteur incompatible
avec les nouvelles clés agents pourrait permettre un second effet.

## Références initiales

- Transfert : transfer/transfer.controller.ts, POST mansa et acceptation des
  demandes client, distinctes des demandes du module Pay.
- Paiement : payment/payment.controller.ts, POST internal et qr.
- Épargne : savings/savings.controller.ts, POST fund et withdraw.
- Agent : agent/agent.controller.ts, dépôts et retraits.
- L’[inventaire des onze opérations demandées](financial-p2-inventory.md) précise
  les routes et mécanismes existants, y compris tontines et expense-shares.
- Invariants : migrations 20260803030000_add_ledger_core et
  20261228000000_add_gated_ledger_precision.

## Réserves de livraison

Le [rapport transversal et final](financial-p2-verification.md) décrit la nouvelle
contrainte wallet/float, les sondes négatives, la course ledger directe et les
SIGKILL avant/après commit. Migration/schéma ont été comparés sur shadow isolée.
Le lot 7 et sa clôture consolident les preuves locales. Les trois échecs globaux
hors P2 précédemment recensés ont été reproduits et leurs tests corrigés sans
modifier les écrans ni le service métier. Restent le CI complet, les limites monétaires
hors chemins audités, les suites facultatives et la qualification opérationnelle
du déploiement et des anciens clients. Aucun déploiement ni push effectué.
