# MANSA Pay — audit canonique POS/TPE et moteurs transverses

## Statut

`SPECIFIED / DOCUMENTED`

Ce document est un addendum de gouvernance au fichier `01-mansa-pay-pos-tpe-connexion-caisse-terminal-management.md`. Il ne duplique pas ses parcours fonctionnels ; il précise uniquement les rattachements canoniques et les règles d’autorité manquantes relevées lors de l’audit.

## 1. Autorité produit et types

`PRODUCT-TAXONOMY-AUTHORITY` reste autoritaire pour la hiérarchie produit.

- **MANSA Pay** = `PRODUCT` officiel.
- TPE Android = `SURFACE` / `NATIVE_APP` de MANSA Pay selon implémentation.
- POS paiement = `SURFACE` de MANSA Pay.
- SoftPOS = `SURFACE` de MANSA Pay.
- Tap to Pay = `SURFACE` de MANSA Pay.
- QR acceptance = `SURFACE` / capability de MANSA Pay.
- MANSA Pay POS Connector / SDK / API = capacités techniques de MANSA Pay ; leur expérience développeur peut être exposée dans `MANSA Services / Développeurs` sans créer un nouveau produit.
- Remote Terminal Management = workspace/capability de `MANSA Control`, pas un produit autonome.
- MANSA Pro reste le produit professionnel pour vente, stock, catalogue, caisse commerciale et opérations métier ; MANSA Pay reste le moteur/surface d’acceptation et de paiement.

Les anciennes appellations `Application TPE`, `POS/TPE`, `Commerce`, `Admin Lite`, `Portail Admin` sont des références historiques réutilisables uniquement sous leur produit parent canonique.

## 2. Autorité des moteurs transverses

MANSA Pay ne possède ni ledger parallèle ni moteur parallèle de settlement/reconciliation.

Chaîne autoritative :

`MANSA Pro / POS tiers -> PaymentRequest / Payment Orchestration -> Payment -> Ledger -> Pricing & Commission -> Settlement -> Reconciliation`

Règles :

- Payment Orchestration porte l’état financier et le routage provider/acquirer ;
- Ledger est la vérité comptable ;
- Pricing & Commission Engine porte frais, commissions, marges, subventions, taxes et snapshots économiques ;
- Settlement porte le règlement réel ;
- Reconciliation rapproche MANSA avec acquéreurs/providers/banques et détecte les écarts ;
- un succès affiché sur TPE/caisse n’écrase jamais un état financier autoritatif ;
- le temps réel, les WebSockets, push et events transportent l’information mais ne deviennent jamais la vérité comptable finale.

## 3. PaymentRequest et idempotence

Le `PaymentRequest` décrit l’intention opérationnelle entre caisse et MANSA Pay. Il doit être corrélé à l’objet financier canonique de Payment Orchestration.

Obligatoire :

- `paymentRequestId` stable ;
- `idempotencyKey` stable pour une même intention ;
- `correlationId` de bout en bout ;
- références `saleId/orderId/invoiceId` lorsque disponibles ;
- provider/acquirer reference après routage ;
- aucune nouvelle tentative financière tant que le premier intent est `UNKNOWN` sans résolution/policy autoritative ;
- callbacks/webhooks dupliqués traités idempotemment ;
- fulfilment métier déclenché sur état autorisé, jamais sur simple affichage local.

## 4. Capability, entitlement et hard gates

Disponibilité effective d’une fonction MANSA Pay :

`Capability Engine + Entitlement Engine + Subscription/Bundle + Pricing + Country/Jurisdiction + Provider/Acquirer + Device + Merchant/KYB + Risk + Legal + Compliance + Security`.

Aucune configuration commerciale, abonnement, bundle, promotion ou override ne peut contourner un hard gate non-waivable.

Exemples :

- NFC présent ne signifie pas Tap to Pay certifié ;
- imprimante présente ne signifie pas reçu papier obligatoire ;
- hardware compatible ne signifie pas réseau carte/acquéreur activé ;
- terminal multi-pays ne signifie pas qu’il peut changer de juridiction sans configuration autoritative.

## 5. Acquirer / Provider abstraction

Conserver une couche `Acquirer/Provider Adapter` commune et un registre de capabilities/certifications.

Le smart routing peut considérer disponibilité, coût, santé, pays, devise, MCC, risque et contrat, mais il ne doit jamais :

- contourner un acquéreur obligatoire ;
- utiliser une route non certifiée ;
- mélanger les fonds ou références de tenants différents ;
- changer de pays/legal entity implicitement ;
- dupliquer un paiement lors d’un failover.

Le `requestedTerminalId`, `actualTerminalId`, `providerId`, `acquirerId`, `routeDecisionId` et la raison de reroutage doivent être auditables lorsque pertinents.

## 6. Multi-pays et legal entity binding

Toute transaction doit être rattachée explicitement à :

- pays/juridiction ;
- legal entity MANSA pertinente ;
- merchant legal entity ;
- store/site ;
- devise ;
- provider/acquirer autorisé ;
- règles fiscales/receipt ;
- policy offline ;
- certification device/SoftPOS ;
- exigences data residency et support lorsque applicables.

Un terminal ne doit jamais basculer silencieusement vers une autre legal entity pour obtenir une route de paiement disponible.

## 7. API, SDK et Webhooks

Le POS Connector/SDK/API doit réutiliser le socle API/Webhooks commun :

- versioning explicite ;
- OAuth2/client credentials ou mécanisme B2B approuvé ;
- scopes fins ;
- rotation secrets/certificats ;
- mTLS lorsque requis ;
- signature webhook ;
- timestamp + replay protection ;
- idempotency ;
- rate limiting ;
- correlation IDs ;
- schémas d’événements versionnés ;
- sandbox distinct de Production ;
- aucun accès direct au Ledger ou aux secrets acquéreurs.

Developer onboarding et clés peuvent vivre dans `MANSA Services / Développeurs` conformément à la taxonomie.

## 8. Device Security / Terminal Trust

Le Terminal Management doit se brancher sur la sécurité device commune :

- device identity stable ;
- certificat/credential par terminal ou installation ;
- rotation/révocation ;
- secure storage ;
- attestation/integrity lorsque disponible ;
- signed remote commands ;
- anti-replay ;
- environment binding ;
- remote suspend/wipe selon support réel ;
- tamper signals ;
- operator/session binding ;
- aucun PAN/PIN/cryptogramme sensible dans logs, analytics ou support cases.

Perte/vol : suspendre l’accès et les credentials sans effacer l’historique financier autoritatif.

## 9. Remote Terminal Management et hardware lifecycle

`MANSA Control / Payments or Merchant Ops workspace` reste le cockpit autoritatif pour :

- stock matériel ;
- affectations ;
- ownership/custody/leasing ;
- provisioning ;
- activations ;
- version app/OS ;
- update rings ;
- rollback ;
- incidents ;
- maintenance ;
- RMA ;
- remplacement ;
- retour ;
- retrait ;
- wipe/révocation ;
- health score.

Lifecycle canonique compatible :

`ORDERED -> RECEIVED -> INVENTORY -> PROVISIONING -> ASSIGNED -> ACTIVE -> MAINTENANCE/SUSPENDED -> RETURNED/RMA/REPLACED -> RETIRED -> WIPED/DESTROYED/RETURNED_TO_OWNER`.

Les transitions exactes peuvent varier par ownership/provider mais doivent rester auditables.

## 10. Operator Profiles et Supervisor Override

Profils opérateurs liés à l’organisation/store/register :

- cashier ;
- supervisor ;
- manager ;
- owner ;
- technician/support selon contexte.

Permissions séparées : encaisser, void/cancel, refund, clôture, assigner terminal, modifier configuration, déclencher maintenance.

Supervisor override doit utiliser identité individuelle, step-up/MFA ou approbation explicite ; aucun code universel partagé.

## 11. Queue Management et concurrence

Un terminal `BUSY` ne reçoit pas une seconde transaction incompatible.

Queue :

- courte ;
- bornée ;
- expiry par PaymentRequest ;
- cancel idempotent ;
- visibilité caisse ;
- réévaluation de route avant envoi ;
- aucun rerouting après point financier irréversible sans orchestration autoritative.

## 12. Terminal Health Score et observabilité

Health score explicable, non disciplinaire, basé seulement sur signaux pertinents :

- uptime/freshness heartbeat ;
- réseau ;
- batterie ;
- app/OS version ;
- crash rate ;
- reader/printer errors ;
- payment unknown/failure rate contextualisé ;
- incidents ;
- update status.

Observabilité transverse :

- traces/correlation ID POS -> PaymentRequest -> Payment -> Provider/Acquirer ;
- metrics par pays/provider/device/app version ;
- logs structurés sans données carte sensibles ;
- alertes sur `UNKNOWN`, failover, reconciliation breaks, terminal offline, certificat expirant, update failure ;
- SLO/SLA distincts pour paiement, terminal management et support.

## 13. Support / Case Management

Toute erreur terminal/paiement peut créer un Case avec références minimales :

- organization/store/register ;
- terminal/device ;
- operator si autorisé ;
- paymentRequest/payment/correlation ID ;
- provider/acquirer reference si disponible ;
- app/OS version ;
- réseau/health diagnostics non sensibles ;
- timestamps ;
- environnement.

Un Case ne modifie jamais directement l’état financier : toute correction suit Payment/Ledger/Settlement/Reconciliation.

## 14. Reçu synchronisé et deep link

Le reçu papier, reçu TPE, reçu caisse, reçu numérique et deep link sont des représentations de la même transaction.

Le deep link doit :

- être non devinable/signé ou tokenisé ;
- respecter authentification/ownership ;
- expirer ou réduire les données publiques ;
- permettre support/refund uniquement selon permissions ;
- ne jamais révéler PAN complet ni secrets provider.

## 15. Offline contrôlé

Distinguer strictement :

1. cache/UX offline ;
2. file d’opérations non financières ;
3. vraie acceptation financière offline.

La troisième n’existe que si réseau/acquéreur/certification/risk/legal/device l’autorisent. Sinon aucune interface ne doit afficher `SUCCEEDED` hors confirmation autoritative.

Toute acceptation offline réelle impose limites, compteur, expiry, cryptographic controls, upload obligatoire et reconciliation.

## 16. Clôture caisse vs settlement

La clôture commerciale (`shift close`, `expected vs actual`, cash count, totals par tender) appartient à MANSA Pro/POS.

Le `terminal batch close` éventuel appartient au workflow acquéreur/provider.

Settlement/Reconciliation restent les vérités financières finales. Une clôture caisse réussie ne prouve pas que le règlement bancaire est final.

## 17. Tests transverses supplémentaires

En complément des tests du document principal :

1. type produit/surface conforme à `PRODUCT-TAXONOMY-AUTHORITY` ;
2. MANSA Pay n’écrit jamais dans un ledger parallèle ;
3. prix/commission proviennent du moteur commun avec snapshot ;
4. transaction multi-pays conserve legal entity/pays/provider autorisés ;
5. smart routing ne contourne jamais capability/hard gate ;
6. failover terminal conserve le même intent/idempotency context ;
7. API tierce n’accède pas au Ledger ;
8. webhook rejoué ne produit aucun nouvel effet financier ;
9. device révoqué ne peut plus accepter de nouvelles demandes ;
10. Case support ne peut pas forcer `SUCCEEDED` ;
11. health score n’utilise aucune donnée carte sensible ;
12. receipt deep link n’expose aucune donnée sensible ;
13. supervisor override est personnel et audité ;
14. queue expirée ne crée pas de débit tardif non corrélé ;
15. clôture POS et settlement restent distincts ;
16. temps réel peut être retardé sans altérer la vérité Ledger/Settlement/Reconciliation.

## 18. Règle de non-duplication

Les parcours détaillés — TPE autonome, MANSA Pro -> Pay, caisse tierce, appairage QR, multi-terminal, terminal de secours, non-resaisie, split tender, tips, preauth, refund, restaurant, retail, mobilité, SoftPOS/Tap to Pay, scanner/accessoires, TMS, updates, environments, support, queue, smart routing, self-service, RMA, customer display et health score — restent définis dans `01-mansa-pay-pos-tpe-connexion-caisse-terminal-management.md`.

Cet addendum ne les redéfinit pas : il fixe uniquement leurs dépendances, autorités et invariants transverses.
