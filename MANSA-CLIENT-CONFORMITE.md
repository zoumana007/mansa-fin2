# Suivi de réalisation Mansa Client

Document de travail, distinct du cahier des charges officiel de `main`.
Un élément n’est terminé qu’après vérification fonctionnelle et visuelle du parcours complet.

## Décisions utilisateur à conserver

Ces décisions produit validées priment sur les anciens passages documentaires qui les contredisent.

- Cinq espaces : Accueil, Virements, Finances, Mansa+, Services.
- Crédit & Projets dans Finances ; Projets reste accessible indépendamment du statut commercial de Crédit.
- Identité visuelle propre à chaque espace, composants liquid glass arrondis cohérents et adaptés à la forme réelle de chaque élément.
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

| Exigence | État |
| --- | --- |
| Somme exactement égale au débit analysé | Validation et tests unitaires locaux |
| Devise identique, catégories uniques | Validation et tests unitaires locaux |
| Propriétaire et débits postés | Service local et tests avec doubles de base |
| Remplacement atomique | Transaction Serializable implémentée ; test PostgreSQL restant |
| Corrections versionnées | Migration exécutée sur PostgreSQL temporaire : reprise, unicité et immutabilité vérifiées ; chaîne complète et concurrence réelles restant à tester |
| Lecture et remplacement authentifiés | GET/PUT locaux |
| Recalcul budgétaire | Lecture des répartitions raccordée, test anti-double comptage passant ; notifications à terminer |
| Provenance utilisateur affichée | À réaliser dans l’interface |
| Éditeur et validation visuelle | À réaliser |

Limite explicite : les nouvelles répartitions sur plusieurs wallets sont refusées avant écriture.
Les budgets par catégorie refusent également les répartitions multi-wallet existantes ambiguës.
Une ventilation par wallet nécessite un contrat de données dédié ; aucune règle proportionnelle n’a été inventée.
La base PostgreSQL temporaire utilisée pour le test a été arrêtée et supprimée après validation.

## Vérification de régression connue avant le lot shell

- Suite `client-mobile` : 63 tests passants sur l’état précédent.
- Suite `api-gateway` : 311 tests passants sur l’état précédent.
- TypeScript client et backend : validés sur les projets concernés sur l’état précédent.
- Aucun aperçu graphique n’a été lancé.

Ces résultats ne valent pas validation automatique des changements ultérieurs ; chaque nouveau lot doit être revalidé.

## Points à reprendre sur les lots antérieurs

- Notes : les timestamps ne constituent pas un audit immuable ; vérifier les contrôles et le parcours de modification.
- Tags : vérifier déduplication UI, erreurs de suppression et recherche par tag.
- Partages : le reste affiché en mode pourcentage utilise actuellement des valeurs comme des montants ; correction nécessaire.
- Activité : mois sticky réel, motion du solde historique, haptique/son optionnel, export et finition de la bottom sheet à valider.
- Mansa+ : runtime canonique et renderer sécurisé ajoutés sur la branche ChatGPT ; moteur de publication Control, Loyalty/Rewards, snapshots persistés, assets, partenaires et mini-produits réels restent à construire.
- Services : runtime gouverné, catalogue typé et renderer sécurisé ajoutés sur la branche ChatGPT ; moteur de publication Control, workflows administratifs, références, dossiers, échéances, providers et paiements de services réels restent à construire.
- Cartes : runtime gouverné et surface Cartes & portefeuille ajoutés sur la branche ChatGPT ; moteur émetteur/processeur, produits réels, demande/éligibilité, activation, PIN, contrôles, limites, opposition/remplacement et tokenisation restent à construire.
- Cash/Agents : façade Client et premier écran Cash Network ajoutés sur la branche ChatGPT ; localisation publique, DAB, autorisation de retrait côté Client, reçus Cash Client et parcours offline complets restent à construire.
- Jini : geste global, plein écran et contexte backend désormais raccordés sur la branche ChatGPT ; le moteur conversationnel, les outils métier autorisés, le streaming, les confirmations et la gouvernance Control restent à construire.
- Security Center : sessions/appareils réels, mais PIN/biométrie/passkeys/alertes/récupération/privacy restent à compléter.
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

Restes Cash principaux : modèle de métadonnées publiques des points de service, géolocalisation et consentement, DAB, auth/retrait Client, QR/code de retrait, reçus Cash côté Client, synchronisation offline et notifications Cash complètes.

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

La branche `dev` distante observée avant ces lots est `e67d7b958afaf77f226b752ccd94bfb7f2617895`.
Les changements locaux non poussés de Codex ne sont pas visibles sur GitHub et doivent être conciliés séparément avant toute fusion vers `dev`.
