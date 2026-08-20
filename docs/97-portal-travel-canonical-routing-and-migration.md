# MANSA — Canonical Routing & Migration : Portal, Partner Ecosystem, Promotions et Travel

**Statut : SPECIFIED / DOCUMENTED**  
**Portée : routage documentaire, compatibilité ascendante des anciens documents, règles de lecture et migration d’architecture.**  
Ce document ne constitue pas une preuve d’implémentation ni de déploiement.

## 1. Objet

Ce document relie explicitement le référentiel global historique aux deux canons récents :

- `95-global-partner-portal-content-distribution-canonique-mansa.md` ;
- `96-travel-mobility-booking-canonique-mansa.md`.

Il existe pour empêcher deux dérives :

1. interpréter les anciens « portails » métier comme autant de Web Apps séparées ;
2. disperser Travel, promotions, contenus partenaires et workflows de validation dans plusieurs implémentations incompatibles.

En cas de conflit sur ces sujets, les documents 95 et 96 prévalent sur les formulations historiques plus générales.

## 2. Règle d’empreinte web

MANSA conserve :

1. un **site Web public** pour marque, produits, sécurité, tarifs, partenaires, presse, rapports publics, recrutement, pages légales et liens vers les applications ;
2. une **Web App globale authentifiée** servant de portail multi-workspace pour MANSA Control/Admin et les organisations externes autorisées.

Les expressions historiques suivantes doivent désormais être lues comme des **workspaces/capabilities du portail global**, et non comme des produits web indépendants :

- Admin Web ;
- Portail Commerçant ;
- Portail Développeurs ;
- Portail Entreprises ;
- Portail Éducation ;
- Portail Institutions ;
- Centre Support ;
- Back-office Finance ;
- Back-office Fraude ;
- Back-office Data ;
- espaces Banque / Mobile Money / SGI / Broker / Assurance / Crypto ;
- espaces Transport / Hôtel / Travel ;
- futurs espaces partenaires.

Une séparation future en application dédiée reste possible uniquement si elle est justifiée explicitement par sécurité, réglementation, isolation technique, contraintes d’exploitation ou stratégie produit. Elle ne doit jamais être déduite d’un ancien nom de « portail ».

## 3. Modèle de workspace unique

La Web App globale utilise au minimum :

- organisation unique ;
- utilisateurs d’organisation ;
- RBAC ;
- ABAC ;
- capabilities ;
- pays ;
- entité légale ;
- contrat ;
- environnement ;
- certification ;
- feature flags ;
- obligations réglementaires ;
- séparation tenant stricte.

Une organisation multi-rôle conserve un seul compte organisation. Exemple : une banque pouvant fournir paiement, cartes et crédit n’a pas trois comptes portail séparés.

## 4. Table de migration des anciens portails

| Ancienne désignation | Lecture canonique actuelle |
|---|---|
| Admin Web | workspace `CONTROL` |
| Portail Commerçant | workspace `MERCHANT_BUSINESS` |
| Portail Développeurs | workspace `DEVELOPER` |
| Portail Entreprises | workspace `BUSINESS` |
| Portail Éducation | workspace `EDUCATION` ou capability institutionnelle |
| Portail Institutions | workspace `GOVERNMENT_INSTITUTION` |
| Centre Support | capability `CASE_SUPPORT` dans portail global |
| Back-office Finance | capability `FINANCE_OPERATIONS` dans Control |
| Back-office Fraude | capability `FRAUD_RISK` dans Control |
| Back-office Data | capability `DATA_GOVERNANCE` dans Control |
| Partenaire externe | workspace `PARTNER` avec capabilities contractuelles |

Cette table est une règle de lecture documentaire. Elle n’implique pas que ces workspaces soient déjà développés.

## 5. Partner Portal canonique

Toute organisation externe autorisée utilise le même socle portail, avec menus dynamiques selon son contrat et ses capabilities.

Le socle couvre :

- demandes de changement ;
- validations ;
- promotions ;
- nouveautés ;
- campagnes ;
- documents ;
- contrats ;
- conformité ;
- API / intégrations ;
- incidents ;
- settlements ;
- commissions ;
- analytics autorisés ;
- support ;
- tickets / cases ;
- audit ;
- utilisateurs de l’organisation.

Aucun partenaire ne voit les modules d’un autre domaine sans capability explicite.

## 6. Workflow de changement partenaire

Le flux canonique est :

`DRAFT -> SUBMITTED -> IN_REVIEW -> APPROVED | CHANGES_REQUESTED | REJECTED | ESCALATED -> SCHEDULED -> PUBLISHED`

Les changements peuvent ensuite être `PAUSED`, `REVOKED`, `ROLLED_BACK` ou `EXPIRED` selon le type.

Tout changement conserve :

- auteur ;
- organisation ;
- before / after ;
- justification ;
- pièces ;
- pays ;
- service ;
- date souhaitée ;
- reviewers ;
- approvers ;
- commentaires ;
- timestamps ;
- version ;
- audit.

Les changements critiques exigent maker-checker et les approbations métier nécessaires.

## 7. Promotions et nouveautés

Les promotions, réductions, cashback sponsorisés, codes promo, nouvelles lignes, nouveaux hôtels, nouveaux produits et nouvelles offres suivent le même moteur de soumission/review.

Le partenaire peut demander des placements ; il ne peut pas les imposer.

MANSA décide notamment :

- pays ;
- audience ;
- surfaces ;
- dates ;
- priorité ;
- budget ;
- règles ;
- conformité ;
- publication.

Le financement est toujours explicite. Une remise partenaire n’est jamais implicitement financée par MANSA.

## 8. Content Distribution Engine

Après approbation, un objet de contenu/version central pilote les surfaces autorisées.

Attributs minimum :

- `contentId` ;
- `partnerId` ;
- `campaignId` ;
- `countries` ;
- `audience` ;
- `placements` ;
- `startAt` ;
- `endAt` ;
- `status` ;
- `version` ;
- `deepLink` ;
- `assets` ;
- `locale` ;
- `priority`.

Une promotion déjà représentable par le schéma UI existant peut apparaître dans les apps sans nouvelle release. Un nouveau type d’expérience complexe peut nécessiter du développement et ne doit jamais être simulé comme « dynamique » par défaut.

## 9. Surfaces de distribution

Les placements possibles incluent selon capability :

- Accueil Client ;
- Services ;
- Travel / Bus ;
- Hub ;
- Search ;
- banners ;
- notifications push ;
- email ;
- site public ;
- espaces professionnels ;
- Jini comme surface de découverte, sans invention de données.

Pause, revoke, rollback et expiration doivent se propager aux surfaces concernées.

## 10. Travel & Mobility : point d’entrée

Travel appartient fonctionnellement à `Services` côté client mais possède un moteur métier dédié.

Le périmètre canonique couvre selon partenaires disponibles :

- bus / autocar ;
- train ;
- avion ;
- transport urbain ;
- taxi / VTC / moto-taxi ;
- navette ;
- location de voiture ;
- ferry / bateau ;
- hôtel / hébergement ;
- activités / excursions ;
- packages ;
- assurance voyage ;
- eSIM / data voyage ;
- options bagages / repas / lounge lorsque supportées.

## 11. Bus : parcours canonique

`Services -> Bus -> départ -> destination -> date -> voyageurs -> recherche multi-compagnies -> sélection -> options -> voyageurs -> pricing final -> paiement -> confirmation provider -> billet / voucher -> Mansa Pass`

Les résultats doivent afficher clairement l’opérateur réel, le prix, l’horaire, les conditions, la disponibilité et les options réellement supportées.

## 12. Provider abstraction Travel

Les apps clientes n’intègrent jamais directement un opérateur métier.

Le moteur utilise des interfaces telles que :

- `BusProvider` ;
- `HotelProvider` ;
- `FlightProvider` ;
- `RailProvider` ;
- `MobilityProvider` ;
- `ActivityProvider`.

Le routing est capability-driven, country/legal-gated et multi-provider.

## 13. Partenaires sans API

Trois modes d’intégration restent officiels :

1. API directe ;
2. saisie structurée via Partner Portal ;
3. import fichier / back-office assisté.

Le passage d’un mode à l’autre ne doit pas modifier l’expérience cliente ni les identifiants métier fondamentaux.

Les inventaires manuels ou importés doivent avoir :

- source ;
- fraîcheur ;
- version ;
- authorité ;
- contrôles de concurrence ;
- garde contre surbooking.

## 14. Booking lifecycle canonique

Le cycle de vie minimum est :

`SEARCHED -> HELD -> PENDING_PAYMENT -> PAID -> PENDING_PROVIDER -> CONFIRMED`

Branches possibles :

- `FAILED` ;
- `UNKNOWN` ;
- `CANCEL_REQUESTED` ;
- `CANCELLED` ;
- `REFUND_PENDING` ;
- `REFUNDED` ;
- `PARTIAL_REFUND`.

Une réservation ne devient jamais `CONFIRMED` uniquement sur la base d’un état local si une confirmation autoritative du provider est requise.

## 15. Inventory et idempotence

Le moteur Travel doit gérer :

- disponibilité ;
- holds avec expiration ;
- sièges / chambres / inventaire ;
- freshness ;
- idempotency key ;
- prévention doublon ;
- provider reference ;
- recovery d’état inconnu ;
- politique de surbooking ;
- cancellation / reschedule ;
- reconciliation.

## 16. Paiement, commission et settlement

Travel réutilise les moteurs financiers canoniques MANSA :

- pricing snapshot ;
- payment orchestration ;
- ledger ;
- provider payable ;
- commission MANSA ;
- taxes / fees ;
- refund ;
- settlement ;
- reconciliation ;
- disputes.

Aucun paiement réel ne doit être activé si les responsabilités provider, settlement et reconciliation ne sont pas prêtes.

## 17. Mansa Pass

Le billet/voucher peut être exposé dans Mansa Pass lorsque la capability existe.

Il doit conserver :

- référence MANSA ;
- référence provider ;
- opérateur ;
- trajet / séjour / activité ;
- voyageurs ;
- date / heure ;
- siège / chambre si applicable ;
- QR / barcode / signature selon provider ;
- conditions ;
- statut ;
- accès offline lorsque permis.

Un QR MANSA ne doit pas être présenté comme accepté à l’embarquement sans intégration/accord provider.

## 18. Jini Travel

Jini peut rechercher et filtrer les offres MANSA disponibles.

Jini ne doit jamais inventer :

- prix ;
- horaire ;
- disponibilité ;
- politique bagage ;
- terminal ;
- siège ;
- hôtel ;
- statut live.

Toute réservation et tout paiement suivent les workflows normaux avec confirmation utilisateur et contrôles métier.

## 19. Support et Case Management

Les messages partenaire, demandes d’aide, incidents, remboursements et escalades alimentent Case Management.

Chaque case doit pouvoir porter :

- owner ;
- SLA ;
- priorité ;
- timeline ;
- pièces ;
- relation avec booking / transaction / settlement / change request ;
- audit ;
- statut ;
- résolution.

Un email externe peut être un canal, mais ne devient jamais la seule source de vérité du dossier.

## 20. Partner Health

Control peut calculer des signaux explicables tels que :

- uptime ;
- latency ;
- success rate ;
- délais settlement ;
- taux d’annulation ;
- taux de remboursement ;
- SLA support ;
- documents expirés ;
- incidents ;
- disputes ;
- reconciliation breaks.

Le score n’est jamais une décision opaque unique et doit conserver les facteurs expliquant son calcul.

## 21. Sécurité et isolation

Le portail global applique au minimum :

- tenant isolation stricte ;
- RBAC / ABAC ;
- least privilege ;
- MFA/passkeys pour accès sensibles ;
- contrôle session/appareil ;
- secrets hors navigateur/client ;
- maker-checker ;
- audit ;
- scanning des pièces jointes ;
- rate limiting ;
- safe links / anti-phishing ;
- séparation Sandbox / Production.

## 22. Références canoniques à lire ensemble

Ce document doit être lu avec :

- `82-referentiel-final-et-matrice-globale-mansa.md` — référentiel global historique ;
- `83-production-readiness-canonique-mansa.md` — readiness Production ;
- `84-matrice-globale-operationnelle-mansa.md` — matrice opérationnelle ;
- `85-partner-commissions-settlement-reconciliation-canonique.md` — economics/settlement/reconciliation ;
- `95-global-partner-portal-content-distribution-canonique-mansa.md` — portail/partner/content canon ;
- `96-travel-mobility-booking-canonique-mansa.md` — Travel canon ;
- documents de sécurité, Provider Registry, API/Developer Portal, Workflow/Rules, Case Management, Banner/Campaign/CMS, multi-pays et Legal/Compliance présents dans le dépôt.

## 23. Règle de priorité documentaire

Pour `Portal / Partner / Government / Financial Institution / Merchant / Developer / Promotions / Content Distribution`, le document 95 est l’autorité métier détaillée.

Pour `Travel / Bus / Hotel / Flight / Rail / Mobility / Booking / Inventory / Ticket / Travel Provider`, le document 96 est l’autorité métier détaillée.

Le présent document 97 définit comment les documents historiques doivent être interprétés après ces ajouts.

Les règles financières globales, sécurité, compliance, settlement, country/legal et Production readiness conservent leur autorité respective et restent des hard gates.

## 24. Statuts de réalisation

Les statuts suivants doivent être employés sans ambiguïté :

- `SPECIFIED / DOCUMENTED` : défini dans la documentation, aucune preuve d’implémentation requise ;
- `PARTIAL` : une partie seulement existe ou est vérifiée ;
- `IMPLEMENTED` : code, tests et artefacts correspondant au périmètre existent et sont vérifiés ;
- `DEPLOYMENT_VERIFICATION_REQUIRED` : implémentation présente mais environnement réel non vérifié ;
- `PRODUCTION_VERIFIED` : activation Production démontrée avec preuves opérationnelles pertinentes.

La présence d’un document canonique ne doit jamais être utilisée comme preuve d’implémentation.

## 25. Acceptance documentaire

Le routage documentaire est correct si :

- aucun ancien « portail » n’oblige à créer une Web App indépendante ;
- le site public reste séparé du portail authentifié ;
- une organisation multi-rôle conserve un compte organisation ;
- les promotions partenaires passent par review MANSA ;
- les placements sont approuvés par MANSA ;
- l’expiration retire le contenu des surfaces configurées ;
- Travel reste dans Services côté découverte mais possède son moteur dédié ;
- un opérateur sans API reste intégrable ;
- aucune réservation n’est confirmée sans autorité suffisante ;
- Mansa Pass ne promet pas une validation provider inexistante ;
- Jini n’invente aucune donnée Travel ;
- les statuts DOCUMENTED/IMPLEMENTED/PRODUCTION restent séparés.

---

**Décision canonique : un site public + une Web App globale multi-workspace ; Partner Portal, Control et anciens portails sont des workspaces/capabilities de ce portail. Travel & Mobility est un moteur Services multi-provider avec booking autoritatif, paiements/settlements contrôlés et intégration Mansa Pass.**
