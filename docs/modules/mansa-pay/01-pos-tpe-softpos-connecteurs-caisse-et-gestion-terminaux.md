# MANSA Pay — POS, TPE, SoftPOS, connecteurs caisse et gestion des terminaux

## Statut

`SPECIFIED / DOCUMENTED`

Ce document complète les spécifications historiques TPE/POS et applique la taxonomie canonique : **MANSA Pay** est le produit parent de TPE Android, POS paiement, SoftPOS, Tap to Pay, QR et autres canaux d’encaissement autorisés.

Il ne constitue pas une preuve d’implémentation, de certification acquéreur ou de déploiement Production.

## 1. Objectif

MANSA Pay doit permettre à un commerce d’accepter un paiement de plusieurs façons sans imposer un seul logiciel de caisse ni obliger le vendeur à retaper manuellement le montant lorsque la caisse est intégrée.

Modes principaux :

1. `STANDALONE_TERMINAL` : MANSA Pay fonctionne directement sur le TPE Android et le vendeur saisit le montant sur le terminal.
2. `MANSA_PRO_POS` : MANSA Pro construit panier/vente puis transmet la demande de paiement à MANSA Pay.
3. `THIRD_PARTY_POS` : une caisse ou un logiciel externe transmet le paiement via MANSA Pay POS Connector / SDK / API.
4. `SOFTPOS` / `TAP_TO_PAY` : appareil mobile compatible accepte le paiement sans TPE séparé lorsque le cadre technique, acquéreur et réglementaire le permet.
5. `QR_ACCEPTANCE` : paiement QR selon capabilities pays/provider.
6. `REMOTE/MOBILE_TERMINAL` : terminal portable utilisé à table, en livraison ou sur mobilité tout en restant rattaché à la vente initiale.

## 2. Principe de vérité unique

La vente et le paiement restent des objets distincts mais liés.

Exemple :

`Order/Sale -> PaymentIntent -> Payment -> Ledger -> Settlement -> Reconciliation`

MANSA Pay ne crée jamais un second ledger ou un second moteur de settlement. La caisse ne détermine jamais seule qu’un paiement est final.

En mode intégré, le terminal reçoit :
- `merchantId` / `organizationId` ;
- `storeId` ;
- `posId` ;
- `terminalId` ;
- `orderId` ou `saleId` ;
- montant ;
- devise ;
- idempotency key ;
- options/capabilities autorisées ;
- pricing snapshot ou référence server-side ;
- metadata minimale.

Le résultat renvoyé inclut au minimum :
- `paymentId` ;
- statut ;
- montant autorisé/capturé ;
- méthode/réseau lorsque affichable ;
- références provider/acquirer ;
- reçu ;
- raison d’échec normalisée si applicable.

## 3. Interdiction de double saisie en mode intégré

Lorsque le paiement est initié depuis une caisse intégrée, le vendeur ne doit normalement pas retaper le montant sur le TPE.

La caisse envoie le montant ; le terminal affiche et traite ce montant.

Le terminal ne doit pas permettre une modification discrète du montant reçu. Toute correction exige une annulation/recréation du PaymentIntent ou un workflow explicitement autorisé et audité.

Objectifs :
- réduire erreurs de saisie ;
- réduire fraude interne ;
- accélérer passage en caisse ;
- faciliter rapprochement vente/paiement.

## 4. MANSA Pay POS Connector

Créer une couche d’intégration stable pour les logiciels tiers :

`Third-party POS -> MANSA Pay POS Connector -> MANSA Payment Core -> Terminal/SoftPOS/Acquirer`

Le connecteur peut exposer selon besoin :
- REST API ;
- SDK web/desktop/mobile ;
- local bridge/service ;
- LAN/IP connector ;
- USB/Bluetooth adapter lorsque matériel/provider le permet ;
- cloud-to-terminal messaging ;
- webhooks/events ;
- plugins pour certains logiciels de caisse lorsque commercialement pertinent.

Le protocole exact est provider/device dependent. Le core doit rester abstrait.

## 5. Appairage caisse ↔ terminal

UX recommandée :

1. la caisse choisit `Ajouter un terminal` ;
2. MANSA génère une demande d’appairage courte durée ;
3. le terminal affiche ou scanne un QR/code ;
4. serveur vérifie organisation, magasin, permissions, environnement, device attestation/certificat lorsque disponible ;
5. utilisateur autorisé confirme ;
6. binding signé et audité est créé.

Éviter de demander IP/ports à un petit commerçant sauf mode technique avancé.

Le binding doit être révocable et rotatable.

## 6. Hiérarchie opérationnelle

Modèle minimum :

`Organization -> Store/Site -> POS/Checkout -> Terminal/SoftPOS Device -> Operator Session`

Un terminal peut être :
- dédié à une caisse ;
- partagé entre plusieurs caisses autorisées ;
- portable ;
- terminal de secours ;
- terminal temporaire ;
- terminal de démonstration/recette.

Les règles de partage sont configurables et ne doivent jamais permettre de mélanger plusieurs tenants.

## 7. Plusieurs caisses / plusieurs terminaux

Supporter :
- 1 caisse -> 1 TPE ;
- 1 caisse -> plusieurs TPE autorisés ;
- plusieurs caisses -> pool de terminaux ;
- terminal mobile assigné à un serveur/livreur ;
- chaînes multi-sites.

Control et MANSA Pro doivent pouvoir afficher l’affectation logique sans exposer les secrets techniques.

## 8. Terminal de secours

Si un terminal principal est indisponible, la caisse peut proposer un terminal secondaire compatible et autorisé.

Conditions :
- même organisation/store ou règle explicite ;
- capability compatible ;
- terminal sain ;
- pas de transaction concurrente incompatible ;
- contrôle de risque ;
- audit du rerouting.

Le basculement ne doit jamais créer deux PaymentIntents facturables pour la même vente.

## 9. Présence et état terminal

Statuts visibles côté caisse selon pertinence :
- `ONLINE` ;
- `OFFLINE` ;
- `BUSY` ;
- `PAIRING` ;
- `UPDATE_REQUIRED` ;
- `BATTERY_LOW` ;
- `MAINTENANCE` ;
- `SUSPENDED` ;
- `UNKNOWN`.

Ne pas présenter un terminal `ONLINE` sur simple cache ancien. Conserver heartbeat/freshness.

## 10. Device Capability Engine

Tous les terminaux ne supportent pas les mêmes fonctions.

Capabilities possibles :
- CONTACTLESS_NFC ;
- EMV_CHIP ;
- MAGSTRIPE si légal/provider ;
- PIN_ON_GLASS / PIN_PAD ;
- PRINTER ;
- CAMERA ;
- BARCODE/QR_SCAN ;
- SOFTPOS ;
- TAP_TO_PAY ;
- SIGNATURE ;
- PREAUTH ;
- TIPPING ;
- OFFLINE_ACCEPTANCE ;
- MULTI_CURRENCY ;
- CARD_PRESENT_REFUND ;
- RECEIPT_PRINT ;
- CASH_REGISTER_LINK ;
- ACCESSIBILITY_AUDIO ;
- EXTERNAL_SCANNER.

Capability effective = device + OS + app version + acquirer/provider + country + merchant category + risk/legal/compliance + entitlement.

Aucune fonctionnalité UI ne doit apparaître simplement parce que le hardware théorique la possède.

## 11. Payment state machine

États normalisés minimum :

`CREATED -> READY -> PRESENTED -> AUTHORIZING -> AUTHORIZED -> CAPTURING -> CAPTURED`

Branches :
`DECLINED`, `CANCELLED`, `EXPIRED`, `FAILED`, `REVERSED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `UNKNOWN`.

Selon modèle, authorization/capture peuvent être atomiques.

La caisse n’affiche `PAYÉ` que sur confirmation autoritative MANSA/processor.

## 12. États incertains et anti-double débit

Cas critique : carte débitée/autorisation possible mais réseau coupé avant réponse caisse.

Règles :
- même idempotency key ;
- ne pas relancer naïvement une nouvelle transaction ;
- afficher `Vérification du paiement...` / `État à confirmer` ;
- interroger status endpoint ;
- retries contrôlés ;
- provider reconciliation ;
- Case si état reste `UNKNOWN` ;
- ne jamais demander au client de repayer avant résolution selon policy.

## 13. Idempotence

Idempotence obligatoire pour :
- create PaymentIntent ;
- send-to-terminal ;
- authorize ;
- capture ;
- cancel ;
- refund ;
- retry provider ;
- webhook ;
- terminal callback ;
- POS callback.

Double clic, timeout ou webhook dupliqué ne doivent pas produire un double débit.

## 14. Paiement fractionné / split tender

Une vente peut être réglée par plusieurs moyens lorsque merchant/country/provider le permettent :
- espèces + carte ;
- deux cartes ;
- carte + wallet ;
- Mobile Money + autre rail ;
- autres combinaisons autorisées.

Conserver un `PaymentGroup` rattaché à la vente, avec plusieurs payments et état consolidé.

Ne jamais marquer la vente intégralement payée avant que la somme des paiements confirmés corresponde au montant dû selon règles d’arrondi.

## 15. Pourboire

Pourboire configurable par pays/merchant vertical :
- montant fixe ;
- pourcentage ;
- personnalisé ;
- désactivé.

Le pourboire doit être séparé comptablement lorsque nécessaire et respecter règles fiscales, settlement et partage employé/commerce.

Aucun prompt pourboire forcé si non autorisé.

## 16. Préautorisation / caution

Pour hôtels, location, mobilité et autres cas :
- preauthorization ;
- increment si supporté ;
- partial/full capture ;
- release/void ;
- expiry ;
- reconciliation.

Uniquement si acquirer/provider/réglementation et MCC permettent la capability.

La retenue/caution doit être clairement expliquée au client.

## 17. Remboursement depuis la vente d’origine

UX préférée :

`Sale/Order -> Rembourser -> total/partiel -> contrôles -> Payment/Refund Engine`

Le commerçant ne doit pas chercher manuellement un paiement dans le TPE si la vente est déjà liée.

Le refund financier reste confirmé par Payment/Ledger, jamais par un simple changement visuel de commande.

## 18. Reçus

Une transaction peut produire :
- reçu numérique MANSA ;
- impression terminal ;
- impression caisse ;
- email/SMS si autorisé et demandé.

Une seule transaction financière, plusieurs rendus de reçu.

Le reçu doit contenir les champs obligatoires/configurés sans exposer données carte sensibles.

## 19. Mode supermarché

Flow :

`scan produit -> panier -> total -> paiement -> TPE -> confirmation -> ticket -> décrément stock -> analytics/settlement`

La réussite du paiement peut déclencher les événements métier, mais Inventory/Order gardent leur propre état et mécanismes de compensation.

## 20. Mode restaurant

Capacités possibles :
- tables ;
- commandes ;
- envoi cuisine ;
- addition ;
- split bill ;
- transfert de table ;
- tips ;
- terminal portable à table ;
- préautorisation selon usage ;
- impression cuisine/caisse si architecture POS le prévoit.

MANSA Pay gère l’encaissement ; MANSA Pro/POS gère la vente/opération métier.

## 21. Mode hôtel/location

Capacités :
- réservation liée ;
- preauth/caution ;
- paiements additionnels ;
- partial capture ;
- facture ;
- refund/release ;
- multi-terminal réception/restauration.

## 22. Mode mobilité / livraison

Le terminal portable peut être assigné temporairement à un opérateur/livreur et recevoir le PaymentIntent de la commande d’origine.

Contrôles : device binding, opérateur, zone, expiration d’assignation, plafond, risque, perte/vol, remote revoke.

## 23. Offline et réseau faible

Distinguer :
- UI/cache offline ;
- queue locale ;
- offline authorization réelle.

Une vraie acceptation carte offline n’est activée que si scheme/acquirer/terminal/risk/legal le permettent.

Sinon l’app peut conserver panier/draft mais ne doit pas annoncer paiement réussi.

Toute transaction offline autorisée doit avoir limites, floor limits, cryptogram/EMV requirements, risk policy, sync, expiry et reconciliation.

## 24. Terminal Management System (TMS)

MANSA Control doit pouvoir gérer :
- inventory terminaux ;
- serial/device IDs ;
- organisation/store/checkout assignment ;
- modèle/hardware capabilities ;
- OS/app/firmware versions selon intégration ;
- environment ;
- last seen ;
- health ;
- remote config ;
- remote suspend/revoke ;
- staged app updates ;
- maintenance ;
- replacement/RMA ;
- certificat/device credentials lifecycle ;
- audit.

Les actions destructives/sensibles exigent permissions fortes et éventuellement maker-checker.

## 25. Mises à jour progressives

Déploiement app/firmware/config :
- internal ;
- pilot ;
- 1% ;
- 5% ;
- 25% ;
- 100% ;
- rollback.

Bloquer expansion si crash rate, payment failure ou hardware incompatibility dépasse les seuils.

## 26. Environnements

Séparation stricte :
- `DEMO` ;
- `SANDBOX` ;
- `RECETTE/UAT` ;
- `PRODUCTION`.

Un terminal DEMO ne traite jamais une transaction Production.

Credentials, endpoints, merchant IDs et app builds doivent être environment-bound.

## 27. Sécurité

- secrets/acquirer keys jamais dans POS client en clair ;
- Vault/Secret Manager ;
- TLS/mTLS lorsque requis ;
- device certificate/attestation lorsque disponible ;
- secure key injection gérée par les acteurs certifiés ;
- PCI scope minimisé ;
- PAN complet jamais dans logs/analytics ;
- tokenization ;
- RBAC/ABAC ;
- signed commands ;
- anti-replay ;
- transaction limits ;
- remote revoke ;
- tamper/health signals lorsque device/provider les fournit ;
- no debug logs sensibles en Production.

## 28. PCI / EMV / schemes / certification

L’architecture doit permettre les certifications nécessaires selon pays, acquirer, hardware et réseaux cartes.

Ne jamais affirmer qu’un terminal accepte « toutes les cartes » uniquement parce que le hardware possède NFC/EMV. Acceptance réelle dépend de l’acquirer, AID, kernels, schemes, certifications, merchant onboarding et configuration.

## 29. Permissions commerçant

Exemples :
- vendre ;
- initier payment ;
- cancel avant authorization ;
- refund partiel ;
- refund total ;
- manual keyed entry si exceptionnellement supporté ;
- reprint receipt ;
- pair device ;
- assign terminal ;
- close shift ;
- access reports.

Rôles : cashier, supervisor, store manager, owner, technician, MANSA ops.

## 30. Ouverture / clôture de caisse

Option pour POS/retail :
- open shift ;
- assign operator ;
- payments by method ;
- refunds ;
- cash drawer si MANSA Pro POS gère espèces ;
- discrepancies ;
- close shift ;
- Z report/export si requis.

MANSA Pay ne doit pas confondre total de ventes POS et settlement bancaire final.

## 31. Réconciliation vente ↔ paiement

Conserver :

`orderId/saleId -> paymentIntentId -> paymentId -> terminalId -> posId -> providerReference -> settlementReference`

Reconciliation doit identifier :
- vente sans paiement ;
- paiement sans vente ;
- duplicate ;
- amount mismatch ;
- refund mismatch ;
- provider unknown ;
- settlement mismatch.

## 32. Event-driven integration

Événements exemples :
- `POS_PAYMENT_REQUESTED` ;
- `PAYMENT_SENT_TO_TERMINAL` ;
- `TERMINAL_PAYMENT_STARTED` ;
- `PAYMENT_AUTHORIZED` ;
- `PAYMENT_CAPTURED` ;
- `PAYMENT_DECLINED` ;
- `PAYMENT_UNKNOWN` ;
- `PAYMENT_CANCELLED` ;
- `REFUND_COMPLETED` ;
- `TERMINAL_ONLINE` ;
- `TERMINAL_OFFLINE` ;
- `TERMINAL_HEALTH_CHANGED` ;
- `TERMINAL_PAIRED` ;
- `TERMINAL_UNPAIRED` ;
- `TERMINAL_UPDATE_AVAILABLE`.

Versioned schemas, correlationId, causationId, idempotent consumers.

## 33. API tierce / Developer experience

Pour éditeurs de caisse :
- sandbox ;
- test terminal simulator ;
- API docs/OpenAPI ;
- SDKs ciblés ;
- sample POS ;
- idempotency guide ;
- webhook verifier ;
- certification checklist ;
- test cards/test scenarios selon provider ;
- integration status dashboard ;
- support/escalation.

Activation Production seulement après onboarding/certification requis.

## 34. Terminal Simulator

Créer un simulateur logiciel pour développement sans hardware :
- approve ;
- decline ;
- timeout ;
- offline ;
- card removed ;
- wrong PIN ;
- partial failure ;
- unknown status ;
- duplicate callback ;
- printer error ;
- terminal busy ;
- update required.

Aucun faux simulateur ne doit être confondu avec Production.

## 35. QR et paiement alternatif

Une même caisse peut proposer : carte, QR, Mobile Money, wallet ou autres rails activés.

Le PaymentIntent expose les méthodes autorisées pour la vente/pays/merchant.

Le terminal peut afficher un QR dynamique lorsqu’il possède la capability ; sinon la caisse/écran client peut l’afficher.

## 36. Customer-facing display

Pour certains POS : écran client séparé/tablette/TPE peut afficher :
- panier minimal ;
- total ;
- devise ;
- remise ;
- tip ;
- état du paiement ;
- reçu QR.

Ne pas exposer données employé/admin ou détails de marge.

## 37. Accessibilité

- gros montants lisibles ;
- contraste ;
- indications non basées uniquement sur couleur ;
- audio/haptic lorsque supporté ;
- confirmation claire ;
- temps suffisant ;
- langues configurées ;
- faible littératie : icônes + labels simples ;
- mode agent/commerçant très simple.

## 38. Anti-fraude / risque

Signaux :
- changement terminal/merchant inhabituel ;
- multiples retries ;
- refunds anormaux ;
- split tenders suspects ;
- terminal géographiquement incohérent lorsque légal/autorisé ;
- device integrity ;
- transaction velocity ;
- override montant ;
- staff anomalies.

Risque adapte step-up/limits/review sans exposer règles internes.

## 39. Observabilité

Metrics :
- payment success rate ;
- authorization latency ;
- terminal availability ;
- POS connector latency ;
- unknown rate ;
- duplicate prevention ;
- decline distribution normalisée ;
- crash rate ;
- update adoption ;
- pairing failures ;
- reconciliation breaks ;
- provider/acquirer health.

## 40. Support

Depuis caisse/TPE : `Aide` doit pouvoir créer un Case avec :
- merchant/store/POS/terminal IDs ;
- payment/order reference ;
- app/device version ;
- timestamps ;
- provider ref ;
- diagnostics non sensibles.

Pas besoin que le commerçant retape toutes les références.

## 41. Déconnexion / perte / vol terminal

- remote suspend ;
- revoke device credential ;
- unlink POS ;
- force re-auth/operator logout ;
- preserve transaction history ;
- replacement workflow ;
- no secret recovery from old device.

## 42. Terminal ownership / leasing

Le registre doit distinguer :
- MANSA-owned ;
- merchant-owned ;
- partner/acquirer-owned ;
- leased ;
- demo ;
- loaner/replacement.

Pour maintenance, assurance, facturation et responsabilité.

## 43. Hardware lifecycle

`ORDERED -> RECEIVED -> INVENTORY -> PROVISIONING -> ASSIGNED -> ACTIVE -> MAINTENANCE -> SUSPENDED -> RMA/REPLACED -> RETIRED -> DESTROYED/RETURNED`

Effacement sécurisé et révocation credentials avant retrait.

## 44. Compatibilité multi-fournisseurs

Adapter layer pour PAX, Sunmi, Ingenico, Verifone, Android COTS/SoftPOS et futurs modèles selon contrats/certifications.

Le code MANSA ne doit pas dépendre d’un modèle unique.

Provider registry conserve capabilities et certifications réelles.

## 45. Retail queue / paiement en attente

La caisse doit gérer clairement une transaction active :
- ne pas démarrer un second paiement sur le même terminal s’il est busy ;
- permettre annulation contrôlée ;
- timer visible ;
- reprise après reconnexion ;
- rerouting sûr vers autre terminal seulement avant point irréversible ou via orchestration.

## 46. Payment link depuis caisse

Si merchant/country autorise, caisse peut générer un lien/QR de paiement pour client distant ou problème terminal. Ce canal devient un PaymentIntent distinct mais lié à la même sale.

## 47. Retour produit + refund

Flow unifié :
`Return -> validation policy -> restock/inspection -> Refund -> Ledger -> Settlement adjustment -> Receipt/Notification`.

Un retour physique accepté ne signifie pas automatiquement refund final.

## 48. Configuration centralisée

Administrable dans MANSA Control selon permissions :
- modes disponibles ;
- provider/acquirer ;
- terminal assignment ;
- device capabilities ;
- tips ;
- split tender ;
- preauth ;
- refunds ;
- receipt channels ;
- offline policy ;
- limits ;
- update rings ;
- feature flags ;
- merchant categories ;
- country availability ;
- fees/commissions via Pricing Engine.

Aucun hard gate Security/Compliance/Risk/Certification ne peut être contourné par configuration commerciale.

## 49. Tests d’acceptation minimum

1. MANSA Pro transmet 25 000 FCFA au terminal sans resaisie ;
2. terminal ne peut pas modifier silencieusement le montant ;
3. caisse tierce utilise même Payment Core via Connector ;
4. double clic create PaymentIntent -> un seul paiement logique ;
5. callback dupliqué -> pas de double débit ;
6. réseau coupé après autorisation -> état UNKNOWN/verification, pas nouveau paiement automatique ;
7. terminal secours utilisé sans dupliquer payment ;
8. TPE busy refuse nouvelle transaction concurrente ;
9. split tender consolide correctement ;
10. refund partiel part de la vente d’origine ;
11. receipt terminal + digital = même paymentId ;
12. preauth masquée si acquirer ne supporte pas ;
13. offline acceptance masquée si non autorisée ;
14. terminal DEMO ne contacte jamais Production ;
15. terminal perdu -> remote revoke effectif ;
16. merchant A ne peut jamais utiliser terminal merchant B ;
17. app update progressive + rollback ;
18. Payment captured mais Order update échoue -> event/retry/reconciliation, pas perte ;
19. provider settlement mismatch détecté ;
20. terminal capability engine cache une fonction non certifiée ;
21. restaurant split bill ;
22. supermarket stock décrémenté après workflow autorisé ;
23. support case prérempli avec refs ;
24. partner POS SDK sandbox ne possède aucun secret Production ;
25. terminal simulator teste timeout/decline/unknown ;
26. re-pairing invalide ancien binding si policy ;
27. QR payment lié au bon saleId ;
28. owner/lease lifecycle audité ;
29. retrait terminal efface/révoque credentials ;
30. fees/commission snapshot conservé par transaction.

## 50. Idées complémentaires retenues

- appairage QR simple ;
- pool de terminaux par magasin ;
- terminal de secours ;
- terminal status visible en caisse ;
- customer display ;
- simulator officiel pour intégrateurs ;
- certification program pour éditeurs POS ;
- staged rollout terminal/app ;
- remote diagnostics sans données sensibles ;
- terminal replacement/RMA workflow ;
- hardware leasing/ownership registry ;
- assignation temporaire livreur/serveur ;
- payment link fallback ;
- store opening/closing shifts ;
- offline policy par merchant risk tier ;
- UX faible littératie ;
- connecteurs multi-vendeurs matériels ;
- same payment core pour carte/QR/wallet/Mobile Money ;
- reconciliation automatique Sale ↔ Payment ↔ Settlement ;
- alertes Control sur taux UNKNOWN/terminal offline/reconciliation break.

## 51. Dépendances

À relier aux documents canoniques : Product Taxonomy Authority, MANSA Pro, Payments/Ledger, Pricing & Commission Engine, Settlement/Reconciliation, Provider Registry, Public APIs/Developer Portal, Security Master Plan, Fraud/Risk, Device Trust, Multi-country, Support/Case Management, Notifications, TPE historique et Design System.
