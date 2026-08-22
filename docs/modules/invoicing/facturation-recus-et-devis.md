# Cahier des charges canonique — Facturation, reçus, devis et documents commerciaux MANSA

## 1. Objet et statut canonique

Ce document définit le moteur partagé `MANSA Invoicing, Business Documents, Receipt & After-Sales Engine` pour MANSA Commerce, TPE/POS, App Client, portail web et API marchands. Il consolide les exigences de devis, factures, reçus, preuves de paiement, avoirs, documents commerciaux, remise du reçu, après-vente, relances, rapprochement et diffusion multicanale.

Il ne crée pas de moteur financier parallèle : les paiements, remboursements, règlements, soldes et écritures restent autoritatifs dans les moteurs Payment, Ledger, Settlement et Reconciliation. Les règles pays, fiscales et légales doivent être validées avant activation en production.

## 2. Principes non négociables

1. Un reçu, une facture, un avoir et une preuve de paiement sont des objets distincts mais liés.
2. Un reçu `PAYÉ` n'est émis qu'après confirmation financière autoritative ; un état local, offline, pending ou un simple retour navigateur ne suffit jamais.
3. Une facture émise/finalisée et un reçu émis sont immuables ; les corrections passent par version, document correctif, avoir ou événement après-vente audité.
4. Les montants sont stockés en unités monétaires entières, jamais en flottants.
5. Toute opération mutatrice sensible est idempotente, auditée et protégée contre les courses concurrentes.
6. La numérotation est autoritative côté serveur et ne doit pas produire de doublons.
7. Le client n'a pas besoin d'un compte MANSA pour recevoir ou consulter un reçu/facture via un lien public sécurisé lorsque cette capacité est activée.
8. Aucun PAN complet, PIN, CVV/CVC, secret, expiration carte ou credential prestataire n'apparaît dans les documents, QR, logs ou analytics.
9. Les capacités sont gouvernées par Capability, Entitlement, Subscription/Billing, Pricing, Country/Legal, Risk et Provider Capability ; un entitlement ne contourne jamais un gate technique, légal, partenaire ou risque à `OFF`.
10. Les prix, plans, quotas et associations de fonctionnalités ne sont jamais hardcodés dans les apps.

## 3. Acteurs

- commerçant ;
- employé/caissier ;
- responsable de site ;
- comptable ;
- client particulier ;
- client entreprise ;
- fournisseur ;
- support MANSA ;
- finance/compliance ;
- système de paiement ;
- ERP/comptabilité externe ;
- intégration API partenaire.

## 4. Types de documents

Le moteur doit prendre en charge, selon pays et capabilities :

- devis ;
- pro forma ;
- facture de vente ;
- facture d'acompte ;
- facture finale ;
- facture récurrente ;
- avoir / credit note ;
- debit note lorsque juridiquement pertinent ;
- bon de commande ;
- bon de livraison ;
- reçu de paiement ;
- reçu de remboursement ;
- preuve de règlement ;
- document de dépôt/caution distinct lorsqu'il ne constitue pas un revenu ;
- document commercial personnalisé non fiscal lorsque permis.

Chaque type est activable par pays, organisation, entité juridique, site, secteur, plan et date d'effet.

## 5. États principaux

### 5.1 Devis

`DRAFT`, `SENT`, `VIEWED`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `CONVERTED`, `CANCELLED`.

### 5.2 Facture

Au minimum : `DRAFT`, `ISSUED`, `SENT`, `VIEWED`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, `CANCELLED`, `REPLACED`, `CREDITED`.

Une facture émise ne doit pas être réécrite silencieusement.

### 5.3 Reçu

Le reçu est généré à partir d'un paiement confirmé ou d'une opération explicitement enregistrée comme encaissée selon la politique autoritative. Le reçu original reste immuable.

### 5.4 Après-vente

La timeline après-vente est séparée du reçu original. Exemple :

`Achat -> Retour demandé -> Retour accepté -> Remboursement partiel -> Résolu`.

Elle peut lier retours, échanges, garantie, livraison, litige, remboursement, assistance et support.

## 6. Contenu minimal facture/devis

Selon type et juridiction :

- identifiant immuable ;
- numéro lisible ;
- type et version ;
- organisation, entité juridique et établissement émetteur ;
- identité, adresse et contacts nécessaires ;
- identifiants fiscaux/registre lorsque requis ;
- client particulier ou entreprise ;
- référence client, PO number et cost center B2B si nécessaire ;
- lignes produits/services ;
- SKU/référence, variante et unité ;
- quantité ;
- prix unitaire ;
- remises ;
- taxes ;
- frais ;
- sous-total ;
- acompte ;
- total ;
- devise ;
- montant payé ;
- solde restant ;
- date d'émission ;
- date(s) d'échéance ;
- conditions de paiement ;
- notes ;
- pièces jointes autorisées ;
- langue ;
- mentions légales ;
- statut.

Les lignes utilisent un snapshot historique : modifier le catalogue ultérieurement ne modifie jamais un document passé.

## 7. Ticket papier après paiement

Après confirmation du paiement, l'écran Commerce/TPE doit pouvoir proposer :

`Voir le reçu`, `Imprimer`, `Afficher QR`, `Envoyer par e-mail`, `Envoyer par SMS`, `Partager`, `Télécharger PDF`, `Dans MANSA` lorsque pertinent, `Nouvelle vente`.

Le commerçant peut activer l'impression automatique lorsque le terminal et l'entitlement le permettent.

Le ticket papier peut contenir :

- nom/logo commerce ;
- établissement, adresse et contact utiles ;
- numéro de reçu ;
- date/heure ;
- caisse, terminal et vendeur selon politique ;
- produits/services, quantités et variantes ;
- prix, remises, taxes et frais ;
- total et devise ;
- moyen de paiement autorisé à l'affichage ;
- statut réel ;
- MansaPoints si activés ;
- message commerce ;
- QR sécurisé.

Pour une carte, seules les informations autorisées par le programme/réseau peuvent apparaître.

## 8. Reçu numérique riche

Le reçu numérique peut afficher, uniquement lorsque les capacités existent :

- commerce et établissement ;
- détails de vente ;
- produits/services et images facultatives ;
- paiement ;
- fidélité ;
- garantie ;
- livraison ;
- retour/échange ;
- remboursement ;
- facture liée ;
- rachat ;
- assistance et support ;
- timeline après-vente.

Le client peut retrouver ses documents dans `Activité -> Achats & reçus` ou surface équivalente avec recherche et filtres. Le commerçant dispose d'une recherche par numéro, client, produit, vendeur, terminal, moyen de paiement, statut, date, montant et établissement.

## 9. QR de reçu

Le QR de reçu est inclus/gratuit dans l'offre de base lorsque cette règle commerciale est active. Il peut être affiché après achat et imprimé sur le ticket.

Le QR contient un token opaque ou un lien contrôlé, jamais des données sensibles directement. Le mécanisme doit gérer :

- entropie suffisante et anti-guessing ;
- expiration selon politique ;
- rotation/revocation ;
- accès minimal ;
- conservation compatible avec la juridiction ;
- possibilité de retrouver le reçu selon les règles d'archivage ;
- preuve d'authenticité/hash lorsque activée.

## 10. Reçus avancés

Le moteur doit prévoir :

- reçu cadeau sans prix ;
- duplicata marqué clairement ;
- reçu B2B ;
- pourboire ;
- split payment ;
- plusieurs moyens de paiement ;
- acompte/solde ;
- réservation/commande ;
- multi-devise ;
- garantie ;
- livraison ;
- retour ;
- échange ;
- remboursement total/partiel ;
- note interne séparée des données client ;
- historique d'émission ;
- export ;
- API/webhooks.

## 11. Canaux manuels au lancement

Les capabilities suivantes doivent pouvoir fonctionner sans provider MANSA payant :

- `QR_RECEIPT` ;
- `PRINT_RECEIPT` ;
- `DOWNLOAD_RECEIPT` ;
- `SHARE_RECEIPT` ;
- `OPEN_DEVICE_EMAIL` ;
- `OPEN_DEVICE_SMS`.

`Envoyer par e-mail` peut ouvrir l'application e-mail du commerçant avec destinataire, sujet, corps, lien et/ou PDF préremplis. L'envoi est alors réalisé par le compte e-mail du commerçant.

`Envoyer par SMS` peut ouvrir le composeur SMS avec numéro, message et lien préremplis. Le coût utilise la SIM/le forfait du commerçant.

Le partage natif du device est autorisé.

Les valeurs de lancement doivent pouvoir être équivalentes à :

- `MANSA_EMAIL_PROVIDER = OFF` ;
- `MANSA_SMS_PROVIDER = OFF`.

Aucune app ne doit faire croire qu'un envoi automatisé est disponible quand seul le composeur local est configuré.

## 12. BYOP — Bring Your Own Provider

Les entreprises peuvent connecter leur propre fournisseur e-mail, SMS, WhatsApp ou autre canal uniquement lorsqu'un adaptateur réellement supporté existe.

Exigences :

- credentials dans vault/chiffrement approprié ;
- jamais de secret en clair dans Git, UI ou logs ;
- scopes minimaux ;
- tenant isolation ;
- ownership explicite ;
- test de connexion ;
- health/status ;
- quotas et limites ;
- rotation/revocation ;
- audit ;
- gestion des erreurs et retries contrôlés ;
- consentement et préférences par canal.

## 13. MANSA Managed Providers

L'architecture doit permettre plus tard un provider MANSA géré, sans refonte. Il reste désactivé tant que contrat, conformité, coût et modèle business ne sont pas validés.

Le Pricing Engine peut configurer :

- coût fournisseur ;
- marge ;
- forfait ;
- quota inclus ;
- pay-per-use ;
- prix par plan ;
- prix par pays/segment/contrat.

Les coûts externes ne sont jamais absorbés implicitement par MANSA.

## 14. Automatisation des reçus et documents

L'automatisation est une fonctionnalité distincte des actions manuelles. Elle peut dépendre du plan/entitlement et être configurée :

- après chaque vente ;
- au-dessus d'un montant ;
- pour certains établissements ;
- pour certains types de commande ;
- si un contact client valide existe ;
- selon préférence/consentement ;
- selon canal autorisé.

Un auto-send e-mail/SMS exige un provider automatisable BYOP ou MANSA Managed. Le composeur natif du téléphone n'est pas un moteur d'automatisation.

## 15. Numérotation et concurrence

Les séquences sont uniques et contrôlées par type, entité juridique, établissement, pays et période lorsque requis.

Contraintes :

- pas de doublon ;
- pas de réutilisation incorrecte ;
- locking/transaction atomique ;
- idempotency key ;
- audit ;
- gestion des imports/migrations ;
- émission finale autoritative côté serveur.

Le mode offline peut créer des brouillons mais ne doit pas inventer une numérotation finale conflictuelle.

## 16. Taxes

Le moteur de taxes est configurable par juridiction et peut gérer HT, taxes, TTC, exemptions et justifications. Les règles sont versionnées et le document conserve un `TaxRuleSnapshot`.

MANSA ne doit jamais inventer une règle fiscale locale. Toute activation fiscale est soumise au Legal/Tax capability gate.

## 17. Paiement d'une facture — Pay Now

Une facture peut exposer `Payer maintenant` avec les rails réellement disponibles : MANSA Pay, carte, Mobile Money, QR, virement ou autre rail actif.

Le Payment Orchestrator reste autoritatif. `invoice.paid` n'est émis qu'après confirmation financière vérifiée.

Lors d'un paiement confirmé :

1. rapprocher/allouer le paiement ;
2. mettre à jour montant payé et solde ;
3. passer à `PARTIALLY_PAID` ou `PAID` ;
4. générer/relier le reçu approprié ;
5. publier les événements idempotents ;
6. mettre à jour ledger/reconciliation selon moteurs autoritatifs.

## 18. Paiements partiels, multi-paiements et trop-perçus

Une facture peut accepter plusieurs paiements selon politique. Le système conserve chaque allocation, canal, date, montant, référence et solde avant/après.

Le moteur doit gérer :

- paiement partiel ;
- multi-moyens ;
- remboursement partiel ;
- trop-perçu ;
- crédit client ;
- allocation future contrôlée ;
- paiements entrants non identifiés dans une file `unmatched payments`.

Aucun crédit client ne doit exister hors ledger lorsque le ledger est applicable.

## 19. Acomptes, échéanciers et milestones

Supporter :

- acompte ;
- solde ;
- échéancier multi-dates ;
- jalons personnalisables ;
- milestone billing ;
- project billing ;
- avances ;
- retenues et cautions lorsque le cadre B2B l'exige.

Une caution/dépôt ne doit pas être confondue avec du revenu si le traitement comptable diffère.

## 20. Factures récurrentes et dunning

Les factures récurrentes peuvent être générées sur cycle configurable et réutiliser le même moteur de facturation. Ne pas créer un second billing engine parallèle.

Le dunning peut proposer :

- relance manuelle ;
- avant échéance ;
- jour J ;
- après échéance ;
- séquences progressives ;
- promesse de paiement ;
- escalade contrôlée ;
- write-off sous permission renforcée.

Les pénalités ne sont applicables que si elles sont légalement et contractuellement permises.

## 21. Devis vers facture et documents liés

La conversion `Devis -> Facture` ne doit pas nécessiter de ressaisie et conserve version, acceptation, validité et références.

Un workflow peut être configuré :

`Devis -> Bon de commande -> Livraison -> Facture -> Paiement -> Reçu`.

La signature/cachet électronique n'est disponible que si le cadre local et le provider supporté lui donnent une valeur appropriée.

## 22. Avoirs et corrections

Un remboursement financier et un avoir comptable sont distincts.

Le moteur permet :

- avoir total ou partiel ;
- lien vers facture originale ;
- raison ;
- approbation selon seuil ;
- remboursement financier séparé ;
- reçu de remboursement ;
- historique immuable.

## 23. B2B et multi-entité

Supporter :

- raison sociale ;
- identifiants entreprise ;
- contact ;
- PO number ;
- payment terms ;
- cost center ;
- customer reference ;
- notes internes ;
- pièces jointes ;
- succursales ;
- multi-entités juridiques ;
- séquences séparées ;
- branding par entité/site ;
- routing du compte de règlement ;
- reporting séparé ;
- approbations maker-checker.

## 24. Factures fournisseurs et dépenses

Le moteur peut enregistrer/importer des factures fournisseurs et dépenses : stock, loyer, internet, services, achats et autres catégories.

Fonctions :

- échéances ;
- rapprochement ;
- pièces jointes ;
- export comptable ;
- lien fournisseur ;
- approbations ;
- statut de paiement.

L'OCR/scan peut être une capability avancée. Toute extraction OCR sensible doit afficher confiance et exiger validation humaine avant création définitive ou écriture financière.

## 25. Catalogue partagé

Le moteur réutilise le catalogue Commerce partagé : SKU, variantes, unités, catégories, prix, taxes, remises. Il ne crée pas un catalogue spécifique aux factures.

## 26. CRM léger et collections

Pour chaque client :

- facturé ;
- payé ;
- restant ;
- retard ;
- délai moyen de paiement ;
- notes internes ;
- promesse de paiement ;
- litiges ;
- interactions autorisées ;
- consentements de communication.

Les commentaires client-commerçant sont séparés des notes internes.

## 27. Portail client sécurisé

Un lien public sécurisé peut permettre, sans compte obligatoire selon policy :

- consulter/télécharger facture ;
- payer ;
- voir paiements ;
- télécharger reçu ;
- accepter un devis ;
- poser une question ;
- suivre un litige.

Protection : token opaque, anti-guessing, expiration, revoke, rate limits, minimisation des données et step-up auth lorsque le risque l'exige.

## 28. Pièces jointes

Exemples : contrat, bon signé, photo, justificatif, fiche d'intervention.

Exigences : scanning malware, taille/type autorisés, permissions, tenant isolation, rétention, redaction/export et audit.

## 29. Multi-devise

Distinguer :

- devise de facture ;
- devise de paiement ;
- montant reçu ;
- taux FX ;
- source du taux ;
- frais ;
- devise de règlement.

Le document conserve un snapshot du taux/disclosure applicable. Aucun FX ne doit être masqué.

## 30. Remises et conditions commerciales

Supporter, selon règle :

- remise fixe/pourcentage ;
- remise par ligne/globale ;
- remise volume ;
- remise paiement anticipé ;
- promotion B2B ;
- coupon si pertinent.

Les conditions sont snapshotées au moment de l'émission/application.

## 31. Bulk invoicing et imports

Pour écoles, résidences, associations, entreprises et grandes opérations :

- import CSV/Excel/API ;
- mapping ;
- preview ;
- validation ;
- batch id ;
- idempotence ;
- statut par ligne ;
- partial failure ;
- retry contrôlé ;
- audit ;
- export d'erreurs.

## 32. Templates et Document Builder

Le commerçant peut personnaliser dans les limites autorisées :

- logo ;
- couleurs ;
- en-tête/pied ;
- langue ;
- champs optionnels ;
- message ;
- ordre de sections non légales.

MANSA Control verrouille les champs obligatoires, mentions et règles pays. Les templates peuvent être sectoriels : école, hôtel, restaurant, artisan, transport, cabinet, grossiste, SaaS, etc.

## 33. PDF, archivage et intégrité

Le moteur PDF utilise un template versionné et produit un rendu stable A4/ticket selon surface.

L'archivage doit préserver : contenu, version, date, identifiant, relations, historique, preuve d'émission et hash/empreinte lorsque requis. Les politiques de conservation sont pilotées par pays/juridiction.

## 34. Envoi facture et coût des canaux

Pour les factures, appliquer la même philosophie que pour les reçus :

- PDF ;
- partage natif ;
- QR ;
- impression ;
- ouverture app e-mail ;
- ouverture app SMS ;
- automatisation seulement avec provider compatible.

Le coût technique, le coût supporté par le commerçant et le prix facturé par MANSA sont des dimensions séparées.

## 35. API minimale

Exemples :

- `POST /quotes` ;
- `GET /quotes/:id` ;
- `POST /quotes/:id/send` ;
- `POST /quotes/:id/accept` ;
- `POST /quotes/:id/convert` ;
- `POST /invoices` ;
- `GET /invoices/:id` ;
- `POST /invoices/:id/issue` ;
- `POST /invoices/:id/send` ;
- `POST /invoices/:id/payment-request` ;
- `GET /invoices/:id/payments` ;
- `POST /invoices/:id/credit-notes` ;
- `GET /receipts/:id` ;
- `GET /receipts/:id/pdf` ;
- `POST /receipts/:id/share-intent` ;
- `POST /receipts/:id/duplicate` ;
- `GET /customer-portal/documents/:token` ;
- `POST /invoice-batches` ;
- `GET /invoice-batches/:id`.

Toutes les mutations sensibles exigent idempotency key lorsque nécessaire.

## 36. Événements et webhooks

Au minimum :

- `quote.created` ;
- `quote.sent` ;
- `quote.viewed` ;
- `quote.accepted` ;
- `quote.converted` ;
- `invoice.created` ;
- `invoice.issued` ;
- `invoice.sent` ;
- `invoice.viewed` ;
- `invoice.partially_paid` ;
- `invoice.paid` ;
- `invoice.overdue` ;
- `invoice.cancelled` ;
- `credit_note.created` ;
- `credit_note.issued` ;
- `receipt.issued` ;
- `receipt.delivered` ;
- `receipt.refund_issued` ;
- `document.delivery_failed`.

Les webhooks sont signés, versionnés, idempotents côté consommateur, tolérants à l'ordre des événements et sans fuite de données sensibles.

## 37. Permissions et maker-checker

Les permissions doivent distinguer au minimum :

- voir ;
- créer devis ;
- accepter/convertir ;
- créer brouillon facture ;
- émettre facture ;
- envoyer ;
- annuler ;
- créer avoir ;
- rembourser ;
- modifier taxe/règle ;
- gérer séquence ;
- exporter ;
- gérer provider ;
- gérer template ;
- write-off.

Une grosse remise, facture, annulation, avoir, remboursement, write-off ou modification de configuration peut exiger une double validation selon seuil.

## 38. Capability, Entitlement, Subscription et Pricing

Moteurs séparés :

- `Capability Engine` : possibilité technique/opérationnelle/légale/partenaire ;
- `Entitlement Engine` : droit d'usage ;
- `Subscription/Billing Engine` : abonnement actif et cycle commercial ;
- `Pricing Engine` : prix et unités facturables.

MANSA Control doit administrer notamment :

`Invoices`, `Quotes`, `ProForma`, `RecurringInvoices`, `PartialPayments`, `AutomaticReminders`, `Receipts`, `QRReceipt`, `AutoReceipt`, `SupplierInvoices`, `OCR`, `AccountingExport`, `InvoiceAPI`, `BulkInvoicing`, `DocumentBuilder`, `BYOPEmail`, `BYOPSMS`, `ManagedEmail`, `ManagedSMS`.

Chaque fonctionnalité peut être ON/OFF, visible/hidden, incluse dans un plan, add-on, quota, usage-based, promo, custom contract, pays, segment, surface, organisation, commerce, version, partenaire et période. L'enforcement est serveur et la propagation doit être quasi immédiate.

Les noms `Starter`, `Pro`, `Business` ne sont que des exemples de configuration, jamais des constantes produit obligatoires.

## 39. Offline

Le mode offline peut permettre :

- brouillon devis ;
- brouillon facture ;
- saisies non sensibles ;
- consultation de documents cachés localement selon policy.

Il ne doit pas :

- émettre une facture fiscale finale sans autorité requise ;
- attribuer une séquence finale conflictuelle ;
- marquer un paiement électronique `PAID` sans confirmation ;
- produire un reçu de paiement final trompeur.

Au reconnect : synchronisation idempotente, détection de conflits, reconciliation et audit.

## 40. Dashboard Finance Commerce

Indicateurs :

- chiffre d'affaires facturé ;
- encaissé ;
- restant dû ;
- overdue ;
- aging ;
- délai moyen de paiement ;
- remboursements ;
- avoirs ;
- paiements partiels ;
- performance des relances ;
- cashflow forecast présenté explicitement comme estimation.

Filtres : période, établissement, entité, devise, client et statut.

Alertes possibles : facture importante en retard, doublon suspect, avoirs excessifs, remises inhabituelles, changement de séquence, rapprochement non résolu.

## 41. Observabilité

Métriques :

- documents créés/émis ;
- valeur facturée/encaissée ;
- délai de paiement ;
- overdue ;
- avoirs/remboursements ;
- PDF errors ;
- provider delivery errors ;
- reconciliation errors ;
- duplicate prevention ;
- idempotency collisions ;
- batch failures ;
- public-link abuse/rate-limit events.

Aucune donnée personnelle ou financière sensible inutile ne doit être envoyée dans les métriques.

## 42. Sécurité et confidentialité

Exigences :

- isolation tenant stricte ;
- RBAC + ABAC ;
- chiffrement ;
- secrets en vault ;
- URLs signées/tokens opaques ;
- anti-rejeu ;
- rate limiting ;
- audit immuable ;
- minimisation des données ;
- consentement/preferences pour communications marketing ou non nécessaires ;
- scanning malware ;
- redaction des exports selon permission ;
- séparation environnement Démo/Recette/Production.

## 43. Tests minimum

- numérotation concurrente ;
- idempotence ;
- calcul totaux/remises/taxes ;
- snapshots fiscaux ;
- paiement partiel et multi-paiement ;
- trop-perçu/crédit client ;
- devis -> facture ;
- avoir/remboursement séparés ;
- génération reçu uniquement après confirmation ;
- QR token security ;
- duplicata reçu ;
- portail public anti-guessing ;
- BYOP secrets/rotation ;
- managed provider OFF au lancement ;
- manual email/SMS intents ;
- permissions et maker-checker ;
- multi-tenant ;
- multi-entité/site ;
- PDF ;
- bulk invoicing partial failure/retry ;
- webhooks out-of-order ;
- reconciliation ;
- offline conflict/reconnect ;
- tests pays/capability/entitlement.

## 44. Critères d'acceptation

Le moteur est prêt lorsque :

1. une vente confirmée peut produire un reçu fidèle au statut financier ;
2. le client peut obtenir le reçu sans compte MANSA via QR/lien sécurisé lorsque autorisé ;
3. les actions manuelles e-mail/SMS peuvent fonctionner sans provider MANSA payant ;
4. l'automatisation ne s'active qu'avec un provider automatisable ;
5. BYOP protège credentials et tenant isolation ;
6. les Managed Providers restent désactivables et tarifables depuis Control ;
7. devis, facture, avoir, reçu et preuve de paiement restent juridiquement distincts ;
8. une facture émise devient immuable ;
9. les paiements partiels, multi-paiements, avoirs et rapprochements sont cohérents ;
10. les séquences restent uniques même en concurrence ;
11. le moteur est partagé entre Commerce, TPE/POS, Client, Web et API ;
12. les règles pays et taxes sont versionnées et configurables ;
13. les capabilities/entitlements/pricing/subscriptions sont administrables sans recoder ;
14. aucun secret ni donnée carte interdite n'est exposé ;
15. les opérations offline ne produisent pas de faux état financier final ;
16. toutes les actions sensibles sont auditées ;
17. les exports et API respectent permissions et isolation ;
18. les tests de sécurité, concurrence, paiement et multi-tenant sont verts avant production.
