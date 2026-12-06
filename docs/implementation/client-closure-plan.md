# Mansa Client — registre central de clôture

Ce document organise la fin du développement, pas une réduction du périmètre.
Aucune exigence officielle, aucun sous-module et aucune décision utilisateur
validée ne sont supprimés. Une ancienne livraison ou un fichier présent ne vaut
pas validation du parcours complet. Aucun pourcentage n’est déduit du nombre
de fichiers, de tests ou de chapitres.

## 1. Autorité et couverture des sources

- Cahier officiel : `origin/main`, commit `4ba4d8ff3a0ae80024bb7e6755560fdac3a07978`.
- Base code avant ce lot : `365cf7750a65223e751dceee99e4ff4cb0b056c4` sur `dev`.
- Décisions utilisateur : cinq espaces, Crédit & Projets dans Finances, headers
  contextuels, Jini au même emplacement, design dark premium sobre et accents
  propres à chaque espace. Les images du PDF sont des exemples, sauf le logo retenu.
- Design : noir/graphite/blanc/gris, couleurs peu saturées en accents, composants
  fins, or identitaire ponctuel, vert positif/rouge danger, CTA blanc possible,
  transparence utile uniquement. Pas de refonte d’un autre écran sans validation.
- Aucun aperçu sans demande ; intégration Control pour chaque parcours concerné.

`client-closure-source-index.json` référence **tous les fichiers suivis de main** :
348 documents Markdown et les deux autres fichiers. Les documents sont lus en
entier par le générateur, sans filtre de mots-clés. Les 19 987 ancres conservent
les bornes de lignes et l’empreinte de chaque portion, y compris listes/tableaux.
Le texte officiel n’est ni copié intégralement ni modifié.

**Attention : cet index n’est pas une lecture sémantique exhaustive ni une matrice
de conformité terminée.** Les entrées restent `NOT_REVIEWED / TO_CLASSIFY` tant
qu’une revue humaine/technique ne les a pas reliées aux parcours et aux preuves.
Les ancres ne sont pas autant de fonctionnalités ou de nouveaux petits lots.
Aucun chapitre transverse ou d’une autre application n’est exclu automatiquement.

Commandes après `git fetch origin main` :

```sh
pnpm client:closure:check
pnpm client:closure:index  # actualiser après analyse des changements, jamais valider automatiquement
node --test tests/client-closure-inventory.test.mjs
```

Le contrôle détecte une différence de source, pas seulement un changement de titre.
Il n’est pas ajouté aveuglément à une CI qui ne récupère pas `origin/main`.

## 2. Gros blocs d’exécution — toutes les sous-exigences restent dedans

| Bloc | Périmètre conservé | Point d’entrée code existant | État de clôture |
| --- | --- | --- | --- |
| C1 — Entrée et identité | Splash, onboarding, inscription/photo/pays, connexion/OTP, récupération, KYC manuel/OCR, consentements, profil, appareils, sécurité, permissions | `apps/client-mobile/src/screens/{Splash,Onboarding,Register,Login,Kyc,ProfileEditor,SecurityCenter}Screen.tsx` | Présence partielle connue ; conformité complète et parcours sur appareil non revalidés |
| C2 — Accueil | Solde exact, actions, activité mensuelle/solde historique, détails/menu/note/justificatif/reçu/partage/aide, analyse Accueil distincte et carte du monde, recherche, accès Cartes, notifications dans le profil | `HomeScreen`, `ActivityScreen`, `HomeAnalysisScreen`, `ActivityReceiptScreen` | Livraisons historiques à rapprocher du cahier, notamment petits détails/motion/haptique et emplacement des contrôles |
| C3 — Virements et échanges | Nouveau paiement, contacts/identification, QR, demandes, conversations privées/groupes, partage inégal exact, bénéficiaires, calendrier, historique, rails internationaux/partenaires | `MansaTransferScreen`, `ConversationsScreen`, `ExpenseShareScreen`, `ScheduledTransfersScreen` | Non clos : vérifier tous les sous-parcours, sécurité, reprise réseau et raccordements |
| C4 — Finances | Budgets, coffres/épargne, Crédit & Projets, analyse financière distincte, marchés/crypto/bourse selon cahier, tontines et autres fonctions affectées ici | `FinanceScreen`, `BudgetsScreen`, `SavingsVaultsScreen`, `CreditScreen`, `ProjectsScreen`, `Tontine*` | Non clos ; preuves récentes détaillées dans les documents d’implémentation, pas validation globale |
| C5 — Mansa+ | Plans/abonnements, Points/Miles, fidélité, voyages, eSIM, mini-produits, catalogue et contrôles administrables, accès Cartes | `MansaPlusScreen`, `MansaPlusJourneyScreen`, `Loyalty*`, `Subscription*` | Non clos : revue du catalogue et de tous les détails des parcours/états, sans fausse offre active |
| C6 — Services | Mes services, cash/agents/localisation, cartes, services institutionnels et tous les autres modules affectés par le cahier ou décision validée | `ServicesScreen`, `MyServicesScreen`, `CashNetworkScreen`, `CardsScreen` | Non clos : destinations et sous-parcours à rapprocher du référentiel complet |
| C7 — Transverse et qualification | Jini au même emplacement, notifications, confidentialité, documents/PDF/export, support/litiges/fraude, pays/devises/éligibilité/limites, observabilité, Control, accessibilité et tests de bout en bout | API Gateway, modules Client/Control, `docs/implementation/` | Non clos : dépendances transverses à traiter dans les blocs concernés et qualification finale |

Les modules cités ailleurs dans les sources (dont tontines, cagnottes/dons,
messagerie, paris sportifs et extensions) ne disparaissent pas si cette synthèse
ne détaille pas chacune de leurs options. L’index garde leur référence ; leur
destination validée et leurs exigences doivent être reliées avant clôture.
Il faut classifier les sources transverses/anciennes avant d’affirmer « tout recensé ».

## 3. Comment un élément peut réellement passer à terminé

Pour chaque parcours, conserver ensemble : source exacte + décision utilisateur,
destination dans les cinq espaces, backend et règles de sécurité, frontend et
sous-écrans, intégration Control, contrat partenaire éventuel, tests nommés et
validation sur appareil. Une correspondance de nom de fichier n’est pas une preuve.

Un parcours partenaire doit avoir son interface, ses états, ses validations et son
point de raccordement. Sans connecteur actif, ne pas inventer une carte émise, un
solde, un rendement ou un paiement réussi. L’état commercial reste gouverné par
Control ; l’absence de fournisseur ne justifie pas d’omettre toute l’interface.

Une amélioration réellement hors cahier reste une proposition soumise à validation,
pas un nouveau chantier glissé dans la clôture. Les cas incertains restent inscrits,
sans être renommés « terminés » ou oubliés pour accélérer.

## 4. Bloc exécuté avec ce registre

### Partages dans Notifications et Activité

Source : document 42-6, §10 et §13. Une notification de partage ou de rappel ouvre
le suivi ciblé dans Activité. La demande reçue, le règlement, le refus et
l’annulation notifient le destinataire concerné, sans paiement à l’ouverture.
L’API rend visibles les parts de l’organisateur ou la propre part du participant :
en attente, réglée, refusée, annulée, expirée, non envoyée ou invitée externe.
L’échéance est celle de la demande existante ; la fenêtre de création Mansa reste
de 30 jours. L’Activité conserve le masquage des montants et n’ajoute aucune
écriture au Ledger. Les invités restent hors paiement Mansa.

En vue générale, les parts sont intercalées dans la chronologie d’Activité.
Quand le mouvement Ledger du règlement est visible, la ligne existante porte
le statut de partage sans dupliquer le montant. Le détail ouvert depuis une
notification reste ciblé. Le refus combine un signe rouge et le libellé lisible.
La copie du lien d’une demande utilise le retour commun « Copié », avec
animation réduite selon les préférences et retour tactile si activé.
Control permet de régler séparément la durée des nouvelles demandes (7 jours
par défaut) et des nouvelles parts (30 jours par défaut), dans la plage 1–90.
L’édition globale nécessite la permission dédiée `transfer.request-expiry.manage`,
le MFA et un motif. Le serveur journalise les valeurs avant/après et refuse de
remplacer un réglage modifié entre-temps. La migration ne réécrit pas les parts
existantes ; les nouvelles conservent leur échéance jusqu’à leur règlement ou
expiration, y compris si une demande doit être envoyée à nouveau. L’ouverture
du réglage en recette ou en production exige la migration puis l’attribution
explicite de la permission au rôle autorisé.
Les formulaires de création lisent ces durées avant envoi. Si cette lecture
est indisponible, ils n’annoncent pas de durée non vérifiée. Le suivi des
nouvelles parts montre la date fixée lors de la création, pas le réglage
administratif courant.
Le mobile n’envoie plus de date calculée pour une nouvelle demande d’argent.
Le serveur exige le réglage Control pour toute nouvelle création. Une ancienne
commande conservée localement peut encore contenir une date dans son empreinte
de reprise ; elle ne remplace jamais le réglage serveur d’une création nouvelle.
Un nouveau partage exige lui aussi une règle disponible avant toute création de
groupe, discussion ou part. La fenêtre historique de 30 jours reste utilisée
uniquement pour les partages antérieurs qui n’enregistraient pas cette date.
Le même écran Control pilote le plafond et l’intervalle des rappels de partage.
Les valeurs initiales de migration conservent 3 rappels et 24 h. Un plafond
de zéro suspend les rappels. Le serveur lit la règle courante à chaque rappel ;
les préférences du destinataire et l’échéance enregistrée restent prioritaires.

Preuve PostgreSQL : `RUN_REQUEST_POLICY_POSTGRES_TEST=1 node --test tests/request-policy-postgres.test.mjs`
rejoue les migrations dans une instance
jetable. Le test vérifie les dates d’origine et les nouvelles dates après une
mise à jour, les lignes d’audit, l’accès à Activité et les notifications réelles
en base, notamment un seul rappel en cas d’envoi concurrent. Il ne valide ni le
débit Ledger, ni la livraison du push système, ni l’affichage sur appareil.

Ce raccordement couvre C2/C3/C7 sans clore ces blocs ni la livraison native.
Reste notamment la recette sur appareil des transitions, de la réception des
notifications hors application et des parcours avec connecteur.

### Qualification de clôture — 25 novembre 2026

La référence distante de `main` reste celle du registre. Deux tests et la
vérification de l’index ont confirmé la couverture des 348 documents. Ce contrôle
ne valide pas les exigences fonctionnelles à la place d’une recette.

Le contrôle de compilation a produit les deux bundles Expo, iOS et Android, sans
ouvrir de simulateur. TypeScript Client/API a passé ; 604 tests Client et 1 131
tests API ont réussi, avec un test API ignoré. Le nouveau test de session distingue une permission native
transitoire d’un passage en arrière-plan : le premier ne verrouille plus Mansa,
le second reste protégé. Une erreur native n’ouvre pas la session, un résultat
obsolète ne déverrouille pas après un nouveau verrouillage, et la configuration
Expo génère le motif d’usage Face ID.

La clôture complète reste conditionnée à des preuves distinctes, à collecter
sur un environnement de recette avec des comptes et fonds de test :

- **Accès et Accueil** : installation, inscription et connexion, reprise de session,
  permissions, historique, détail et reçu privé, analyse et carte.
- **Virements et Finances** : confirmation, reprise après coupure, statut Ledger,
  calendrier, partage, budgets, création de coffre, Crédit & Projets et parcours collectifs.
- **Mansa+ et Services** : sous-parcours et navigation, catalogue, contrôle des
  modes publié depuis Mansa Control, refus propre sans connecteur, exécution
  réelle uniquement pour les fournisseurs configurés en recette.
- **Qualification native** : essais iOS et Android sur appareil, validation visuelle
  écran par écran et contrôle des fonctions natives. Un export Expo n’est ni un
  build signé ni un essai fonctionnel sur appareil.

Aucune de ces preuves n’est remplacée par le nombre de tests ou par la présence
d’un écran. Aucun changement n’a été apporté au cahier officiel.

### Bloc initial : coffres partagés

Correction fonctionnelle confirmée : les coffres partagés étaient absents de la
liste des participants. Le serveur les découvre désormais selon l’adhésion ACTIVE
et la visibilité SHARED, dans le même snapshot que les soldes. Une projection
explicite expose le rôle courant sans révéler clé de replay, hash, compte Ledger
ou liste des autres membres. Le propriétaire garde son historique archivé.

Le Client distingue propriétaire/contributeur/lecteur ; le contributeur peut
alimenter et demander un retrait soumis à approbation, pas gérer/archiver/reprendre
le coffre. Le lecteur n’a pas de commande financière. Un rôle absent ou inconnu
ne devient jamais implicitement propriétaire. Le serveur reste l’autorité des droits.
Les adhésions supprimées et les coffres devenus privés ne sont plus découverts.

Ce bloc ne termine pas toute l’épargne ni C4. La reprise persistante des créations,
demandes et règles est traitée dans le bloc suivant (§5). Restent les contrôles
produit/risque complets et la qualification visuelle/native. Le suivi historique
reste conservé dans `MANSA-CLIENT-CONFORMITE.md`.

### Vérifications du bloc

La suite Client passe ses 447 tests ; la suite API passe 1 000 tests avec un test
optionnel ignoré. Les 13 tests ciblés épargne passent également après le contrôle
transactionnel des droits. Le cycle PostgreSQL isolé confirme la découverte par
rôle, les refus côté serveur et l’absence de mouvement Ledger lorsqu’une adhésion
est révoquée entre lecture et écriture. Les exports Expo hors ligne iOS et Android
réussissent ; ils ne constituent pas une validation visuelle sur appareil.

L’index source et ses deux tests passent. Ces résultats valident ce bloc, pas la
conformité sémantique de tous les documents ni la clôture de Mansa Client.

## 5. Reprise persistante des créations et demandes d’épargne

Le Client conserve désormais avant l’envoi la création d’un coffre (y compris son
versement initial), d’une programmation ou d’une demande de retrait à approuver.
Le stockage natif privé est séparé par origine API et wallet, sans jeton ni réponse
serveur complète. Les montants restent des chaînes exactes. Une seule de ces trois
commandes peut être en attente par compte ; les mouvements financiers directs
conservent leur propre journal existant.

Au redémarrage, la restauration ne fait aucune requête de création. Une reprise
explicite utilise le corps et la clé d’origine ; une confirmation stockée n’est
pas renvoyée. La demande non confirmée ne peut pas être écrasée ou supprimée
silencieusement. Une défaillance d’écriture initiale interdit l’envoi ; une
défaillance de sauvegarde de confirmation conserve la demande à réconcilier.
L’écran expose cette vérification et bloque les nouvelles créations concernées
ainsi que l’archivage tant qu’une demande reste non résolue.

Le serveur reconnaît une programmation déjà créée avant de réappliquer les
conditions variables de nouvelle création (date future, coffre actif, wallet
actif et capacité de nouvelle opération). Il exige toujours la propriété du
coffre et la même empreinte de requête. Le replay restitue l’état courant sans
nouvelle programmation, sans réactivation et sans écriture Ledger.

Limites : aucune annulation locale d’une demande incertaine n’est ajoutée sans
preuve serveur de non-exécution ; une erreur durable ou un enregistrement corrompu
reste à traiter avec l’assistance. Les anciens essais non persistés ne sont pas
reconstitués rétroactivement. Ceci ne remplace ni les contrôles produit/risque,
ni les scénarios visuels sur appareil, ni la clôture de C4 ou de toute l’application.

Vérifications : 456 tests Client réussis ; 1 003 tests API réussis et un test
optionnel ignoré. Le cycle PostgreSQL isolé confirme la reprise après pause sans
duplication et sans écriture Ledger. TypeScript Client/API, compilation NestJS,
ESLint des fichiers modifiés et exports Expo iOS/Android réussissent. Aucun aperçu
ni test visuel sur appareil n’est revendiqué dans ce bloc.

## 6. Attente réseau bornée et conservation des demandes incertaines

Le transport commun de toutes les lectures et mutations d’épargne borne maintenant
à 30 secondes l’attente cumulée des en-têtes et du JSON. Le mécanisme de délai
déjà utilisé pour les documents est réemployé, sans nouvelle dépendance. Un signal
d’annulation est transmis au transport ; même si le transport natif l’ignore,
l’appel Client rend la main à l’échéance. Aucune relance automatique n’est ajoutée.

Ce délai ne prouve pas une annulation serveur. Les journaux persistants de création,
programmation, demande de retrait, versement et retrait conservent leur requête et
leur clé jusqu’à une reprise explicite confirmée. Une réponse tardive ne peut pas
transformer un appel déjà expiré en confirmation locale ou supprimer sa demande.
Les validations d’origine/TLS, le refus de redirection, l’authentification, l’absence
de cache et les erreurs localisées restent conservés.

Les tests couvrent les en-têtes bloqués, les corps JSON bloqués, le transport ignorant
l’annulation, les réponses tardives, la libération du verrou et la reprise exacte
des cinq écritures persistantes, sans conversion numérique des montants.

Limites : cela ne garantit ni la disponibilité de l’API ni l’annulation d’une
écriture distante. Les autres transports de l’application et les appels préalables
au chargement du wallet ne sont pas certifiés par ce bloc. Aucun changement du
design, de la politique produit, du schéma ou des fonctionnalités métier.

Vérifications du bloc : 468 tests Client réussis, dont 12 nouveaux scénarios de
délai/reprise ; TypeScript, ESLint des fichiers modifiés et formatage validés.
Les exports Expo iOS et Android réussissent sans ouverture d’aperçu. L’API et le
schéma n’étant pas modifiés, aucun nouveau résultat de suite backend n’est revendiqué.

## 7. Contrats et transport privé des Budgets Client

Référence fonctionnelle : `docs/money-management/budgets-coffres-et-objectifs.md`,
notamment §§3–5, 14, 16–18 et 23. Ce bloc ne transforme pas un budget indicatif
en réserve comptable ni en blocage de paiement.

Les listes, consommations et confirmations sont désormais validées avant leur
utilisation par l’écran : montants décimaux entiers exacts, dates ISO cohérentes,
devise, périmètre et statut reconnus, identifiants distincts. La consommation
conserve l’égalité exacte limite/dépensé/reste et la cohérence du dépassement.
Les champs internes supplémentaires ne sont pas projetés vers l’affichage.

La création valide son intention avant transmission, ne transmet que les champs
nécessaires et confirme le wallet, le titre, la devise, la limite, le périmètre,
la période et le statut retournés. Les wallets autorisés autres que le wallet
principal ne sont pas interdits arbitrairement : leur autorisation demeure serveur.
Les changements de statut exigent le même budget et le statut demandé dans la
réponse. Un simple HTTP 200 ou une réponse vide ne vaut plus confirmation.

Le transport reprend la validation origine/TLS existante, refuse les redirections,
évite le cache, borne en-têtes et JSON et ne révèle pas les erreurs techniques
serveur. Aucune relance automatique d’une création non idempotente n’est ajoutée.

La reprise persistante/idempotence serveur des créations est traitée au §9 ;
les doubles soumissions et réponses périmées de l’écran sont traitées au §8.
Restent notamment :
gestion serveur concurrente des statuts, configuration des alertes et conformité
complète des périodes/icônes/couleurs. Le calcul de consommation actuel couvre
PERIOD et CATEGORY ; les autres scopes existants ne sont pas déclarés complets.
Les graphiques, le visuel et la qualification sur appareil ne sont pas validés
par ce bloc. Aucun changement de schéma, de Ledger ou de design.

Vérifications : 475 tests Client réussis, TypeScript Client, ESLint et formatage
des fichiers du bloc validés, exports Expo iOS/Android réussis. Aucun aperçu ni
validation visuelle sur appareil ; le serveur n’est pas modifié dans ce bloc.

## 8. Séquencement des actions et isolation du parcours Budget

L’état de l’écran est séparé par origine API et wallet. La déconnexion ou le passage
hors ligne démonte le contenu privé ; les anciens chargements et actions ne peuvent
plus remplir l’écran du compte suivant. Un chargement plus récent supplante le
précédent, et démarrer une mutation invalide les lectures antérieures à cette action.

Un verrou synchrone interdit les actions concurrentes avant même le prochain rendu
React. Les créations et changements de statut partagent ce verrou ; les boutons,
textes et sélecteurs de périmètre sont désactivés pendant l’envoi, et les changements
de date sont ignorés pendant une action. Les résultats, erreurs et nettoyages
asynchrones sont gardés. Le formulaire vérifie aussi une date de fin invalide.
La disposition, les couleurs et les parcours existants ne sont pas refondus.

La lecture préalable du compte source utilise désormais le transport Budget privé
et borné, vérifie le wallet demandé, sa devise, son pays et son état actif, et ne
projette pas les champs internes. Une erreur ou un transport bloqué libère le verrou
sans lancer une création avec un compte non confirmé. L’écran expose le chargement,
l’absence de budgets et une actualisation explicite après erreur.

Limites : ce verrou ne couvre ni plusieurs appareils ni un redémarrage. Une
interruption après création distante reste à réconcilier ; aucune idempotence ou
annulation serveur n’est inventée. Les brouillons ne sont pas persistés dans ce bloc.
Les tests de séquencement exécutent les promesses contrôlées ; le raccordement
React est vérifié par contrat source, pas par une interaction native sur appareil.

Vérifications : 483 tests Client réussis ; TypeScript, ESLint et formatage du bloc
validés, exports Expo iOS/Android réussis. Aucun aperçu lancé. Le guide React a
orienté l’isolation par clé, les dépendances des effets et les gardes de réponse ;
aucune nouvelle bibliothèque ni modification du serveur ou du schéma.

## 9. Création Budget persistante et idempotence serveur

La création accepte une clé optionnelle, unique par propriétaire. Son empreinte
canonique inclut le wallet, titre normalisé, périmètre/valeur, devise, montant et
période ; le pays fourni par le Client n’est toujours pas une autorité. Une même
clé avec un contenu différent est refusée. Deux insertions concurrentes convergent
vers le même budget. Une reprise restitue son état actuel, même archivé, sans le
réactiver, sans appliquer une nouvelle capacité de création et sans écriture Ledger.
Le propriétaire authentifié reste imposé dans la recherche de replay.

Une migration additive ajoute les métadonnées nullable, l’unicité par propriétaire,
une contrainte de cohérence et l’immutabilité propriétaire/clé/empreinte. Les
budgets historiques et anciennes créations sans clé restent compatibles. Les
lectures publiques ne projettent pas les nouvelles clés/empreintes internes.
Ordre de livraison : migration, API, puis Client ; voir le README de migration.
Aucune base applicative ou production n’est migrée par les tests isolés.

Le Client sauvegarde la création avant envoi dans SecureStore, par origine et wallet,
sans jeton ni réponse complète. Après redémarrage, restaurer ne transmet rien.
La reprise explicite garde le corps et la clé ; une confirmation durable n’est pas
renvoyée. Une erreur d’écriture initiale empêche l’envoi et une erreur d’écriture de
confirmation laisse l’intention récupérable. Une création non confirmée ne peut
pas être écrasée ou oubliée pour en soumettre une autre. Les montants restent exacts.
Le contrôle visuel de récupération réemploie les composants existants, sans refonte.

Limites : aucun rattrapage rétroactif des créations antérieures sans clé ; une
demande corrompue ou définitivement impossible reste à traiter par l’assistance.
La reprise est celle d’une création de budget indicatif, pas d’un débit financier.
Le cycle concurrent des statuts est traité au §10. Les autres périmètres de consommation, les alertes
et la qualification visuelle/native restent ouverts ; tout C4 n’est pas clos.

Vérifications : 490 tests Client réussis ; 1 005 tests API réussis et un test
optionnel ignoré ; 11 contrôles de socle/sécurité réussis. Le PostgreSQL isolé
applique toute l’histoire, confirme la parité structurelle avec Prisma, les
insertions concurrentes, le refus de contenu modifié, l’isolation propriétaire,
l’immutabilité et les anciennes créations NULL. Schéma Prisma valide, TypeScript
Client/API, compilation NestJS, ESLint et formatage du bloc validés. Exports
iOS/Android réussis sans aperçu ni validation visuelle sur appareil.

## 10. Statuts Budget concurrents et archivage terminal

Les mutations de statut utilisent maintenant un prédicat atomique portant sur
l’identifiant, le propriétaire et le statut effectivement lu. Une action ancienne
ne remplace plus aveuglément un état modifié entre lecture et mise à jour. La
réponse relit la projection publique : si le statut attendu n’est pas atteint,
le serveur renvoie un conflit demandant une actualisation, pas un faux succès.
Il ne réessaie pas automatiquement une transition différente.

Demander un statut déjà atteint vérifie les droits courants et retourne l’état
public sans écriture, sans changer `updatedAt` ni les preuves de création.
Cette vérification d’état n’est pas un journal de commandes : si un autre appareil
a modifié le budget entre-temps, les conditions courantes continuent de s’appliquer.
Le statut ARCHIVED interdit toujours pause/reprise ; une migration additive étend
cette règle aux UPDATE SQL, y compris ceux d’une ancienne instance API.

Les tests PostgreSQL synchronisent deux requêtes au moment de leur écriture pour
provoquer pause contre archivage puis reprise contre archivage. Une transition
perdante est refusée ou confirme l’état identique déjà atteint. Un archivage
refusé par conflit peut être redemandé explicitement sur l’état frais. Une fois
archivé, ni l’API ni un UPDATE direct ne peuvent rouvrir le budget. La vérification
d’un archivage confirmé laisse son horodatage intact et ne produit aucun Ledger.

La migration ne réécrit aucune ligne et n’ajoute aucune table ou dépendance.
Migration puis API, sans déploiement en production dans ce bloc. Le guide backend
a conduit à conserver NestJS/Prisma et à limiter la correction au prédicat de
mutation et à l’invariant SQL. Aucun écran ou design n’est modifié.

Vérifications : 1 009 tests API réussis, un test optionnel ignoré ; 490 tests
Client et 11 contrôles de socle réussis. Le cycle PostgreSQL isolé applique
l’histoire complète, confirme la parité Prisma, les deux courses réelles et le
refus SQL de réouverture. TypeScript API, ESLint, formatage et compilation NestJS
validés. Aucun nouvel export mobile, aperçu ou test visuel n’est revendiqué.

## 11. Consommation Budget exacte, fractions Ledger et alertes

L’examen du document 93 et du Ledger a montré un défaut prioritaire avant
l’élargissement des périmètres : le calcul Budget lisait uniquement `amount`,
alors que le Ledger supporte aussi `fractionalAtoms`. Les dépenses par période et
catégorie sont maintenant agrégées en atomes exacts avant toute projection entière.
Deux demi-unités mineures restent donc une unité entière et une fraction résiduelle
n’est pas perdue. Aucun montant monétaire n’est converti en Number.

Si le résultat possède une fraction, le contrat expose `precisionVersion: 2`,
`exactSpentAmount` et `exactRemainingAmount` avec numérateur/dénominateur canoniques.
`spentAmount` et `remainingAmount` restent des projections entières de compatibilité,
pas les valeurs financières complètes. Les réponses purement entières gardent leur
forme précédente. Le Client vérifie ensemble projections, valeurs exactes, limite,
reste et dépassement, puis utilise le formateur exact existant pour les deux montants.
Seul le pourcentage décoratif est réduit à deux décimales, sans arrondir un montant
ni décider du dépassement à partir de ce pourcentage. Le dépassement et les alertes
50/75/90/100 % utilisent les valeurs exactes côté serveur.

La comparaison des catégories et notifications utilise la même normalisation NFC,
espaces et casse française. Une répartition analytique entière dont le total ne
couvre pas exactement une dépense fractionnaire est refusée pour la catégorie ;
la fraction n’est ni absorbée ni attribuée arbitrairement. Le suivi global par
période reste exact et indépendant de cette répartition.

Compatibilité : qualifier ensemble l’API et le Client supportant la précision 2.
Une ancienne application ne peut pas être déclarée compatible avec ces résultats
fractionnaires : ses contrôles peuvent refuser les projections devenues insuffisantes.
Ne pas interpréter ce refus comme une absence de dépense ou de fraction. Aucun
nouveau déploiement en production n’est réalisé dans ce bloc.

Vérifications : 1 014 tests API réussis, un test optionnel ignoré ; 494 tests Client
réussis. PostgreSQL isolé confirme un vrai débit Ledger d’une demi-unité et les deux
budgets période/catégorie conservant exactement la moitié dépensée et la moitié
restante, sans écriture financière produite par leur lecture. TypeScript Client/API,
ESLint, formatage, compilation NestJS et exports iOS/Android validés. Pas de migration
ni de nouvelle dépendance. Les guides backend/React ont conduit à réutiliser la
précision Ledger et le formateur existants, sans refonte de l’écran ni aperçu.

Restes : périmètres MERCHANT/CARD/PROJECT/GROUP/COUNTRY, répartition analytique
fractionnaire complète, snapshot de calcul unique, bornage/agrégation performante,
configuration complète des alertes et qualification visuelle/native. La politique
d’inclusion existante des types et bornes de période n’est pas changée implicitement.

## 12. Lectures Budget limitées aux périodes pertinentes

Le calcul ne charge plus systématiquement tout l’historique Ledger et toutes les
annotations du propriétaire. Les trois sources appliquent maintenant l’union des
périodes des budgets suivis, avec les bornes inclusives existantes. Les intervalles
disjoints ne sont pas remplacés par une grande fenêtre qui inclurait leurs trous.
Les catégories et répartitions exigent aussi une transaction POSTED avec un débit
POSTED appartenant au propriétaire ; l’isolation par propriétaire reste explicite.

Les débits des autres wallets du même propriétaire ne sont volontairement pas
retirés de ces transactions : ils servent à refuser les répartitions multi-wallets
ambiguës. Restreindre trop tôt au seul wallet du budget masquerait cette anomalie.
Le contrôle final par wallet, devise et période reste présent dans le calcul.
Aucun mouvement financier, changement de politique d’inclusion ou écran modifié.

Trois tests supplémentaires couvrent les fenêtres disjointes, les filtres de chaque
source, le maintien du refus multi-wallet et l’absence de lecture des sources pour
les périmètres non raccordés. Le guide backend conduit à conserver NestJS/Prisma
et les relations existantes, sans infrastructure ou dépendance supplémentaire.

Ce bornage n’est ni une agrégation SQL, ni un snapshot transactionnel unique, ni
une garantie de charge constante pour les périodes très longues. Ces points et
les périmètres MERCHANT/CARD/PROJECT/GROUP/COUNTRY restent à clôturer ; aucun nom
libre de commerçant n’est arbitrairement transformé en identifiant canonique.

Vérifications : 1 017 tests API réussis, un optionnel ignoré ; cycle PostgreSQL
isolé réussi avec migrations et usages Budget exacts ; 11 contrôles structure,
sécurité des dépendances et Prisma réussis. TypeScript API, compilation NestJS,
ESLint et formatage des fichiers concernés validés. Aucun aperçu ni nouvelle
qualification mobile revendiqués : le code Client n’est pas modifié dans ce bloc.

## 13. Budget commerçant raccordé aux paiements internes vérifiés

Le périmètre MERCHANT utilise l’UUID canonique du MerchantProfile, jamais un nom
approximatif. À la création, le serveur vérifie le compte actif du propriétaire et
un paiement COMPLETED vers ce commerçant avec transaction Ledger POSTED et débit
POSTED du compte source. La découverte applique les mêmes preuves : endpoint
authentifié privé `GET /v1/budgets/merchants/:walletId`, pagination keyset de 100
éléments, projection limitée à l’identifiant et au nom commercial. Un curseur
n’accorde aucun accès à un autre compte. Les commerçants fermés/suspendus restent
consultables dans cet historique : ce sélecteur ne crée pas de nouveau paiement.

Dans le formulaire existant, le Client remplace le texte libre du périmètre marchand
par les commerçants effectivement retournés pour le compte courant, avec chargement,
état vide, erreur/reprise et bouton de page suivante. Le transport privé existant
reste borné jusque dans la lecture JSON ; les réponses étrangères, doublonnées,
malformées ou dotées d’une pagination incohérente sont refusées. La fermeture du
formulaire démonte le sélecteur et empêche les anciennes réponses de modifier son
état. Pas de refonte des couleurs, proportions, navigation ou autres espaces.

La consommation additionne uniquement les débits exacts du wallet, de la devise et
de la période sélectionnés dont la transaction référence un paiement COMPLETED au
commerçant canonique. Ni Payment.amount ni les répartitions de catégories ne sont
additionnés une seconde fois. Les frais restent inclus uniquement s’ils font partie
des débits Ledger de ce compte dans cette transaction ; aucune nouvelle politique
globale de frais n’est introduite. Les fractions exactes et les contrôles existants
de période/catégorie restent conservés.

Les budgets historiques en texte libre ne sont pas supprimés, renommés ou convertis
arbitrairement. Leur consommation reste non raccordée, avec l’avertissement Client
existant. Une création déjà enregistrée avec une ancienne clé peut toujours être
revérifiée, y compris après archivage, sans remappage ni nouvelle opération. Les
nouvelles créations marchandes exigent l’identifiant vérifié.

Portée réelle : paiements internes reliés au Ledger et au MerchantProfile du wallet
bénéficiaire. Ce bloc ne prétend pas couvrir les marchands externes carte/acquéreur,
les remboursements partiels de tous les rails, ni une migration future de wallet
de règlement commerçant. Ces cas demandent des identités historiques et une
politique d’inclusion explicites. CARD/PROJECT/GROUP/COUNTRY, snapshot de calcul
unique, agrégation SQL et configuration complète des alertes restent ouverts.

Les guides backend/React conduisent à réutiliser les relations Prisma, le transport
privé et les composants existants, avec annulation logique des lectures obsolètes,
sans nouvelle dépendance ou changement d’architecture. Aucun aperçu lancé.

Vérifications : suite API complète finale réussie (1 024 tests réussis, un optionnel
ignoré), 498 tests Client réussis, cycle PostgreSQL isolé réussi avec paiement,
découverte privée, création du budget, consommation Ledger et absence d’écriture
financière à la lecture. Les sept tests API ajoutés couvrent aussi le replay des
anciens budgets nommés, les refus de capacité, l’accès au compte et la pagination.
Quatre tests Client ajoutés contrôlent le transport, le contrat, la pagination et
le délai JSON. Les 11 contrôles structure/sécurité/Prisma passent ; TypeScript
Client/API, ESLint, formatage, build NestJS et exports Expo iOS/Android validés.
Les exports ne constituent pas une validation visuelle ou tactile sur appareil.

## 14. Instantané cohérent de consommation Budget

La consommation PERIOD/CATEGORY/MERCHANT lit maintenant budgets, débits Ledger,
identité commerçant liée aux paiements, catégories et répartitions dans une seule
transaction Prisma `RepeatableRead`. PostgreSQL passe cette transaction en lecture
seule avant toute lecture métier (`SET TRANSACTION READ ONLY`). Les appels de la
routine de calcul utilisent exclusivement le client transactionnel, pas le client
racine. L’autorisation de capacité reste contrôlée avant l’ouverture du snapshot.

Attente maximale de connexion : 5 secondes ; durée maximale de transaction :
15 secondes. Une impossibilité d’ouvrir le snapshot, de déclarer la lecture seule,
de lire une source ou de terminer dans le délai remonte en erreur. Aucun résultat
partiel, repli vers des lectures indépendantes ou retry implicite n’est produit.
Les montants exacts, bornes inclusives, fenêtres disjointes, filtres de propriétaire
et contrôles multi-wallets restent inchangés. Aucune migration ni écriture métier.

La preuve PostgreSQL suspend la consommation après sa première lecture, puis fait
committer ailleurs un nouveau débit, une nouvelle limite et une reclassification
analytique. La consommation suspendue retourne ensemble l’ancien débit, l’ancienne
limite et l’ancienne répartition ; une nouvelle consommation retourne ensemble les
nouvelles valeurs. Le test vérifie aussi le mode transactionnel `read_only=on` et
l’absence de nouvelle transaction Ledger créée par la lecture.

Quatre tests unitaires supplémentaires couvrent le client transactionnel unique,
l’ordre lecture-seule puis lectures métier, le refus de capacité, l’état vide et
les erreurs de setup/base/timeout sans fallback. Les doubles des anciens tests
Budget sont adaptés dans un helper réservé aux tests, jamais importé par le code
de production ; la preuve PostgreSQL utilise le vrai BudgetService et Prisma.

Limites conservées : il s’agit d’un snapshot de calcul par appel, pas d’un document
historique persisté. Deux requêtes HTTP distinctes liste/consommation ne partagent
pas ce snapshot. La découverte des commerçants, la création et l’émission des
alertes ont leurs propres contrôles et ne sont pas déclarées atomiques avec cette
lecture. L’agrégation SQL/charge des périodes longues, les autres périmètres et les
politiques d’inclusion des rails externes restent ouverts. Le guide backend conduit
à utiliser la transaction Prisma existante, sans cache ni infrastructure nouvelle.

Vérifications : 1 028 tests API réussis, un optionnel ignoré ; les 33 tests Budget
ciblés passent ; cycle PostgreSQL isolé avec concurrence réelle réussi. Les 11
contrôles structure/sécurité des dépendances/Prisma, TypeScript API, ESLint,
formatage et compilation NestJS passent. Aucune modification Client, export mobile
ou validation visuelle supplémentaire n’est revendiqué dans ce bloc.

## 15. Budget personnel par groupe de dépenses — transactions sources

Références relues intégralement pour ce bloc : `budgets-coffres-et-objectifs.md`
et document 93, sur la référence locale `origin/main` déjà indexée (pas une nouvelle
affirmation de synchronisation distante). Les exigences de Ledger, confidentialité,
absence de solde parallèle et isolation des agrégats restent applicables.

Le périmètre GROUP est raccordé au lien existant
`ExpenseShare.sourceTransactionId -> LedgerTransaction`. Il suit les débits réels
du compte personnel associés aux dépenses sources du groupe. Ce n’est ni le total
déclaré des dépenses du groupe, ni la dette personnelle calculée, ni le coût net
après remboursements. Le formulaire l’explique explicitement. Aucun montant d’un
autre membre, aucun engagement ou remboursement futur n’est transformé en dépense.

Les nouvelles créations exigent l’UUID du groupe, un compte actif du propriétaire,
une adhésion existante et le même environnement que ce compte. La découverte privée
`GET /v1/budgets/groups/:walletId` applique propriétaire, adhésion et environnement,
avec pagination keyset de 100 éléments et projection limitée à `id`/`name`. Les
listes de membres et leurs informations privées ne sont pas projetées.

La consommation vérifie à nouveau l’adhésion dans le même snapshot PostgreSQL
lecture seule que budgets, Ledger et répartitions. Les liens de dépense sont
limités au créateur authentifié et aux groupes auxquels il adhère. Le calcul
vérifie wallet, devise, période et environnement du lien/transaction/groupe. Une
transaction est comptée une fois même si un lien se répète ; ses fractions exactes
restent conservées. Ni ExpenseShare.totalAmount ni les allocations analytiques ne
sont ajoutés à ces débits. Une demande de partage annulée n’annule pas son débit
Ledger d’origine et ne le fait donc pas disparaître du budget.

Après révocation d’adhésion, la découverte et la consommation du groupe cessent
d’être accessibles à la lecture suivante ; le budget privé historique n’est pas
supprimé et aucune consommation zéro n’est fabriquée à la place de cet accès perdu.
Les anciens budgets portant un nom libre restent non raccordés, sans remappage
arbitraire. Le replay des créations déjà enregistrées conserve la logique existante.

Le sélecteur Client et son parseur/transport paginé sont désormais partagés entre
commerçants et groupes pour éviter une duplication. Le changement de périmètre
remonte un sélecteur distinct ; la fermeture le démonte et les réponses obsolètes
restent ignorées. Aucun changement de langage visuel, couleurs ou navigation.
Les guides backend/React ont conduit à réutiliser Prisma, les contrôles d’accès,
le transport privé borné et les composants déjà présents.

Limites : ce bloc ne clôt pas les budgets partagés multi-rôles, les remboursements
des participants, ni le budget net collectif. Ces flux demandent leur propre lien
comptable et politique d’inclusion ; ils ne sont pas déduits d’une simple dette.
Les périmètres CARD/PROJECT/COUNTRY et les autres restes du registre restent ouverts.
Pas de migration, nouveau fournisseur ou dépendance. Aucun aperçu lancé.

Vérifications : 1 035 tests API réussis, un optionnel ignoré ; 501 tests Client
réussis. Les sept tests API ajoutés vérifient identifiant, adhésion, environnement,
pagination, précision exacte, déduplication, exclusions et révocation. Les trois
tests Client ajoutés vérifient transport privé, minimisation, contrat, pagination
et délai JSON. PostgreSQL isolé confirme création, consommation d’un débit source,
exclusion d’une dette sans source, maintien du débit après annulation du partage
et révocation effective à la lecture suivante. TypeScript API/Client, ESLint,
formatage, compilation NestJS et les 11 contrôles structure/sécurité/Prisma passent.
Les exports Expo iOS/Android réussissent, sans lancement de simulateur ni nouvelle
validation visuelle ou tactile sur appareil.

## 16. Audit atomique des créations et changements d’état Budget

Les exigences d’audit du document 93 (§49/61) et du module de gestion d’argent
s’appliquent aussi aux écritures Budget déjà présentes. La création et le changement
d’état écrivent maintenant dans `access_audit`, journal existant déjà réutilisé par
d’autres modules, dans la même transaction que leur modification métier. Les
événements sont `budget.created` et `budget.status.changed`, avec acteur issu de
la session, type `client_budget`, identifiant cible et valeurs nécessaires.

La création conserve statut, périmètre, devise, limite et bornes de période ; la
transition conserve ancien/nouveau statut. Les clés d’idempotence, hashes, tokens,
titre libre et identités de commerçants/groupes ne sont pas copiés dans l’événement.
Les limites monétaires restent des chaînes exactes. L’audit n’émet aucun mouvement
Ledger et n’est pas exposé dans les réponses publiques Budget.

Une erreur d’audit annule l’écriture Budget. Un replay de création, y compris après
archivage, ou une vérification de statut identique n’émet pas un nouvel événement.
Deux transitions identiques concurrentes ne produisent qu’un audit pour l’écriture
qui a réellement gagné son compare-and-set. Les anciens événements absents ne sont
pas fabriqués pour donner une apparence de complétude historique.

Migration additive `20270112000000_protect_budget_access_audit` : refus SQL de
UPDATE/DELETE des audits Budget et de reclassification d’un autre événement en
audit Budget. Aucune ligne historique ou règle des autres types n’est réécrite.
Avant chaque nouvelle écriture, la transaction vérifie le trigger activé, son type,
sa table et sa fonction ; une protection absente/désactivée fait refuser l’écriture.
Les lectures et replays déjà enregistrés restent disponibles. Les transactions
d’écriture restent bornées (attente 5 s, durée 15 s), sans retry implicite.

La preuve PostgreSQL couvre les rollbacks réels de création et de statut quand
l’audit échoue, deux créations/pauses concurrentes, le replay après archive,
la désactivation temporaire du trigger, UPDATE/DELETE refusés, reclassification
refusée et absence de changement Ledger. Elle vérifie aussi que les événements
non Budget conservent leurs propres règles. Les six nouveaux tests API couvrent
la frontière transactionnelle, la minimisation, le garde-fou de migration et les
cas d’échec/idempotence. Les anciens doubles sont adaptés uniquement dans les tests.

Déploiement futur : migration avant la nouvelle API et retrait du trafic des anciens
writers Budget qui n’émettent pas ces événements. Aucun déploiement production ni
migration d’une base utilisateur n’a eu lieu ici. La protection SQL n’est pas un
stockage WORM face au propriétaire/superutilisateur PostgreSQL ; privilèges DDL,
TRUNCATE et conservation de l’infrastructure restent à qualifier. Le guide backend
a conduit à réutiliser Prisma et le journal existant, sans nouvelle infrastructure.

Ce bloc ne clôt pas l’ensemble de l’audit financier, son interface Control, les
autres périmètres Budget ni le raccordement de futures modifications de règles.
Aucun écran ou contrat de réponse Client modifié ; aucun aperçu lancé.

Vérifications : 1 041 tests API réussis, un optionnel ignoré ; 46 tests Budget
ciblés réussis ; cycle PostgreSQL isolé avec toutes les migrations et comparaison
structurelle Prisma réussi. Les rollbacks, courses et protections SQL sont vérifiés
sur cette base jetable. TypeScript API, ESLint, formatage, compilation NestJS et les
11 contrôles structure/sécurité/Prisma passent. Le Client n’étant pas modifié, aucun
nouvel export mobile ou test visuel n’est revendiqué pour ce bloc.

## 17. Budgets Projet : affectations persistantes de dépenses réelles

Le sélecteur Projet retourne uniquement les projets du titulaire dans la devise du
compte source. Une nouvelle création requiert leur identifiant canonique ; les
anciens budgets nommés et leurs replays restent inchangés, sans rapprochement
inventé. Le montant déclaré du projet ne devient jamais une dépense comptable.

Le Client permet d’affecter et de retirer explicitement des transactions au budget
Projet. Chaque affectation porte sur le débit source entier, y compris sa fraction
exacte, comptabilisé sur le compte possédé, dans sa devise et sa période. Ce n’est
ni une ventilation partielle d’argent ni un agrégat automatique du projet. Plusieurs
budgets peuvent recouvrir une même dépense : leurs limites ne sont pas additives.
Les budgets sans affectation ont une consommation nulle ; les projets non résolus
ne reçoivent pas artificiellement une consommation nulle.

La migration additive `20270113000000_add_project_budget_transaction_links` ajoute
les liens uniques budget/transaction, les clés étrangères restrictives et le refus
SQL de leur UPDATE. Le retrait explicite reste permis et audité. Aucun montant
dupliqué, backfill historique, mouvement Ledger ou changement du solde déclaré du
projet. Le verrou Budget sérialise affectation/retrait avec archivage ; un état
déjà confirmé est idempotent. L’audit et le lien sont écrits dans la même
transaction : une erreur d’audit annule aussi le retrait.

Les opérations nouvelles vérifient les capacités budgets et projets, la propriété
et la devise. Les lectures historiques de consommation conservent le contrôle
Budget et la résolution du projet possédé. Les candidats sont privés, paginés par
50, ordonnés par date puis identifiant ; un curseur étranger est refusé. Les
lectures de candidats et de consommation utilisent leur snapshot cohérent.
L’archive reste consultable mais interdit toute nouvelle affectation.

Le parcours réutilise le sélecteur, la mini-page et les composants existants,
sans refonte visuelle. Il attend la confirmation serveur et ignore les réponses
périmées ; aucune réussite optimiste ni donnée financière fictive. Les guides
backend et React ont orienté la réutilisation de Prisma, de l’audit et des
composants existants, sans nouvelle infrastructure.

Vérifications : suite API complète, 1 048 réussites et un optionnel ignoré ;
huit tests Projet ciblés réussis (le huitième ajouté après cette suite complète) ;
506 tests Client réussis. PostgreSQL isolé confirme précision fractionnaire,
double affectation/retrait, rollback réel, propriété, curseur, archivage concurrent,
immutabilité du lien et absence de mouvement financier. Toutes les migrations
et la comparaison structurelle Prisma passent sur cette base jetable. TypeScript
API/Client, ESLint, compilation NestJS et les 11 contrôles structure/sécurité/Prisma
passent. Les exports Expo iOS/Android réussissent sans lancement de simulateur.
Aucun test visuel ou tactile natif n’est revendiqué.

`main` a été récupérée et demeure à `4ba4d8f`. Aucun document officiel modifié.
La migration doit précéder l’API ; les anciennes instances ignorant le périmètre
Projet devront être retirées du trafic lors d’un futur déploiement. Aucune base
utilisateur ou de production migrée ici. Ce bloc ne clôt ni les périmètres Carte
et Pays, ni les autres réserves du registre, ni toute l’application Client.

## 18. Lecture ciblée des affectations Budget Projet

Le calcul ne charge plus toutes les affectations historiques des budgets Projet
avant de les filtrer en mémoire. La requête Prisma associe chaque identifiant de
budget à sa propre période inclusive, sa devise et un débit POSTED sur son compte
source possédé. Les périodes disjointes ne deviennent pas une grande fenêtre
commune ; un compte d’un autre budget ne remplace pas le compte attendu. Le
contrôle du propriétaire du budget reste explicite. La lecture demeure dans le
snapshot RepeatableRead existant et ne plafonne pas arbitrairement le nombre de
transactions, ce qui tronquerait les totaux. Les liens historiques sont conservés.

Cette correction réduit les données chargées ; elle ne constitue pas une preuve
de capacité à plusieurs millions d’opérations. Agrégation SQL et mesures de charge
restent ouvertes. Aucun contrat Client, écran, montant, lien, audit ou Ledger
modifié. Pas de migration. Le guide backend a conduit à conserver la requête
relationnelle Prisma plutôt qu’à ajouter une infrastructure ou un cache financier.

Vérifications : 55 tests Budget réussis, TypeScript API, ESLint et cycle PostgreSQL
isolé avec migrations et comparaison structurelle Prisma réussis.
La compilation NestJS, le formatage et les 11 contrôles structure/sécurité/Prisma
passent également. Le nouveau test contrôle la corrélation budget/période/compte/devise ;
le test Projet existant
vérifie toujours la précision fractionnaire. Aucun nouvel export Client ou aperçu
revendiqué : le code mobile n’a pas changé.

Nouvelle inspection des sources non raccordées : `CardsService` expose encore un
runtime sans cartes persistées et sans liaison carte/transaction Ledger. Le champ
`LedgerTransaction.countryCode` est un contexte comptable, pas une preuve de pays
du marchand/terminal. Conformément au document 93 §67, il n’est pas réutilisé comme
géolocalisation de dépense. Carte et Pays ne sont donc pas déclarés terminés et
nécessitent leurs contrats de provenance avant leur calcul automatique. Ce constat
ne supprime aucun parcours existant. `main` récupérée reste à `4ba4d8f`.

## 19. Modes de disponibilité appliqués aux écritures Budget

Le document 112 distingue explicitement autorisation globale, lecture seule,
nouvelles opérations et servicing (§3, 8, 14, 31.4). Les écritures Budget ne
doivent donc pas déduire une autorisation de modification du seul `allowed`.
Le service applique les décisions du moteur existant, sans nouveau registre
de configuration ni changement de sa résolution transverse.

- Nouvelle création Budget et nouvelle affectation Projet : mode `ENABLED` et
  `newOperationsEnabled` requis. Pour Projet, les deux capacités `budgets` et
  `projects` sont contrôlées séparément.
- Changement effectif de statut et retrait d’affectation : mode `ENABLED` ou
  `SERVICING_ONLY`, avec `servicingEnabled` requis. `READ_ONLY` ne permet aucune
  de ces écritures, même si les autres indicateurs sont incohérents.
- Les lectures conservent leur autorisation existante. Une confirmation du même
  état ne devient pas une nouvelle mutation ; le replay persistant de création
  reste inchangé. Ces contrôles ne rendent pas une archive réouvrable.

Les décisions d’affectation sont évaluées avant la transaction, puis appliquées
après vérification du lien existant sous verrou Budget. Aucun appel au client
Prisma racine du moteur de capacités n’est ajouté pendant ce verrou : cela évite
de réclamer une autre connexion du pool pour décider d’un retrait ou d’un ajout.
Le moteur est réévalué à chaque requête ; aucune nouvelle garantie de publication
atomique avec une écriture métier n’est revendiquée.

Les doubles de tests d’écriture fournissent maintenant aussi mode et servicing,
sans assouplissement de production. Cinq tests ajoutés couvrent modes, interdictions,
permissions séparées, lectures, idempotence, absence d’audit sur refus et conservation
du servicing permis. PostgreSQL isolé vérifie les refus sur de vraies données,
le lien et statut inchangés, l’absence d’audit supplémentaire et les lectures
autorisées. Aucune migration, écriture financière ou modification d’écran.

Vérifications : suite API complète, 1 055 réussites et un optionnel ignoré ;
60 tests Budget ciblés réussis. Les 11 contrôles structure/sécurité/Prisma passent.
TypeScript API, ESLint et compilation NestJS passent. Le Client n’a pas changé : aucun nouvel export,
aperçu ou test visuel revendiqué. `main` récupérée demeure à `4ba4d8f`.
Les autres réserves, dont Carte/Pays et configuration complète des alertes, restent
ouvertes ; ce bloc ne déclare pas Budget ou l’application entièrement terminés.

## 20. Préférences persistantes des alertes Budget

Le module Gestion de l’argent §5 et le document 93 §23/49/61 prévoient des seuils
configurables et des corrections auditées. Le Client peut maintenant consulter et
enregistrer, pour chaque budget, ses seuils entiers de 1 à 100 %, l’alerte de
dépassement et une désactivation complète. Le parcours réutilise la mini-page,
les boutons, la typographie système et les couleurs existantes ; aucune refonte
du design ou des cinq espaces. Les guides backend et React ont orienté cette
réutilisation, le contrôle des réponses périmées et la confirmation serveur.

Migration additive `20270114000000_add_budget_alert_preferences` : seuils par
défaut 50/75/90/100, dépassement activé et révision 0 pour les budgets existants.
Les contrôles SQL refusent valeurs hors bornes, éléments NULL et révisions
négatives. Les endpoints privés GET/POST `:budgetId/alerts` dérivent le propriétaire
de la session. L’écriture exige le servicing autorisé, verrouille le budget et
vérifie la révision ; une archive refuse l’édition. Deux demandes différentes sur
la même révision ne s’écrasent pas. Une même configuration déjà confirmée est une
vérification idempotente, sans nouvel audit. Une vraie modification écrit
`budget.alerts.changed` avec anciennes/nouvelles préférences dans la même
transaction ; l’échec d’audit annule aussi la révision et les réglages.

L’émetteur existant après recatégorisation utilise les préférences enregistrées
et sélectionne le plus haut seuil autorisé effectivement atteint, par comparaison
entière exacte. Une liste vide et dépassement désactivé ne produisent aucune de
ces alertes. Révision 0 conserve les clés de déduplication historiques ; les
révisions suivantes ont des clés distinctes. Une édition ne déclenche pas un
envoi ; une nouvelle alerte peut apparaître au prochain recalcul existant. Une
notification déjà créée/en cours n’est pas annulée rétroactivement.

Les canaux restent gouvernés par les préférences Notifications existantes ; ce
bloc n’ajoute pas un routage par canal propre à chaque budget. Le déclenchement
automatique général après toute écriture Ledger et pour tous les périmètres,
l’outbox transactionnelle des alertes et les autres réserves restent ouverts.
Le budget restant n’est pas un solde et aucun réglage ne bloque un paiement.

Le Client valide identité, révision, bornes, ordre et unicité des seuils, minimise
les réponses et utilise le transport privé avec délai couvrant lecture JSON.
Il n’affiche la réussite qu’après confirmation ; après résultat incertain, une
actualisation est exigée avant un nouvel enregistrement. Les autres parcours,
montants et écritures Ledger restent inchangés.

Vérifications : 1 060 tests API réussis, un optionnel ignoré ; 509 tests Client
réussis. Cinq tests API et trois tests Client ajoutés couvrent notamment règles,
permissions, révisions, contrats privés, délai JSON et préférences d’émission.
PostgreSQL isolé confirme les migrations, la parité Prisma, le refus d’un autre
propriétaire, la concurrence, le replay, le rollback réel d’audit et les refus
lecture seule/archivage. Les 11 contrôles structure/sécurité/Prisma passent.
TypeScript API/Client, ESLint, formatage, compilation NestJS et exports Expo
iOS/Android réussissent. Aucun simulateur ou serveur d’aperçu lancé.
Aucune base utilisateur ou de production migrée. `main` récupérée reste à
`4ba4d8f` ; aucun document officiel modifié.

Déploiement futur : migration avant l’API et retrait des anciens writers/émetteurs
qui ignorent ces préférences. Aucun déploiement effectué ici. Aucun test visuel
ou tactile natif n’est revendiqué pour cette intégration fonctionnelle.

## 21. Réconciliation périodique des alertes sur les dépenses réelles

Le planificateur NestJS existant peut maintenant lancer une réconciliation des
budgets actifs, au lieu de dépendre uniquement d’une recatégorisation utilisateur.
Le guide backend a conduit à réutiliser ce planificateur, Prisma et Notifications,
sans introduire une infrastructure concurrente ni coupler une notification à la
transaction d’un paiement. Aucun mouvement Ledger, débit ou remboursement ajouté.

`BudgetAlertProcessor` parcourt les budgets actifs par pages de 100 identifiants,
avec ordre stable et borne supérieure capturée au début du passage. Chaque budget
utilise son propriétaire persisté, son propre identifiant et le calcul exact
existant. Une erreur d’un budget ne bloque pas les suivants ; aucune opération
financière n’est rejouée. Les passages programmés ne se chevauchent pas dans une
même instance. Plusieurs instances peuvent lire simultanément : la création des
notifications reste sérialisée par budget et dédupliquée par ses clés existantes.
Les compteurs de passage désignent les contrôles effectués et erreurs techniques,
pas un nombre de notifications effectivement livrées. Une capacité désactivée est
un abandon attendu, sans lecture des données Budget ni incident journalisé.

L’activation opérationnelle est explicite :
`MANSA_BUDGET_ALERT_SWEEP_ENABLED=true`. Absence ou `false` ne lance aucune lecture
programmée ; les autres valeurs sont refusées au démarrage. `.env.example` garde
`false` ; aucun environnement réel ou déploiement n’a été activé ici. Ce commutateur
d’exploitation ne remplace pas la décision Control de chaque propriétaire.

La consommation et les préférences sont lues dans le même snapshot privé
RepeatableRead. Le chemin périodique ne calcule que le budget concerné ; il utilise
les périmètres déjà raccordés, y compris Période, Catégorie, Commerçant, Groupe et
Projet. Carte/Pays et sources historiques non résolues n’acquièrent pas une
consommation fictive. Les périodes, devises, fractions et contrôles d’accès du
calcul existant restent inchangés.

Après ce calcul, une transaction d’écriture courte verrouille le budget, vérifie
qu’il est encore actif et que sa révision d’alertes correspond au snapshot, puis
crée notification et audit ensemble via `NotificationService.createWithClient`.
Une suspension, archive ou modification des réglages déjà validée gagne donc sur
l’émission périmée. Aucun appel réseau ou recalcul Ledger n’a lieu sous ce verrou.
Les alertes utilisateur conservent leur acteur ; les alertes périodiques ont un
acteur NULL et `actorKind=SYSTEM` dans l’audit, sans attribuer l’action à tort au
destinataire. Les anciennes clés de déduplication et notifications restent intactes.

Limites explicites : réconciliation à la minute lorsqu’activée, pas streaming
temps réel, outbox transactionnelle ou garantie de conserver un franchissement
transitoire suivi d’un retour sous le seuil avant lecture. Les données tardives
d’un budget resté actif peuvent être revues au passage suivant. Les échecs sont
comptés sans journaliser identités, montants ou messages techniques privés ; ils
sont retentés lors d’un prochain passage, sans file durable de tentatives ici.
La pagination ne constitue pas un test de charge à plusieurs millions de budgets.
Les connecteurs Push/SMS/e-mail ne sont pas ajoutés et aucune livraison externe
n’est déclarée à partir de la seule création d’une notification.

Vérifications : 1 069 tests API réussis, un optionnel ignoré ; sept tests dédiés au
processeur et à son snapshot final réussis. Neuf tests ajoutés couvrent pagination,
isolation des erreurs, activation, non-chevauchement, état périmé et acteur système.
PostgreSQL isolé confirme deux émissions concurrentes donnant une notification,
le rollback réel de notification/audit, la reprise sans duplication, la coupure
des alertes et le rejet d’une révision devenue périmée. Toutes les migrations et
la parité Prisma passent sur cette base jetable. Les 11 contrôles structure,
sécurité des dépendances et sécurité/parité Prisma passent.
TypeScript API, ESLint, formatage et compilation NestJS passent également.
Aucun nouveau schéma, écran Client ou aperçu ; aucun test visuel natif ou export
mobile revendiqué.
`main` récupérée reste à `4ba4d8f` et ses documents ne sont pas modifiés.

## 22. Modification persistante du nom et de la limite des budgets

Le parcours Client « Budgets → Modifier le budget » relit les réglages privés du
propriétaire puis permet de modifier le nom et la limite exacte. Il réutilise la
mini-page et les composants existants, sans refonte visuelle ni changement des
autres espaces. Compte, devise, période, sources, affectations et Ledger restent
inchangés ; aucun déplacement d’argent n’est créé.

La migration additive `20270115000000_add_budget_settings_revision` introduit une
révision à zéro pour les budgets historiques. Une transaction courte verrouille
le budget du propriétaire, contrôle la révision et les permissions SERVICE,
enregistre les changements et leur audit ensemble. Les archives sont non
modifiables. Une répétition identique confirme l’état existant sans nouvel audit ;
une modification concurrente différente exige une relecture. Les limites restent
des entiers exacts en unités mineures jusqu’au maximum PostgreSQL, sans conversion
monétaire en Number. Le nom libre n’est pas recopié dans l’audit.

Chaque modification incrémente également la révision d’alertes : un calcul fondé
sur l’ancienne limite ne peut pas émettre après la validation de la nouvelle.
L’historique des notifications est conservé. La reprise d’une création confirme
toujours son intention d’origine, vérifiée par son hash, même après modification
du budget ; les lectures ordinaires présentent ses réglages actuels.

Le Client refuse les réponses incohérentes, ignore les réponses périmées et bloque
une nouvelle modification après un résultat réseau incertain jusqu’à une relecture
réussie. Les contrôles READ_ONLY et SERVICE restent ceux de Control. Aucune API
fournisseur n’est simulée.

PostgreSQL isolé vérifie la concurrence réelle, le rollback en cas d’échec d’audit,
la suppression d’une émission périmée, l’isolation propriétaire et la conservation
du hash, du compte, de la devise et de la période. Les 76 tests Budget ciblés,
512 tests Client, TypeScript API/Client, ESLint et les 11 contrôles structure et
sécurité passent.
La suite API complète passe aussi : 1 073 réussites et un test optionnel ignoré.
Compilation NestJS, formatage et exports de production Expo iOS/Android passent.
Ces exports ne remplacent pas une validation visuelle ou un test natif sur appareil.

Cette livraison ne complète pas tous les réglages Budget : changement de période
ou de périmètre, sources Carte/Pays fiables et outbox Ledger durable restent hors
de ce lot. Pour un futur déploiement, appliquer la migration avant la nouvelle API
et drainer les anciennes instances ignorant cette coordination. Aucune base
utilisateur ou production n’a été migrée ; aucun aperçu n’a été lancé.

## 23. Périodes calendaires lors de la création d’un budget

Le formulaire existant propose désormais Semaine, Mois, Trimestre et Personnalisée,
conformément au §3 de `budgets-coffres-et-objectifs.md`, relu intégralement et
inchangé par rapport à `origin/main` (`4ba4d8f`). Les choix utilisent les composants
et tokens existants, avec sélection accessible, retour tactile animé existant et
respect de la réduction des mouvements ; aucune refonte d’un autre écran.

La semaine va du lundi au dimanche ; mois et trimestre sont civils. La date choisie
sert d’ancre et reste conservée lors du changement de type. Une période
personnalisée inclut les deux journées sélectionnées. Les bornes sont calculées
dans le fuseau de l’appareil au moment du choix, puis figées en instants ISO UTC
dans le parcours de création persistante existant. Une reprise réseau ne recalcule
ni les dates, ni les montants, ni la clé de création. Les fins de mois, années
bissextiles, changements d’année et passages à l’heure d’été/hiver sont couverts.

Les calendriers et choix de période sont désactivés pendant l’envoi. Une période
inversée est signalée et reste refusée par la validation de création existante.
La devise, le compte, les permissions Control, la classification et l’audit de
création ne changent pas. Aucun montant n’est arrondi et aucun argent n’est déplacé.

Correction de précision connexe : une fin inclusive exprimée à la milliseconde
par l’API inclut désormais toute cette milliseconde dans les filtres SQL, soit
`effective_at < fin + 1 ms`. Cela inclut la queue microseconde du Ledger sans
inclure le début de la période calendaire suivante. Les filtres de consommation,
annotations et candidats/affectations Projet partagent cette règle. Les bornes
stockées des budgets historiques ne sont pas réécrites ; la correction concerne
uniquement les lectures analytiques, pas les écritures comptables.

Le scénario PostgreSQL ajoute de vraies écritures scellées à six décimales juste
avant et après la frontière mensuelle. Leur somme est conservée entre les deux
budgets et l’affectation Projet de fin de période reste éligible. La fixture utilise
maintenant le même helper de sessions UTC que `PrismaService`, sans modifier le
fuseau du serveur PostgreSQL jetable (Europe/Paris).

Limites explicites : le serveur conserve les bornes de période, pas un nouveau
contrat de récurrence. Aucun renouvellement automatique, modification des périodes
historiques ou nouvelle colonne `periodType` n’est livré. Le formulaire l’indique
explicitement. La pagination Projet à précision microseconde reste à vérifier
séparément ; ce lot vérifie l’éligibilité et les sommes, pas cette pagination.
Les limites des lots précédents restent ouvertes. Aucun aperçu, déploiement ou
changement des documents officiels.

Vérifications : 519 tests Client réussis, dont sept nouveaux tests de calendrier,
fuseaux, reprise et raccordement ; 1 073 tests API réussis et un optionnel ignoré.
PostgreSQL isolé avec toutes les migrations et parité Prisma, 11 contrôles
structure/sécurité, TypeScript API/Client, ESLint, formatage, compilation NestJS et
exports Expo iOS/Android passent. Aucun test visuel natif n’est revendiqué.

## 24. Pagination exacte des dépenses candidates d’un budget Projet

L’écart de précision laissé ouvert au lot précédent est corrigé. La continuation
ne reconstruit plus un filtre depuis un `Date` JavaScript tronqué à la milliseconde.
Après validation du curseur dans les dépenses éligibles au budget possédé, Prisma
utilise directement `cursor: { id }`, `skip: 1` et l’ordre déterministe
`effectiveAt DESC, id DESC`. PostgreSQL conserve ainsi sa précision à six décimales
dans la continuation, y compris quand plusieurs opérations ont la même date exacte.

Le contrat Client reste inchangé : seul l’UUID de la dernière transaction est
transmis, pas une date fournie par l’utilisateur. La page reste limitée à 50
éléments avec lecture de 51 pour détecter la suite. Vérification propriétaire,
compte, devise, période, débit POSTED, accès Budget/Projet, lecture RepeatableRead
et transaction READ ONLY restent en place. Un curseur hors périmètre est rejeté
avant la lecture de la page suivante. Aucun montant, lien de classification,
audit financier ou mouvement Ledger n’est modifié.

PostgreSQL isolé parcourt 105 dépenses sur trois pages de 50, 50 et 5. Parmi elles,
103 partagent la même milliseconde et quatre dates distinctes à six décimales ;
les égalités exactes vérifient aussi le départage par UUID. La séquence complète
est comparée à un tri SQL indépendant, sans omission ni doublon. Le montant déjà
affecté au Projet et les nombres d’écritures/audits Ledger restent inchangés.
Un test Client vérifie également que des dates affichées identiques ne suppriment
pas les transactions distinctes et que la continuation transmet seulement le
curseur prévu. Aucun écran, composant visuel ou document officiel n’est modifié.

Il s’agit d’une pagination de consultation, pas d’un export figé entre plusieurs
requêtes : de nouvelles écritures arrivant entre deux pages nécessitent une
actualisation pour une nouvelle vue complète. Aucun test de charge à grande
échelle ni changement des autres paginations n’est revendiqué. Les autres limites
des lots précédents restent ouvertes. Pas de nouvelle migration ou dépendance,
pas d’aperçu, pas de déploiement production.

Vérifications : 1 074 tests API réussis, un optionnel ignoré ; 520 tests Client
réussis. Les trois pages PostgreSQL, l’ensemble des migrations et la parité Prisma,
les 11 contrôles structure/sécurité, TypeScript API/Client, ESLint et formatage
passent, ainsi que la compilation NestJS. Aucun test visuel natif ou nouvel export mobile n’est revendiqué : seul
le backend de pagination et ses tests changent, sans modification du code visuel.

## 25. Modification persistante de la période d’un budget

Les réglages existants permettent maintenant de modifier la période en plus du
nom et de la limite, conformément aux §§3 et 18 du document de gestion d’argent,
relu intégralement. Aucun document officiel ni autre espace n’est modifié.
Le formulaire réutilise le sélecteur semaine/mois/trimestre/personnalisée livré
au lot 23 ; ce raccordement fonctionnel n’est pas une refonte graphique.

Les bornes reçues du serveur sont conservées exactement tant que l’utilisateur
ne choisit pas une nouvelle date ou période. Les horaires enregistrés restent
affichés. Une date explicitement modifiée utilise le début ou la fin du jour dans
le fuseau de l’appareil ; une période prédéfinie utilise le calendrier civil
existant. Les dates UTC ainsi choisies sont envoyées sans recalcul lors d’une
confirmation. Le résultat doit confirmer les deux dates attendues ; réponse
périmée ou incohérente et résultat réseau incertain exigent une relecture.

L’API étend les routes privées de réglages sans nouvelle route ni migration.
Les anciens appels nom/limite, sans dates, conservent la période existante. Si
une date est fournie, les deux sont obligatoires, ISO UTC canonique et ordonnées.
Le budget possédé est verrouillé ; la révision commune protège contre les
modifications concurrentes de nom, limite ou période. Une confirmation identique
ne crée pas un second audit. READ_ONLY, droits SERVICE et archive terminale
conservent leurs restrictions.

Anciennes et nouvelles dates sont auditées dans la même transaction que la
modification. L’échec de cet audit annule également les dates. La révision
d’alertes est incrémentée, invalidant les calculs antérieurs. La consommation
est relue sur la nouvelle période, sans changer compte, devise, périmètre,
classification financière ou Ledger. Les liens Projet hors période restent
conservés mais ne sont pas comptés ; élargir de nouveau la période peut les
rendre éligibles. Le hash et la clé de création ne sont pas réécrits : une reprise
confirme toujours la période d’origine de sa demande, tandis que les lectures
ordinaires montrent la période actuelle.

PostgreSQL isolé vérifie deux changements de période concurrents, la confirmation
sans double audit, l’isolation propriétaire, le rollback réel, la consommation
Projet passant de 20 à 0 puis revenant à 20 sans perte de lien, ainsi que la
conservation des écritures et audits Ledger. Le reçu de création rejoué garde
ses dates d’origine malgré les changements intervenus depuis.

Pour une future livraison mobile, mettre à jour l’API avant le Client : la nouvelle
lecture des réglages exige les deux dates et refuse une réponse d’ancienne API
incomplète. Aucun déploiement effectué ici. Ce lot ne crée pas de renouvellement
automatique et ne modifie pas le périmètre, les icônes/couleurs ou les autres
limites encore ouvertes. Aucun aperçu ou test visuel natif n’est revendiqué.

Vérifications : 1 076 tests API réussis et un optionnel ignoré ; 522 tests Client
réussis. PostgreSQL isolé avec migrations et parité Prisma, TypeScript API/Client,
ESLint, formatage, les 11 contrôles structure/sécurité et exports iOS/Android
passent. Les tests couvrent aussi le contrat de confirmation des deux dates,
le refus d’une paire incomplète et le raccordement du calendrier aux réglages.
La compilation NestJS passe également.

## 26. Budgets personnels : périmètre, dépenses, archives et droits Control

Bloc fonctionnel complémentaire aux sections précédentes, sans refonte visuelle
des autres écrans et sans modification des documents officiels de `main`.

- Les réglages permettent de remplacer le périmètre par catégorie, période,
  commerçant déjà payé, groupe auquel le client appartient ou projet possédé
  dans la devise du compte. La création et la modification réutilisent le même
  sélecteur et les mêmes vérifications de source. Le compte et la devise ne
  changent pas. Carte/pays restent des périmètres sans source fiable, sans
  consommation inventée.
- Un changement effectif de source efface les anciennes affectations analytiques
  du budget projet, après avertissement dans le Client. Ce ne sont pas des
  écritures financières. Le verrou, les révisions, cette suppression et l’audit
  sont dans la même transaction : un audit échoué restaure tout. L’audit conserve
  le type de source et un hash de sa valeur, pas son texte libre. Une répétition
  du même état ne produit pas de deuxième modification.
- Le reçu idempotent de création continue de confirmer le périmètre et les dates
  d’origine ; les lectures ordinaires renvoient les réglages actuels.
- Une page dédiée affiche les dépenses comptées pour les cinq périmètres
  calculables. Elle réutilise le calcul de consommation, notamment le montant
  affecté à une catégorie plutôt que le débit entier. Lecture privée propriétaire,
  transaction RepeatableRead en lecture seule, pagination native de 50 candidats
  par horodatage puis ID, curseur lié à la révision des réglages. Une page sans
  dépense retenue peut avoir une suite. Le calcul est daté : ce n’est pas un relevé
  réglementaire ni un historique figé des anciennes classifications.
- Recherche et filtres distinguent budgets en cours, en pause et archivés. Les
  archives restent consultables, sans autoriser leur modification. Les dates de
  liste incluent l’année et un résultat vide de filtrage est explicite.
- Le Client lit les droits Control de création et de service. L’affectation et le
  retrait des transactions projet ont des permissions distinctes ; leur absence
  bloque l’action. Les contrôles serveur restent l’autorité. Les composants
  réutilisent les surfaces, proportions et primitives de mouvement existantes.

Tests ajoutés : exactitude des cinq périmètres, archivage en lecture, identité et
révision des pages, curseurs invalides, pages scannées bornées, changement de
source, droits lecture seule, permissions partielles, contrats privés minimaux,
normalisation et filtres. Le test PostgreSQL réel réutilise 105 transactions,
contrôle les limites microsecondes, le rollback d’un audit de changement de
source, la suppression atomique des affectations et le reçu d’origine.

Livraison future : API avant Client, car les lectures exigent désormais les
champs de périmètre et de droits. Aucun déploiement ni aperçu natif effectué.
Aucune migration ou dépendance ajoutée. Ce bloc ne termine pas les prévisions,
les budgets partagés, les exports dédiés ou l’automatisation avancée du document
93, et ne transforme pas la réconciliation périodique en outbox Ledger durable.

Vérifications : 1 080 tests API réussis, un test optionnel ignoré ; 528 tests
Client réussis ; PostgreSQL isolé avec migrations et parité Prisma ; TypeScript
API/Client ; compilation NestJS ; exports Expo iOS/Android ; 11 contrôles de
structure/sécurité et inventaire documentaire. Le contrôle local générique des
migrations est ignoré sans base shadow dédiée ; la parité est réellement
exécutée sur la base temporaire par le test PostgreSQL, pas supposée.

## 27. Historique privé des budgets personnels

Références fonctionnelles : gestion de l’argent, sections 18 et 20 ; document 93,
sections 5, 37, 49, 59 et 72. Le bloc expose les audits existants sans réécrire
les documents officiels, les parcours financiers ou le design des autres écrans.

- Route privée `GET /v1/budgets/:budgetId/history`, propriétaire dérivé de la
  session et droit de lecture Budget vérifié côté serveur. Lecture possible
  en mode READ_ONLY et après archivage. Le Client ouvre une surface dédiée
  depuis le budget, uniquement à la demande.
- Journal des créations, réglages, changements de statut, alertes et
  affectations/retraits de transactions projet. Les anciennes et nouvelles
  valeurs enregistrées sont présentées avec des libellés français : limite,
  statut, périmètre, dates, seuils et alerte de dépassement. Le nombre
  d’affectations retirées lors d’un changement de source est expliqué.
- Les montants restent des chaînes exactes jusqu’au formatage monétaire.
  Un changement de nom est signalé sans inventer l’ancien nom, qui n’est pas
  conservé dans l’audit. Les entrées historiques absentes ou les champs invalides
  ne sont ni reconstitués depuis les réglages actuels ni remplacés par zéro.
- La projection exclut explicitement les acteurs, raisons libres, identifiants
  de transactions, valeurs/hashes de source et JSON bruts. Une liste blanche
  de six actions empêche la publication d’événements internes non prévus.
- Transaction RepeatableRead en lecture seule, 50 éléments par page et curseur
  natif sur l’ID, ordonné par date puis ID. Le curseur est vérifié dans le même
  budget et la même liste blanche avant utilisation. Pas de nouvelle écriture,
  notification, mouvement Ledger, modification d’audit ou suppression.
- Le Client valide identité, devise, dates, actions, montants, tailles de page et
  continuité. Transport privé sans cache, erreurs minimales, délais bornés,
  actualisation explicite, états vide/chargement/erreur et invalidation des
  réponses tardives. Un résultat ancien conservé après erreur est signalé comme
  non actualisé. Les composants réutilisent les surfaces et tokens existants.

Qualification : tests unitaires des six événements, des données anciennes ou
invalides, de la minimisation et de la lecture seule ; contrats Client invalides,
timeout et erreurs serveur ; copie exacte des très grands montants ; raccordement
de l’écran et pagination. PostgreSQL réel exécute 52 modifications auditées
supplémentaires puis compare toutes les pages aux audits persistés, sans doublon.
Les curseurs d’un autre budget ou d’une action interne sont refusés ; les lectures
ne créent aucun audit supplémentaire et les écritures/audits Ledger sont intacts.

Ce journal n’est ni un relevé bancaire, ni un export réglementaire, ni un instantané
figé du montant consommé. Aucune migration, dépendance ou intégration fournisseur
ajoutée. Aucun aperçu natif lancé. Les prévisions, budgets partagés, exports
budgétaires et automatisations avancées restent distincts et non clos.

Vérifications : 1 084 tests API réussis, un test optionnel ignoré ; 533 tests
Client réussis ; scénario PostgreSQL isolé avec migrations et parité Prisma ;
TypeScript API/Client ; compilation NestJS ; exports iOS et Android ; 11 contrôles
structure/sécurité et inventaire documentaire. Le journal utilise les composants
existants après revue React ; les exports ne constituent pas une validation
visuelle native. Pour une livraison ultérieure, publier l’API avant le Client.

## 28. Export CSV privé des dépenses d’un budget

Référence : document 93, sections 37, 41, 49, 59, 61 et 72. Le bloc ajoute un
export CSV de suivi, pas une émission de relevé bancaire ni un document fiscal.
Le PDF budgétaire, les autres formats et les exports réglementaires ne sont pas
déclarés réalisés par ce bloc. Aucun changement des documents officiels de main.

- Route `GET /v1/budgets/:budgetId/csv` avec propriétaire dérivé de la session,
  lecture Budget, MFA et permission distincte `budget.export.self` au périmètre
  SELF. La migration enregistre cette permission critique sans l’accorder à un
  rôle. L’attribution doit être gouvernée dans Control ; une simple connexion
  sans MFA ou sans droit d’export ne suffit pas.
- Le rapport est recalculé dans une transaction RepeatableRead, depuis les
  débits POSTED du compte possédé et le même moteur que les dépenses comptées.
  Catégorie, période, commerçant, groupe et projet sont vérifiés. Archives et
  mode lecture seule restent exportables avec le droit sensible requis. La perte
  d’adhésion au groupe ou d’autorité sur la source bloque l’export. Aucun solde,
  réserve ou mouvement Ledger parallèle n’est créé.
- Version CSV 1, UTF-8, dates UTC, devise d’origine, métadonnées du budget,
  limite, consommé, différence et transactions sources. La colonne
  `amount_minor_exact` contient des décimales exactes en unités mineures,
  y compris leurs fractions comptables : aucun Number ni arrondi monétaire.
  La différence n’est jamais présentée comme un solde disponible. Un tableur
  doit importer les très grandes valeurs comme texte pour ne pas les arrondir.
- La copie porte explicitement `PRIVATE_BUDGET_TRACKING_NOT_BANK_STATEMENT`.
  Elle est datée au moment du calcul, sans promesse d’archivage réglementaire.
  Les textes réutilisent l’échappement CSV documentaire existant contre les
  formules et les guillemets. La somme des lignes doit réconcilier le consommé.
- Limite technique de 2 000 transactions candidates dans la période. Un dépassement
  échoue avant génération/audit de succès : jamais de CSV tronqué présenté comme
  complet. Une archive trop volumineuse ne devient pas modifiable pour contourner
  cette limite. Les périmètres Carte/Pays sans source vérifiée restent refusés.
- Un audit immuable `budget.exported` lie format/version, révision des réglages,
  période, date de calcul, nombre de dépenses et SHA-256 des octets retournés.
  Un audit échoué empêche de retourner le fichier. Cet événement technique
  d’export n’est pas ajouté à la liste blanche du journal des modifications (§27).
- Dans « Dépenses comptées », action explicite « Exporter en CSV », protection
  synchrone contre le double appui, message de confirmation non assimilé à une
  preuve d’enregistrement. Le client vérifie identité du fichier, MIME, statut,
  taille annoncée/réelle (hors différence de compression du transport), signature d’en-tête et destination. Redirections
  refusées, transport sans cache, délais bornés sur en-têtes et corps, 8 Mio maximum.
  Le contexte est revérifié après téléchargement et avant partage.
- Une copie temporaire est écrite dans le cache privé de l’appareil puis supprimée
  après fermeture du partage, succès ou erreur. L’utilisateur choisit explicitement
  Enregistrer/Partager dans la feuille iOS/Android. Aucun fichier natif n’est créé
  pour une réponse invalide ; les autres téléchargements PDF ne sont pas modifiés.

Tests : précision extrême et fractions, réconciliation, dépassement, formules CSV,
lecture seule/archives, source indisponible, audit échoué, refus de copie partielle,
MFA/permission dédiées, destinations invalides, réponse HTTP tronquée ou redirigée,
timeout d’en-tête/corps, annulation de contexte et suppression de copie temporaire.
PostgreSQL réel vérifie 105 dépenses exportées, l’empreinte exacte, l’audit
inaltérable, la révocation d’un groupe et l’absence de nouvelle écriture Ledger.

Ordre de livraison futur : migration de permission, API puis Client. Aucun
déploiement, fournisseur ni aperçu lancé ; aucune dépendance ajoutée. Le guide
backend conserve NestJS/Prisma ; la revue React conserve les composants existants
et évite le chargement natif du partage avant l’action utilisateur.

Vérifications : 1 089 tests API réussis, un test optionnel ignoré ; 538 tests
Client réussis ; PostgreSQL isolé avec migrations et parité Prisma ; TypeScript
API/Client ; ESLint et formatage ; compilation NestJS ; exports iOS/Android ;
11 contrôles structure/sécurité et contrôle de l’inventaire documentaire.
Aucun test visuel ou partage sur appareil réel n’est revendiqué.

## 29. Export PDF privé des dépenses d’un budget

Complément du §28 : le PDF utilise le même instantané RepeatableRead, le même
calcul exact et les mêmes contrôles propriétaire, MFA et `budget.export.self`.
La validation partagée préserve le CSV existant. Aucun document officiel de main
n’est modifié, aucune migration, dépendance ou intégration fournisseur ajoutée.

- Modèle versionné `budget-private-pdf-v1`, logo documentaire Mansa existant et
  polices Unicode embarquées. Présentation sobre : consommé, limite, différence,
  période, périmètre et dépenses. Les montants sont en unités usuelles de la
  devise, avec conservation des fractions comptables, sans Number monétaire,
  conversion de devise ni arrondi. La différence n’est pas un solde disponible.
- Tableau paginé avec heures compactes ; annexe contenant les identifiants de
  toutes les transactions, horodatages UTC exacts et empreinte de la source.
  Métadonnées déterministes et audit immuable des octets PDF retournés. Un échec
  d’audit empêche la livraison ; aucune écriture Ledger supplémentaire.
- Limites : 2 000 transactions candidates, 128 pages, 8 Mio côté téléchargement.
  Aucun rapport tronqué ; un glyphe non pris en charge produit une erreur
  explicite, sans remplacement silencieux. Le CSV reste disponible.
- Action « Exporter en PDF » dans le composant existant, verrou commun PDF/CSV,
  vérification MIME, nom, signature et fin du fichier, destination et délais.
  Partage natif avec MIME/UTI PDF ; copie privée temporaire supprimée après
  succès, annulation ou erreur. Aucun autre écran n’est remanié.

Vérifications : 1 093 tests API réussis, un test optionnel ignoré ; 541 tests
Client réussis ; PostgreSQL isolé avec migrations et parité Prisma ; TypeScript,
ESLint, compilation NestJS, exports iOS/Android et 11 contrôles structure/sécurité.
Contrôle visuel de cinq pages (exemple fictif et valeurs/textes extrêmes),
extraction du texte, vérification des limites de page et des séparateurs.
Aucun test de partage sur appareil réel ni déploiement n’est revendiqué.

Ce rapport de suivi privé n’est ni un relevé bancaire, ni une attestation fiscale,
ni une émission réglementaire. Les prévisions, budgets partagés et obligations
d’archivage réglementaire ne sont pas déclarés terminés par ce lot.

## 30. Prévision indicative des budgets personnels

Le Client peut demander une prévision privée d’un budget actif. Elle compare les
dépenses déjà constatées à la durée écoulée et renvoie une fraction exacte d’atomes
pour la fin de période ; aucune valeur monétaire n’est arrondie, postée au Ledger,
réservée, débitée ou présentée comme disponible. Avant le début, aucune estimation
n’est produite ; après la fin, la valeur est explicitement constatée.

La route privée `GET /v1/budgets/:budgetId/forecast` s’exécute en lecture seule,
dans le même calcul de consommation que le budget et avec propriétaire dérivé de
la session. Les archives sont refusées. Le Client vérifie identité, devise, dates,
bornes et fractions avant d’afficher une indication de progression temporelle.

Tests : ratios exacts, période non commencée et période terminée ; TypeScript API
et Client, formatage et contrôle du diff réussis. Les recommandations Jini,
dépenses récurrentes, graphiques avancés, alertes prédictives et budgets partagés
restent des lots distincts.

## 31. Comparaison de périodes budgétaires

Le Client peut comparer à la demande le budget actif avec la période immédiatement
précédente de même durée. Les deux consommations sont recalculées dans une unique
lecture RepeatableRead du même moteur de périmètre ; la comparaison ne modifie ni
classification, ni budget, ni écriture Ledger. Les montants et l’écart sont des
atomes exacts. Une variation en pourcentage reste une fraction, sans division par
zéro ni conversion via `Number`.

La route privée `GET /v1/budgets/:budgetId/comparison` vérifie le propriétaire et
refuse les archives et les périodes impossibles. L’écran Budgets déclenche la
lecture explicitement et présente le montant réellement constaté sur la période
précédente. Ce n’est ni une projection, ni un conseil, ni un solde disponible.

Tests : comparaison exacte, montant précédent nul et montants invalides ;
TypeScript API/Client et contrôle du diff. Les graphiques enrichis, les dépenses
récurrentes, les recommandations Jini et les budgets partagés restent distincts.

## 32. Détection prudente des dépenses récurrentes

Les abonnements affichés au Client restent des candidats détectés, jamais une
confirmation d’un mandat, d’une souscription fournisseur ou d’un prélèvement. La
détection groupe les paiements terminés d’un même marchand et d’une même devise,
requiert une cadence mensuelle cohérente (25 à 35 jours) et un montant stable à
10 % près. Elle ne crée, ne modifie et n’annule aucun paiement, mandat ou écrit
Ledger.

Le résultat conserve le montant médian exact en atomes, la dernière observation,
la prochaine échéance simplement estimée, le nombre d’observations et un niveau
de confiance explicite : faible après deux paiements, moyen à partir de trois.
Le Client affiche « à confirmer » lorsque le signal reste faible afin de ne pas
surinterpréter une récurrence. Les valeurs nulles, les cadences irrégulières et
les variations de montant trop fortes sont écartées.

Tests : deux et trois occurrences, faible variation acceptable, variation forte
rejetée ; TypeScript API/Client, ESLint et contrôle du diff sont exécutés avant
livraison. Les données de mandat, la confirmation d’un fournisseur, la résiliation
et toute action automatique restent des lots séparés.

## 33. Signal explicable de dépense inhabituelle

Le signal de dépense inhabituelle est désormais explicable : il exige trois
paiements antérieurs terminés auprès du même marchand dans la même devise et ne
retient qu’un montant récent au moins trois fois supérieur à leur montant médian
exact. La réponse expose les trois observations de référence, le taux de hausse
en points de base, la confiance moyenne et le motif de règle. Elle reste une
indication informative ; le Client indique explicitement qu’elle ne constitue ni
une preuve de fraude, ni un blocage, ni une action sur le paiement.

Le calcul conserve les atomes et les ratios entiers, écarte une référence nulle,
ne lit que les paiements du propriétaire et n’écrit aucune donnée financière,
aucun audit ni aucun Ledger. Tests : signal qualifié et taux exact ; TypeScript,
ESLint et contrôle du diff avant livraison.

## 34. Décision privée sur une détection d’abonnement

Le Client peut désormais confirmer ou ignorer un candidat d’abonnement depuis
l’analyse. La décision est persistée par propriétaire, marchand et devise ; une
détection ignorée n’est plus affichée, une détection confirmée porte le statut
« confirmé par vous ». Avant toute écriture, le serveur recalcule le candidat
pour le compte connecté : une décision ne peut donc pas cibler un marchand ou un
signal absent du périmètre privé de l’utilisateur.

Chaque décision produit un audit d’accès. Elle ne crée aucun mandat, aucun
prélèvement, aucun lien fournisseur et aucune écriture Ledger ; elle ne prétend
pas annuler ou modifier l’abonnement. Une migration additive crée le stockage et
ses contraintes d’unicité. Tests de détection, TypeScript API/Client, ESLint,
validation Prisma et contrôle du diff accompagnent ce lot.

## 35. Synthèse des abonnements confirmés

L’analyse Finance agrège uniquement les candidats que le Client a lui-même
confirmés. Pour chaque devise, elle expose le coût mensuel estimé en atomes, son
équivalent annuel dérivé sans conversion, ainsi que le nombre d’échéances
estimées à 7, 30 et 90 jours. Une détection faible ou moyenne ne contribue donc
pas au total avant confirmation utilisateur.

Les échéances restent des estimations basées sur l’historique ; elles ne sont ni
des prélèvements planifiés, ni des garanties de montant ou de date. Le calcul est
en lecture seule et ne crée aucun paiement, mandat, fournisseur, notification ou
écriture Ledger. Tests : agrégation exacte et fenêtres d’échéance ; TypeScript,
ESLint et contrôle du diff avant livraison.

## 36. Registre personnel des abonnements

Le Client dispose d’un registre privé, distinct de l’abonnement Mansa et de tout
mandat fournisseur, pour suivre manuellement ses abonnements personnels. Chaque
ligne appartient exclusivement au compte connecté et conserve un libellé, une
devise, un montant exact en atomes, une fréquence mensuelle, annuelle ou en jours
personnalisés, une prochaine date facultative et une note privée. L’archivage est
réversible uniquement par une future action explicite du Client : une ligne
archivée n’est plus renvoyée dans la liste active.

La route authentifiée `GET /v1/client-subscriptions` ne renvoie que les lignes
actives du propriétaire. `POST /v1/client-subscriptions` normalise les textes,
valide devise, atomes strictement positifs, date et cadence personnalisée ;
`POST /v1/client-subscriptions/:id/archive` vérifie la propriété avant
l’archivage. Cette fondation ne déclenche aucun prélèvement, aucune résiliation,
aucun mandat, aucune action fournisseur et aucune écriture Ledger. Les actions
éventuelles sur un fournisseur ne pourront être proposées que par un adaptateur
réel et autorisé dans un lot ultérieur.
