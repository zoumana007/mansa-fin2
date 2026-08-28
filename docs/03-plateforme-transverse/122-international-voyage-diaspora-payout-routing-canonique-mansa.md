# 122 — International, voyage, diaspora et payout routing canonique MANSA

## 1. Objet

Ce document complète, sans remplacer ni dupliquer, les référentiels existants sur les transferts internationaux, le change, l’Open Banking, les paiements, les cartes, les agents, le pricing, le ledger, la réconciliation, la conformité et l’expérience Client.

Il ferme les lacunes d’orchestration encore présentes entre ces briques afin de définir un parcours réellement exploitable pour :

- MANSA → MANSA transfrontalier lorsque juridiquement et techniquement disponible ;
- transfert vers compte bancaire ;
- transfert vers wallet ou Mobile Money ;
- retrait / remise en espèces via réseau autorisé de cash pickup ;
- usage diaspora/famille ;
- paiements et retraits pendant un voyage ;
- choix dynamique entre plusieurs fournisseurs ;
- disponibilité par pays, corridor, devise, rail et fournisseur ;
- cotation FX + frais + délai avant confirmation ;
- suivi, retour, remboursement, réconciliation et support de bout en bout.

Le document `100-transferts-internationaux-fx-mansa.md` reste la référence pour le moteur cross-border/FX de base. Le présent document ajoute la couche de **serviceability, delivery rails, routing multi-provider, expérience diaspora/voyage et contrats d’exécution**.

---

## 2. Principes non négociables

1. Aucune capacité internationale n’est supposée disponible par défaut.
2. Chaque pays, corridor, devise, rail et fournisseur est activé explicitement par configuration versionnée.
3. Le client voit avant confirmation le montant débité, les frais, le taux, le montant reçu estimé ou garanti selon le contrat, la devise finale et le délai estimé.
4. Les frais ne sont jamais codés en dur dans l’application : ils proviennent du Pricing & Commission Engine central.
5. Les conversions financières utilisent un quote FX sourcé, horodaté et expirant.
6. Le Ledger reste la source financière de vérité pour les fonds MANSA.
7. Un timeout partenaire n’est jamais traité comme échec définitif sans interrogation de statut ou réconciliation.
8. Le routage fournisseur est explicable et auditable.
9. La disponibilité réelle d’un service doit être vérifiée avant l’affichage d’un CTA exécutable.
10. Les exigences KYC/KYB, sanctions, AML/CFT, limites et restrictions pays/corridor s’appliquent avant soumission.
11. Les parcours Client ne modifient pas l’architecture de navigation déjà décidée : `Virements` porte les transferts internationaux/diaspora ; `Accueil` conserve `Analyse` puis `Carte` dans l’App Bar ; la sécurité reste dans Profil/Moi et les parcours contextuels existants.
12. Les données géographiques visibles dans `Accueil > Analyse` restent analytiques et proviennent de transactions réelles ; elles ne servent pas à inventer une localisation de paiement ou de bénéficiaire.

---

## 3. Domaines fonctionnels

Le périmètre est réparti en six domaines :

- `CrossBorderServiceability` : disponibilité pays/corridor/rail/fournisseur ;
- `CrossBorderQuote` : FX, frais, taxes, délai, montant reçu ;
- `PayoutOrchestration` : MANSA, banque, wallet/Mobile Money, cash pickup ;
- `ProviderRouting` : sélection et reprise multi-provider ;
- `DiasporaFamilyExperience` : bénéficiaires, récurrence, aide familiale et paiement direct optionnel de facture/service ;
- `TravelExperience` : cartes, paiements, retraits, devises, disponibilité et analytics pendant un voyage.

---

## 4. Catalogue de disponibilité et serviceability

### 4.1 Entité `CrossBorderCapability`

Champs recommandés :

- `id` ;
- `sourceCountry` ;
- `destinationCountry` ;
- `sourceCurrency` ;
- `destinationCurrency` ;
- `railType` ;
- `customerSegment` ;
- `kycLevelRequired` ;
- `providerIds[]` ;
- `minAmountMinor` ;
- `maxAmountMinor` ;
- `dailyLimitMinor?` ;
- `monthlyLimitMinor?` ;
- `cutoffPolicyId?` ;
- `pricingPolicyId` ;
- `compliancePolicyId` ;
- `status` ;
- `effectiveFrom` ;
- `effectiveTo?` ;
- `featureFlagKey` ;
- `version`.

### 4.2 Rails normalisés

```text
MANSA_INTERNAL
BANK_ACCOUNT
MOBILE_MONEY
EXTERNAL_WALLET
CASH_PICKUP
CARD_TO_CARD_IF_LEGALLY_SUPPORTED
BILLER_DIRECT_PAYMENT
OTHER_APPROVED
```

Aucun rail ne doit être exposé uniquement parce qu’un écran existe. Le backend retourne seulement les rails réellement éligibles dans le contexte courant.

### 4.3 Résultat de serviceability

Le moteur retourne pour chaque option :

- disponible / indisponible / temporairement indisponible ;
- raison client-safe ;
- KYC requis ;
- devise(s) ;
- montant minimum/maximum ;
- délai estimé ;
- fournisseurs candidats ;
- horaires/cutoff ;
- nécessité éventuelle d’une information supplémentaire sur le bénéficiaire.

---

## 5. Expérience Client — Virements > International / Diaspora

Le parcours canonique est :

```text
Choisir destination
→ Choisir ou créer bénéficiaire
→ Choisir mode de réception
→ Saisir montant envoyé ou montant à recevoir
→ Vérifier serviceability
→ Obtenir quote FX + pricing
→ Afficher comparaison des options réellement disponibles
→ Collecter informations complémentaires si nécessaires
→ Contrôles conformité/risque
→ Confirmation
→ Réservation/débit
→ Soumission
→ Suivi
→ Livraison / retour / remboursement
```

### 5.1 Comparaison des options

Lorsque plusieurs rails ou fournisseurs sont disponibles, l’interface peut comparer :

- montant reçu ;
- frais totaux ;
- taux FX ;
- délai estimé ;
- mode de réception ;
- horaires / disponibilité ;
- éventuelle action requise du bénéficiaire.

Le classement par défaut est produit par une politique administrable. Il ne doit pas être présenté comme « meilleur » sans critère explicite.

### 5.2 Bénéficiaire

Le bénéficiaire conserve : identité, pays, relation éventuelle, coordonnées, compte/IBAN, wallet/Mobile Money, réseau cash pickup préféré, statut de vérification, historique de rails utilisés et consentements nécessaires.

Un bénéficiaire peut disposer de plusieurs destinations de paiement sans créer plusieurs personnes dupliquées.

---

## 6. MANSA → MANSA transfrontalier

Lorsque les deux utilisateurs MANSA sont dans des juridictions/corridors compatibles, le transfert peut utiliser le rail `MANSA_INTERNAL`.

Il doit néanmoins vérifier :

- capacité cross-border active ;
- KYC des deux côtés selon besoin ;
- devise source/destination ;
- quote FX si conversion ;
- limites ;
- sanctions/AML/CFT ;
- pricing ;
- disponibilité de règlement/liquidité entre entités juridiques si plusieurs entités MANSA sont impliquées.

Le caractère « interne » ne supprime jamais les exigences réglementaires d’un transfert transfrontalier.

---

## 7. Payout bancaire

Pour `BANK_ACCOUNT` :

- valider format et propriété du compte lorsque le service existe ;
- stocker banque, pays, identifiant masqué, devise et nom attendu ;
- supporter statuts pending/accepted/settled/rejected/returned ;
- conserver référence partenaire et référence bancaire finale ;
- traiter les retours sans mutation de l’écriture d’origine.

Open Banking peut servir à vérifier un compte ou initier certains paiements lorsque les partenaires et licences le permettent, mais ne doit pas être confondu avec le rail de remise bancaire d’un transfert international.

---

## 8. Wallet / Mobile Money payout

Pour `MOBILE_MONEY` ou `EXTERNAL_WALLET` :

- opérateur/provider explicite ;
- numéro ou identifiant validé ;
- nom du titulaire si disponible ;
- réseau/pays ;
- devise ;
- limites opérateur ;
- statut temps réel ou asynchrone ;
- idempotence stricte ;
- webhook signé et dédupliqué ;
- procédure de statut inconnu ;
- réconciliation avec les rapports opérateur.

Un numéro valide n’implique pas que le wallet est actif ou éligible. La vérification doit utiliser les capacités du partenaire lorsque disponible.

---

## 9. Cash pickup

### 9.1 Modèle

`CashPickupInstruction` contient :

- transfert ;
- réseau/fournisseur ;
- pays ;
- ville/zone si nécessaire ;
- point de retrait optionnel ;
- bénéficiaire ;
- montant/devise ;
- code ou credential de retrait tokenisé ;
- durée de validité ;
- statut ;
- exigences d’identité ;
- tentatives ;
- timestamps ;
- preuve de remise ;
- références de réconciliation.

### 9.2 États

```text
CREATED
FUNDED
SUBMITTED
AVAILABLE_FOR_PICKUP
PARTIALLY_AVAILABLE_IF_SUPPORTED
PICKED_UP
EXPIRED
CANCEL_PENDING
CANCELLED
RETURN_PENDING
RETURNED
MANUAL_REVIEW
UNKNOWN
```

### 9.3 Sécurité

- ne jamais afficher le secret de retrait complet dans les logs ;
- limiter tentatives et réémissions ;
- vérifier identité selon contrat/réglementation ;
- notifier l’expéditeur des changements importants ;
- rendre la preuve de remise auditable ;
- empêcher double retrait par verrouillage/idempotence côté orchestration et contrôle partenaire.

---

## 10. Diaspora et famille

Le parcours diaspora vise l’aide régulière sans imposer artificiellement un usage des fonds.

Fonctions utiles :

- bénéficiaires favoris/famille ;
- transferts récurrents configurables ;
- rappel avant échéance ;
- estimation frais + FX avant chaque occurrence ;
- notification de réception ;
- historique par bénéficiaire ;
- limite volontaire de budget diaspora côté expéditeur ;
- partage de reçu ;
- suivi du statut jusqu’à livraison réelle.

### 10.1 Paiement direct optionnel

Lorsque l’expéditeur préfère payer directement un besoin précis et qu’un marchand, bailleur, école, opérateur ou biller est intégré, MANSA peut proposer `BILLER_DIRECT_PAYMENT` : facture, loyer, scolarité, énergie, santé, nourriture ou autre service autorisé.

Ce mécanisme doit être **optionnel**. Il ne transforme pas automatiquement tout transfert familial en argent bloqué ou fléché. L’utilisateur choisit entre transfert libre et paiement direct d’une facture/service disponible.

La transaction directe conserve : biller, facture/référence, bénéficiaire économique éventuel, montant, frais, preuve de paiement et statut final.

---

## 11. Voyage et usage international des cartes

Le domaine Voyage ne crée pas un nouveau bouton supérieur sur l’Accueil. Il s’intègre aux parcours Cartes, Finances/Analyse et Mansa+ lorsque des services partenaires de voyage existent.

### 11.1 Avant voyage

Afficher si disponible :

- statut de la carte pour paiements internationaux ;
- retraits internationaux activés/désactivés ;
- limites applicables ;
- devises supportées ;
- frais configurés ;
- disponibilité de sous-soldes multi-devises ;
- alertes de sécurité pertinentes ;
- accès support en cas de perte/vol.

Toute fonction de « déclaration de voyage » ne doit apparaître que si l’émetteur/partenaire en a réellement besoin.

### 11.2 Paiement à l’étranger

Le détail d’une transaction internationale doit conserver :

- montant/devise marchand ;
- montant/devise débitée ;
- taux appliqué ;
- type de conversion ;
- frais ;
- pays marchand fiable lorsqu’il existe ;
- statut ;
- carte utilisée ;
- référence.

### 11.3 Retrait international

Avant confirmation lorsque l’information est disponible, présenter frais MANSA, frais réseau/partenaire connus, conversion et limites. Les frais propres au DAB non connus à l’avance doivent être signalés comme pouvant s’ajouter.

### 11.4 Analyse géographique

Les paiements/retraits internationaux alimentent `Accueil > Analyse > carte du monde` avec la même logique déjà définie : agrégation réelle, données partielles explicites, drill-down, conservation du montant/devise source et conversion d’affichage séparée du Ledger.

---

## 12. Provider Routing Engine

### 12.1 Interface commune

Chaque adaptateur provider implémente au minimum :

```text
checkServiceability(request)
quote(request)
createTransfer(request)
getTransferStatus(providerTransferId)
cancelTransfer(providerTransferId)?
getPayoutLocations(query)?
verifyBeneficiary(request)?
health()
```

### 12.2 Critères de routage

- conformité ;
- corridor ;
- rail ;
- montant ;
- devise ;
- coût total ;
- taux reçu ;
- SLA ;
- disponibilité ;
- liquidité/préfinancement ;
- taux d’échec historique ;
- capacité de réconciliation ;
- contrat commercial ;
- restrictions temporaires.

La politique retourne `selectedProviderId`, `routingPolicyVersion`, `reasonCodes[]` et les candidats évalués de façon auditable.

### 12.3 Failover

Le failover n’est autorisé que **avant le point d’irrévocabilité** et si l’orchestrateur peut prouver qu’aucune instruction exécutable n’a déjà été acceptée par le premier provider.

En cas de `UNKNOWN`, pas de resoumission automatique à un autre provider tant que le statut n’est pas résolu.

---

## 13. Modèles d’orchestration

### `CrossBorderTransfer`

- `id` ;
- `senderId` ;
- `beneficiaryId` ;
- `sourceCountry` ;
- `destinationCountry` ;
- `sourceCurrency` ;
- `destinationCurrency` ;
- `sourceAmountMinor` ;
- `destinationAmountMinor` ;
- `railType` ;
- `fxQuoteId?` ;
- `pricingQuoteId` ;
- `providerId?` ;
- `providerTransferId?` ;
- `status` ;
- `complianceStatus` ;
- `routingPolicyVersion` ;
- `pricingSnapshot` ;
- `fxSnapshot?` ;
- `idempotencyKey` ;
- `createdAt` ;
- `updatedAt`.

### États canoniques

```text
DRAFT
SERVICEABLE
QUOTED
AWAITING_CONFIRMATION
COMPLIANCE_REVIEW
FUNDS_RESERVED
ROUTED
SUBMITTED
PROVIDER_PENDING
AVAILABLE_FOR_PICKUP
DELIVERED
UNKNOWN
FAILED
RETURN_PENDING
RETURNED
REFUND_PENDING
REFUNDED
CANCEL_PENDING
CANCELLED
MANUAL_REVIEW
```

Les sous-états propres à un rail sont mappés vers ces états sans perdre l’état brut partenaire dans les métadonnées d’audit.

---

## 14. Pricing, FX et transparence

Le prix final est composé à partir de deux moteurs distincts :

- FX Engine : taux, spread autorisé, expiration, devise source/destination ;
- Pricing & Commission Engine : frais client, taxes, commissions, coûts refacturés, promotions et version tarifaire.

`CrossBorderQuote` snapshotte :

- montant source ;
- montant destination ;
- taux de référence ;
- taux client ;
- spread ;
- frais ;
- taxes ;
- coût fournisseur estimé ;
- délai ;
- rail ;
- provider candidat/sélectionné ;
- expiration ;
- `pricingRuleVersionId` ;
- `fxQuoteId` ;
- hash logique.

Une nouvelle règle de frais ne modifie jamais une transaction déjà confirmée.

---

## 15. Ledger et settlement

Le Ledger distingue :

- principal ;
- réserve ;
- frais client ;
- taxes ;
- commission MANSA ;
- commission agent/partenaire ;
- coûts fournisseur estimés/confirmés ;
- FX source/destination ;
- comptes de clearing ;
- comptes de règlement ;
- retour ;
- remboursement ;
- ajustement.

Les comptes de règlement/provider ne sont jamais présentés comme soldes clients.

Un transfert `DELIVERED` ne peut être considéré financièrement clos que lorsque les écritures et éléments de settlement/reconciliation nécessaires sont cohérents selon la politique du rail.

---

## 16. Réconciliation

Réconciliation par lot et événementielle entre :

- transaction MANSA ;
- Ledger ;
- provider ;
- banque de règlement ;
- opérateur Mobile Money/wallet ;
- réseau cash pickup ;
- FX ;
- pricing ;
- commissions ;
- retours/remboursements.

Classes d’écarts : montant, devise, statut, référence, doublon, frais, commission, FX, date valeur, transfert absent, paiement provider absent, payout non remis, retour non comptabilisé.

Tout écart critique ouvre une exception opérationnelle avec propriétaire, SLA, preuves et journal d’audit.

---

## 17. API

```text
GET  /cross-border/serviceability
GET  /cross-border/rails
POST /cross-border/quotes
POST /cross-border/transfers
GET  /cross-border/transfers/:id
POST /cross-border/transfers/:id/cancel
GET  /cross-border/transfers/:id/timeline
GET  /cross-border/payout-locations
POST /cross-border/beneficiaries/verify
GET  /travel/card-readiness
GET  /travel/country-capabilities
```

Toute création sensible exige idempotency key, correlation ID et contexte d’autorisation.

---

## 18. Webhooks / événements

```text
cross_border.serviceability.changed
cross_border.quote.created
cross_border.quote.expired
cross_border.transfer.confirmed
cross_border.transfer.routed
cross_border.transfer.submitted
cross_border.transfer.unknown
cross_border.transfer.available_for_pickup
cross_border.transfer.delivered
cross_border.transfer.returned
cross_border.transfer.refunded
cross_border.corridor.suspended
cross_border.provider.degraded
travel.international_card_control.changed
```

Les webhooks externes sont signés, dédupliqués, rejouables de manière sûre et traités idempotemment.

---

## 19. RBAC / ABAC

Rôles minimaux :

- Cross-Border Product Admin ;
- Treasury Operator ;
- FX Admin ;
- Pricing Viewer/Editor/Approver selon le moteur central ;
- Compliance Analyst ;
- Fraud/Risk Analyst ;
- Reconciliation Operator ;
- Support Restricted ;
- Provider Operations ;
- Auditor ;
- Read Only.

ABAC : pays, entité juridique, corridor, provider, produit, environnement, seuil d’impact, niveau de sensibilité.

Maker-checker requis pour : activation/suspension corridor, changement provider prioritaire, changement pricing sensible, changement limite, override de conformité autorisé par politique, modification de destination de règlement.

---

## 20. Sécurité et conformité

- chiffrement des données sensibles ;
- tokenisation des credentials de cash pickup ;
- secrets provider dans coffre/KMS ;
- MFA pour actions sensibles ;
- contrôle appareil/risk-based authentication ;
- screening sanctions selon juridiction ;
- AML/CFT transaction monitoring ;
- limites dynamiques ;
- détection de structuration ;
- vérification bénéficiaire selon capacité ;
- protection anti-enumération ;
- rate limiting ;
- audit immuable ;
- conservation versionnée selon base légale et produit ;
- minimisation des données ;
- aucune donnée conformité sensible exposée au client au-delà du message nécessaire.

---

## 21. Résilience

- circuit breaker par provider ;
- timeout borné ;
- retries seulement sur opérations prouvées idempotentes ;
- statut `UNKNOWN` pour ambiguïtés ;
- files de reprise ;
- dead-letter queue ;
- reprise après incident ;
- cache court de serviceability sans prolonger silencieusement une interdiction ou suspension ;
- fallback provider uniquement selon règle du §12.3 ;
- mode lecture seule pour suivi si création de transferts suspendue.

---

## 22. Observabilité

Métriques :

- disponibilité par corridor/rail/provider ;
- quote success rate ;
- quote-to-confirm conversion ;
- latence quote ;
- taux d’expiration ;
- succès de livraison ;
- délai réel vs estimé ;
- taux `UNKNOWN` ;
- retours/remboursements ;
- taux de cash pickup expiré ;
- erreurs Mobile Money/wallet ;
- taux de failover ;
- écarts de réconciliation ;
- liquidité/préfinancement ;
- marge estimée/finale ;
- incidents de corridor.

Dashboards séparés Product, Operations, Treasury, Compliance/Risk et Finance.

---

## 23. Tests obligatoires

- serviceability par pays/corridor ;
- rail indisponible ;
- provider dégradé ;
- quote FX expiré ;
- frais versionnés ;
- changement de provider avant confirmation ;
- timeout après soumission ;
- prévention de double transfert ;
- bénéficiaire bancaire invalide ;
- wallet inexistant ;
- Mobile Money pending puis success ;
- cash pickup disponible puis retiré ;
- cash pickup expiré puis retour ;
- MANSA → MANSA cross-border ;
- transfert récurrent diaspora ;
- paiement direct de facture optionnel ;
- paiement carte à l’étranger ;
- retrait international ;
- conversion multi-devises ;
- sanctions/AML/limites ;
- failover interdit sur statut `UNKNOWN` ;
- webhook dupliqué ;
- provider hors service ;
- réconciliation avec écart ;
- retour/remboursement ;
- RBAC/ABAC ;
- maker-checker ;
- performance de quote ;
- reprise après panne.

---

## 24. Critères d’acceptation

Le périmètre est accepté lorsque :

1. la disponibilité réelle est calculée par pays/corridor/rail/provider ;
2. MANSA → MANSA, banque, wallet/Mobile Money et cash pickup peuvent partager une orchestration commune sans masquer leurs différences métier ;
3. le client voit montant, devise, FX, frais et délai avant confirmation ;
4. le Pricing Engine central reste la seule source de vérité tarifaire ;
5. chaque quote et transaction conserve ses versions/snapshots ;
6. le routing multi-provider est auditable ;
7. aucun failover dangereux n’a lieu sur un statut ambigu ;
8. les parcours diaspora/famille permettent transfert libre et paiement direct optionnel lorsque disponible ;
9. les parcours voyage utilisent les contrôles cartes/multi-devises existants sans créer une navigation concurrente ;
10. les paiements/retraits internationaux alimentent les analytics géographiques réconciliables déjà définis ;
11. le Ledger, settlement et la réconciliation sont cohérents ;
12. retours/remboursements sont traçables et idempotents ;
13. sécurité, conformité, RBAC/ABAC et audit sont appliqués ;
14. résilience, observabilité et tests de bout en bout sont validés ;
15. aucune promesse de rail, partenaire, pays ou licence inexistant n’est affichée au client.

---

## 25. Ordre de réalisation recommandé

```text
P1-CBX-01 — Serviceability et catalogue corridors/rails
P1-CBX-02 — Contrat commun des providers
P1-CBX-03 — Quote unifié FX + Pricing
P1-CBX-04 — MANSA internal cross-border
P1-CBX-05 — Bank payout
P1-CBX-06 — Mobile Money / wallet payout
P1-CBX-07 — Cash pickup
P1-CBX-08 — Provider routing + UNKNOWN handling
P1-CBX-09 — Diaspora/famille + récurrence + biller direct optionnel
P1-CBX-10 — Voyage cartes/retraits/multi-devises
P1-CBX-11 — Ledger, settlement et réconciliation
P1-CBX-12 — Admin, RBAC/ABAC, conformité et audit
P1-CBX-13 — Observabilité, résilience et tests E2E
```

Ce document constitue l’extension canonique pour les lacunes internationales restantes. Toute évolution doit réutiliser les moteurs MANSA existants plutôt que recréer un second système de FX, pricing, sécurité, ledger, analytics ou configuration.