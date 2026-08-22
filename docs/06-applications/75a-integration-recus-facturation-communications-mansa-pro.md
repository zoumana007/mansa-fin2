# 75a — Contrat d’intégration Commerce/Pro avec Reçus, Facturation et Communications

## 1. Statut

Ce document ne crée aucun moteur fonctionnel parallèle. Il précise comment la surface Commerce/Pro consomme les moteurs canoniques déjà définis, notamment `docs/modules/invoicing/facturation-recus-et-devis.md`, le Notification/Communication Engine, Payment Orchestration, Ledger, Settlement, Reconciliation, Capability, Entitlement, Subscription/Billing, Pricing et Legal/Tax.

En cas de divergence avec les sections historiques `Reçus` / `Factures` de l’ancienne spécification `75-application-commercant-mansa.md`, le moteur canonique Facturation/Reçus prévaut. Les anciennes sections restent descriptives de surface et ne doivent pas être interprétées comme des règles métier indépendantes.

## 2. Après paiement — UX Commerce/Pro

Après confirmation financière autoritative, la surface Commerce/Pro doit pouvoir proposer, selon capabilities et device :

- `Voir le reçu` ;
- `Imprimer` ;
- `Afficher QR` ;
- `Envoyer par e-mail` ;
- `Envoyer par SMS` ;
- `Partager` ;
- `Télécharger PDF` ;
- `Dans MANSA` lorsque pertinent ;
- `Nouvelle vente`.

Un paiement `PENDING`, `PROCESSING`, offline/local ou non confirmé ne doit jamais produire un reçu présenté comme `PAYÉ`. Une impression locale provisoire doit être clairement marquée comme non finale si une telle capacité est autorisée.

Le client n’a pas besoin d’un compte MANSA pour récupérer son reçu via QR/lien sécurisé lorsque cette capacité est active.

## 3. Reçu, facture, avoir, remboursement et preuve de paiement

Ces objets restent distincts :

- la facture représente une créance / ce qui est dû ;
- le reçu représente la preuve d’un paiement confirmé ;
- l’avoir corrige tout ou partie d’un document commercial selon les règles applicables ;
- le remboursement est une opération financière séparée ;
- la preuve de paiement peut être un document distinct selon produit/juridiction.

Ne pas transformer un statut de facture en substitut d’un statut financier. Une facture `PAID` n’est atteinte qu’après allocation d’un paiement autoritatif. Un remboursement ultérieur ne réécrit pas silencieusement la facture d’origine : il crée les événements/documents correctifs appropriés.

## 4. Règles de diffusion et responsabilité des coûts

Trois modes doivent rester séparés :

### 4.1 `DEVICE_MANUAL`

Actions locales sans provider MANSA automatisé :

- QR ;
- impression ;
- téléchargement ;
- partage natif ;
- ouverture de l’app e-mail ;
- ouverture du composeur SMS.

L’e-mail est alors envoyé par le compte du commerçant et le SMS par sa SIM/son forfait. MANSA ne supporte pas implicitement ces coûts.

### 4.2 `BYOP`

Le commerçant/entreprise peut connecter son propre provider réellement supporté. Les credentials sont chiffrés/vaultés, isolés par tenant, testables, révocables et jamais exposés dans UI/logs. Le coût externe est par défaut celui de l’organisation, sauf contrat/configuration explicite différente.

### 4.3 `MANSA_MANAGED`

Un provider MANSA géré peut être activé ultérieurement par pays/organisation/canal/plan. Son pricing doit pouvoir combiner coût fournisseur, marge, forfait, quota inclus et pay-per-use. Il reste désactivable et ne doit jamais être supposé actif au lancement.

## 5. Automatisation ≠ action manuelle

`auto-send receipt`, relances automatiques, factures récurrentes et campagnes transactionnelles automatisées exigent un provider automatisable réellement connecté (`BYOP` ou `MANSA_MANAGED`). Le simple composeur local du téléphone ne constitue jamais un provider d’automatisation.

L’automatisation doit pouvoir être conditionnée par :

- type de document ;
- type de vente/commande ;
- montant ;
- établissement ;
- présence d’un contact valide ;
- préférence/consentement ;
- pays ;
- canal ;
- plan/entitlement ;
- quota ;
- date/heure ;
- provider health.

## 6. Commerce Settings

La surface Commerce/Pro doit exposer, lorsque autorisé :

- impression automatique du reçu ;
- imprimante/terminal par défaut ;
- canaux de remise disponibles ;
- provider connecté et statut de santé ;
- règles d’auto-send ;
- langue et template de document ;
- séquence/numérotation dans les limites autorisées ;
- paramètres de relance ;
- préférences de facture récurrente ;
- portail client ;
- branding autorisé ;
- permissions employés.

Ces réglages ne remplacent pas MANSA Control. Les hard gates, capacités pays, plans, prix, limites, fournisseurs autorisés et règles Legal/Tax restent pilotés par les moteurs centraux.

## 7. Capability / Entitlement / Pricing / Subscription

Les moteurs gardent des responsabilités distinctes :

- Capability = disponibilité technique/opérationnelle/légale/partenaire ;
- Entitlement = droit d’usage ;
- Subscription/Billing = plan actif, cycle et facturation ;
- Pricing = prix, coût, quota et unité facturable.

Exemples de capabilities/entitlements de surface : `Receipts`, `QRReceipt`, `PrintReceipt`, `AutoReceipt`, `Invoices`, `Quotes`, `RecurringInvoices`, `AutomaticReminders`, `SupplierInvoices`, `OCR`, `AccountingExport`, `InvoiceAPI`, `BulkInvoicing`, `BYOPEmail`, `BYOPSMS`, `ManagedEmail`, `ManagedSMS`.

Aucun nom de plan, prix, quota ou canal premium n’est hardcodé dans Commerce/Pro.

## 8. Facturation et documents commerciaux

Commerce/Pro consomme le moteur partagé pour : devis, pro forma, factures, acomptes, échéanciers, factures récurrentes, bons de commande, bons de livraison, avoirs/debit notes lorsque pertinents, paiements partiels, multi-paiements, relances, factures fournisseurs, OCR contrôlé, exports comptables et portail client.

Le workflow peut être configuré par secteur :

`Devis -> Bon de commande -> Livraison -> Facture -> Paiement -> Reçu`.

L’application ne doit pas créer une deuxième logique de catalogue, taxes, numérotation, payment allocation, ledger ou settlement.

## 9. Offline et faible réseau

Offline peut permettre des brouillons et actions non sensibles. Il ne peut pas :

- attribuer une numérotation finale conflictuelle ;
- marquer un paiement électronique `PAID` ;
- émettre un reçu final trompeur ;
- lancer une automatisation distante sans confirmation serveur.

Au reconnect : réévaluation Capability/Entitlement/Pricing, synchronisation idempotente, détection des conflits, reprise et reconciliation.

## 10. Sécurité, confidentialité et audit

Obligatoire : isolation tenant, RBAC/ABAC, maker-checker selon seuil, URLs/tokens opaques, anti-guessing, anti-replay, rate limits, malware scanning des pièces jointes, secrets en vault, redaction des logs, minimisation des données, consentement/preference selon canal, rétention par juridiction et audit immuable.

Aucun reçu/ticket/QR ne doit contenir PAN complet, PIN, CVV/CVC, expiration, secret provider ou autre donnée interdite.

## 11. Tests d’intégration de surface

Tester au minimum :

- paiement confirmé -> reçu final ;
- paiement pending/offline -> aucun faux reçu `PAYÉ` ;
- QR receipt sans compte client ;
- impression automatique activée/désactivée ;
- e-mail/SMS device manual sans provider MANSA ;
- BYOP healthy/down/revoked ;
- MANSA Managed OFF ;
- auto-send sans provider automatisable -> refus explicite ;
- changement de plan/entitlement propagé sans release ;
- facture partielle puis solde ;
- avoir distinct du remboursement ;
- devis -> facture ;
- numérotation concurrente ;
- offline/reconnect ;
- tenant isolation ;
- permission caissier vs manager ;
- suppression/rotation d’un lien public ;
- webhooks dupliqués/hors ordre ;
- taxe/pays non prêt -> émission bloquée selon hard gate.

## 12. Critère de non-duplication

Toute nouvelle évolution Reçus/Facturation/Business Documents doit d’abord modifier le moteur canonique partagé. Les docs App Commerce/Pro, TPE/POS, Client, Web et API ne décrivent que leurs parcours de surface et leurs bindings. Elles ne doivent jamais réimplémenter leurs propres règles de statut, numérotation, taxe, paiement, provider, ledger, settlement ou entitlement.