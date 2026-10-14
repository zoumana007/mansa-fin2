# Remboursements Tontine — décision produit validée

Décision validée par le propriétaire du projet le 12 octobre 2026.
Cette note enregistre une décision d'implémentation ; elle ne remplace pas les
documents officiels et ne signifie pas que les parcours sont déjà développés.

## Lecture de l'état actuel

Les paragraphes ci-dessous conservent la chronologie des livraisons. Les mentions
« reste à développer » ne décrivent donc pas toutes l'état actuel. Depuis ces étapes :

- le règlement manuel dispose d'une API MFA/permission dédiée et d'un écran Control ;
- Control consulte montant, wallet d'origine et empreinte avant confirmation, puis
  transmet cette empreinte à l'exécution ; ce n'est pas une autorisation financière ;
- les engagements des tours sont projetés nets des réservations vérifiées, sans
  modifier les montants historiques ni décompter deux fois le paiement ;
- les remboursements payés disposent d'un reçu privé persistant et d'un PDF à la
  demande, consultable et partageable depuis le parcours Client ;
- l'exécution automatique exige la formule validée, une activation explicite avant
  acceptation des conditions, les revues indépendantes et le consentement unanime ;
  le worker reste désactivé par défaut et nécessite un opérateur explicitement autorisé ;
- les incidents automatiques sont auditables dans Control, sans déduire du seul
  incident que le paiement a échoué ou réussi.

Le choix report/montant réduit est désormais proposé depuis Control et soumis
à un consentement unanime dédié dans le Client ; voir
[le périmètre livré et ses limites](tontine-round-replan-v1.md).
Le consentement seul ne change rien ; sa branche report peut maintenant être
appliquée après deux nouvelles revues, via [le lot report](tontine-deferred-round-v1.md),
sans paiement et sans modifier les cotisations ou anciennes distributions.

La préparation versionnée et le règlement à montant réduit sont maintenant livrés,
ainsi que les parcours intégrés réels API + Prisma + Ledger standard, réduit et report.
Restent à qualifier les restitutions historiques particulières, les successions/incidents,
les parts partagées via HTTP et le mode automatique de bout en bout ; voir le
[bilan de qualification](tontine-qualification-status-2026-10-14.md).
Le tour source ne doit pas être débloqué par une simple
mise à jour de statut. Les tests SQL isolés ne valident pas la chaîne historique
complète des migrations ; les tests mobiles ne remplacent pas une validation native.

Le contrôle migrations refuse désormais deux URL visant le même hôte/port/base,
même avec des credentials, schémas ou alias locaux différents. Il refuse aussi
les paramètres de connexion qui rendent cette comparaison ambiguë. Cela ne
prouve pas que deux noms DNS ou proxies différents isolent réellement les bases :
l'opérateur doit toujours fournir une base shadow dédiée et jetable.

## Deux modes

Mansa Control doit permettre de choisir le mode de remboursement selon le pays
et la politique de tontine : `MANUAL` ou `AUTOMATIC`. Le mode initial est manuel.
Le choix au lancement appartient au propriétaire du projet via les autorisations
internes, pas au créateur d'une tontine via un paramètre client non privilégié.

- Manuel : montant justifié, double approbation indépendante, puis exécution.
- Automatique : calcul et exécution selon une règle explicitement configurée et
  validée. Sans règle valide, aucune exécution automatique n'est autorisée.

## Garanties communes

Les deux modes exigent fonds disponibles, limites applicables, idempotence,
écritures Ledger officielles, piste d'audit et reçu. Aucun solde n'est modifié
directement. Les litiges, restrictions et successions ne sont pas contournés.
Un changement de politique ne modifie pas rétroactivement les conditions déjà
acceptées : versionnement et consentements suivent la gouvernance existante.

## Paramètres non encore définis

La formule automatique n'a pas été validée. Restent à définir les cotisations
restituables, le traitement des frais et taxes, les tours déjà reçus, les montants
déjà remboursés et les obligations résiduelles. Aucune formule par défaut ne doit
être déduite de cette décision ni inventée dans le code.

## État réel

Le paramétrage backend est persisté sous `governancePolicy.refundOperations`.
`GET` et `POST /v1/tontines/:reference/refund-mode` exigent authentification,
MFA et permission conformité, avec contexte pays/environnement explicite.
La lecture des anciennes politiques renvoie le mode manuel. Le POST ne permet
que les groupes DRAFT sans acceptation de conditions ; tout changement après
acceptation nécessite un futur parcours versionné et consenti. Écriture et audit
partagent une transaction sérialisable. Une répétition identique ne crée pas
d'audit supplémentaire. Aucun montant ni aucune formule ne sont acceptés.

Les deux modes renvoient `automaticExecutionEnabled: false` et
`readiness: REFUND_EXECUTION_NOT_IMPLEMENTED`. La sélection est donc persistante,
mais ne doit pas être présentée comme un remboursement opérationnel.

L'écran Mansa Control de sélection du mode est raccordé au shell authentifié,
réservé aux opérateurs conformité avec MFA. Il exige référence de tontine, pays,
environnement, lecture préalable, motif et confirmation. La sauvegarde est relue
depuis le serveur ; une réponse incertaine bloque toute nouvelle mutation jusqu'à
rechargement. Les changements de session ou de contexte invalident les résultats
anciens. Les réponses sont validées avant rendu et l'exécution non disponible reste
explicitement affichée pour les deux modes.

Les tests couvrent le client HTTP et les protections de raccordement ; ils ne
constituent pas une validation interactive navigateur/API/base réels.

Une lecture préalable serveur est disponible via
`GET /v1/tontines/:reference/contributions/:contributionReference/refund-assessment`,
avec MFA, permission conformité et contexte pays/environnement explicite. Elle
vérifie la cotisation confirmée contre la transaction Ledger d'origine, distingue
principal et frais/taxes, signale les tours reçus, litiges, incidents et transactions
`TONTINE_REFUND` référencées sur cette cotisation. La consultation est auditée dans
la même transaction et ne divulgue pas les identifiants des comptes internes.
Cette lecture n'autorise aucun montant (`authorizedRefundAmount: null`), ne calcule
pas les fonds libres de réserves et ne remplace pas le futur rapprochement global.
Elle n'est pas encore raccordée à un écran de décision financière Control.

Les instructions manuelles persistantes et les deux revues sont disponibles :

- `POST contributions/:contributionReference/refund-instructions` : montant exact,
  motif, contexte et clé d'idempotence ; permission conformité + MFA.
- `GET refund-instructions/:refundReference/compliance` ou `/fraud` : consultation
  privée et auditée avec la permission du rôle concerné.
- `POST refund-instructions/:refundReference/compliance-review` puis `/fraud-review` :
  deux personnes différentes, distinctes du maker et du bénéficiaire, avec motif.

Ces chemins sont sous `/v1/tontines/:reference`. Le snapshot, l'identité du
bénéficiaire déterminée par le serveur, le motif initial, la politique opérationnelle
et les preuves de collecte sont liés par empreinte. Ils sont revérifiés avant
approbation. Un refus peut être enregistré même lorsque les preuves sont devenues
invalides ; il n'est jamais remplacé par une approbation ultérieure.

Le périmètre actuel concerne uniquement le principal des cotisations internes
vérifiées, sans tour reçu, incident, litige ouvert ni remboursement Ledger antérieur
référencé. Les instructions non rejetées d'une cotisation ne peuvent dépasser son
principal. Ce contrôle de cumul ne constitue pas une réserve réelle de liquidités.
Les cas particuliers et remboursements de frais/taxes restent à traiter séparément.

La migration additive `20261215000000_add_tontine_refund_instructions` protège
montants positifs, idempotence, indépendance, ordre de revue, snapshots et historique.
Les états possibles sont `PENDING_REVIEW`, `APPROVED`, `REJECTED` : aucun état `PAID`
n'existe ici. `APPROVED` désigne la décision interne, pas un paiement. Les instructions
approuvées sont immuables ; leur futur règlement devra être enregistré séparément.
Ne pas activer ces routes sur une base dont la migration n'a pas été appliquée selon
le processus de déploiement. Aucune migration utilisateur/production n'est effectuée.

Les tests de services utilisent des doubles transactionnels. Le test PostgreSQL
isolé applique aussi cette migration et vérifie ses contraintes et triggers ; il ne
remplace pas un essai complet API/Prisma/Ledger avec concurrence réelle des demandes.

Le parcours d'instructions est raccordé à Mansa Control pour les rôles conformité
et fraude : vérification de cotisation/mode, préparation sur le principal, lectures
propres à chaque rôle, justification et confirmations séparées, puis revues dans
l'ordre imposé. Une sauvegarde ou décision est relue depuis le serveur avant affichage.
Les réponses incohérentes, substituées ou annonçant un paiement sont refusées.

En cas de préparation incertaine, contexte et contenu sont gelés dans la page :
la reprise est explicite avec la même clé et le même contenu, sans relance automatique.
Si la référence est connue, la lecture privée peut rapprocher le résultat sans POST.
Une revue incertaine bloque les autres mutations du dossier jusqu'à relecture.
La clé peut être conservée et ressaisie après fermeture de page ; le contenu initial
doit rester identique. Aucune conservation durable du dossier dans le navigateur
n'est revendiquée, et le serveur refuse la réutilisation d'une clé pour une autre intention.

Les tests Control couvrent les contrats HTTP, permissions, validations, invariants
de revue et rendu initial selon le rôle. Ils ne remplacent pas une validation
interactive complète avec API et base migrée. Aucun aperçu n'est lancé dans ce lot.

Les réserves de fonds, l'exécution Ledger, les reçus et la formule automatique
restent à développer. L'écran ne fournit aucun bouton de paiement et affiche
explicitement qu'une instruction approuvée n'est pas un remboursement effectué.

## Protection des engagements par tour — règle validée

Le propriétaire a validé le 12 octobre 2026 que les fonds promis à un tour ne
peuvent financer un remboursement sans libération explicitement autorisée selon
les règles et consentements applicables. Un autre tour ne finance jamais celui-ci.

La lecture financière vérifie le compte technique de collecte et rapproche son
solde Ledger avec les montants confirmés des tours. Les tours non payés, y compris
`CANCELLED`, `BLOCKED` ou `FAILED`, conservent leurs engagements dans ce calcul.
Une annulation ou une décision interne approuvée n'est pas une preuve de libération.
Un tour source déjà payé et un déficit de collecte bloquent la préparation standard.
Des crédits non attribués ne deviennent pas automatiquement des fonds remboursables.

La projection `fundProtection` est explicitement marquée
`DERIVED_ROUND_COMMITMENTS_NOT_CENTRAL_HOLDS`. Elle ne prétend pas créer un hold
central ni corriger le solde disponible de tous les wallets. L'autorisation de
libération reste absente (`releaseAuthorized: false`, `authorizedReleasedAmount: null`).
L'instruction manuelle et ses revues peuvent être préparées provisoirement pour un
tour non payé sans déficit ; elles ne libèrent pas les fonds. Leurs preuves sont
revérifiées et toute position différente nécessite une nouvelle décision.

Le vote d'annulation existant conduit à `CANCEL_PENDING`. Le parcours versionné
de libération, sa preuve de consentement, les vrais holds et l'exécution de règlement
restent à raccorder avant tout paiement. Aucun quorum supplémentaire ni aucune
qualité juridique d'ayant droit n'est inventé par cette protection.
Cette note n'active aucun remboursement et n'effectue aucune opération financière.

## Consentement collectif persistant — backend

`POST refund-instructions/:refundReference/consent` permet au créateur actif de
proposer un consentement après les deux revues internes. Le serveur fixe le montant,
la devise, la cotisation, le tour source et l'empreinte de l'instruction : aucun
montant ou bénéficiaire n'est fourni par le client. Le bénéficiaire doit appartenir
à l'électorat actif. La règle existante d'unanimité des membres actifs est figée.

`POST refund-consents/:decisionReference/votes` accepte APPROVE, REJECT ou ABSTAIN.
Les deux routes exigent authentification, MFA et contexte pays/environnement.
L'électorat doit rester identique ; la dernière approbation recontrôle propriétaire,
politique et position financière. Expiration, refus et approbation sont persistés
transactionnellement avec audit. Proposition et résultat final notifient les membres.
Le vote générique refuse ce type de décision pour éviter tout contournement.

Une décision `REFUND_FUND_RELEASE` APPROVED constitue uniquement un consentement
collectif lié aux preuves gelées. Elle ne crée ni réserve, ni libération effective,
ni remboursement : `executionAvailable: false`, `fundsReleased: false`. Ces preuves
devront être revérifiées lors du futur règlement. La lecture financière continue
de signaler l'absence de libération effective. Aucune migration n'est nécessaire
pour ce type dans le modèle existant TontineDecision.

Le raccordement visuel Client/Control de ce nouveau vote, les holds, le paiement
Ledger et son reçu restent à réaliser. Les tests du service utilisent des doubles
transactionnels ; ils ne sont pas une validation interactive sur PostgreSQL réel.

Le vote est désormais visible dans l'écran Client « Décisions du groupe » avec
principal, devise, motif, cotisation et tour source. Le contexte pays/environnement
est fixé dans le payload serveur. Le Client refuse les preuves malformées, les
réponses substituées ou annonçant une libération/paiement et l'envoi sur une empreinte
différente de celle confirmée. Il utilise exclusivement l'endpoint dédié, puis relit
le vote propre enregistré. APPROVED est affiché comme consentement, non comme paiement.
Les styles existants sont conservés ; aucun autre écran n'est redessiné.

La proposition visuelle depuis une instruction approuvée, le raccordement Control,
les holds et le règlement restent à réaliser. Les tests mobiles portent sur les
services et contrats HTTP simulés, pas sur une interaction native/simulateur réelle.

Le créateur actif dispose désormais du formulaire de proposition dans « Décisions
du groupe ». Il renseigne la référence publique de l'instruction approuvée depuis
Control, consulte principal, motif, cotisation et tour, choisit la fin du vote et
confirme la soumission. Il ne saisit aucun montant ni bénéficiaire.

`GET refund-instructions/:refundReference/consent-preview` exige authentification
et MFA, vérifie le créateur actif et déduit pays/environnement du groupe. La lecture
est privée, non mise en cache, auditée et revalide les mêmes preuves que la proposition.
Le Client relit ce dossier avant POST et vérifie ensuite la décision persistante.
Une réponse incertaine bloque les répétitions jusqu'à actualisation des décisions.
Les changements de session, API, groupe ou actualisation remontent le formulaire.

Ce raccordement n'est pas une liste automatique de dossiers Control et ne propose
aucun paiement. Les réserves effectives, le règlement Ledger, le reçu et la formule
automatique restent distincts et non exécutés. Les styles existants sont réutilisés.

Control affiche désormais le dernier consentement enregistré pour l'instruction
consultée : décision, tour source, approbations, nombre de votes, expiration et
résultat. La lecture utilise les routes conformité/fraude déjà protégées par MFA,
permissions et contexte explicite ; elle reste auditée dans la transaction.
Le serveur vérifie le lien avec l'instruction immuable, son principal, sa devise,
son tour source et l'électorat figé avant d'exposer un résumé sans identité des votants.

Une approbation collective ne peut être affichée avec des votes incomplets.
Un refus exige tous les votes et au moins un vote non favorable. Le Client Control
refuse les résumés incohérents et toute réponse annonçant une libération ou exécution.
Les votes devenus expirés par l'horloge sont signalés même si leur état persistant
est encore VOTING. Ce panneau est en lecture seule, sans bouton de vote ou paiement.
La référence de l'instruction approuvée est visible pour transmission au créateur.
L'absence de résumé dans une ancienne réponse API reste explicitement distincte
de l'absence réelle de proposition. Une relecture manuelle actualise ce résultat.

Les tests Control comprennent les validations de contrat et le rendu HTML statique,
pas une validation interactive navigateur/API/base. Aucun aperçu n'est lancé.

## Formule automatique validée le 12 octobre 2026

Le propriétaire a ensuite validé `ELIGIBLE_REMAINING_PRINCIPAL`, version 1 :
principal éligible moins principal déjà remboursé et instructions en attente,
sans restitution des frais ni taxes. Tour déjà reçu, litige ouvert et succession
ou incident restent en traitement manuel. Le consentement unanime et la vérification
des fonds restent obligatoires avant tout règlement. Cette décision remplace
l'absence de formule indiquée dans les paragraphes historiques précédents.

La sélection AUTOMATIC sur un draft sans conditions acceptées persiste le
descripteur exact de cette formule. Les anciens groupes AUTOMATIC sans descripteur
ne sont pas modifiés rétroactivement et restent sans formule activée. Une formule
inconnue ou une modification de ses garanties est refusée.

`GET contributions/:contributionReference/automatic-refund-quote`, sous les routes
Tontine, exige contexte, MFA et permission conformité. Le serveur vérifie la collecte
et calcule le reste après toutes les instructions non rejetées dans une transaction
sérialisable auditée. Il n'accepte aucun montant client. Un historique de remboursements
Ledger antérieurs ne fournit pas à lui seul le montant restitué : il bloque cette
cotation jusqu'au rapprochement détaillé, au lieu d'inventer un reste remboursable.

La cotation ne réserve ni ne libère de fonds : `executionAuthorized: false`.
Le paramétrage conserve `automaticExecutionEnabled: false` jusqu'à réalisation
du règlement et de ses réserves effectives. La formule est implémentée, mais le
parcours financier complet n'est pas déclaré terminé.

## Cohérence avec le paiement des tours

Avant toute distribution, le service recontrôle maintenant le solde de collecte
contre l'ensemble des engagements confirmés des tours non payés. Les statuts
CANCELLED, BLOCKED et FAILED ne libèrent pas automatiquement leurs montants.
Un déficit global interdit donc le paiement, même si le solde suffit isolément
au tour demandé. Un numéro de tour dupliqué, une projection incohérente ou un
tour source déjà payé bloque également l'exécution.

Un consentement de remboursement APPROVED lié au tour source empêche sa distribution
tant que le règlement et son impact sur les engagements n'ont pas été rapprochés.
Cela évite de distribuer un montant sur lequel le groupe a déjà consenti à un
remboursement. Cette vérification précède la prise d'exécution et les écritures
Ledger dans la transaction sérialisable ; elle ne crée pas de hold central.
Les tests utilisent des doubles transactionnels et vérifient absence de paiement,
de reçu et de changement de statut lorsque ces contrôles échouent.

## Persistance distincte du règlement

Le modèle `TontineRefundSettlement` et la migration additive
`20261216000000_add_tontine_refund_settlements` séparent le règlement de
l'instruction revue, qui reste immuable. Une seule ligne est autorisée par
instruction, décision et compte de réserve ; chaque preuve Ledger est unique.

L'insertion exige RESERVED avec une transaction de réservation POSTED liée à la
collecte d'origine : débit collecte et crédit compte RESERVE technique dédié,
dans la même devise, le même pays et le même environnement, pour le montant exact.
L'instruction doit être approuvée et correspondre au montant et à l'empreinte du
consentement unanime figé. L'opérateur est distinct du maker, du bénéficiaire et
des deux reviewers. Aucune identité, preuve ou allocation ne peut être remplacée.

Seule la transition RESERVED → PAID est possible. Elle exige un paiement POSTED
lié à la réservation : débit réserve et crédit du compte Ledger du wallet payeur
d'origine, pour le montant exact. Une mise à jour de statut seule, un paiement
d'une autre devise, une double réservation et une suppression sont refusés.

La migration est testée sur un PostgreSQL isolé avec des tables parentes minimales,
pas appliquée à une base utilisateur ou production. Le schéma Prisma est validé
et le client régénéré. Cette persistance ne crée pas automatiquement de réserve :
aucune route de réservation/paiement n'est activée par ce changement. Les vérifications
d'éligibilité vivante, fonds disponibles, comptabilisation atomique, raccordement
des écrans et reçu doivent encore être intégrés au service d'exécution.
Le contrôle global migrations/schema local est sauté sans SHADOW_DATABASE_URL ;
le succès du test SQL isolé n'est pas une validation de toute la chaîne historique.

## Moteur interne de règlement manuel

`TontineRefundSettlementService.executeManual` utilise une seule transaction
sérialisable pour le parcours complet collecte → compte RESERVE dédié → wallet
payeur d'origine. Les deux transactions passent par le Ledger existant ; aucune
mise à jour directe de solde n'est effectuée. La réserve persistante et la transition
PAID nécessitent les preuves PostgreSQL décrites précédemment. L'instruction revue
et son montant restent inchangés. Audit opérateur et notification sont atomiques
avec les écritures : leur échec annule l'ensemble du règlement.

Le service recontrôle permission explicite `tontine.refund.execute`, opérateur actif
et indépendant, reviewers actifs et encore autorisés avec leurs preuves d'audit,
preuve financière gelée, wallet d'origine actif, KYC approuvé/non expiré et unanimité
de l'électorat toujours actif. Il refuse les dossiers à rapprocher et le mode AUTOMATIC.
Les droits sont évalués sur des attributions GLOBAL valides et dans le contexte
pays/environnement ; aucun droit n'est attribué automatiquement par ce changement.

Une reprise sur un règlement PAID relit et valide ses preuves Ledger sans nouveau
crédit ni notification. Un état RESERVED préexistant est envoyé au rapprochement,
pas débité aveuglément. Seuls les conflits de sérialisation sont rejoués avec une
limite ; toute autre erreur remonte sans exécution hors transaction.

La migration additive `20261217000000_protect_tontine_refund_consent_evidence` fige
la décision et ses votes dès qu'un règlement y est lié, y compris l'ajout de votes.
Elle est testée avec la migration de règlement sur PostgreSQL isolé. Les tests du
moteur utilisent des doubles transactionnels et ne constituent pas un essai complet
du service + Prisma + Ledger sur une base réelle.

Le moteur est fourni au module NestJS, mais aucune route ni aucun worker ne l'appelle
encore. Avant activation restent le rapprochement des engagements après restitution,
les réserves/restitutions partielles historiques, limites et contrôles de risque du
parcours final, l'API MFA, Control/Client, le reçu et le mode automatique complet.
Cette implémentation ne déclare pas le lot Tontine terminé et ne déplace aucun fonds
utilisateur tant que le raccordement d'exécution n'est pas explicitement activé.
