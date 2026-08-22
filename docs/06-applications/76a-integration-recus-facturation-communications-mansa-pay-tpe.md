# 76a — Contrat d’intégration Reçus, Facturation et Communications — MANSA Pay / TPE

## 1. Statut et priorité

Ce document est un **contrat d’intégration de surface**. Il ne crée aucun moteur de reçu, de facturation, de paiement, de communication ou de ledger parallèle.

La surface TPE / SoftPOS / Tap to Pay de MANSA Pay consomme les moteurs canoniques suivants :

- `docs/modules/invoicing/facturation-recus-et-devis.md` pour `MANSA Invoicing, Business Documents, Receipt & After-Sales Engine` ;
- Payment Orchestration pour le statut financier autoritatif ;
- Ledger pour la vérité comptable ;
- Settlement et Reconciliation pour le règlement et le rapprochement ;
- Capability, Entitlement, Subscription/Billing et Pricing pour disponibilité, droit d’usage et tarification ;
- Notification/Communication Engine pour les communications automatisées ;
- Legal/Tax pour les règles juridictionnelles.

En cas de contradiction entre les anciennes sections Reçus/Facturation du cahier TPE et ces moteurs canoniques, **le présent contrat et les documents canoniques prévalent**.

`TPEReceipt` peut exister comme projection/read-model/cache local ou objet de présentation lié au terminal ; il ne doit jamais devenir une seconde source de vérité indépendante du Receipt & After-Sales Engine.

---

## 2. Écran obligatoire après paiement confirmé

Après confirmation financière autoritative, le TPE doit pouvoir proposer selon capacités, entitlements, appareil et politique :

- `Voir le reçu` ;
- `Imprimer` ;
- `Afficher QR` ;
- `Envoyer par e-mail` ;
- `Envoyer par SMS` ;
- `Partager` ;
- `Télécharger PDF` ;
- `Dans MANSA` lorsque pertinent ;
- `Nouvelle vente`.

L’impression automatique est une préférence configurable lorsque l’imprimante, la policy et l’entitlement l’autorisent.

Le terminal doit permettre de revenir ensuite au reçu depuis l’historique transactionnel sans régénérer une nouvelle preuve contradictoire.

---

## 3. Règle absolue de statut du reçu

Un reçu final portant un statut équivalent à `PAYÉ`, `COMPLETED` ou `SUCCESS` ne peut être émis que si le Payment Orchestrator ou la source financière autoritative confirme le paiement.

Sont insuffisants à eux seuls :

- état local du terminal ;
- transaction enregistrée hors ligne ;
- timeout ;
- écran de succès non confirmé par le backend ;
- simple retour navigateur/app ;
- message intermédiaire d’un provider ;
- queue locale en attente de synchronisation.

En mode hors ligne ou en cas de statut incertain, le TPE peut produire une **preuve provisoire clairement marquée** `NON CONFIRMÉ / À SYNCHRONISER / PENDING` lorsque la politique l’autorise, mais elle ne doit jamais être présentée comme reçu final de paiement.

Au reconnect, le serveur réévalue le statut, réconcilie, puis seulement après confirmation autoritative émet ou rend disponible le reçu final.

---

## 4. Reçu papier et données carte

Le ticket papier peut contenir selon le pays et le contrat :

- nom/logo commerce ;
- établissement, adresse et contact utiles ;
- numéro de reçu ;
- date/heure ;
- caisse, terminal et vendeur selon policy ;
- lignes produits/services, quantités et variantes ;
- prix, remises, taxes, frais, pourboire ;
- total et devise ;
- moyen de paiement affichable ;
- statut réel ;
- MansaPoints si activés ;
- message commerçant ;
- QR sécurisé ;
- référence de transaction et références partenaires autorisées.

Interdits dans ticket, QR, PDF, logs et analytics : PAN complet, PIN, CVV/CVC, expiration complète lorsqu’interdite, données de piste, secret, credential provider, clé ou token sensible. Seules les données carte explicitement autorisées par le programme/réseau peuvent être affichées.

---

## 5. Reçu numérique et après-vente

Le reçu numérique peut enrichir la preuve de paiement avec les capacités réellement disponibles :

- détails commerce/établissement ;
- vente et produits/services ;
- images facultatives ;
- paiement ;
- fidélité ;
- garantie ;
- livraison ;
- retour/échange ;
- remboursement ;
- facture liée ;
- assistance/support ;
- timeline après-vente.

Le reçu original reste immuable. Les événements après-vente évoluent dans une timeline séparée, par exemple :

`Achat -> Retour demandé -> Retour accepté -> Remboursement partiel -> Résolu`.

Le TPE ne modifie donc pas silencieusement le reçu d’origine lorsqu’un remboursement, échange, retour, litige ou avoir intervient.

---

## 6. QR et accès sans compte MANSA

Le client n’a pas besoin d’un compte MANSA pour récupérer son reçu lorsque l’accès public sécurisé est activé.

Le QR de reçu doit contenir un token opaque ou un lien contrôlé, jamais les données sensibles du reçu directement. Le mécanisme doit prévoir :

- forte entropie et anti-guessing ;
- expiration selon policy ;
- rotation/revocation ;
- rate limiting ;
- portée minimale ;
- conservation compatible avec la juridiction ;
- possibilité de retrouver le reçu selon la politique d’archivage ;
- hash/preuve d’authenticité lorsque activé.

Un QR créé pendant un état offline/pending ne doit pas faire croire qu’il authentifie un paiement final tant que celui-ci n’est pas confirmé.

---

## 7. Canaux manuels au lancement

Les capacités suivantes doivent pouvoir fonctionner sans provider MANSA payant :

- `QR_RECEIPT` ;
- `PRINT_RECEIPT` ;
- `DOWNLOAD_RECEIPT` ;
- `SHARE_RECEIPT` ;
- `OPEN_DEVICE_EMAIL` ;
- `OPEN_DEVICE_SMS`.

`Envoyer par e-mail` en mode manuel ouvre l’application e-mail disponible sur l’appareil avec destinataire, sujet, corps, lien et/ou PDF préremplis. L’envoi est effectué par le compte du commerçant.

`Envoyer par SMS` en mode manuel ouvre le composeur SMS avec numéro, message et lien préremplis. L’envoi et son coût utilisent la SIM/le forfait du commerçant.

Le partage natif du terminal/appareil est autorisé.

Ce mode manuel ne doit jamais être comptabilisé comme une communication provider MANSA automatisée.

---

## 8. Providers MANSA au lancement

La configuration de lancement doit pouvoir être équivalente à :

- `MANSA_EMAIL_PROVIDER = OFF` ;
- `MANSA_SMS_PROVIDER = OFF`.

Le TPE ne doit pas exiger l’activation de ces providers pour fournir QR, impression, PDF, partage natif, composeur e-mail ou composeur SMS.

L’architecture doit cependant permettre leur activation future sans refonte.

---

## 9. BYOP — Bring Your Own Provider

Un commerce ou une organisation peut connecter son propre provider e-mail, SMS, WhatsApp ou autre canal seulement si un adaptateur réellement supporté existe.

Le TPE ne stocke pas directement les secrets. La connexion provider est gérée par le backend/Communication Engine avec :

- secrets/credentials en vault et chiffrés ;
- scopes minimaux ;
- ownership explicite ;
- tenant isolation ;
- test de connexion ;
- health/status ;
- quotas ;
- rotation/revocation ;
- logs sans secret ;
- audit ;
- retries contrôlés ;
- consentement/préférences lorsque requis.

Par défaut, le coût externe d’un provider BYOP est supporté par l’organisation qui apporte ce provider, sauf contrat explicite différent.

---

## 10. MANSA Managed Provider

Un provider géré par MANSA peut être activé ultérieurement après validation contractuelle, opérationnelle, sécurité, conformité et business.

Sa tarification est définie par le Pricing Engine et peut inclure :

- coût fournisseur ;
- marge MANSA ;
- forfait ;
- quota inclus ;
- pay-per-use ;
- prix par plan ;
- prix par pays/segment/organisation/contrat ;
- promotions et dates d’effet.

Aucun prix n’est hardcodé dans le TPE. Les coûts externes ne sont jamais absorbés implicitement par MANSA.

---

## 11. Auto-send receipt est une fonctionnalité distincte

Le droit d’utiliser `Envoyer par e-mail`, `Envoyer par SMS`, QR, impression, téléchargement ou partage manuel ne donne pas automatiquement le droit à l’envoi automatique.

`AutoReceipt` / `auto-send receipt` est une capability/entitlement séparée qui peut être :

- gratuite ;
- incluse dans un plan ;
- add-on ;
- quota ;
- usage-based ;
- promotionnelle ;
- custom contract ;
- indisponible.

Les noms de plans `Starter`, `Pro`, `Business` restent des exemples de configuration et ne sont jamais hardcodés.

L’automatisation peut dépendre de règles : chaque vente, montant minimal, établissement, type de commande, présence d’un contact valide, préférence client, canal, pays, segment ou date.

Un auto-send e-mail/SMS exige un provider **automatisable** BYOP ou MANSA Managed. Le composeur natif du téléphone/terminal n’est pas un moteur d’automatisation.

---

## 12. Reçus avancés partagés

La surface TPE doit réutiliser, selon ses capabilities :

- reçu cadeau sans prix ;
- duplicata clairement marqué ;
- authenticité/hash/QR ;
- numérotation configurable ;
- multi-devise ;
- pourboire ;
- split payment ;
- plusieurs moyens sur une même vente ;
- acompte/solde ;
- réservation/commande ;
- reçu B2B ;
- garantie ;
- livraison ;
- retour ;
- échange ;
- remboursement total/partiel ;
- note interne séparée ;
- historique ;
- export ;
- API/webhooks.

Ces comportements appartiennent au moteur partagé, pas à une implémentation TPE isolée.

---

## 13. Facture, reçu, avoir et preuve de paiement

Le TPE doit distinguer :

- facture = ce qui est dû ;
- reçu = preuve d’un paiement confirmé ;
- avoir = document correctif/comptable selon règles ;
- preuve de paiement/règlement = document lié au mouvement financier ;
- remboursement = opération financière pouvant produire un reçu de remboursement ;
- reversal/annulation = événement financier distinct.

Le TPE peut ouvrir une facture, générer une demande de paiement ou collecter un paiement pour une facture, mais ne crée pas un second Invoicing Engine. Après paiement autoritatif, le moteur partagé alloue le paiement à la facture, met à jour son solde/statut et lie le reçu approprié.

---

## 14. Capability / Entitlement / Subscription / Pricing

MANSA Control doit pouvoir administrer pour la surface TPE au minimum :

- `Receipts` ;
- `QRReceipt` ;
- `PrintReceipt` ;
- `DownloadReceipt` ;
- `ShareReceipt` ;
- `OpenDeviceEmail` ;
- `OpenDeviceSMS` ;
- `AutoReceipt` ;
- `BYOPEmail` ;
- `BYOPSMS` ;
- `ManagedEmail` ;
- `ManagedSMS` ;
- `Invoices` ;
- `InvoicePaymentRequest` ;
- `PartialPayments` ;
- `RefundReceipts` ;
- `DocumentBuilder`.

Chaque fonctionnalité peut être ON/OFF, visible/hidden, incluse dans un plan, add-on, one-time, quota, usage-based, promotion, custom contract, pays, segment, organisation, commerce, surface, version, provider et période.

Séparation obligatoire :

- Capability Engine = disponible techniquement/opérationnellement/légalement ;
- Entitlement Engine = droit d’usage ;
- Subscription/Billing = abonnement actif ;
- Pricing Engine = prix ;
- Provider Capability = canal/rail réellement disponible.

Un entitlement ne contourne jamais un hard gate Legal, Compliance, Security, Risk, Country ou Provider.

L’enforcement des fonctions sensibles est côté serveur et la propagation des changements publiés depuis MANSA Control doit être quasi immédiate selon les SLO applicables.

---

## 15. API, événements et idempotence

Le TPE réutilise les API et événements du moteur partagé pour les documents. Il ne doit pas inventer une API de reçu incompatible.

Concepts à préserver :

- `GET /receipts/:id` ;
- `GET /receipts/:id/pdf` ;
- `POST /receipts/:id/share-intent` ;
- `POST /receipts/:id/duplicate` ;
- `receipt.issued` ;
- `receipt.delivered` ;
- `receipt.refund_issued` ;
- `document.delivery_failed` ;
- événements invoice/credit-note liés lorsque le paiement concerne une facture.

Les appels mutateurs sont idempotents lorsque nécessaire. Les webhooks sont signés, versionnés, tolérants aux duplications et à l’ordre, sans fuite de données sensibles.

---

## 16. Offline, reprise et résilience

Le TPE peut conserver localement une file de transaction chiffrée selon les règles offline existantes, mais :

- aucune preuve finale `PAYÉE` n’est produite sur la seule base de la queue locale ;
- un document provisoire doit être explicitement marqué non confirmé ;
- la réimpression locale ne doit pas transformer un provisoire en reçu final ;
- les actions de partage doivent refléter le même statut prudent ;
- au reconnect, le serveur réévalue capability, entitlement, pricing, provider et statut financier ;
- la synchronisation est idempotente ;
- les conflits sont rapprochés ;
- un refus après synchronisation conserve preuve et audit ;
- un paiement déjà autorisé/capturé ne doit pas être dupliqué par un retry de génération de reçu.

Une panne du service de documents ou du provider de communication ne doit pas convertir un paiement confirmé en échec financier. Le document peut être généré/rejoué de manière idempotente lorsque le service revient.

---

## 17. Tests d’intégration obligatoires

Couvrir au minimum :

- paiement confirmé -> écran complet de reçu ;
- paiement pending -> aucun reçu final `PAYÉ` ;
- offline -> document provisoire clairement marqué ;
- reconnect success -> émission d’un unique reçu final ;
- reconnect failure/reversal -> pas de faux reçu final ;
- QR sécurisé et anti-guessing ;
- client sans compte MANSA ;
- impression et auto-print ;
- duplicata marqué ;
- PDF/download/share ;
- e-mail manuel sans provider MANSA ;
- SMS manuel via SIM du commerçant ;
- Managed Email/SMS OFF ;
- BYOP connecté/non connecté/secret révoqué/provider down ;
- auto-send refusé sans provider automatisable ;
- entitlement absent avec capability ON ;
- capability OFF malgré entitlement ;
- changement plan/prix et propagation ;
- split payment/multi-moyens/pourboire ;
- remboursement partiel et reçu de remboursement ;
- facture payée partiellement puis soldée ;
- TPE et portail Commerce voient le même document ;
- webhooks dupliqués/hors ordre ;
- tenant isolation ;
- aucune donnée carte interdite dans ticket, QR, PDF, log ou analytics.

---

## 18. Critères d’acceptation de ce contrat

L’intégration est conforme lorsque :

1. le TPE ne possède pas de moteur de reçu concurrent ;
2. le reçu final dépend du statut financier autoritatif ;
3. le client peut récupérer un reçu sans compte MANSA lorsque autorisé ;
4. QR, impression, téléchargement, partage et composeurs device fonctionnent sans provider MANSA ;
5. BYOP et Managed Providers sont clairement séparés ;
6. les providers MANSA peuvent rester OFF au lancement ;
7. l’automatisation exige un provider automatisable et son propre entitlement ;
8. les coûts de communication sont attribués explicitement ;
9. le reçu original reste immuable et l’après-vente est séparé ;
10. facture, reçu, avoir, remboursement et preuve de paiement restent distincts ;
11. l’offline ne produit jamais de faux reçu final ;
12. Capability/Entitlement/Subscription/Pricing/Provider gates sont séparés et appliqués côté serveur ;
13. les API/événements sont ceux du moteur partagé ;
14. les deux dépôts MANSA conservent ce contrat fonctionnellement identique.
