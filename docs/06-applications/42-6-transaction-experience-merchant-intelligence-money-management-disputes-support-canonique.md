# 42.6 — Transaction Experience, Merchant Intelligence, Money Management, Disputes & Support — Canonique

> Statut : **SPECIFIED / DOCUMENTED**. Ce document ne constitue pas une preuve d’implémentation.

## 1. Objet et frontières d’autorité

Ce canon définit l’expérience transactionnelle premium de l’application Client MANSA et les capacités transverses de Merchant Intelligence, Money Management, aide contextuelle, Case Management, remboursements et litiges.

Il complète, sans les dupliquer, les domaines autoritatifs existants : Payments/Ledger, Merchant Enrichment, Subscription Intelligence, Tracking, Reconciliation, Pricing, Notifications, Hub, Case Management, Orders/Bookings et services pays/provider. Le Ledger et les domaines source restent autoritatifs pour les montants, statuts, frais, règlements et écritures financières. Les vues client, indexes de recherche, catégories UX, insights, tags et splits analytiques sont des projections dérivées.

Principes obligatoires :

- aucune application ne recalcule un solde officiel ni ne corrige une écriture financière hors workflow autorisé ;
- aucune capacité provider/issuer/scheme n’est prétendue si elle n’est pas réellement disponible ;
- aucune donnée PAN/CVV n’est exposée dans ces modules ; token/référence uniquement ;
- toute opération incertaine reste explicitement incertaine jusqu’à confirmation/réconciliation ;
- progressive disclosure : les éléments essentiels sont visibles immédiatement, les détails techniques restent repliés ;
- toutes les décisions automatisées ou insights non essentiels doivent être explicables et désactivables.

---

## 2. Fiche transaction premium

### 2.1 Hero transaction

La fiche principale doit afficher en priorité :

- logo/monogramme marchand fiable ; fallback déterministe si identité non résolue ;
- merchant display name enrichi, avec descriptor brut disponible dans les détails ;
- montant principal très lisible ;
- montant original + devise si différent du montant débité ;
- date et heure locales avec timezone correcte ;
- compte, wallet, carte masquée ou source de paiement utilisée ;
- catégorie UX ;
- statut normalisé ;
- frais et FX réellement appliqués lorsqu’ils sont disponibles ;
- référence utilisateur ;
- points/cashback acquis, pending, reversed ou non éligibles ;
- reçu/justificatif lié ;
- total dépensé chez ce commerçant lorsque le merchant mapping est suffisamment fiable.

Le menu `•••` regroupe les actions secondaires afin d’éviter une liste permanente de boutons : ajouter note, tag, télécharger/exporter, masquer dans certaines vues si policy, signaler problème, ouvrir détails techniques, gérer contrôle marchand si supporté.

### 2.2 Détails techniques repliés

Le panneau technique peut contenir selon rail :

- transaction ID MANSA ;
- provider/payment intent/reference ;
- correlation ID ;
- network reference ;
- auth/capture references ;
- MCC brut ;
- descriptor brut ;
- terminal/store ID si fiable ;
- issuer/provider status brut ;
- created/authorized/captured/completed timestamps ;
- idempotency key ou clé de corrélation non sensible ;
- données de rapprochement utiles au support, sans secret.

---

## 3. États et cycle transactionnel

Le modèle UX doit pouvoir représenter au minimum :

`PENDING`, `AUTHORIZED`, `CAPTURED`, `COMPLETED`, `DECLINED`, `FAILED`, `REVERSED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `DISPUTED`, `CHARGEBACK`, `UNKNOWN`.

Un provider peut fournir des états plus fins ; ils sont conservés dans le domaine source et mappés vers un état UX sans forcer tous les rails dans une machine d’état artificiellement identique.

La timeline doit expliquer les transitions pertinentes, par exemple :

`Autorisation -> Capture -> Comptabilisation -> Remboursement partiel`.

Règles :

- `UNKNOWN` n’est jamais rendu comme succès ;
- un timeout client ne déclenche pas naïvement un nouveau débit ;
- duplicate webhook/event = traitement idempotent ;
- toute reprise s’appuie sur correlation/provider refs et reconciliation ;
- pending trop long déclenche récupération d’état ou alerte, pas une supposition.

---

## 4. Fiche adaptative selon le rail

La même ressource transactionnelle est rendue différemment selon le type réel de paiement.

### Carte / TPE

Afficher commerçant, établissement, terminal si fiable, carte utilisée, MCC/catégorie UX, autorisation/capture, reçu et éventuels contrôles issuer/provider.

### QR

Afficher marchand, boutique, type/ID de QR non sensible, référence, statut, frais et preuve.

### Mobile Money

Afficher opérateur, numéro masqué, frais, ref opérateur, statut et détails de réconciliation autorisés.

### Agent cash-in / cash-out

Afficher agent/point, montant, commission, référence, statut, preuve/reçu et éventuelle localisation vérifiée.

### Transfert MANSA

Afficher destinataire, statut, message, référence, frais et timeline de crédit.

### État / administration

Afficher organisme, nature du paiement, référence administrative, reçu/justificatif officiel et statut de domaine public concerné.

### Marketplace / voyage / booking

Afficher provider réel, order/booking ref, état fulfillment/tracking lorsque disponible et lien vers le domaine autoritatif. La fiche transaction n’invente pas l’état d’une commande ou réservation.

---

## 5. Merchant Intelligence et profil commerçant

Depuis une transaction enrichie, l’utilisateur peut ouvrir le profil du commerçant lorsque la résolution d’identité est suffisamment fiable.

Le profil peut montrer :

- historique de toutes les dépenses chez ce commerçant ;
- total cumulé ;
- mois en cours ;
- année ;
- moyenne par transaction ;
- fréquence ;
- dernière transaction ;
- catégorie ;
- pays/ville/établissement si fiable ;
- abonnement détecté/connected associé ;
- impact sur budget ;
- lien vers fiche Hub vérifiée si mapping confirmé.

Actions capability-gated possibles : voir commerce, itinéraire, contacter, recommander, fidélité, promo, commander à nouveau, voir reçus, ouvrir abonnement, etc. Une action absente du provider ou du Hub n’est pas affichée.

### 5.1 Merchant identity et corrections

Le système conserve la différence entre :

- descriptor brut ;
- MCC ;
- merchant alias ;
- merchant canonical entity ;
- établissement/store ;
- fiche Hub vérifiée.

Les corrections utilisateur ne réécrivent pas silencieusement l’historique autoritatif. Elles alimentent un mapping dérivé versionné et peuvent être soumises à review si elles modifient une résolution globale.

Un même nom dans deux pays n’implique jamais le même commerce.

---

## 6. Blocage futur d’un commerçant

Lorsque le programme carte/provider/issuer supporte réellement un contrôle applicable avant autorisation, MANSA peut exposer `MerchantControlRule` ou équivalent.

Capacités possibles :

- bloquer un merchant canonique ;
- merchant group ;
- catégorie/MCC si provider le permet ;
- scope carte ou wallet précis ;
- date de début/fin ;
- déblocage explicite.

Garde-fous :

- confirmation forte avant activation ;
- message clair sur limites du contrôle ;
- refunds/reversals ne doivent pas être bloqués par défaut ;
- exceptions pour transactions nécessaires au règlement d’une opération antérieure ;
- journal d’audit ;
- anti-abus et rate limits ;
- aucun texte du type « ce marchand ne pourra jamais vous débiter » si le processor ne garantit pas cette capacité.

Si la capacité n’existe pas, l’UI affiche éventuellement une aide alternative, jamais un faux bouton fonctionnel.

---

## 7. Reçus, justificatifs et preuves

MANSA distingue strictement :

- reçu marchand ;
- justificatif importé par l’utilisateur ;
- reçu MANSA ;
- preuve financière officielle ;
- justificatif administratif ;
- facture liée à Order/Booking.

Fonctions :

- télécharger un PDF/relevé autorisé ;
- ajouter une note personnelle ;
- photo/import d’un reçu ;
- liaison automatique Order/Receipt pour commerce MANSA intégré ;
- recherche et export ;
- politique de rétention ;
- chiffrement et ownership ;
- antivirus/malware scan des pièces jointes ;
- OCR/extraction uniquement si ce capability est déjà validé/supporté dans le socle ; sinon conserver le document sans prétendre l’extraire.

### 7.1 Receipt matching

Pour un reçu importé, proposer un score de matching basé sur merchant/date/montant/devise et autres signaux autorisés.

- confiance forte + correspondance unique : proposition auto-liée mais réversible ;
- confiance moyenne : demander confirmation ;
- faible confiance ou plusieurs candidats : ne jamais rattacher automatiquement ;
- conservation du score, version du matcher et raison du match pour audit/debug ;
- un document sensible mal apparié ne doit pas devenir visible depuis une autre transaction.

---

## 8. Catégorisation et splits analytiques

La catégorisation comprend :

- MCC brut du rail ;
- catégorie UX MANSA ;
- règles versionnées ;
- correction utilisateur ;
- catégories personnalisées/tags ;
- split multi-catégories d’une même transaction.

Exemple : achat supermarché 45 000 FCFA réparti analytiquement en alimentation 25 000, maison 12 000, loisirs 8 000.

Contraintes :

- un split analytique ne crée aucune écriture financière ;
- la somme des splits doit égaler la base analysée ;
- versionner les corrections ;
- recalcul de budget dérivé après split, sans modifier le Ledger ;
- afficher la provenance de catégorie : auto, utilisateur, merchant rule, receipt matching.

---

## 9. Money Management

### 9.1 Analyses

Vues possibles :

- dépenses par mois ;
- catégorie ;
- marchand ;
- pays ;
- moyen de paiement ;
- récurrent vs ponctuel ;
- évolution vs période précédente.

### 9.2 Budgets

Budgets mensuels par catégorie, marchand, tag ou groupe, avec :

- dépensé ;
- restant ;
- impact de la transaction courante ;
- alertes seuils ;
- carry-over uniquement si règle explicitement configurée ;
- exclusions personnalisées si policy.

### 9.3 Coffres / objectifs

Les objectifs et coffres existants peuvent recevoir des règles de contribution. La répartition automatique du salaire n’est activée que si cohérente avec le canon bancaire existant et avec consentement explicite.

### 9.4 Confidentialité

Les analyses ne sont visibles qu’au propriétaire autorisé. Aucune donnée de profil de dépense n’est fournie au marchand ou à un tiers sans base légale, finalité explicite et consentement lorsque requis.

---

## 10. Split / partage de dépense entre personnes

Supporter :

- parts égales ;
- montants personnalisés ;
- pourcentage ;
- plusieurs personnes ;
- contacts MANSA ;
- groupes voyage/famille/coloc ;
- suivi payé / doit payer ;
- rappels ;
- clôture manuelle ou automatique.

Le split social ne change pas la transaction originale. Il crée des obligations/demandes séparées.

Pour un non-utilisateur MANSA, lien/QR uniquement si un rail et un parcours public existants le permettent réellement. Sinon, proposer partage d’information sans prétendre collecter le paiement.

Obligatoire : idempotence, anti-double-demande, prévention de rappel abusif, permissions groupe, statut clair `REQUESTED / PARTIALLY_PAID / PAID / CANCELLED / EXPIRED`.

---

## 11. Abonnements et paiements récurrents

Réutiliser le canon Subscription Intelligence existant. Ne pas recréer un moteur concurrent.

La fiche transaction peut afficher :

- abonnement lié/détecté ;
- prochaine échéance estimée ;
- évolution de prix observée ;
- fréquence ;
- statut connected vs detected ;
- merchant aliases ;
- signaux MIT/CIT/credential-on-file lorsque réellement fournis par provider ;
- lien vers gestion/annulation lorsque capability connected le permet.

Un abonnement « probablement oublié » reste un insight, pas une preuve.

---

## 12. Smart Insights

Insights autorisés à titre informatif :

- « Vous avez dépensé plus que d’habitude chez X » ;
- « Paiement en double probable » ;
- « Abonnement probablement oublié » ;
- « Remboursement attendu » ;
- « Budget presque atteint » ;
- « Cette transaction est inhabituelle pour vos habitudes ».

Règles :

- explication disponible ;
- ton non accusatoire ;
- seuils configurables ;
- désactivation possible pour insights non essentiels ;
- aucun blocage financier ni dispute auto sur un simple signal ;
- modèles/version de règles auditables ;
- protection contre leakage de données sensibles.

---

## 13. Recherche et Activity

Recherche universelle par :

- merchant display name ;
- descriptor ;
- catégorie ;
- note ;
- tag ;
- montant/range ;
- date/période ;
- pays ;
- statut ;
- abonnement ;
- rail/type ;
- carte/source ;
- présence reçu ;
- dispute/case.

Index de recherche = dérivé, reconstruit à partir des sources autoritatives. Il ne devient jamais source comptable.

---

## 14. Aide contextuelle depuis une transaction

CTA principal : `Un problème avec ce paiement ?`

Les motifs dépendent du rail et du contexte :

- paiement non reconnu ;
- montant incorrect ;
- paiement en double ;
- commerçant non livré ;
- service non fourni ;
- retrait agent non reçu ;
- transfert non crédité ;
- QR mauvais commerçant ;
- frais incorrects ;
- remboursement absent ;
- référence administrative incorrecte ;
- paiement carte refusé mais montant réservé ;
- cash-out incomplet ;
- booking/order non exécuté.

Le formulaire est prérempli avec transaction/order/booking/payment/provider/device refs autorisées afin d’éviter la ressaisie.

---

## 15. Case Management et support

Chaque signalement ouvre ou lie un `Case` existant.

Le case contient :

- motif ;
- refs autorisées ;
- preuves/photos/docs ;
- timeline ;
- messages ;
- owner/queue ;
- SLA ;
- statut ;
- escalade ;
- notifications ;
- résolution ;
- lien vers refund/reversal/chargeback workflow lorsque applicable.

Exemple de statuts : `OPEN`, `NEEDS_INFO`, `IN_REVIEW`, `WAITING_PROVIDER`, `RESOLVED`, `REJECTED`, `CLOSED`.

Le support ne modifie jamais directement un solde par un bouton libre. Toute compensation, refund, reversal ou adjustment utilise un workflow financier autorisé, avec double contrôle lorsque requis.

---

## 16. Refund expectation tracker

États normalisés possibles :

`REQUESTED`, `APPROVED`, `INITIATED`, `PROCESSING`, `REFUNDED`, `FAILED`, `UNKNOWN`.

Exigences :

- distinguer approval et crédit effectif ;
- date estimée seulement si provider la fournit ou si un SLA explicite est applicable ;
- alerte si délai dépassé ;
- partial refunds supportés ;
- rapprochement avec écriture crédit réelle ;
- pas de « remboursement reçu » avant confirmation ledger/reconciliation.

---

## 17. Dispute / chargeback

Workflow dépendant de l’issuer, scheme et provider.

Doit supporter si disponible :

- type de dispute ;
- preuves ;
- deadlines ;
- soumission ;
- demandes complémentaires ;
- étapes scheme/provider ;
- résultat ;
- partial/provisional credit seulement si réellement supporté ;
- reversal de provisional credit si décision défavorable ;
- audit complet.

Aucune promesse de remboursement instantané.

---

## 18. FX et frais

Afficher, lorsque disponibles :

- montant original ;
- devise originale ;
- montant débité ;
- devise du compte ;
- taux appliqué ;
- frais MANSA ;
- frais provider/rail séparés si connus ;
- distinction `ESTIMATED` vs `FINAL`.

Ne jamais inventer un taux final à partir d’une approximation UI. Le Ledger/Pricing/Provider reste autoritatif.

---

## 19. Détection de doublons et états incertains

Le moteur peut produire un `DuplicateSignal` avec score et explication à partir de merchant, amount, timing, provider refs et autres signaux autorisés.

- un signal ne fusionne jamais deux transactions financières ;
- duplicate webhook = idempotence technique ;
- duplicate payment probable = insight séparé ;
- `UNKNOWN` recovery via provider polling/webhook/reconciliation ;
- pas de retry de débit sans idempotency/correlation sûre.

---

## 20. Notes, tags, privacy et masquage visuel

L’utilisateur peut ajouter notes et tags personnels.

Une policy peut autoriser le masquage d’une transaction dans certaines vues secondaires ou analyses, mais jamais la suppression de l’historique financier réglementaire.

Les exports doivent respecter :

- ownership ;
- périmètre demandé ;
- timezone ;
- devise ;
- masquage des secrets ;
- rétention ;
- droit applicable.

---

## 21. Modèles conceptuels

Réutiliser les modèles existants ; n’ajouter un objet que si aucun owner canonique n’existe.

Concepts transverses possibles :

- `TransactionView` / projection ;
- `MerchantIdentity` ;
- `MerchantAlias` ;
- `MerchantLocation` ;
- `MerchantControlRule` ;
- `TransactionCategoryAssignment` ;
- `TransactionCategorySplit` ;
- `UserTransactionNote` ;
- `UserTransactionTag` ;
- `ReceiptAttachment` ;
- `ReceiptMatchCandidate` ;
- `ExpenseShare` / `ExpenseShareParticipant` ;
- `BudgetImpact` projection ;
- `InsightSignal` ;
- `RefundExpectation` ;
- `CaseLink` ;
- `DuplicateSignal` ;
- `SearchDocument` dérivé.

Chaque objet doit porter ownership, timestamps, version, source et audit fields adaptés.

---

## 22. API / événements conceptuels

APIs possibles, selon architecture existante :

- `GET /transactions/{id}` ;
- `GET /transactions/{id}/timeline` ;
- `GET /transactions/{id}/merchant` ;
- `POST /transactions/{id}/notes` ;
- `POST /transactions/{id}/tags` ;
- `POST /transactions/{id}/category-splits` ;
- `POST /transactions/{id}/receipts` ;
- `POST /transactions/{id}/shares` ;
- `POST /transactions/{id}/support-cases` ;
- `GET /merchants/{id}/spend-profile` ;
- `POST /merchant-controls` si capability provider ;
- `DELETE /merchant-controls/{id}` ou désactivation explicite ;
- `GET /search/activity`.

Événements possibles :

- `transaction.status.changed` ;
- `transaction.enrichment.updated` ;
- `transaction.category.updated` ;
- `transaction.receipt.attached` ;
- `transaction.receipt.match.proposed` ;
- `transaction.receipt.match.confirmed` ;
- `transaction.duplicate.signal.created` ;
- `transaction.insight.created` ;
- `expense.share.created` ;
- `expense.share.paid` ;
- `merchant.control.enabled` / `disabled` ;
- `refund.status.changed` ;
- `dispute.status.changed` ;
- `case.created` / `case.status.changed`.

Tous les handlers financiers doivent être idempotents.

---

## 23. Security / privacy

Exigences minimales :

- PAN/CVV interdits ;
- token/reference uniquement ;
- RBAC + ABAC ;
- ownership checks systématiques ;
- tenant/legal-entity isolation ;
- secrets en Vault ;
- logs redacted ;
- anti-enumeration sur IDs/références ;
- attachments scannés ;
- URLs signées courtes pour pièces jointes ;
- audit immuable des changements sensibles ;
- rétention par type de document/pays ;
- chiffrement transit/repos ;
- consentement explicite pour fonctionnalités d’analyse optionnelles lorsque requis.

---

## 24. International / multi-country

Le moteur doit respecter :

- MCC et merchant descriptors internationaux ;
- Unicode ;
- fuseaux horaires ;
- devises et minor units ;
- formats d’adresse ;
- providers différents ;
- règles pays ;
- legal entity ;
- normes de dispute locales/scheme ;
- localisation de données lorsque requise.

Ne jamais fusionner deux merchants sur le nom seul.

---

## 25. Control — workspace Transaction Experience / Merchant Intelligence

Le back-office Control doit agréger :

- mappings merchant à faible confiance ;
- unresolved merchants ;
- user corrections ;
- duplicate alerts ;
- recurring/subscription accuracy ;
- receipt matching exceptions ;
- provider data quality ;
- disputes ;
- case queues ;
- refund SLA breaches ;
- merchant-control capability state ;
- thresholds d’insights ;
- feature flags ;
- rollback de mappings dérivés ;
- audit des corrections.

KPIs utiles : merchant resolution rate, correction rate, duplicate false-positive rate, recurring precision, receipt match confirmation rate, dispute aging, refund SLA breach rate, search latency, case first-response time.

Aucune action Control ne doit produire une écriture comptable hors workflow financier autorisé.

---

## 26. UX / design system

Objectif : expérience premium, calme, moderne, non surchargée.

Règles :

- progressive disclosure ;
- grandes zones tactiles ;
- montant/statut prioritaires ;
- détails techniques repliés ;
- actions secondaires sous `•••` ;
- dark/light ;
- VoiceOver/TalkBack ;
- Dynamic Type ;
- contraste ;
- motion reduction ;
- low-network ;
- offline cached detail marqué comme potentiellement non final ;
- skeletons plutôt que faux contenu ;
- provider outage rendu explicitement sans casser l’historique local.

L’inspiration de produits externes reste fonctionnelle ; aucun clonage visuel pixel-perfect.

---

## 27. Tests d’acceptation minimum

1. Transaction externe avec descriptor brut puis merchant name enrichi sans modifier la transaction source.
2. Transaction MANSA avec Order/Receipt automatiquement lié.
3. `PENDING -> COMPLETED` après webhook, sans doublon après répétition du webhook.
4. Timeout client puis recovery via correlation ID sans second débit.
5. Partial refund correctement rendu et rapproché.
6. FX : original amount, debited amount, final rate/frais disponibles, distinction estimated/final.
7. Split multi-catégories dont somme exacte = transaction analysée, Ledger inchangé.
8. Ajout/modification note et tags avec ownership.
9. Split expense égal, custom, pourcentage, idempotent.
10. Profil merchant avec total/fréquence/dernière transaction et store fiable.
11. Merchant block capability ON : création, confirmation, audit, déblocage, refunds autorisés.
12. Merchant block capability OFF : aucun faux contrôle actif.
13. Motifs d’aide différents carte vs QR vs agent vs transfert vs administration.
14. Création Case préremplie avec refs autorisées, pièces jointes et SLA.
15. Refund tracker : `APPROVED` ne devient pas `REFUNDED` avant crédit réel.
16. Dispute workflow provider-dependent avec preuves/deadlines.
17. Receipt matching ambigu : demande confirmation, aucun auto-link faible confiance.
18. Correction merchant mapping versionnée puis rollback Control.
19. Privacy isolation entre deux utilisateurs/tenants.
20. Recherche par merchant, descriptor, catégorie, note, montant, date, statut, rail.
21. Offline cached detail : lecture possible avec badge de fraîcheur, aucune mutation financière silencieuse.
22. Provider outage : graceful degradation et statut non inventé.
23. Duplicate payment signal n’écrase/fusionne aucune transaction.
24. Subscription detected vs connected correctement différencié.
25. Smart insight explicable et désactivable.
26. International : même nom marchand dans deux pays reste deux entités tant que mapping non confirmé.

---

## 28. Critère de complétude

Ce lot reste **SPECIFIED / DOCUMENTED** tant qu’aucune preuve de code, migration, endpoint, tests exécutés et wiring applicatif n’a été vérifiée. Une future implémentation devra réutiliser les owners canoniques existants et éviter toute nouvelle source de vérité concurrente pour Ledger, Payments, Merchant Enrichment, Subscription Intelligence, Case Management, Orders/Bookings, Pricing, Notifications et Reconciliation.
