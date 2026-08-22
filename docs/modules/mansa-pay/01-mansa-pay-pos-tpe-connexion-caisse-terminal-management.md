# MANSA Pay — POS, TPE, connexion caisse et Terminal Management

## Statut

`SPECIFIED / DOCUMENTED`

Ce document définit l’architecture canonique de MANSA Pay pour l’encaissement sur TPE Android, POS, SoftPOS, Tap to Pay, QR et intégration avec les logiciels de caisse. Il complète les anciennes spécifications TPE/Commerce sans créer un nouveau produit autonome : conformément à la taxonomie MANSA, TPE/POS/SoftPOS/Tap to Pay sont des surfaces de **MANSA Pay**.

## 1. Objectif

MANSA Pay doit fonctionner aussi bien :

- dans une petite boutique utilisant seulement un TPE ;
- avec MANSA Pro comme logiciel de vente/caisse ;
- avec une caisse tierce déjà installée dans un magasin ;
- dans un restaurant ;
- dans un hôtel ;
- dans une chaîne multi-magasins ;
- dans un supermarché avec plusieurs caisses ;
- avec terminal mobile/livreur/serveur ;
- avec SoftPOS/Tap to Pay sur appareil compatible ;
- avec QR ou autres moyens autorisés.

MANSA Pay est une plateforme d’acceptation et d’orchestration, pas seulement une app installée sur un terminal.

## 2. Modes de fonctionnement

### 2.1 TPE autonome
Le commerçant saisit le montant directement sur le terminal MANSA Pay.

Flux :
`Montant -> choix moyen de paiement -> présentation carte/NFC/QR -> autorisation -> résultat -> reçu -> ledger/settlement/reconciliation`.

### 2.2 MANSA Pro -> MANSA Pay
MANSA Pro crée le panier/la vente et envoie automatiquement le montant, la devise et la référence de vente à MANSA Pay. Le vendeur ne retape pas le montant sur le TPE.

### 2.3 Caisse tierce -> MANSA Pay
Un logiciel POS externe utilise `MANSA Pay POS Connector / SDK / API` pour créer une demande de paiement. MANSA Pay route vers le terminal autorisé et retourne l’état de paiement au logiciel de caisse.

### 2.4 SoftPOS / Tap to Pay
Sur appareil et pays éligibles, un téléphone/tablette peut accepter certaines cartes sans TPE physique dédié. Les capabilities réelles dépendent du matériel, OS, certification, acquéreur et contrat.

### 2.5 QR
La caisse ou le terminal peut générer un QR dynamique lié à une demande de paiement. Le QR ne doit pas être utilisé comme substitut à une confirmation financière autoritative.

## 3. Principe de non-resaisie du montant

En mode intégré, le montant officiel vient de la vente/commande/facture autoritative. MANSA Pay reçoit :

- `orderId` / `saleId` / `invoiceId` ;
- `amount` ;
- `currency` ;
- `merchantId` ;
- `storeId` ;
- `registerId` ;
- `terminalId` ou routing hint ;
- `idempotencyKey` ;
- snapshot pricing/taxes/discounts lorsqu’utile.

Le TPE affiche le montant mais ne permet pas à l’opérateur de le modifier silencieusement. Toute modification passe par annulation/recréation ou workflow autorisé.

## 4. Appairage caisse <-> TPE

Le parcours utilisateur doit rester simple :

1. dans MANSA Pro/POS ou portail autorisé, `Ajouter un terminal` ;
2. le TPE affiche un QR/code d’appairage court et expirant ;
3. la caisse scanne/saisit le code ;
4. backend vérifie organisation, magasin, terminal, environnement, droits et sécurité ;
5. appairage confirmé ;
6. terminal visible comme `CONNECTED/READY`.

Éviter d’imposer la saisie manuelle d’IP/ports à un commerçant normal. Les mécanismes techniques peuvent utiliser réseau local, USB, Bluetooth ou cloud selon le matériel/provider, mais l’UX doit masquer cette complexité.

Le token d’appairage est opaque, court dans le temps, one-time et non réutilisable.

## 5. Topologie multi-caisse / multi-terminal

MANSA doit modéliser :

`Organization -> Store/Site -> Register/POS -> Terminal -> Operator/Device Session`.

Cas supportés :

- 1 caisse -> 1 TPE ;
- 1 caisse -> plusieurs TPE autorisés ;
- plusieurs caisses -> plusieurs TPE ;
- terminal partagé entre caisses selon policy ;
- terminal mobile non attaché à une caisse fixe ;
- SoftPOS attaché à un appareil ;
- terminal de secours.

L’affectation doit être explicite, versionnée, auditée et révocable.

## 6. Terminal de secours / failover

Si le terminal primaire est indisponible, MANSA peut proposer un autre terminal autorisé du même magasin/organisation.

Règles :

- aucune redirection vers un terminal d’un autre tenant ;
- aucune redirection silencieuse si cela change le contexte de risque ;
- terminal alternatif doit être `READY` et compatible avec le moyen demandé ;
- l’écran de caisse affiche clairement le terminal utilisé ;
- transaction conserve `requestedTerminalId` et `actualTerminalId`.

## 7. État du terminal visible à la caisse

États normalisés possibles :

`UNPAIRED`, `PAIRING`, `READY`, `BUSY`, `OFFLINE`, `SUSPENDED`, `MAINTENANCE`, `UPDATE_REQUIRED`, `BATTERY_LOW`, `NETWORK_DEGRADED`, `ERROR`, `RETIRED`.

La caisse peut afficher :

- connecté/hors ligne ;
- occupé ;
- batterie faible si disponible ;
- réseau faible ;
- mise à jour nécessaire ;
- paiement en cours ;
- indisponibilité temporaire.

Ne pas exposer des informations techniques inutiles aux vendeurs.

## 8. Payment Request canonique

Une demande de paiement intégrée doit être un objet backend stable :

- `paymentRequestId` ;
- external/order refs ;
- amount/currency ;
- merchant/store/register ;
- terminal routing ;
- accepted methods ;
- status ;
- expiry ;
- idempotency key ;
- createdBy ;
- risk context ;
- provider/acquirer references ;
- pricing snapshot ;
- timestamps.

Statuts :

`CREATED`, `ROUTING`, `SENT_TO_TERMINAL`, `WAITING_FOR_CUSTOMER`, `AUTHORIZING`, `PENDING`, `SUCCEEDED`, `DECLINED`, `CANCELLED`, `EXPIRED`, `UNKNOWN`, `REVERSED`, `REFUNDED`, `PARTIALLY_REFUNDED`.

## 9. Gestion des états incertains

Cas critique : le client est peut-être débité mais la caisse perd la connexion avant de recevoir la réponse.

Règle absolue : ne jamais demander au vendeur de relancer immédiatement un nouveau débit sans résolution du premier intent.

Processus :

- conserver `paymentRequestId` + idempotency key ;
- afficher `Vérification du paiement...` ;
- requête autoritative backend/acquéreur ;
- polling/retry contrôlé ;
- webhook/provider reconciliation ;
- statut `UNKNOWN` si impossibilité ;
- création de Case si SLA dépassé ;
- aucune livraison/fulfilment irréversible tant que la policy ne l’autorise pas.

## 10. Réconciliation vente <-> paiement

Une vente doit pouvoir être retracée :

`Order/Sale -> PaymentRequest -> Payment -> AcquirerProviderRef -> Terminal -> Register -> Store -> Settlement -> Reconciliation`.

Control et MANSA Pro peuvent retrouver les éléments par correlation ID.

## 11. Paiement partagé / split tender

Lorsque configuré :

- espèces + carte ;
- plusieurs cartes ;
- Mobile Money + carte ;
- wallet + autre rail ;
- bons/avantages + paiement.

Le total payé ne peut jamais dépasser/être inférieur au total attendu sans règle explicite. Chaque tender est une ligne financière distincte et le ticket final montre la ventilation.

## 12. Pourboires

Pour restaurants/hôtels/services : pourboire activable par pays/commerce/channel.

Il peut être :

- montant fixe ;
- pourcentage ;
- saisie libre dans limites ;
- désactivé.

Toujours afficher montant initial + pourboire + total avant confirmation. Aucun dark pattern.

## 13. Préautorisation / caution

Pour hôtels, location, carburant et cas éligibles :

- `PREAUTHORIZE` ;
- `INCREMENT` si supporté ;
- `CAPTURE` ;
- `PARTIAL_CAPTURE` ;
- `RELEASE/VOID` ;
- expiration.

Disponibilité dépend du réseau/acquéreur/contrat/pays. MANSA ne doit pas simuler une préautorisation par un faux débit/remboursement.

## 14. Remboursement depuis la vente originale

Dans MANSA Pro/POS :

`Vente -> Rembourser -> sélectionner lignes/montant -> contrôles -> refund Payment/Ledger -> stock/restock selon politique -> reçu -> settlement adjustment`.

Remboursement total/partiel selon provider. Le terminal ne doit pas créer un remboursement sans référence à la transaction ou permission explicite.

## 15. Reçus synchronisés

Une transaction peut produire :

- reçu caisse imprimé ;
- reçu TPE si requis ;
- reçu numérique MANSA ;
- facture/justificatif associé.

Ce sont plusieurs représentations d’une même transaction, pas plusieurs paiements.

Référence MANSA stable + référence acquéreur/provider lorsque nécessaire.

## 16. Mode restaurant

Fonctions possibles :

- tables ;
- commandes ;
- additions ouvertes ;
- transfert/fusion de table ;
- séparation d’addition ;
- paiement par personne ;
- pourboire ;
- paiement à table avec terminal mobile ;
- liaison cuisine/KDS si module supporté ;
- remboursement/annulation contrôlés.

## 17. Mode supermarché / retail

Flux :

`scan code-barres -> panier -> promotions -> total -> PaymentRequest -> TPE -> résultat -> ticket -> décrémentation stock -> analytics`.

La décrémentation de stock suit l’état Order/Sale, pas un écran local non confirmé.

## 18. Mode mobilité

Terminal portable pour :

- serveur ;
- livreur ;
- chauffeur ;
- vendeur terrain ;
- collecte ;
- évènement.

Le terminal reste rattaché à une organisation, un operator session et éventuellement une commande/route. Device loss/suspension doit être gérable à distance.

## 19. MANSA Pay POS Connector / SDK / API

MANSA doit pouvoir s’intégrer aux caisses tierces sans imposer MANSA Pro.

Capabilities proposées :

- create payment request ;
- cancel request ;
- get status ;
- refund ;
- list paired terminals ;
- select terminal ;
- terminal status ;
- print/send receipt ;
- webhooks/events ;
- health check ;
- sandbox.

SDK possibles selon demande réelle : JavaScript/TypeScript, Java/Kotlin, .NET, native Android, protocol adapter ou connecteurs partenaires.

Versioning, idempotency, auth forte, mTLS optionnel côté B2B, rate limits et signature webhooks.

## 20. Connecteurs logiciels de caisse

Prévoir un registre `POS Integration Provider` :

- MANSA Pro natif ;
- caisse tierce via SDK/API ;
- middleware local ;
- ERP/retail system ;
- hôtel/PMS ;
- restaurant/POS ;
- futur provider.

Aucun logiciel tiers n’obtient accès direct au ledger ou aux secrets acquéreurs.

## 21. Device Capability Engine

Chaque terminal/appareil déclare ses capabilities réelles :

- EMV contact ;
- NFC/contactless ;
- PIN pad ;
- magstripe uniquement si légalement/contractuellement autorisé ;
- QR scanner/camera ;
- barcode scanner ;
- printer ;
- signature ;
- biometric hardware si pertinent ;
- battery ;
- GPS si usage autorisé ;
- connectivity ;
- SoftPOS eligibility ;
- Tap to Pay eligibility ;
- offline capability ;
- supported kernels/networks ;
- OS/version ;
- secure element/certification metadata.

MANSA active une fonction seulement si `Country + Provider + Acquirer + Device + Merchant + Risk + Legal` l’autorisent.

## 22. Remote Terminal Management

Dans MANSA Control :

- inventaire terminaux ;
- serial/device identifiers ;
- modèle/fabricant ;
- organisation/magasin/caisse affectés ;
- owner/custody ;
- statut ;
- dernière connexion ;
- version app/OS ;
- batterie/réseau si disponible ;
- capabilities ;
- certificats expirants ;
- incidents ;
- maintenance ;
- suspend/revoke ;
- update rings ;
- health score ;
- environnement DEMO/RECETTE/PROD.

Actions sensibles soumises à RBAC/ABAC, MFA et audit.

## 23. Mises à jour

Déploiement progressif :

`CANARY -> PILOT -> 10% -> 25% -> 50% -> 100%` ou politique configurable.

Rollback possible. Aucun terminal critique ne doit être rendu inutilisable par une mise à jour non testée.

## 24. Environnements

Séparation stricte :

- DEMO ;
- SANDBOX ;
- RECETTE/CERTIFICATION ;
- PRODUCTION.

Un terminal/app configuré en Demo ne traite jamais de fonds réels. Credentials, endpoints, keys, receipts et branding environnemental séparés.

## 25. Sécurité

- aucun secret acquéreur dans le frontend POS ;
- secrets dans Vault/Secret Manager ;
- device identity/certificates ;
- TLS ;
- mTLS si requis ;
- signed commands ;
- replay protection ;
- idempotency ;
- session/operator binding ;
- least privilege ;
- RBAC/ABAC ;
- remote revoke ;
- tamper/risk signals ;
- PCI scope minimisé ;
- tokenisation PAN ;
- ne jamais logger PAN complet, PIN ou cryptogrammes sensibles ;
- audit des remboursements/voids/overrides ;
- transaction limits et velocity rules.

## 26. Offline / réseau faible

Le comportement dépend du rail/acquéreur/certification. MANSA peut mettre en cache des catalogues et continuer certaines opérations non financières, mais ne doit pas présenter un paiement comme `SUCCEEDED` sans autorisation autoritative.

Si un mode offline financier est contractuellement/certifié : limites faibles, merchant/device eligibility, compteur, expiry, cryptographic controls, upload/reconciliation obligatoire et risk policy dédiée.

## 27. Impression et papier

Impression optionnelle selon matériel/pays. Priorité au reçu numérique lorsque acceptable. Paramètres : nombre de copies, merchant/customer copy, QR de reçu, langue, données fiscales obligatoires.

## 28. Scanner / accessoires

Si terminal ou caisse possède caméra/scanner :

- code-barres produits ;
- QR commande ;
- QR client ;
- QR paiement ;
- ticket/refund reference ;
- pairing QR.

Prévoir accessoires USB/Bluetooth/Ethernet selon device provider sans rendre l’app dépendante d’un seul fabricant.

## 29. Cash et autres moyens

MANSA Pro/POS peut enregistrer les moyens non électroniques autorisés (ex. espèces) pour clôture commerciale. MANSA Pay ne doit pas créer une fausse transaction carte pour représenter du cash.

Cash sale, electronic payment et agent cash-in/cash-out restent des domaines distincts.

## 30. Clôture de caisse

Support :

- ouverture shift ;
- ventes ;
- tenders ;
- annulations ;
- remboursements ;
- cash count si module POS ;
- total carte/QR/mobile money ;
- expected vs actual ;
- terminal batch/acquirer close si applicable ;
- reconciliation.

Une clôture POS ne remplace pas Settlement/Reconciliation financier.

## 31. Frais et commissions

Pricing & Commission Engine versionné :

- merchant fee ;
- acquirer/provider cost ;
- MANSA margin ;
- network fees ;
- terminal rental/subscription ;
- maintenance ;
- promo/subsidy ;
- taxes ;
- revenue share.

Snapshot par transaction/offre. Aucun hardcode dans terminal/app.

## 32. Multi-pays

Configuration par pays/legal entity :

- réseaux acceptés ;
- devise ;
- taxes ;
- langues ;
- acquéreur ;
- terminal models ;
- SoftPOS eligibility ;
- receipt requirements ;
- limits ;
- offline policy ;
- certification ;
- data residency ;
- support.

## 33. Observabilité

Metrics :

- payment success/decline/unknown ;
- authorization latency ;
- terminal online rate ;
- pairing failures ;
- battery/network health ;
- app versions ;
- crash rate ;
- duplicate requests ;
- refund success ;
- failover usage ;
- reconciliation breaks ;
- provider/acquirer availability.

Correlation IDs de POS jusqu’au provider.

## 34. Support

Depuis caisse/terminal :

- `Signaler un problème` ;
- code erreur simplifié ;
- diagnostic réseau/device ;
- test imprimante/lecteur ;
- last successful sync ;
- Case auto avec terminalId/registerId/paymentRequestId ;
- remote support sans révéler secrets/PAN.

## 35. UX anti-erreur

- gros montant lisible ;
- devise explicite ;
- ne pas multiplier les confirmations inutiles ;
- empêcher double tap ;
- state machine visible ;
- message clair si client retire carte trop tôt ;
- timeout explicite ;
- bouton retry uniquement lorsque sûr ;
- aucune demande de `repayer` si statut inconnu ;
- accessibility/touch targets ;
- mode sombre/clair selon design system ;
- faible réseau traité proprement.

## 36. Idées complémentaires retenues

### Queue Management
La caisse peut afficher `TPE occupé — 1 paiement en attente`. Pas de file illimitée ; expiry par request.

### Smart Routing
Si plusieurs terminaux/canaux sont possibles, routeur basé sur availability, capability, cost, health, country et risk. Jamais au détriment des obligations réseau/acquéreur.

### Merchant Device Self-Service
Dans MANSA Pro : renommer terminal, voir état, redémarrage applicatif contrôlé, demander remplacement, consulter tutoriel, mais pas d’actions sécurité critiques réservées à Control.

### Hardware Lifecycle
`ORDERED -> RECEIVED -> PROVISIONING -> ACTIVE -> MAINTENANCE -> SUSPENDED -> RETURNED -> RETIRED -> WIPED`.

### Inventory / Stock terminal
Control suit stock de terminaux, affectations, commandes, retours, pertes et pièces de remplacement.

### RMA / panne
Workflow retour matériel, diagnostic, remplacement, terminal temporaire, tracking logistique et preuve de réception.

### Geo/Store Binding
Un terminal peut être lié à un store/site lorsque nécessaire. Ne pas bloquer légitimement les usages mobiles autorisés.

### Operator Profiles
Les vendeurs peuvent avoir permissions différentes : encaisser, annuler, rembourser, clôturer, manager override.

### Supervisor Override
Action sensible utilise approbation manager ou step-up auth ; jamais code universel partagé.

### Digital Customer Display
Sur caisse/tablette, écran client peut afficher panier, montant, QR, tip et confirmation, sans données internes.

### Receipt Deep Link
QR reçu ouvre transaction/reçu/support dans MANSA ou web sécurisé selon ownership.

### Terminal Health Score
Score explicable : uptime, crashes, réseau, batterie, erreurs lecteur, version, incidents. Sert à maintenance prédictive, pas à sanctionner un employé.

### Acquirer Abstraction
MANSA Pay ne dépend pas d’un acquéreur unique. Adapter/capability registry, country routing, certification et contractual gating.

## 37. Événements

Exemples :

`TERMINAL_REGISTERED`, `TERMINAL_PAIRED`, `TERMINAL_UNPAIRED`, `TERMINAL_ONLINE`, `TERMINAL_OFFLINE`, `TERMINAL_HEALTH_CHANGED`, `PAYMENT_REQUEST_CREATED`, `PAYMENT_REQUEST_SENT`, `CUSTOMER_PRESENTED_CARD`, `PAYMENT_AUTHORIZING`, `PAYMENT_SUCCEEDED`, `PAYMENT_DECLINED`, `PAYMENT_UNKNOWN`, `PAYMENT_CANCELLED`, `REFUND_CREATED`, `REFUND_SUCCEEDED`, `REFUND_FAILED`, `TERMINAL_FAILOVER_USED`, `TERMINAL_UPDATE_AVAILABLE`, `TERMINAL_UPDATE_STARTED`, `TERMINAL_UPDATE_COMPLETED`, `TERMINAL_SUSPENDED`, `TERMINAL_RETIRED`.

Consumers idempotents, schémas versionnés, correlation/causation IDs.

## 38. Tests d’acceptation minimum

1. MANSA Pro envoie 25 500 FCFA -> TPE affiche exactement 25 500 -> paiement -> même saleId/paymentRequestId lié ;
2. opérateur ne peut modifier le montant sur terminal intégré ;
3. double clic caisse -> une seule PaymentRequest ;
4. webhook dupliqué -> aucun double paiement/fulfilment ;
5. réseau coupé après autorisation -> état UNKNOWN puis résolution, pas de second débit automatique ;
6. TPE primaire offline -> terminal de secours autorisé proposé ;
7. terminal d’un autre merchant jamais sélectionné ;
8. split cash/card total exact ;
9. remboursement partiel rattache la vente et ajuste settlement ;
10. terminal Demo ne peut atteindre Production ;
11. caisse tierce utilise SDK sans accès ledger direct ;
12. device sans NFC ne propose pas Tap to Pay ;
13. SoftPOS bloqué si pays/device/provider non éligible ;
14. update progressive rollback ;
15. terminal perdu -> suspendu à distance ;
16. vendeur ne peut rembourser sans permission ;
17. receipt digital et printed partagent la même transaction ref ;
18. preauth absente chez provider -> capability masquée ;
19. offline financier non autorisé -> aucun faux succès ;
20. reconciliation relie sale/payment/provider/settlement ;
21. terminal busy -> queue courte/expiry ;
22. pairing token expiré impossible à réutiliser ;
23. Control voit device health sans PAN/secret ;
24. multi-store isolation vérifiée ;
25. terminal mobile conserve organisation/operator binding.

## 39. Dépendances

À relier aux documents canoniques : PRODUCT-TAXONOMY-AUTHORITY, MANSA Pro, TPE historique, Payment Orchestration, Ledger, Pricing/Commission, Settlement/Reconciliation, Provider Registry, Device Security, API/Webhooks, Design System, Support/Case Management, Fraud/Risk, multi-country et observabilité.
