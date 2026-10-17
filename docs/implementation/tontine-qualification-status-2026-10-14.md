# Tontine — bilan de qualification au 14 octobre 2026

## Périmètre et méthode

Référence distante relue après `git fetch origin main dev` :
`main` = `4ba4d8ff3a0ae80024bb7e6755560fdac3a07978` ; code examiné sur
`dev` = `b140d0127f43e19addcbb3c13047387269261f74`.

Le document officiel `docs/modules/tontine/02-tontine-numerique.md` a été lu
intégralement, sections 1 à 43, puis rapproché de l'inventaire des services,
écrans, tests et notes de qualification. Les décisions validées de parts,
parts partagées, décès et remboursements ne sont pas abandonnées.
Ce bilan ne réécrit pas les exigences et ne certifie pas toute la plateforme :
l'inventaire de fichiers ne vaut pas preuve fonctionnelle, les tests unitaires
ne valent pas parcours HTTP réel, et aucun de ces niveaux ne vaut validation native.

## Lot récent : preuves acquises

Les distributions internes standard et réduite, le remboursement manuel préalable
et le report après remboursement disposent de parcours HTTP authentifiés sur
PostgreSQL privé avec la chaîne complète de migrations. Voir les notes HTTP dédiées.
Le report vérifie unanimité, deux revues indépendantes, opérateur distinct, MFA,
date et grâce, invariance financière/historique, concurrence et idempotence.

Control conserve l'intention incertaine jusqu'à confirmation de la même opération.
Le Client distingue consentement et application, n'affiche plus les dates deux fois,
et confirme un vote même si le plan est exécuté avant sa relecture, sans accepter
un plan substitué ou un vote absent. Ces corrections sont testées, pas qualifiées
par interactions réelles sur appareil/navigateur.

Dernières validations effectivement réalisées, sur leurs commits respectifs :

- API : 835 tests réussis, 1 ignoré ; build NestJS et contrôles TypeScript/ESLint.
- PostgreSQL/migrations : 31 contrôles réussis, dont historique complet,
  redéploiement, diffs Prisma vides, Prisma/Ledger réel et scénario HTTP.
- Control : 75 tests réussis et build Next.js, TypeScript/ESLint.
- Client : 286 tests réussis, TypeScript/ESLint ; pas de build natif ni simulateur.

Ces nombres ne sont pas un pourcentage d'achèvement et ne constituent pas un
nouveau run de toutes les suites sur ce bilan documentaire.

## Rapprochement des 43 sections officielles

« Présent » désigne du code ou des tests identifiés, pas une acceptation production.
« À qualifier » désigne une preuve manquante, pas forcément du code absent.

| Section | Constat et preuve encore nécessaire |
| --- | --- |
| 1 Objet | Domaine Tontine dédié ; réutilisation Entreprise/Hub/API partenaires à qualifier séparément. |
| 2 Principes | Ledger, pricing, rôles et idempotence présents ; pas de certification réglementaire globale. |
| 3 Types | Types représentés ; matrice de readiness par type à établir, sans confondre enum et parcours terminé. |
| 4 Acteurs | Créateur, membres, opérateurs présents ; délégations et organisations à inventorier fonctionnellement. |
| 5 Accès | Invitations et tests dédiés présents ; parcours réels expiration/révocation/BOLA à élargir. |
| 6 Cycle de vie | Gouvernance collective et contrôles présents ; cycle complet création → clôture à qualifier via HTTP. |
| 7 Création | Création guidée Client et règles présentes ; création/adhésion réelle non incluse dans la fixture HTTP actuelle. |
| 8 Calendrier | Génération par parts et tests présents ; qualification HTTP des parts partagées à compléter. |
| 9 Rotation | Ordre initial et permutations par parts présents ; concurrence réelle et parcours mobile à qualifier. |
| 10 Adhésion | Acceptation/éligibilité testées ; HTTP actuel préprovisionne les membres et le KYC. |
| 11 Cotisation | Paiement interne présent ; fixture HTTP poste les cotisations via Ledger, pas tout le parcours HTTP cotisation. |
| 12 Automatique | Aucun mandat partenaire réel certifié ici ; ne pas confondre avec remboursement automatique. |
| 13 Retards | Processor et tests présents ; pénalités, rappels et régularisation réels à qualifier. |
| 14 Distribution | HTTP standard/réduit qualifié pour bénéficiaire individuel ; parts partagées HTTP restent distinctes. |
| 15 Incomplet | Report et versement réduit après remboursement qualifiés ; autres politiques de collecte incomplète non certifiées. |
| 16 Remplacement | Politique FUTURE_UNSTARTED_V1 et transfert transactionnel présents ; HTTP réel à compléter. |
| 17 Sortie | Contrôles et revue manuelle présents ; succession et dette après tour reçu ne sont pas résolues par un simple statut. |
| 18 Gouvernance | Votes et plans présents ; HTTP qualifie refund/replan, pas chaque type de décision. |
| 19 Données | Modèles/mappings/migrations vérifiés globalement ; cela ne certifie pas chaque règle métier. |
| 20 Ledger | Paiements/rollback/idempotence réels qualifiés ; rapprochement de toutes positions historiques à élargir. |
| 21 Pricing | Résolution de frais et snapshots présents ; catalogue complet de politiques et administration à qualifier. |
| 22 RBAC/ABAC | MFA/permissions/contexte testés sur HTTP financier ; matrice exhaustive des routes à compléter. |
| 23 API | Routes dédiées présentes ; couverture HTTP non exhaustive. |
| 24 Événements | Notifications/audits présents ; webhooks externes signés, DLQ et rejeu partenaires non certifiés. |
| 25 Flags | Contrôles de configuration présents ; matrice pays/rails/cohortes à qualifier. |
| 26 Admin | Workspaces Control présents ; interactions navigateur → API → base à qualifier. |
| 27 Notifications | Persistance/dédoublonnage vérifiés pour report/distribution ; livraison push/SMS/mail non prouvée ici. |
| 28 Fraude | Revues et blocages présents ; couverture de tous signaux, sanctions et règles pays non certifiée. |
| 29 KYC/KYB | Contrôles présents ; identité réelle, niveaux/risques/pays et organisations à qualifier. |
| 30 Devises | Contexte pays/devise vérifié ; pas de conversion FX implicite ni de qualification multidevise externe. |
| 31 Réseau | Verrouillage et rapprochement Client/Control présents ; pertes réseau et redémarrage sur appareil à tester. |
| 32 Sécurité | Auth/MFA/IDOR/rejeux/entrées testés sur chemins financiers ; pentest exhaustif et exploitation restent distincts. |
| 33 Rétention | Reçus/documents privés présents ; politiques centrales de rétention/export à qualifier opérationnellement. |
| 34 Résilience | Tests de processors présents ; charge, pannes, métriques et objectifs SLO non mesurés ici. |
| 35 Réconciliation | Contrôle de tour et preuves de remboursement présents ; jobs/cases et relevés partenaires complets à qualifier. |
| 36 Litiges | Dossiers, pièces et transitions présents ; résolution financière/succession de bout en bout non certifiée. |
| 37 Fonctionnel | Nombreux tests présents ; création → clôture et rails externes ne sont pas couverts par le seul HTTP financier. |
| 38 Sécurité tests | Invariants et contraintes SQL présents ; couverture globale BOLA/rate-limit/webhooks à démontrer. |
| 39 Performance | Pas de résultats de charge produits par les lots récents ; seuils à définir selon environnement. |
| 40 Ordre | Plusieurs étapes implantées ; compléter les preuves de qualification plutôt qu'ajouter des règles arbitraires. |
| 41 Acceptation | Ne pas déclarer tout le module terminé/production ready avec les seules preuves actuelles. |
| 42 Hors périmètre | Pas d'avance de fonds, crédit entre membres ou assurance inventée pour débloquer une distribution. |
| 43 Résultat | Base développée et parcours financiers qualifiés ; readiness complète encore à démontrer. |

## Prochains blocs cohérents

Mise à jour après le bilan initial : la [qualification HTTP création/collecte par parts](tontine-http-shared-cycle-v1.md)
couvre maintenant création, invitation, acceptation, trois parts pour deux membres,
rotation initiale unanime, génération persistante et cotisations via HTTP. Les groupes
et obligations ne sont plus préprovisionnés dans ce scénario. Le payout partagé à
échéance et la clôture complète ne sont pas revendiqués ; les dates ne sont pas
modifiées pour faire croire à un cycle intégral terminé.

Mise à jour suivante : la [distribution HTTP partagée](tontine-http-shared-payout-v1.md)
qualifie deux co-titulaires 75/25 sur un groupe synthétique distinct déjà à échéance,
avec cotisations HTTP, KYC revérifié, double revue, concurrence, écritures et reçus/PDF
personnels. Cela clôt cette lacune de qualification ciblée ; trois titulaires,
arrondis non divisibles, succession et clôture complète ne sont pas certifiés.

Mise à jour suivante : [le remboursement automatique](tontine-automatic-refund-qualification-v1.md)
dispose maintenant d'un scénario HTTP + processor + Prisma/Ledger réel, avec opt-in
avant conditions, contrôles de consentement/droits, deux processors simultanés,
reprise et reçu privé. Le déclenchement cron, le déploiement réel et les autres cas
de succession/réconciliation restent distincts.

Mise à jour suivante : [sorties et remplacements HTTP](tontine-replacement-http-qualification-v1.md)
qualifient le transfert futur partagé, son consentement et sa concurrence, ainsi
que la revue manuelle après tour reçu et pour le créateur. La preuve temporelle des
nouvelles exécutions est stabilisée ; aucun historique réécrit. Décès/incapacité
et résolution financière des dossiers ne sont pas déclarés terminés.

Mise à jour suivante : [incidents et justificatifs HTTP](tontine-incidents-http-qualification-v1.md)
qualifient décès et incapacité, rejet/clôture sans preuve, puis dépôt d'octets via
le SDK S3 réel vers un double HTTP local, confirmation et rattachement persistants,
approbation sans paiement automatique et téléchargement privé. Cela ne certifie
ni le stockage externe, ni son chiffrement/signature, ni une succession réelle.

Mise à jour suivante : [litiges HTTP](tontine-disputes-http-qualification-v1.md)
qualifient ouverture, revue, résolution concurrente, appel autorisé et les deux
chemins de clôture. Audit/notification restent uniques et les écritures Ledger
inchangées ; aucune compensation financière ni clôture de tontine n'est présumée.

Mise à jour du 15 octobre : [clôture naturelle manuelle/automatique](tontine-natural-completion-v1.md)
implémentée avec contrôles communs, permissions critiques non attribuées, panneau
Control et automatisation désactivée par défaut. Les fixtures de cycles réglés
partagés sont qualifiées via HTTP/Ledger ; les cycles réduits/remboursés et
l'archivage ne sont pas déclarés clos par ce parcours.

Complément suivant : la même [clôture naturelle](tontine-natural-completion-v1.md)
reconnaît désormais les tours réduits après remboursement partiel, uniquement avec
paiements, consentements et réserves vérifiés. Le dernier tour est cotisé et payé
via HTTP avant clôture ; ni les montants historiques ni les dates ne sont réécrits.
L'annulation après remboursement intégral et l'archivage restent distincts.

Complément suivant : [annulation remboursée et archivage](tontine-cancellation-archive-v1.md)
implémentés selon les conditions validées, avec permissions critiques dédiées,
commandes Control et qualification HTTP/PostgreSQL. Le vote et les remboursements
précèdent la finalisation ; les transitions terminales ne déplacent pas d'argent
et le reçu reste consultable après archivage. Cela ne certifie pas tous les rails,
types de groupes, interactions natives ou procédures juridiques.

Complément sécurité : la matrice HTTP des deux transitions terminales couvre
désormais révocation/expiration/prise d'effet des droits, portée, pays/environnement,
rôle archivé, compte suspendu, session révoquée et séparation des permissions.
Les reçus de remboursement JSON/PDF restent privés après archivage. Voir le
[périmètre de qualification](tontine-cancellation-archive-v1.md) ; les refus
n'altèrent pas l'état du groupe, les audits métier ou les notifications. Cela ne
transforme pas ces tests ciblés en certification globale de sécurité.

Complément Client : la [revalidation des confirmations financières](tontine-client-financial-revalidation-v1.md)
relit le groupe, les cotisations/devis et les distributions avant soumission. Un
statut devenu inactif, un montant, wallet ou bénéficiaire modifié impose une
nouvelle vérification. La préparation reste distincte du débit. Les 296 tests
Client, TypeScript/ESLint et exports Expo Android/iOS passent ; aucun parcours
interactif sur appareil n'est revendiqué et aucun écran n'est redessiné.

Complément justificatif : le [reçu personnel de cotisation](tontine-contribution-receipt-v1.md)
rend consultable et téléchargeable le document déjà créé au paiement, avec preuve
Ledger/pricing et hash historique vérifiés. Le reçu initial est distingué du
remboursement, l'accès reste réservé au payeur après archivage, et aucun mouvement
financier n'est créé par cette consultation.

Complément automatisation : les [traitements de retard et rappels](tontine-scheduler-lifecycle-v1.md)
revérifient groupe/membre ACTIVE avant écriture. Les états annulés, archivés et
autres états inactifs ne voient plus leurs cotisations reclassées par ce worker.
La qualification vérifie concurrence/rejeu et invariance du Ledger/calendrier sur
PostgreSQL ; elle ne certifie pas l'ordonnancement ou la livraison externe.

Complément expiration : [invitations et décisions](tontine-expiry-batches-v1.md)
sont traitées par lots bornés et transactions individuelles, sans qu'une erreur
d'audit annule tout le lot. Référence/statut/date sont revérifiés et la pagination
est partagée avec les cotisations. Les fixtures PostgreSQL couvrent concurrence,
rejeu et conservation des adhésions actives, votes, calendrier et Ledger.

Complément parts partagées : [trois bénéficiaires 50/30/20](tontine-http-three-holders-v1.md)
sont couverts par collecte/revues/distribution HTTP, blocage KYC du troisième,
concurrence, soldes individuels et reçus PDF privés. Lors de cette qualification
initiale, la répartition indivisible 33,33/33,33/33,34 était refusée. Cette limite
a depuis été levée après validation utilisateur de l’arrondi, voir le complément
du 16 octobre ci-dessous ; ce n’était pas une règle déduite implicitement.

1. Qualification HTTP du cycle création/adhésion/parts/calendrier/cotisation et
   distribution avec parts partagées, en réutilisant le harness PostgreSQL privé.
2. Qualification du worker de remboursement automatique : droits, activation
   explicite, consentement, reprise, concurrence et reçu, sans activation production.
3. Remplacement/sortie/succession/incidents : distinguer ce qui se termine réellement
   de ce qui exige une revue manuelle et une décision financière/juridique autorisée.
4. Validation interactive des parcours Client et Control, réseau interrompu compris,
   uniquement lorsque le lancement du simulateur/aperçu est demandé.
5. Matrices pays/types/rails, réconciliation, charge, sécurité et exploitation avant
   production ; aucun fournisseur réel ni changement légal présumé.

Le lot récent « remboursement manuel → replan réduit ou report » peut être fermé
comme qualification backend ciblée. La Tontine complète n'est pas déclarée terminée.
Les points ci-dessus ne doivent pas être transformés en nouveaux choix produit
sans validation si le cahier des charges et les décisions existantes ne les définissent pas.

## Complément — arrondi des distributions validé le 16 octobre 2026

La règle des plus grands restes, départagée par l’ordre figé, est désormais
implémentée pour les nouvelles preuves version 2. Les preuves version 1 restent
exactes et immuables. Voir [le périmètre, les garanties et la migration](tontine-payout-rounding-v1.md).

Complément : le cycle [remboursement partiel → distribution réduite partagée](tontine-reduced-shared-http-v1.md)
est également qualifié sur PostgreSQL/HTTP avec net indivisible, blocage KYC après
revues, reprise, concurrence, soldes individuels et deux reçus PDF privés. Il ne
remplace pas les qualifications de création complète ou les revues juridiques.

Complément Client : la [projection des distributions et leur confirmation](tontine-client-payout-evidence-v1.md)
respectent l’ordre figé, privilégient le paiement réduit confirmé sur sa préparation
historique et bloquent les réponses ambiguës ou déséquilibrées avant confirmation.
Le backend et la direction visuelle ne changent pas.

Complément Control : le [contrat de versement réduit](tontine-reduced-payout-control-v1.md)
expose et valide maintenant la politique exacte ou arrondie issue de la preuve
persistée. Sans cette correction, Control refusait les nouveaux nets indivisibles.
Les tests couvrent la parité avec le calcul backend et le refus de substitutions ;
le parcours interactif navigateur reste à qualifier sur demande.

## Décision suivante — conserver chaque part exacte

La dernière consigne utilisateur [remplace l’arrondi par la conservation des parts exactes](tontine-exact-entitlements-decision.md).
L’arrondi n’est plus utilisé pour les nouvelles préparations ; les dossiers
arrondis non payés ne peuvent pas obtenir une nouvelle approbation ou distribution.
Les preuves historiques payées restent lisibles. Le crédit des fractions dans
les comptes individuels nécessite encore une évolution transversale du Ledger :
il n’est pas déclaré implémenté par le simple refus des calculs indivisibles.

Complément : le [socle exact et la lecture API des droits](exact-minor-amounts-foundation-v1.md)
calculent désormais les parts fractionnaires sans réattribution ni flottant.
Cette lecture auditée ne crée pas de paiement ou de solde ; les fractions ne sont
pas encore créditées dans le Ledger persistant.

Complément suivant : la [persistance centrale version 2 sous verrou](ledger-fractional-persistence-v2.md)
ajoute les fractions aux écritures, aux soldes Ledger/Wallet et à l'historique,
avec des garde-fous PostgreSQL. Elle est qualifiée sur une base jetable et reste
désactivée sur tous les journaux existants. Les distributions Tontine, preuves,
reçus et autres consommateurs financiers doivent encore être raccordés avant
activation ; le lot Tontine fractionnaire n'est donc pas déclaré terminé.

Complément suivant : les [contrôles financiers fondés sur les soldes exacts](ledger-exact-balance-consumers-v1.md)
comptent maintenant les fractions lors des paiements, devis, opérations d'épargne,
cash, cotisations et contrôles de financement Tontine. Un paiement métier réel
sur PostgreSQL vérifie le cumul de deux demi-unités et l'absence de double dépense.
L'activation des distributions fractionnaires reste bloquée jusqu'au raccordement
des snapshots, preuves de paiement, reçus et interfaces.
