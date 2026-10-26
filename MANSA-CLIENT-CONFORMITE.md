# Suivi de réalisation Mansa Client

Document de travail, distinct du cahier des charges officiel de `main`.
Un élément n’est terminé qu’après vérification fonctionnelle et visuelle du parcours complet.

## Clôture globale — registre central

Voir `docs/implementation/client-closure-plan.md` et son index intégral des sources
de `main`. Les sept gros blocs conservent tous les sous-modules ; les éléments
non vérifiés ne sont ni oubliés ni comptés comme terminés. Le registre source ne
prétend pas constituer une assimilation sémantique exhaustive.

La découverte des coffres partagés est désormais raccordée pour contributeurs et
lecteurs, avec rôle explicite, projection privée et contrôles Client adaptés.
Cette correction ne constitue pas la fin de toute l’épargne ni de l’application.

La reprise persistante couvre aussi les créations de coffres, les programmations
et les demandes de retrait à approuver : stockage privé avant envoi, restauration
sans création automatique, reprise explicite avec la même clé et clôture après
confirmation. Les programmations déjà créées restent récupérables après pause ou
échéance initiale, sans duplication ni réactivation. Voir le registre central,
section 5, pour les limites et les preuves de vérification.

## Reprise prioritaire — 26 octobre 2026

Le bloc documentaire récent est livré sur `dev` (PDF privés paiement/transfert,
latin étendu, partage depuis activité/historiques, pagination de Mes documents).
Ne pas reprendre ces éléments comme s’ils étaient absents ; voir `docs/implementation/`.

Le lot courant raccorde la gestion Client des coffres : date cible, programmation
hebdomadaire/mensuelle/personnalisée, participants et règles dans un panneau dédié,
pause/reprise du coffre, gardes d’action et validation des réponses. Le calendrier
mensuel serveur est corrigé. Référence et limites :
`docs/implementation/client-savings-management-v1.md`.

Le bloc suivant coordonne maintenant les décisions de retrait partagé et les
échéances automatiques dans des transactions sérialisables, avec pause/reprise
individuelle et contrôles Client dans le panneau existant. Les courses et rollbacks
sont vérifiés sur PostgreSQL isolé ; le Ledger y est remplacé par une écriture
transactionnelle de test, sans certification financière bout en bout.
Référence : `docs/implementation/client-savings-atomic-execution-v1.md`.

Le bloc de reprise suivant conserve désormais une intention privée avant chaque
alimentation/retrait personnel et la réutilise explicitement après redémarrage.
Le serveur vérifie la preuve Ledger avant de confirmer un replay. L’archivage
définitif d’un coffre strictement vide ferme ses comptes dans la même transaction
et bloque les opérations concurrentes. Référence et limites :
`docs/implementation/client-savings-recovery-closure-v1.md`.

La contrainte qui limitait un propriétaire à un seul wallet d’épargne par devise
et environnement est corrigée par une migration dédiée, sans réécriture des lignes.
L’unicité hors `SAVINGS` reste garantie en SQL ; les coffres conservent des wallets
et comptes Ledger distincts. Le test épargne rejoue maintenant les vraies migrations
et leurs gardes SQL, pas seulement le schéma Prisma. Référence et vérifications :
`docs/implementation/client-savings-multi-vault-v1.md`.

Le diagnostic opérateur en lecture seule des retraits et échéances anciens/ambigus
vérifie maintenant les preuves Ledger dans un snapshot cohérent, sous MFA et
permission d’audit Ledger. Aucun dossier n’est réparé automatiquement. Référence :
`docs/implementation/client-savings-reconciliation-diagnostics-v1.md`.

Les revues de preuves sont maintenant persistantes et soumises à un opérateur
distinct, avec empreinte figée, contrôle de péremption, audit transactionnel et
immutabilité SQL. Une revue approuvée n’est pas une réparation financière.
Référence : `docs/implementation/client-savings-reconciliation-reviews-v1.md`.

La réparation auditée des métadonnées est livrée pour les retraits et échéances
dont l’écriture est déjà prouvée, avec reçus immuables et sans second débit.
Une règle réparée reste en pause, sauf fin contractuelle. Les autres incohérences
restent bloquées pour investigation. Référence :
`docs/implementation/client-savings-reconciliation-repair-v1.md`.

Control raccorde maintenant diagnostic, proposition, décision distincte et
réparation sur preuve, avec confirmation explicite et lecture des reçus immuables.
Le parcours utilise des références UUID ciblées, sans file globale ni correction
forcée des cas non réparables. Référence :
`docs/implementation/client-savings-reconciliation-control-v1.md`.

Prochaines priorités : investigation des cas non réparables,
reprise persistante des autres intentions (création, demandes partagées, règles),
découverte contributeur et politique complète permissions/MFA/Control.
La validation native/visuelle reste distincte des tests.

## Décisions utilisateur à conserver

Ces décisions produit validées priment sur les anciens passages documentaires qui les contredisent.

- Cinq espaces : Accueil, Virements, Finances, Mansa+, Services.
- Direction UI/UX prioritaire : dark premium noir/graphite/blanc/gris, accents propres aux espaces mais discrets, composants fins et compacts, or identitaire ponctuel, vert positif/rouge danger, transparence seulement utile. Les descriptions historiques incompatibles ci-dessous ne priment pas sur cette direction validée ; aucun autre écran n’est refondu sans validation.
- Crédit & Projets dans Finances ; Projets reste accessible indépendamment du statut commercial de Crédit.
- Identité visuelle propre à chaque espace, composants liquid glass arrondis cohérents et adaptés à la forme réelle de chaque élément.
- Le shell des cinq espaces applique désormais un accent distinct issu du Design System Mansa aux bulles du header et à la navigation liquid-glass ; chaque onglet possède un libellé, un pictogramme et un état sélectionné accessible, sans couleur nationale ni donnée métier fictive.
- Accueil regroupe maintenant le solde disponible, les montants comptable/réservé, le masquage et l’actualisation dans une carte financière unique ; Payer, Envoyer, Demander et Wallet sont des bulles accessibles réellement raccordées, suivies de l’activité réelle et des accès Notifications/Profil.
- Virements présente ses parcours réels sous forme de bulles liquid-glass identifiables (QR, envoi, demande, bénéficiaires, planifiés, partage et historique), conserve le panneau `+` validé et affiche le message publié par Control lorsqu’une capability est indisponible.
- Finances conserve Wallet, Paiements, Budgets, Coffres, Crédit & Projets et Analyse dans un sélecteur liquid-glass accessible. Les analyses réelles sont regroupées en panneaux distincts ; les alertes inhabituelles ont une distinction non ambiguë et aucune donnée Marchés n’est inventée.
- Les actions visibles doivent être réellement cliquables ; lorsqu’un moteur métier n’est pas encore raccordé, afficher un état explicite sans donnée fictive.
- Jini n’a pas d’icône permanente. Il est accessible par traction depuis le haut ; pendant le geste afficher `Tirez pour ouvrir Jini`, puis `Relâchez pour ouvrir Jini` au seuil ; le contexte de l’espace d’origine et la position de retour doivent être conservés.
- Activité : regroupement mensuel, libellés Aujourd’hui/Hier/date, recherche et filtres compacts, solde historique évoluant selon l’opération visible à partir du Ledger, détail/reçu/support/partage ; motion et retour haptique/sonore discret à finaliser.
- Aucune prévisualisation lancée sans demande.
- Intégration des contrôles de chaque application à Mansa Control.
- Tout ajout réellement hors cahier des charges doit être signalé avant implémentation et ne devient exigence qu’après validation utilisateur.

### Headers contextuels validés

- Accueil : Avatar · Recherche · Analyse · Carte.
- Virements : Avatar · Recherche · Calendrier · `+`.
- Finances : Avatar · Recherche · Analyse financière · Globe Marchés.
- Mansa+ : Avatar · Recherche · Mansa+/Points · Carte.
- Services : Avatar · Recherche · Mes services · Carte.

Règles associées :

- Le `+` Virements ouvre le panneau de nouveau paiement/virement ; il ne remplace pas le parcours métier par un écran décoratif.
- Globe Marchés est distinct de la carte analytique des dépenses. Aucune cotation BRVM ou autre marché ne doit être inventée sans fournisseur vérifié et autorisé.
- Carte reste l’accès aux Cartes/Portefeuille dans Accueil, Mansa+ et Services ; elle n’est plus imposée dans Virements ni Finances.
- Mansa+/Points et Mes services restent gouvernés par capabilities et Mansa Control ; aucune offre, point, partenaire ou service fictif ne doit être affiché.

## Ordre de reprise

1. Terminer la répartition analytique : API, révisions, validation PostgreSQL, budgets et interface.
2. Vérifier le détail d’activité complet : structure, menu compact, notes, tags, reçu, assistance, partage.
3. Corriger le partage entre personnes : saisie visuelle, reste exact en pourcentage, changements de mode, erreurs et retours.
4. Inventorier chaque exigence de main et chaque décision utilisateur validée, écran par écran, pour les cinq espaces.
5. Réaliser les parcours restants selon cet inventaire, puis vérifier leur intégration Control.
6. Valider les parcours sur appareils, accessibilité et visuel avant clôture.

## État vérifié de la répartition analytique

Référence : document 42-6, section 8 de main.

| Exigence                                | État                                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Somme exactement égale au débit analysé | Validation et tests unitaires locaux                                                                                                                |
| Devise identique, catégories uniques    | Validation et tests unitaires locaux                                                                                                                |
| Propriétaire et débits postés           | Service local et tests avec doubles de base                                                                                                         |
| Remplacement atomique                   | Transaction Serializable implémentée ; test PostgreSQL restant                                                                                      |
| Corrections versionnées                 | Migration exécutée sur PostgreSQL temporaire : reprise, unicité et immutabilité vérifiées ; chaîne complète et concurrence réelles restant à tester |
| Lecture et remplacement authentifiés    | GET/PUT locaux                                                                                                                                      |
| Recalcul budgétaire                     | Lecture des répartitions raccordée, test anti-double comptage passant ; notifications à terminer                                                    |
| Provenance utilisateur affichée         | Affichée dans l’éditeur analytique                                                                                                                  |
| Éditeur et validation visuelle          | Éditeur implémenté et tests automatiques passants ; validation visuelle sur appareil restante                                                       |

Limite explicite : les nouvelles répartitions sur plusieurs wallets sont refusées avant écriture.
Les budgets par catégorie refusent également les répartitions multi-wallet existantes ambiguës.
Une ventilation par wallet nécessite un contrat de données dédié ; aucune règle proportionnelle n’a été inventée.
La base PostgreSQL temporaire utilisée pour le test a été arrêtée et supprimée après validation.

## Vérification de régression connue avant le lot shell

### Lot activité et répartition — 17 septembre 2026

- `main` local vérifié contre GitHub : `619a3b930abeeb73e8608a8e80d3b74a7990321c`.
- Éditeur analytique dédié : première création, modification, catégories uniques, saisie dans la devise, total autoritatif, reste et dépassement, retour avec confirmation d’abandon.
- Contexte GET authentifié : total des débits et révision lus dans un même snapshot PostgreSQL ; garde de capacité Control réutilisée.
- Les réponses périmées sont ignorées après fermeture ; un enregistrement non confirmé impose une relecture avant nouvelle écriture.
- Synthèses : regroupement des débits par transaction/devise, précision entière, exclusion des répartitions négatives.
- Notes et tags : panneaux distincts du menu, déduplication des tags, erreurs visibles, refus des doubles soumissions et contrôle d’appartenance au wallet, y compris les transactions reçues.
- Snapshot isolé du contenu retenu pour le commit : 69 tests client et 320 tests backend passants. TypeScript client/backend validés ; client Prisma généré réutilisé depuis le workspace, dont le schéma est inchangé.
- Validation visuelle sur appareil non effectuée. Les tests automatiques ne prouvent pas la conformité visuelle complète.
- Exports Expo Android et iOS compilés depuis le snapshot isolé (un worker, sans aperçu). Il ne s’agit pas de builds natifs signés ni de tests sur appareil.
- ESLint validé sur les fichiers TypeScript du lot. Le contrôle global des migrations est ignoré localement sans `SHADOW_DATABASE_URL` : il n’est pas présenté comme validé dans cette reprise.
- Restent hors de ce lot : audit immuable des modifications de notes, justificatifs importés, parcours visuel complet du partage entre personnes, son/haptique d’activité et notifications budgétaires après répartition.

- Référence avant ce lot : 63 tests client et 311 tests backend passants.
- TypeScript client et backend : validés sur les projets concernés.
- Aucun aperçu graphique n’a été lancé.

Ces résultats ne valent pas validation automatique des changements ultérieurs ; chaque nouveau lot doit être revalidé.

## Points à reprendre sur les lots antérieurs

- Notes et tags : ownership sur transaction postée, mutations atomiques et journal séparé append-only protégé contre UPDATE/DELETE au niveau PostgreSQL ; validation de migration sur une base réelle restant à effectuer.
- Notes et tags : déduplication UI et erreurs de suppression sont traitées. La recherche Activité interroge désormais, après temporisation, le backend paginé et propriétaire afin d’inclure les notes/tags privés au-delà des mouvements déjà chargés, avec erreur visible et chargement des pages suivantes.
- Partages : le reste affiché en mode pourcentage utilise actuellement des valeurs comme des montants ; correction nécessaire.
- Activité : mois sticky réel, motion du solde historique, haptique/son optionnel, export et finition de la bottom sheet à valider.
- Mansa+ : runtime canonique et renderer sécurisé ajoutés sur la branche ChatGPT ; moteur de publication Control, Loyalty/Rewards, snapshots persistés, assets, partenaires et mini-produits réels restent à construire.
- Services : runtime gouverné, catalogue typé et renderer sécurisé ajoutés sur la branche ChatGPT ; moteur de publication Control, workflows administratifs, références, dossiers, échéances, providers et paiements de services réels restent à construire.
- Cartes : runtime gouverné et surface Cartes & portefeuille ajoutés sur la branche ChatGPT ; moteur émetteur/processeur, produits réels, demande/éligibilité, activation, PIN, contrôles, limites, opposition/remplacement et tokenisation restent à construire.
- Cash/Agents : façade Client, devis, autorisation de retrait MFA, annulation, historique et reçus Cash Client raccordés ; localisation publique, DAB et parcours offline complets restent à construire.
- Jini : geste global, plein écran et contexte backend désormais raccordés sur la branche ChatGPT ; le moteur conversationnel, les outils métier autorisés, le streaming, les confirmations et la gouvernance Control restent à construire.
- Security Center : sessions/appareils réels, version applicative, révocation unitaire ou globale sous MFA, audit immuable, passkeys existantes et alertes de sécurité réelles. PIN/biométrie native, ajout de passkey, récupération et privacy restent à compléter.
- Motion/haptics : couche transversale encore incomplète.
- L’inventaire global reste incomplet tant que chaque ligne n’a pas une preuve fonctionnelle, visuelle et de test ; aucun pourcentage d’achèvement fiable n’est établi.

## Lot shell contextuel — branche ChatGPT

Branche : `chatgpt/client-shell-mansaplus-services`.

Objectifs réalisés du lot shell :

- header partagé des cinq espaces ;
- recherche de navigation Mansa sans inventer de données distantes ;
- Analyse directe depuis Accueil/Finances ;
- Calendrier et `+` directement reliés aux vrais sous-parcours Virements ;
- accès Cartes, Marchés, Mansa Points et Mes services avec états explicites tant que leurs moteurs réels ne sont pas raccordés ;
- aucune modification des fichiers Activité/Répartition en cours chez Codex.

## Lot Cash Client — branche ChatGPT

Référence fonctionnelle : document 42-5 de `main`.

Réalisé dans ce lot :

- façade API Client Cash séparée des routes Agent/Control ;
- vérification du wallet appartenant à l’utilisateur avant toute lecture ou cotation ;
- liste sanitizée des agents `ACTIVE` du même pays et environnement ;
- aucune exposition du float, de la caisse ou des commissions internes ;
- devis de frais dérivé du vrai contexte wallet côté serveur ;
- l’application mobile n’envoie pas elle-même pays, devise ou environnement pour calculer le tarif ;
- écran Cash Network accessible depuis la recherche Mansa ;
- explication correcte du dépôt sans confirmation Client et du retrait avec authentification obligatoire ;
- affichage du devis backend montant/frais/total ;
- accès Activité et Support ;
- absence volontaire de fausses adresses, distances, DAB ou positions tant que ces données publiques ne sont pas modélisées ;
- tests ciblés ajoutés côté API et Client.

Complément backend Client réalisé le 17 septembre 2026 :

- création d’une autorisation de retrait depuis une route Client protégée par MFA ;
- pays, devise et environnement dérivés du wallet actif appartenant à l’utilisateur, jamais acceptés comme autorité depuis le mobile ;
- token de retrait aléatoire retourné une seule fois, seul son hash étant persisté par le moteur Cash existant ;
- annulation atomique limitée à une autorisation active, non expirée et appartenant au client, avec audit ;
- liste et détail des autorisations limités au client, sans hash ni token récupérable ; les lectures matérialisent l’état `EXPIRED` des autorisations arrivées à échéance ;
- historique dépôt/retrait borné, trié et limité aux wallets appartenant au client ;
- liste et détail des reçus limités au client destinataire ;
- contestation d’un dépôt ou retrait appartenant au client via l’unique domaine Support, protégée par MFA, corrélée à la référence Cash et idempotente sur les retries ;
- notifications privées et dédupliquées pour autorisation, succès, annulation, expiration et contestation ; aucune notification ne contient le token, son hash, le wallet ou un PIN ;
- aucune écriture Ledger créée par les routes de lecture Client ; l’exécution Agent existante reste l’unique chemin de consommation et de comptabilisation ;
- validation : 346 tests backend passants, TypeScript et ESLint backend validés, sans migration Prisma ni dépendance supplémentaire.

Restes Cash principaux : modèle de métadonnées publiques des points de service, géolocalisation et consentement, DAB, raccordement mobile du QR/code de retrait et synchronisation offline/provider. Les reversals seront notifiés avec leur futur moteur comptable ; aucun faux reversal n’est simulé.

Complément mobile Cash réalisé le 17 septembre 2026 :

- sélection explicite d’un agent réellement publié, sans faux nom, adresse, distance ni position ;
- devis serveur obligatoire avant autorisation et contexte wallet jamais fourni comme autorité par le mobile ;
- création de l’autorisation MFA, QR/code temporaire conservé uniquement en mémoire et annulation d’une autorisation active ;
- lecture des états récents, de l’historique dépôt/retrait et des reçus appartenant au client ;
- contestation d’une opération depuis son identifiant opaque vers le workflow Support idempotent ;
- actualisation périodique d’une autorisation active et rechargement de l’historique/reçu dès consommation, expiration ou annulation ;
- détail de reçu chargé par identifiant opaque, QR de vérification distinct du QR de retrait et partage natif limité aux métadonnées vérifiables ;
- états connexion, chargement, erreur, vide et doubles soumissions traités ;
- validation : 116 tests Client et 346 tests backend passants, TypeScript et ESLint Client validés ; aucun aperçu ni build natif lancé.

Restes mobiles Cash : finition visuelle/accessibilité sur appareils réels, géolocalisation consentie et parcours provider/offline lorsqu’ils existeront réellement.

## Lot Jini contextuel — branche ChatGPT

Réalisé dans ce lot :

- geste de traction déclenchable uniquement depuis la zone haute pour ne pas casser le scroll normal ;
- seuil déterministe à 96 points ;
- message `Tirez pour ouvrir Jini` avant le seuil puis `Relâchez pour ouvrir Jini` une fois le seuil atteint ;
- ouverture en plein écran sans changer la route active, ce qui conserve l’écran et son état derrière le modal ;
- contexte serveur réel via `POST /v1/jini/context` avec route, langue et version seulement ;
- aucune donnée financière ou d’identité injectée localement dans le contexte ;
- contexte Jini pour Accueil, Virements, Finances, Mansa+, Services et Activité ;
- suggestions contextuelles reliées uniquement à des destinations déjà existantes ;
- brouillon conversationnel local clairement marqué non envoyé tant qu’aucun moteur conversationnel sécurisé n’est raccordé ;
- aucun solde, conseil financier ou action critique inventé côté mobile ;
- tests ciblés du contrat mobile Jini ajoutés.

Restes Jini principaux : backend conversationnel/streaming, politique d’outils autorisés par contexte, confirmations des actions sensibles, mémoire/session Jini gouvernée, modération/guardrails métier, voice si autorisée, haptique/reduced-motion finalisés et pilotage Mansa Control.

## Lot Mansa+ runtime — branche ChatGPT

Références : documents UX benchmark 05 et 06 de `main`.

Réalisé dans ce lot :

- endpoint authentifié `GET /v1/mansa-plus/runtime` séparant décision capability et contenu publié ;
- capability `mansaPlus` reste la source de vérité pour visibilité, disponibilité et maintenance ;
- aucun moteur Loyalty/Rewards fictif créé ; lorsqu’aucun snapshot n’existe, le backend renvoie explicitement `EMPTY` avec `snapshot: null` ;
- aucun point, plan, partenaire, campagne ou avantage inventé ;
- contrat de snapshot versionné et registre fermé des composants canoniques ;
- renderer mobile Mansa+ dédié à la place du shell générique ;
- états connexion, skeleton loading, erreur/réessai, indisponible, vide et snapshot publié ;
- tri des sections par `position`, collapse des sections vides, rails horizontaux et chips ;
- destinations runtime limitées à une allowlist interne sûre (`ACTIVITY`, `CASH_NETWORK`, `SUPPORT`, `MANSAPLUS_HOME`) ;
- validation mobile du schéma/version/composants/destinations avant rendu ;
- refus des composants inconnus et des destinations non allowlistées ;
- tests ciblés backend et mobile ajoutés.

Restes Mansa+ principaux : moteur de publication/persistance de snapshots dans Control, workflow draft/review/preview/publish/rollback, Loyalty/Rewards et solde Points réel, assets manifest, partenaires/offres/campagnes, mini-produits providers, éligibilité, cache persistant/offline stale, restauration complète scroll/chips/carousel, analytics et motion/reduced-motion finaux.

## Lot Services runtime — branche ChatGPT

Références : documents canoniques 94, 96 et 99 de `main`.

Réalisé dans ce lot :

- endpoint authentifié `GET /v1/services/runtime` ;
- capability `services` reste la source de vérité pour visibilité, maintenance et disponibilité ;
- aucun service public, facture, dette, organisme, tarif, échéance, document officiel ou provider n’est inventé ; en absence de catalogue publié le backend renvoie `EMPTY` avec `snapshot: null` ;
- contrat versionné `ServicesCatalogSnapshot` et définition de service typée ;
- catégories supportées : services publics, factures, éducation, véhicule, mobilité, télécom, assurance et autres ;
- registre fermé des méthodes d’identification conforme aux spécifications : références/objets enregistrés, numéros client/contrat/compteur/téléphone/plaque/VIN, références avis/dossier, QR/code-barres/NFC/RFID, document/scan plaque, profil Mansa, contacts et recherche provider ;
- distinction obligatoire `paymentAndCaseStatusesSeparated` dans tout service publié ;
- renderer mobile Services dédié à la place du shell générique ;
- filtres horizontaux par catégorie, cartes de service, fiche détaillée organisme/statut/description/méthodes/capacités ;
- états connexion, skeleton loading, erreur/réessai, indisponible, vide et catalogue publié ;
- les fiches n’envoient aucune démarche tant qu’un workflow réel n’est pas raccordé ;
- actions sûres limitées à Activité, Cash Network et Support lorsque le catalogue est vide ;
- validation stricte côté mobile du schéma, catégories et méthodes d’identification ;
- tests ciblés backend et mobile ajoutés.

Restes Services principaux : moteur de publication/persistance Control, Government Service Builder, formulaires/workflows dynamiques, références sauvegardées, objets Vehicle/Education/etc., brouillon/reprise, uploads sécurisés, rendez-vous/queue, inquiry providers, pricing séparant tarif officiel/provider/Mansa, paiements et reçus officiels, dossiers et statuts administratifs, échéances fiables, notifications, remboursements/annulations, consentements d’identité, géolocalisation lorsque nécessaire, analytics/audit et fonctionnement faible réseau complet.

### Consolidation visuelle Mansa+ et Services — 19 septembre 2026

- Mansa+ et Services utilisent désormais leurs accents visuels distincts dans le shell à cinq espaces, sans modifier les contrats backend ni la taxonomie métier.
- Les panneaux, chips, états de chargement, cartes et sélections conservent la famille glass MANSA tout en restant lisibles et accessibles.
- Les interactions utilisent le composant de motion partagé, lequel respecte la préférence système de réduction des animations.
- Mansa+ rend uniquement les sections du snapshot publié ; aucun solde Points, offre, partenaire ou avantage n’est fabriqué côté mobile.
- Services rend uniquement le catalogue publié et garde la séparation entre état du paiement et état du dossier administratif.
- Les états connexion, chargement, erreur, vide et indisponible restent explicites ; aucune fausse réussite ni démarche officielle fictive n’est ajoutée.
- Tests de contrat visuel/data-driven ajoutés pour empêcher la réintroduction de contenu fictif.

### Consolidation visuelle compte et assistance — 19 septembre 2026

- Cartes, profil, menu compte, notifications et support partagent désormais les surfaces glass et le retour tactile/motion accessible du design system.
- La couleur de contexte de l’Accueil est réutilisée pour ces sous-parcours rattachés au compte, sans créer un sixième espace de navigation.
- Les cartes continuent de masquer toute donnée sensible et restent vides tant qu’aucun émetteur autorisé n’est connecté.
- Les notifications conservent leurs filtres, statuts réels et mutations authentifiées ; aucun événement local fictif n’est injecté.
- Le support continue d’utiliser les demandes et messages serveur, y compris les références de corrélation aux transactions lorsqu’elles existent.
- Le profil public reste distinct des données de connexion et conserve la validation de l’identifiant avant écriture.
- Les contrôles React ont confirmé l’absence de composant inline, de nouvelle waterfall ou de donnée serveur dupliquée localement dans ce lot.

### Consolidation visuelle sécurité et Cash Network — 19 septembre 2026

- Le Centre de sécurité utilise les surfaces glass du compte et le composant de motion accessible, sans modifier ses confirmations destructives ni les contrôles MFA côté serveur.
- Sessions, appareils, passkeys et alertes continuent d’être chargés en parallèle depuis les endpoints authentifiés ; aucune donnée de sécurité périmée n’est affichée hors ligne.
- Les révocations ciblées et globales conservent leur verrou anti-double soumission et détruisent la session locale lorsqu’elle est concernée.
- Cash Network utilise l’accent Services, des segments accessibles et une sélection d’agent explicite.
- Les montants, frais et totaux restent issus du devis backend ; changer le montant ou l’opération invalide toujours le devis précédent.
- Les QR de retrait restent temporaires et à usage unique ; les reçus partagés restent limités aux métadonnées vérifiables.
- Aucun agent, DAB, emplacement, frais ou succès financier n’est simulé côté mobile.

### Consolidation visuelle Activité et historiques — 19 septembre 2026

- L’Activité conserve le regroupement mensuel, la recherche globale, les filtres, les catégories, notes, tags et répartitions analytiques déjà reliés aux endpoints authentifiés.
- Le solde visible pendant le défilement reste exclusivement le `accountingBalanceAfter` fourni par le Ledger ; l’application ne reconstruit jamais un solde financier localement.
- Les lignes d’activité, chips, recherche, filtres, feuilles de détail et panneaux utilisent désormais l’accent glass de l’Accueil et le composant de motion accessible.
- Le détail conserve référence, statut, frais, reçu, solde après opération, partage de dépense et aide contextuelle sans modifier la transaction source.
- L’historique des paiements utilise des panneaux glass pour la liste, le détail, la chronologie, le reçu vérifiable et les parcours d’aide.
- Les reçus restent chargés par identifiant ou référence authentifiée et la préparation d’un ticket de support n’envoie rien sans confirmation utilisateur.
- `ActivityReceiptScreen` n’a pas été modifié dans ce lot afin de préserver les changements locaux déjà présents ; son raccordement existant depuis l’Activité est conservé.

### Consolidation visuelle QR, demandes et planification — 19 septembre 2026

- Paiement QR, demandes d’argent et virements planifiés utilisent désormais l’accent glass de l’espace Virements.
- Le QR reste borné au format marchand Mansa, résolu en ligne, vérifié avant confirmation et protégé par une clé d’idempotence propre à l’opération.
- Une demande d’argent ne débite jamais automatiquement le destinataire : acceptation volontaire, devis backend et confirmation explicite restent obligatoires.
- Les demandes à montant libre conservent la saisie du payeur et toutes les mutations restent attachées à une référence publique authentifiée.
- Les virements planifiés conservent les fréquences, bornes de fin, nombre maximal d’occurrences et transitions pause/reprise/annulation du moteur serveur.
- Chaque exécution planifiée reste revérifiée par Mansa avant débit ; le mobile ne prédit ni ne simule une exécution réussie.
- Les formulaires et cartes utilisent les mêmes surfaces accessibles sans modifier les contrats financiers existants.

### Consolidation visuelle connexion, profil et KYC — 19 septembre 2026

- Connexion, profil/session et KYC utilisent désormais les surfaces glass du contexte compte sans modifier les contrats d’authentification.
- La connexion reste liée à l’identifiant sécurisé de l’appareil ; le mot de passe est effacé de l’état après succès comme après erreur.
- Le profil et le statut KYC restent chargés depuis les endpoints authentifiés, en parallèle avec les sessions de sécurité.
- La progression KYC reflète uniquement l’état serveur et les actions autorisées par le runtime.
- Aucun document d’identité brut, selfie ou capture provider n’est simulé ni conservé localement lorsque le fournisseur KYC n’est pas configuré.
- Les contrôles de session, sécurité, profil public, numéro vérifié et support restent raccordés depuis le profil.
- `OnboardingScreen` et `RegisterScreen` n’ont pas été modifiés dans ce lot afin de préserver leurs changements locaux existants.

### Consolidation recherche, navigation secondaire et états Control — 19 septembre 2026

- La recherche globale reste limitée aux destinations réellement raccordées et adopte désormais l’accent de l’espace depuis lequel elle a été ouverte.
- Les résultats utilisent le composant de motion accessible du design system ; aucune recherche fictive de contacts, marchands ou services distants n’est présentée.
- Les surfaces Marchés, Mansa Points et Mes services héritent respectivement des thèmes Finances, Mansa+ et Services.
- Ces surfaces restent des états explicites sans cotation, solde, avantage, référence ou dossier simulé tant que leurs sources autoritatives ne sont pas raccordées.
- Cash Network mémorise maintenant sa vraie surface d’origine : retour vers Recherche, Mansa+ ou Services selon le parcours d’ouverture.
- La navigation principale reste limitée aux cinq espaces validés et les sous-parcours n’ajoutent aucun onglet supplémentaire.
- `ConfiguredSpaceScreen` n’a pas été modifié afin de préserver les changements locaux existants ; son contrat piloté par Control reste intact.

## Lot Cartes & portefeuille — branche ChatGPT

Référence : `docs/modules/cartes/01-cartes-physiques-virtuelles-et-cycle-de-vie.md`.

Réalisé dans ce lot :

- endpoint authentifié `GET /v1/cards/runtime` gouverné par la capability stable `cards` ;
- état `EMPTY` tant qu’aucun émetteur/processeur vérifié n’est connecté et `UNAVAILABLE` lorsque Control refuse ou met la capability en maintenance ;
- aucun produit carte, issuer, réseau, PAN, CVV, PIN, limite ou avantage n’est inventé ;
- contrat fermé des familles PHYSICAL, VIRTUAL, TEMPORARY, DISPOSABLE et EMPLOYEE prévues par la spécification ;
- cycle de vie serveur aligné sur les états documentés de REQUESTED jusqu’à CLOSED/CANCELLED ;
- contrôles utilisateur typés pour gel/dégel, e-commerce, international, retrait, sans contact, récurrents, bande magnétique, limites, perte/vol/compromission et remplacement ;
- surface mobile `Cartes & portefeuille` raccordée aux trois headers Carte (Accueil, Mansa+, Services) ;
- affichage du vrai contexte du wallet de financement : référence publique, devise, pays et statut ; aucun identifiant carte n’est dérivé du wallet ;
- renderer futur limité aux quatre derniers chiffres, réseau, statut, produit, expiration masquée et wallet lié ;
- parser mobile refusant les types/états/contrôles inconnus, les cartes sans émetteur connecté et tout payload contenant PAN/CVV/PIN bruts ;
- skeletons, erreur/réessai, indisponible et état vide explicite ;
- tests ciblés backend et mobile ajoutés.

Restes Cartes principaux : intégration émetteur/processeur réelle, CardProduct persisté/versionné, éligibilité KYC/âge/risque, commande physique, adresse/livraison, frais, activation, SDK/PIN, affichage temporaire sécurisé des données sensibles, contrôles synchronisés, limites, perte/vol/compromission, remplacement/renouvellement, tokenisation wallet, autorisations/réservations/captures, rapprochement Ledger/settlement/reconciliation, notifications, audit complet, offline sûr et motion/haptics.

## Synchronisation

Le fetch général avait échoué sur la référence locale `refs/remotes/origin/dev 2`.
La fraîcheur de main a depuis été confirmée par `git ls-remote` : la tête distante correspond au commit local indiqué ci-dessus. Aucune modification de main dans ce lot.

Intégration du 17 septembre : branche ChatGPT `094b367` rapprochée de `dev` `09f1bf4`. Les deux lots sont conservés ; les modifications locales antérieures sont sauvegardées séparément avant restauration.

### Corrections d’intégration et limites

- Correction des erreurs TypeScript de la branche entrante : session Cartes, styles GlassPanel, accessibilité des boutons et montants Cash.
- Correction des tests sensibles au formatage, du chargement Node du test motion et des erreurs ESLint sans désactiver les règles du projet.
- Les réponses Cartes/Cash/Sécurité périmées sont ignorées ; modifier montant ou type de devis invalide le devis Cash. Révocations de sécurité protégées des doubles soumissions.
- Jini respecte la réduction des animations ; le chargement du réglage natif utilise un repli prudent. Recherche du header conservée dans sa colonne extensible.
- TypeScript client/backend et ESLint des fichiers du lot vérifiés ; 112 tests client et 333 tests backend passants. Exports Expo Android/iOS effectués sans aperçu ni déploiement.
- Aucun changement de schéma Prisma, de dépendances ou de workflow de sécurité dans cette intégration. Aucun audit global des dépendances ni test natif sur appareil n’est revendiqué.
- Les runtimes Mansa+/Services/Cartes sont des bases gouvernées, pas des moteurs partenaires terminés. La recherche universelle reste une recherche de navigation et le profil du header reste à raccorder à la vraie identité visuelle utilisateur.

### Consolidation backend Client — 17 septembre 2026

- Consolidation des contrats Budget, Projets, Coffres/Épargne, Activité analytique, Profil, OTP, Transferts et capacités pilotées par Control déjà présents dans le workspace.
- Les routes Client Cash et Cartes déclarent désormais explicitement leur politique authentifiée ; Cartes utilise exclusivement l’identité issue du jeton vérifié. Les wallets Cash inactifs sont refusés.
- La révocation de session valide son identifiant UUID avant tout accès à la base.
- Le Centre de sécurité permet désormais la déconnexion immédiate d’une session ou de tous les appareils. Chaque mutation est propriétaire, atomique, protégée par MFA et inscrite dans `AccessAudit` ; l’application détruit ensuite la session locale lorsqu’elle est concernée.
- Les alertes réelles de catégorie `SECURITY` et la version MANSA de chaque appareil sont affichées sans cache de données de sécurité ni simulation de protection native.
- Toute révocation ciblée ou globale crée dans le même commit une notification privée `SECURITY`, localisée selon le dernier consentement disponible et sans identifiant de session/appareil dans son contenu. Les comptes historiques sans pays ou environnement restent révocables sans contexte inventé.
- Les droits Privacy disposent désormais d’une fondation self-service conforme au canon : demandes d’accès, rectification, effacement, restriction, opposition, portabilité, retrait, contestation et réclamation sous MFA, contexte serveur, idempotence, lecture propriétaire, annulation optimiste avant traitement et audit PostgreSQL immuable. Aucun export ni effacement n’est simulé et le Ledger reste intact.
- Les créations/modifications de notes et ajouts/suppressions de tags écrivent désormais une preuve distincte dans le même commit sérialisable. Le journal ne conserve que les empreintes SHA-256 des anciennes/nouvelles valeurs, sans dupliquer le contenu personnel ni modifier le Ledger, et PostgreSQL interdit sa mutation ou suppression.
- Un intercepteur API global convertit les montants `bigint` en chaînes décimales exactes avant JSON, y compris au-delà de la précision sûre JavaScript, sans modifier les dates ni les données binaires.
- Suppression du doublon obsolète `payment-request-service.spec 2.ts`; la suite canonique plus complète reste présente.
- Validation : 339 tests backend passants, TypeScript et ESLint backend validés. Aucun changement de schéma Prisma ni de dépendance dans ce lot.
- Limites conservées : intégrations partenaires réelles, publication Control de Mansa+/Services/Cartes, moteurs fournisseurs et validation PostgreSQL globale des migrations restent des travaux distincts.
