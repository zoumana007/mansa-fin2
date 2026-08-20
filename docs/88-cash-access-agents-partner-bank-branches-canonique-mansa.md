# 88 — Cash Access, Agents, Banque partenaire et futures agences MANSA — canon opérationnel

## 1. Statut et objet

**Statut : CANONICAL_FOR_CASH_ACCESS.**

Ce document consolide le modèle Cash Access validé pour MANSA. Il ne supprime pas les spécifications historiques : il les reclassifie et les relie à la taxonomie produit actuelle.

Références fonctionnelles existantes à lire avec ce canon :

- `docs/00-gouvernance/PRODUCT-TAXONOMY-AUTHORITY.md` ;
- `docs/06-applications/42-5-complement-application-client-mansa-cash-network-depots-retraits-localisation-et-recus.md` ;
- `docs/06-applications/43-application-mansa-agent-cash-network-gestion-du-float-depots-retraits-commissions-et-dab.md` ;
- `docs/06-applications/49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md` ;
- `docs/06-applications/52-portail-banques-mobile-money-partenaires-financiers-mansa-liquidite-comptes-paiements-reglements-reconciliation-et-supervision.md` ;
- `docs/85-partner-commissions-settlement-reconciliation-canonique.md` ;
- les documents Security, Case Management, Provider Registry, multi-pays, Ledger, Pricing/Commission et Reconciliation existants.

La taxonomie actuelle s'applique :

- l'ancien `Application Agent` devient **MANSA Pro / Espace Agent** ;
- le partenaire bancaire opère dans **MANSA Services / Espace Banque ou Partenaire financier** ;
- les opérations internes MANSA restent dans **MANSA Control** ;
- une future agence MANSA devient une surface `MANSA Agency/Teller` contrôlée par MANSA, sans devenir un nouveau produit autonome.

Ce document gouverne les parcours nouveaux lorsqu'il existe une contradiction avec un ancien document sur la hiérarchie produit ou le modèle provider.

---

## 2. Statut de livraison

À la date de ce document :

- **SPECIFIED/DOCUMENTED** : l'architecture et les règles ci-dessous sont définies ;
- **PARTIAL** : certains concepts existaient déjà dans les documents Agent, Client, Banque, Ledger, Pricing et Reconciliation ;
- **IMPLEMENTED** : aucun élément ne doit être déclaré implémenté sur la seule base de ce document ;
- **DEPLOYMENT_VERIFICATION_REQUIRED** : toute affirmation d'implémentation, de disponibilité en pilote ou de Production nécessite vérification du code, des migrations, des tests, de l'environnement et des providers.

---

## 3. Principe d'architecture : Cash Access Provider Engine

Tous les parcours dépôt/retrait espèces utilisent une abstraction commune `CashAccessProvider` ou équivalente.

Types minimum :

```text
AGENT
PARTNER_BANK
MANSA_BRANCH
FUTURE_PROVIDER
```

Un provider expose au minimum :

```text
providerId
providerType
legalEntityId
countryCode
currency
status
capabilities[]
serviceAreas[]
validFrom
validUntil
availabilityPolicy
limitsPolicyId
pricingPolicyId
riskPolicyId
settlementProfileId
reconciliationProfileId
```

Statuts recommandés :

```text
DRAFT
ACTIVE
INACTIVE
SUSPENDED
OFFBOARDED
```

Le moteur doit permettre activation/désactivation par :

- pays ;
- legal entity ;
- devise ;
- ville ;
- zone ;
- point de service ;
- capability (`CASH_IN`, `CASH_OUT`, `REPLENISHMENT`, `RESERVATION`) ;
- période/date d'effet ;
- provider ;
- contrat ;
- niveau KYC/KYB ;
- risque ;
- disponibilité opérationnelle.

Aucune application ne doit dépendre directement d'une banque ou d'un réseau Agent précis. Les clients consomment une réponse de disponibilité et de capability issue du moteur.

---

## 4. Configuration de lancement et évolution

Configuration de lancement recommandée :

```text
MANSA_AGENTS = ON
PARTNER_BANK = ON
MANSA_BRANCH = OFF
```

Évolution possible :

```text
MANSA_AGENTS = ON
PARTNER_BANK = OFF
MANSA_BRANCH = ON
```

La désactivation d'un provider :

- le retire des nouveaux parcours de découverte/availability ;
- bloque les nouvelles opérations selon la policy ;
- ne supprime pas ses transactions ;
- ne supprime pas ses contrats ;
- ne supprime pas ses rapprochements ;
- ne supprime pas ses reçus ;
- ne supprime pas ses audits ;
- conserve la possibilité d'une réactivation future.

Aucune migration fonctionnelle ne doit être nécessaire pour passer de Banque partenaire à Agence MANSA si les capabilities sont équivalentes.

---

## 5. MANSA Pro / Espace Agent — UX de référence

L'Espace Agent doit être volontairement simple, particulièrement pour les boutiques et agents peu familiers avec les outils complexes.

Écran principal recommandé :

```text
Solde / float disponible

[DÉPÔT CLIENT]
[RETRAIT CLIENT]
[RÉAPPROVISIONNER]

Historique récent
Commission du jour
État de liquidité
Support
```

Principes UX :

- gros touch targets ;
- peu d'étapes ;
- peu de champs ;
- scan QR ou numéro client ;
- montants très lisibles ;
- séparateurs locaux ;
- double affichage du montant avant confirmation ;
- feedback visuel et sonore configurable ;
- FR + langues locales configurables ;
- aide contextuelle ;
- tutoriels courts ;
- mode Démo/Sandbox ;
- reprise après réseau faible ;
- aucun écran de comptabilité complexe côté Agent.

Les contrôles fraude, ledger, pricing, settlement, reconciliation et risk restent dans les services backend/Control.

---

## 6. Cash-in Agent

Parcours autoritatif :

1. identification client par QR ou identifiant stable ;
2. saisie du montant ;
3. résolution du provider/capability/pays ;
4. contrôles serveur : compte, statut, KYC tier, limites, risque, fraude, agent, appareil, session, disponibilité provider ;
5. calcul frais/commission avec snapshot de policy ;
6. affichage du montant final ;
7. l'Agent reçoit physiquement les espèces ;
8. l'Agent confirme `CASH_RECEIVED` ;
9. transaction idempotente ;
10. écritures ledger ;
11. commission/settlement selon contrat ;
12. reçu signé/référence ;
13. notification client ;
14. événements audit/analytics/reconciliation.

Règle absolue : **ne jamais créditer le client avant confirmation que les espèces ont effectivement été reçues et que l'opération est autorisée**.

Le dépôt ne nécessite pas de PIN/biométrie client uniquement pour confirmer la remise d'espèces, sauf exigence réglementaire/risk policy particulière.

---

## 7. Cash-out Agent

Parcours autoritatif :

1. identification client ;
2. montant ;
3. contrôles solde, KYC, limites, risque, fraude, capability ;
4. contrôle de liquidité/float/cash disponible selon le modèle ;
5. autorisation client lorsque requise ;
6. création d'un hold/réservation si la policy le prévoit ;
7. l'Agent remet réellement les espèces ;
8. l'Agent confirme `CASH_HANDED_OUT` ;
9. finalisation ledger ;
10. commission/settlement ;
11. reçu/notification ;
12. audit et reconciliation.

Il est interdit d'afficher `SUCCESS` si les espèces n'ont pas été remises.

En cas de timeout après remise d'espèces, l'état doit devenir `UNKNOWN/REQUIRES_RECONCILIATION` ou équivalent, jamais être converti arbitrairement en échec ou succès.

---

## 8. Float électronique, cash physique et fonds

Le modèle doit distinguer au minimum :

- float électronique Agent ;
- cash physique déclaré/compté lorsque disponible ;
- wallet personnel Agent ;
- compte professionnel commerce ;
- commissions Agent ;
- payable/receivable ;
- fonds clients ;
- fonds partenaire ;
- suspenses ;
- réserves/holds.

Aucun `balance += amount` ou mutation directe hors Ledger n'est autorisé.

États d'écart minimum :

```text
MATCHED
UNMATCHED
DISCREPANCY
UNKNOWN
UNDER_REVIEW
RESOLVED
```

Les soldes de commerce et le float Agent restent séparés même pour un utilisateur `merchant + agent`.

---

## 9. Réapprovisionnement Agent

Dans MANSA Pro, l'action `Réapprovisionner` utilise les rails activés par pays et contrat :

- virement bancaire ;
- banque partenaire ;
- agence MANSA future ;
- Mobile Money ;
- autre rail autorisé.

Statuts minimum :

```text
PENDING
CONFIRMED
FAILED
REVERSED
UNKNOWN
```

Chaque demande porte :

- référence MANSA ;
- référence externe ;
- rail/provider ;
- montant/devise ;
- initiateur ;
- timestamps ;
- evidence si nécessaire ;
- résultat de reconciliation.

Une capture d'écran ou preuve non vérifiée ne finalise jamais le float.

---

## 10. Liquidité Agent

Le système peut gérer :

- seuil de float minimum ;
- seuil de float maximum ;
- low-float alert ;
- high-cash alert si cash tracking disponible ;
- historique heure/jour ;
- prévision simple ;
- recommandation de réapprovisionnement ;
- alerte de retrait potentiellement indisponible.

L'application Client ne doit jamais exposer le montant exact du cash d'un Agent.

Le client peut voir uniquement des signaux sûrs :

```text
Dépôt disponible
Retrait disponible
Montant demandé disponible
Disponibilité à confirmer
```

---

## 11. Réservation de retrait

Capability future/activable pour retraits importants :

1. client saisit un montant ;
2. moteur recherche points capables de servir ;
3. réservation de liquidité limitée dans le temps ;
4. émission d'un token/référence ;
5. présentation au point choisi ;
6. finalisation ;
7. expiration automatique si non utilisé ;
8. libération du hold/liquidité.

Policies configurables : hard limits, durée, nombre de réservations, anti-abuse, no-show, annulation, frais éventuels et KYC tier.

---

## 12. Banque partenaire dans MANSA Services

Une banque partenaire n'accède jamais au vrai MANSA Control.

Elle utilise **MANSA Services / Espace Banque ou Partenaire financier**, limité par RBAC/ABAC, capabilities, tenant, pays, contrat et environnement.

Menus possibles :

- Dépôt MANSA ;
- Retrait MANSA ;
- Recherche client minimale ;
- Historique de ses opérations ;
- Reconciliation ;
- Incidents ;
- Documents ;
- Support.

Elle ne voit pas :

- secrets MANSA ;
- configuration sécurité globale ;
- pricing d'autres partenaires ;
- données d'autres partenaires ;
- données client non nécessaires ;
- paramètres internes Control ;
- règles fraude confidentielles non requises.

---

## 13. Cash-in / Cash-out Banque partenaire

La banque utilise le même core transaction/ledger que les Agents, avec identité distincte :

```text
providerId
partnerOrganizationId
branchId
operatorId
tellerSessionId
deviceId
```

Le parcours inclut :

- QR/identifiant client ;
- contrôles serveur ;
- session teller/operator ;
- provider reference ;
- confirmation `CASH_RECEIVED` ou `CASH_HANDED_OUT` ;
- transaction/ledger ;
- reçu ;
- audit ;
- settlement ;
- reconciliation.

Le vocabulaire juridique présenté au client doit suivre le contrat et la réglementation. Le produit ne doit pas qualifier une opération de « dépôt bancaire MANSA » si le montage juridique réel est différent.

---

## 14. UX Client Cash Access

Parcours :

```text
Ajouter de l'argent / Retirer de l'argent
→ Espèces
→ providers disponibles selon pays et capability
```

Providers possibles :

- Agent MANSA ;
- Banque partenaire ;
- plus tard Agence MANSA ;
- autre provider autorisé.

Recherche :

- carte ;
- liste ;
- proximité ;
- horaires ;
- services ;
- disponibilité ;
- accessibilité ;
- frais avant opération ;
- disponibilité du montant lorsque calcul fiable.

Un provider `OFF`, `INACTIVE`, `SUSPENDED` ou non autorisé dans le pays n'est pas exposé pour une nouvelle opération.

---

## 15. Futures agences MANSA

Le MVP ne doit pas imposer une agence MANSA.

Le modèle prépare `MANSA Agency/Teller` avec :

- branches ;
- tills/drawers ;
- vault ;
- shifts ;
- ouverture/clôture caisse ;
- cash counts ;
- replenishment ;
- collection ;
- discrepancies ;
- dual control ;
- maker-checker ;
- incidents ;
- reconciliation.

Tant que `MANSA_BRANCH=OFF`, aucune Agence MANSA n'est affichée au Client et aucun workspace Teller n'est activé pour l'exploitation courante.

---

## 16. Multi-pays et configuration

La configuration est indépendante par pays/legal entity.

Exemples valides :

```text
Mali: AGENT=ON, PARTNER_BANK=ON, MANSA_BRANCH=OFF
Côte d'Ivoire: AGENT=ON, PARTNER_BANK=OFF, MANSA_BRANCH=OFF
Sénégal: AGENT=OFF, PARTNER_BANK=ON, MANSA_BRANCH=OFF
```

Chaque pays peut définir :

- devise ;
- limites ;
- fees ;
- commissions ;
- KYC tiers ;
- provider eligibility ;
- langues ;
- legal entity ;
- horaires ;
- rules de risk/compliance ;
- settlement/reconciliation profiles.

---

## 17. Pricing et commissions

Tous les frais utilisent le Pricing & Commission Engine versionné.

Snapshot par transaction :

- frais client ;
- commission Agent ;
- part banque partenaire ;
- part MANSA ;
- taxes ;
- promotions/subventions ;
- policy version ;
- date d'effet ;
- devise.

Le zéro frais est autorisé si configuré et contractuellement/réglementairement supporté.

Aucun hardcode.

---

## 18. Sécurité

Contrôles minimum :

- device/session binding selon risque ;
- MFA/passkeys pour opérateurs sensibles ;
- server-side authorization ;
- RBAC + ABAC ;
- tenant isolation ;
- limites transactionnelles ;
- velocity checks ;
- risk/fraud checks ;
- idempotency keys ;
- signed receipts/references ;
- audit complet ;
- no direct balance manipulation ;
- maker-checker pour gros adjustments/reversals ;
- chiffrement et minimisation des données ;
- session timeout ;
- revocation ;
- cross-tenant access denied.

---

## 19. Erreurs, reversals et unknown states

Une transaction financière n'est jamais modifiée ou supprimée pour corriger une erreur.

Utiliser :

- reversal ;
- adjustment contrôlé ;
- compensating entry ;
- Case Management ;
- reconciliation evidence.

Cas obligatoires à gérer :

- duplicate request ;
- double tap ;
- timeout provider ;
- provider status unknown ;
- cash reçu mais API timeout ;
- cash remis mais callback perdu ;
- partial failure ;
- reversal failed ;
- reconciliation break ;
- external duplicate ;
- session/operator interruption.

Les états `UNKNOWN` ne sont pas transformés automatiquement en succès/échec sans preuve.

---

## 20. Reconciliation et settlement

Rapprocher :

- Ledger MANSA ;
- opérations Agent ;
- opérations banque partenaire ;
- statements/fichiers/API provider ;
- settlements ;
- commissions ;
- reversals ;
- refunds ;
- suspenses.

Clés obligatoires :

- transactionId ;
- externalId ;
- providerReference ;
- correlationId ;
- actorId ;
- branch/point ;
- timestamps ;
- amount/currency ;
- policy snapshot.

Prévoir unmatched, aging, evidence, discrepancy reason, investigation owner et immutable adjustment entries.

---

## 21. Support et Case Management

Agent et Banque partenaire peuvent créer un case depuis leur workspace.

Le client peut signaler :

- dépôt non reçu ;
- retrait non servi ;
- mauvais montant ;
- reçu absent ;
- provider indisponible ;
- opération inconnue.

Le case lie :

- transaction ;
- actor ;
- provider ;
- device ;
- timestamps ;
- receipt ;
- provider refs ;
- evidence ;
- SLA ;
- décision ;
- adjustment/reversal éventuel.

Aucun support agent ne corrige un solde par mutation directe.

---

## 22. Faible réseau, offline et appareils modestes

L'UX doit rester performante sur Android bas/milieu de gamme.

Autorisé hors ligne uniquement pour actions sûres :

- consultation de contenu non sensible en cache ;
- aide/tutoriel ;
- préparation locale non financière ;
- file d'attente explicitement marquée non finalisée si policy l'autorise.

Interdit : finaliser un cash-out financier offline si la policy et le backend n'ont pas donné l'autorisation requise.

Après retour réseau : reprise idempotente, statut réel, pas de double transaction.

---

## 23. Observabilité MANSA Control

Métriques minimum :

- success rate cash-in ;
- failure rate ;
- unknown rate ;
- cash-out success ;
- provider availability ;
- Agent availability ;
- low-float alerts ;
- high-cash alerts lorsque disponible ;
- reconciliation breaks ;
- average handling time ;
- fraud/risk signals ;
- commissions ;
- settlements ;
- provider health ;
- replenishment aging ;
- reservation expiry/no-show.

Filtres Control : pays, provider, Agent, branch, capability, environnement, statut, période.

Les tableaux de bord minimisent la PII.

---

## 24. Modèle de données minimum

Entités conceptuelles recommandées :

```text
CashAccessProvider
CashAccessPoint
CashAccessCapability
CashAccessAvailability
AgentProfile
AgentFloatAccount
AgentCashDeclaration
CashTransaction
CashTransactionEvent
CashReservation
ReplenishmentRequest
PartnerBranch
TellerSession
CashDrawer
CashShift
PricingSnapshot
CommissionAllocation
SettlementInstruction
ReconciliationItem
ReconciliationBreak
CashAccessCase
```

Chaque entité financière doit porter les identifiants de pays/legal entity/provider/actor et des références de corrélation adaptées.

---

## 25. API / service contracts minimum

Exemples de capabilities métier, sans imposer un protocole final :

```text
GET  /cash-access/providers/availability
GET  /cash-access/points
POST /cash-access/cash-in/quote
POST /cash-access/cash-in/confirm-cash-received
POST /cash-access/cash-out/quote
POST /cash-access/cash-out/authorize
POST /cash-access/cash-out/confirm-cash-handed-out
POST /cash-access/replenishments
POST /cash-access/reservations
POST /cash-access/reservations/{id}/cancel
POST /cash-access/cases
GET  /cash-access/transactions/{id}
```

Toutes les commandes financières exigent idempotency, authz server-side, correlation ID et audit.

---

## 26. Acceptance tests canoniques

Le modèle est acceptable lorsque les tests suivants existent et réussissent sur l'implémentation cible :

1. Agent-only ouvre MANSA Pro et ne voit que les fonctions Agent autorisées.
2. Merchant-only ne voit pas l'Espace Agent.
3. Merchant+Agent peut changer d'espace sans fusion de soldes.
4. Cash-in confirmé produit Ledger + reçu + notification + commission.
5. Cash-in avant `CASH_RECEIVED` ne crédite rien.
6. Cash-out avec solde insuffisant est refusé.
7. Cash-out ne devient pas `SUCCESS` avant remise d'espèces.
8. Double tap produit une seule transaction financière.
9. Low-float alert est déclenchable par policy.
10. Le client ne voit jamais le cash exact d'un Agent.
11. Banque partenaire ne voit pas MANSA Control global.
12. Un operator Banque ne voit que son tenant/périmètre.
13. Cash-in/out Banque utilise le même core Ledger que Agent.
14. `PARTNER_BANK=OFF` retire la banque des nouveaux parcours Client sans supprimer l'historique.
15. `MANSA_BRANCH=OFF` puis `ON` ne nécessite pas de redesign des apps.
16. Config providers différente par pays.
17. Pricing snapshot figé par transaction.
18. Zéro frais possible par policy.
19. Reversal crée des écritures compensatoires, pas d'édition historique.
20. Timeout unknown ouvre ou peut ouvrir un case et passe en reconciliation.
21. Reconciliation mismatch produit un break traçable.
22. Replenishment `PENDING` ne crédite pas définitivement le float ; `CONFIRMED` le permet via Ledger.
23. Reservation expiry libère le hold.
24. Cross-tenant access est refusé et audité.
25. Cash handed out + callback perdu reste `UNKNOWN/REQUIRES_RECONCILIATION` jusqu'à preuve.
26. Provider suspendu n'est plus proposé pour nouvelles opérations.
27. Historique/reçus/audit d'un provider désactivé restent consultables selon rétention et permissions.
28. Aucun endpoint ne permet une mutation directe de solde hors Ledger.

---

## 27. Règles de supersession

Les exigences détaillées des anciens documents restent valides lorsqu'elles ne contredisent pas ce canon.

En cas de conflit :

1. `PRODUCT-TAXONOMY-AUTHORITY.md` gouverne le produit parent ;
2. ce document gouverne le modèle Cash Access provider et les parcours Agents/Banque/Agence ;
3. Security Master Plan gouverne les hard gates sécurité ;
4. Ledger/Pricing/Settlement/Reconciliation canoniques gouvernent la vérité financière ;
5. règles Legal/Compliance/Risk du pays restent non contournables.

L'ancien concept `Application Agent` ne doit pas être recréé comme produit autonome : il est lu comme spécification métier de **MANSA Pro / Espace Agent**.

Le Portail Banques historique est lu comme spécification métier de **MANSA Services / Espace Banque ou Partenaire financier**, et non comme accès au MANSA Control interne.

---

## 28. Critère de passage à IMPLEMENTED

Ce document reste **SPECIFIED/DOCUMENTED** jusqu'à preuve d'implémentation.

Pour marquer une capability `IMPLEMENTED`, fournir au minimum :

- code versionné ;
- modèle DB/migrations ;
- tests automatisés ;
- permissions ;
- observabilité ;
- feature/capability flags ;
- intégration Ledger/Pricing/Reconciliation ;
- revue sécurité ;
- preuves de CI ;
- environnement cible identifié.

Pour marquer `DEPLOYMENT_VERIFIED`, ajouter preuve de déploiement et test end-to-end avec provider réel ou sandbox contractuelle.