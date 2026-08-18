# 90 — Benchmark Product Operating Contracts MANSA

> Companion canonique des documents `88-benchmark-master-canonique-mansa.md` et `89-benchmark-delivery-reconciliation-mansa.md`.
>
> Objet : transformer les capacités benchmark déjà validées en contrats de delivery vérifiables, sans considérer une fonctionnalité comme terminée parce qu’un modèle backend voisin existe. Ce document ne remplace pas les cahiers spécialisés ; il impose les dimensions minimales qu’ils doivent couvrir.

## 1. Règle absolue de couverture

Une capability benchmark n’est `PRESENT_EXPLICIT` au niveau delivery que si les dimensions pertinentes ci-dessous sont documentées et testables :

1. **Surface UX** : écran, point d’entrée, états loading/empty/error/disabled/maintenance/not-eligible, accessibilité, responsive et faible réseau ;
2. **Backend owner** : service responsable, API/events, source de vérité, idempotence, reprise et observabilité ;
3. **Finance/ledger** : écritures, statuts, reversals/refunds, settlement/reconciliation lorsque financier ;
4. **Admin/MANSA Control** : activation, configuration, pricing/limites, pays, partenaires, scheduling, rollback, audit ;
5. **Entitlement/capability** : KYC/KYB, âge, pays, plan, rôle, partenaire, legal/compliance readiness et environnement ;
6. **Sécurité/privacy** : RBAC/ABAC, consentement, minimisation, chiffrement, anti-abus, preuves et rétention ;
7. **Partenaire/régulation** : contrat, rôle juridique réel, certification/rail, responsabilités et fallback ;
8. **Offline/faible réseau** : comportement explicite si applicable, store-and-forward contrôlé, anti-replay et réévaluation serveur ;
9. **Servicing** : distinction entre nouvelles souscriptions/opérations et obligations déjà existantes ;
10. **Tests d’acceptation** : happy path, erreurs, doublons, retries, ancienne version d’app, deep-link/API directe, partenaire indisponible et rollback.

Si une dimension critique manque, utiliser `PARTIAL`, `BACKEND_ONLY` ou `UX_INSUFFICIENT` plutôt que `PRESENT_EXPLICIT`.

## 2. Exclusion de sécurité à préserver

Reste explicitement refusé et ne doit pas être réintroduit : Nubank-style `Mode Rue`, Safe Places/Safe Contexts, Trusted Wi-Fi/Networks utilisés pour modifier automatiquement les limites, profils de sécurité basés sur localisation/réseau, limites automatiques hors zone sûre, score/checklist visible de posture sécurité ou surveillance géographique intrusive.

Restent obligatoires : appareils/sessions, passkeys/MFA, récupération, téléphone/SIM perdu, gel cartes, anti-arnaque, recipient verification lorsque disponible, bénéficiaires de confiance, alertes et limites non fondées sur localisation.

## 3. Contrat MANSA Pro / Qonto-like

| Capability | UX minimale | Backend / données | MANSA Control | Garde-fous / Done |
|---|---|---|---|---|
| Création d’entreprise | wizard étapes/pièces/statuts | dossier KYB, founders, UBO, documents, timeline | formes/pays/partenaire/frais/checklists | partenaire/admin habilité, preuve, aucune promesse de délai |
| Dépôt de capital | parcours dédié + statut + attestation | capital case, account/escrow reference, refund/reject | partenaire, pays, frais, documents | uniquement acteur habilité, audit complet |
| Sous-comptes pro | liste, détail, équipe/projet, permissions | logical accounts/spaces, ownership, statements | entitlements, pays, limites | coordonnées dédiées seulement si partenaire le permet |
| Prélèvements/mandats | création, échéances, révocation, rejets | mandate lifecycle, collections, retries | rails/pays/limites/retries | consentement versionné, dispute/recon |
| Corporate Bank Connectivity | connexions banques, santé, imports | connector abstraction API/Open Banking/SFTP/EBICS/local | connecteurs/scopes/certificats/kill-switch | secrets protégés, monitoring, reprise |
| Notes de frais/OCR | inbox justificatifs, match transaction | receipt/document extraction, duplicate detection | politique justificatifs, seuils | OCR assistif, validation humaine si incertain |
| Politiques dépenses employés | règles visibles par carte/employé | spend policy engine | limites/MCC/budgets/approvals | aucune règle géographique intrusive |
| Mass payments/payroll | upload/batch, simulation, statut ligne | batch engine, row states, idempotency | approbations, cut-off, partenaire | reprise partielle, recon, payroll via acteur habilité |
| Advanced Bill Pay | facture→approval→paiement→preuve | bill object, vendor, payment link | workflow/thresholds/roles | détection doublon et changement IBAN/coordonnée sensible |
| Online store / Virtual Terminal | catalogue/checkout ou terminal virtuel | order/payment/acquiring adapters | activation pays/merchant/risk | Virtual Terminal seulement si acquiring/PCI autorisés |
| Merchant balance / settlement | brut, frais, pending, available, settled | merchant payable/ledger/settlement | fréquence/réserve/compte/rail | recon obligatoire, pas de confusion solde/payout |
| Working capital | offre explicite, coût total, échéances | lender integration + eligibility record | prêteur/pays/limites | jamais promesse de crédit MANSA |

## 4. Contrat App Client

| Capability | UX minimale | Backend / données | MANSA Control | Garde-fous / Done |
|---|---|---|---|---|
| Joint/shared accounts | membres, rôles, solde, sortie/fermeture | ownership + permissions + ledger views | pays/partenaire/âge | décès/incapacité/litige documentés |
| Salary Sorter | règles de répartition lisibles et éditables | income detection + allocation rules | catégories/limites/entitlements | opt-in/disable, aucune exécution opaque |
| Card-to-Space | source de fonds visible, fallback indiqué | card funding routing | fallback default OFF, limites | aucune bascule silencieuse |
| Split Bill | equal/custom, demandes, rappels, statut | split request lifecycle | limites/expiry | idempotence et partial payments |
| Cagnottes contextuelles | depuis transaction/voyage/événement | pot lifecycle + participants | types/caps/expiry | destination et fermeture explicites |
| Junior/Kids & Teens | parent/co-parent, règles, carte, allowance | minor profile + guardian graph | âge/pays/MCC/rewards | graduation Junior→Teen→Adult, consentements |
| Multi-wallets/Money Spaces | balances séparés et transferts internes | ledger-backed logical spaces | types/entitlements | source de vérité ledger unique |
| Recipient Verification | nom/statut vérifié avant envoi | provider verification result | rail/pays | ne jamais inventer un résultat vérifié |
| Bénéficiaire sans MANSA | code/voucher/agent/SMS/USSD selon rail | token lifecycle + redemption | pays/rail/TTL/limits | usage unique, anti-replay, refund non retiré |
| Mini Apps / Services | catalogue, consentements, scopes | isolated app/session scopes | publication/permissions/kill-switch | aucun accès direct au ledger |
| Factures personnelles | à payer/en retard/payé/partiel/échec | bill lifecycle | fournisseurs/rails | preuve et rappel, auto-pay seulement autorisé |
| Net worth | actifs/passifs, fraîcheur donnée | portfolio aggregation | sources autorisées | estimation clairement distinguée du cash disponible |
| Financial Health Score | score + facteurs + conseils | explainable score record | modèle/version/pays | distinct du Credit Bureau Score |
| Travel Hub/Setup Wizard | checklist voyage, carte, FX, budget, eSIM/assurance si dispo | travel preferences + partner adapters | pays/offres/partenaires | eSIM/assurance uniquement si réellement disponibles |
| Rewards Wallet | points, cashback, expiry, historique | rewards ledger | earning/burn/stacking/caps | source financement et règles snapshotées |
| Protection Hub / Claim Launcher | protections actives + lancer sinistre | policy/claim adapters | assureur/pays/produit | partenaire habilité et SLA explicites |

## 5. Contrat Commerce / POS / Omnicanal

| Capability | UX minimale | Backend / données | MANSA Control | Garde-fous / Done |
|---|---|---|---|---|
| Omnicanal / BOPIS / return cross-store | stock/canal/retrait/retour cohérents | order + inventory + refund orchestration | sites/canaux/politiques | réservation stock et reversements testés |
| Endless aisle / send cart | recherche stock distant, lien panier | inventory federation + cart session | sites/TTL/canaux | prix/stock revalidés avant paiement |
| Draft carts multi-device | reprise/merge visible | versioned cart | TTL/permissions | conflits déterministes |
| Inventory states | badges et mouvements explicites | ON_HAND/RESERVED/AVAILABLE/IN_TRANSIT/DAMAGED/QUARANTINED | règles par secteur | pas de stock négatif silencieux |
| Smart Grid POS | grille configurable par rôle/site | remote POS config | layout/actions/permissions | offline fallback + accessibilité |
| Split payment | plusieurs tenders visibles | tender-level payment states | rails/caps | refund au niveau tender |
| Parked cart/custom sale | suspendre/reprendre, vente libre contrôlée | parked cart + custom line | permissions/taxes | audit vendeur/manager |
| Customer display | panier/total/paiement uniquement | display session | activation terminal | aucune fuite de données internes |
| Employee PIN/shift/cash drawer | ouverture/fermeture shift, comptage | shift + drawer ledger | rôles/tolérances | manager override audité |
| Seller commissions | attribution, earned/pending/paid | commission allocation | fixed/%/tiers | clawback refund et snapshot règle |
| Shipping/local delivery | pick-pack-ship-deliver/returns | fulfillment state machine | zones/SLA/providers | tracking réel uniquement |
| Quote→invoice→payment→recon | continuité référence | document/payment/recon links | numbering/workflows | identifiant stable de bout en bout |

## 6. Contrat Cartes / Checkout / Funding

Les capacités suivantes doivent être explicites et séparées :

- **Card Control Center** : online, ATM, contactless, international, magstripe si applicable, limites, freeze/terminate ;
- **multi-cartes** et noms personnalisables ;
- **carte virtuelle immédiate** si issuer le permet ;
- **carte jetable** avec lifecycle automatique, rotation et restrictions ;
- **Card-to-Space routing** avec fallback configurable et OFF par défaut ;
- **Card Replacement Continuity** : remplacement sans perdre refunds, litiges, abonnements ou historique ;
- **Refund Routing** indépendant du lifecycle de la carte ;
- **MANSA Checkout/deep-link** sans ressaisie carte uniquement si rail supporté ;
- **Universal Checkout Funding** : solde, carte, banque, Mobile Money, coffre, points+argent, crédit partenaire, chacun avec eligibility/cost/availability ;
- **Installments Engine** : coût total, prêteur/merchant, échéancier, consentement avant confirmation ;
- **Offer Wallet / Advantages Hub / Auto-apply Benefits** : règles visibles, stackability, caps, expiration, financement et attribution ;
- **Jini payment suggestion** : recommandation explicable, jamais décision forcée ni exécution silencieuse.

Chaque moyen de financement doit être revalidé au moment du paiement selon disponibilité, limites, risque, pays, partenaire et coût. Aucun fallback ne doit modifier silencieusement le consentement utilisateur.

## 7. Money Spaces / Universal Pay / limites

Le `Money Space` est une primitive logique de gestion de fonds et ne doit pas être confondu avec un nouveau compte bancaire juridique sauf si partenaire/contrat le permet. Chaque Space doit avoir owner, purpose, currency, permissions, funding sources, lifecycle et règles de fermeture.

Le `Universal Pay Sheet` et le `Transfer/Payment Funding Source Engine` doivent afficher avant confirmation : source sélectionnée, devise, frais, FX, délai, limites, disponibilité, partenaire si nécessaire et fallback éventuel.

Le `Limit Center` doit gérer limites par capacité/canal/montant/période, avec demandes d’augmentation, motifs, état et historique. Les contrôles contextuels autorisés peuvent dépendre de l’appareil, canal, horaire, ancienneté bénéficiaire, KYC et risque transactionnel, mais jamais d’un profil géographique intrusif.

## 8. Jini — contrat d’action sécurisé

Jini peut comprendre, expliquer, rechercher, préparer et suggérer. Il ne doit jamais être l’autorité finale d’exécution d’une action financière.

Toute action proposée par Jini passe par :

`Intent → Capability Check → Eligibility → Risk/Compliance → Pricing/Fees → User Review → Secure Authorization → Domain Service → Ledger/Provider → Receipt/Audit`.

Si une capability est OFF, indisponible ou partenaire-dépendante non prête, Jini doit l’expliquer sans contourner la règle. Les tools/skills Jini doivent être activables indépendamment dans MANSA Control.

## 9. MANSA Control — cockpit benchmark

Pour toutes les capacités de ce lot, MANSA Control doit permettre lorsque pertinent :

- ON/OFF réel côté UI **et backend** ;
- pays, segment, plan, âge, KYC/KYB, rôle, partenaire, canal, environnement et version d’app ;
- pricing/frais/commissions/limites ;
- partner readiness, legal readiness, compliance readiness, maintenance ;
- distinction `newOperationsEnabled` / `servicingEnabled` ;
- preview/simulation ;
- DRAFT/REVIEW/APPROVED/PUBLISHED/RETIRED ;
- scheduling, rollout progressif, rollback prospectif ;
- maker-checker/step-up pour changements sensibles ;
- audit immuable et decision trace ;
- emergency kill switch avec comportement reject-new/read-only/allow-servicing selon produit.

## 10. Temps réel, offline et résilience

Temps réel sur surfaces pertinentes : statuts transactionnels, paiements, commandes, stocks, settlements, disputes, notifications et incidents. Toujours prévoir polling/retry/fallback si websocket/push temps réel indisponible.

Offline/faible réseau : seules les capacités explicitement conçues pour offline sont autorisées. Les opérations mises en file doivent être idempotentes, signées/horodatées si nécessaire, anti-replay, resynchronisées et réévaluées côté serveur avant effet financier final.

## 11. Matrice de statut delivery obligatoire

Pour chaque capability benchmark, maintenir au minimum :

`Capability -> Canon doc -> UX -> Backend -> Ledger -> MANSA Control -> Partner/Legal -> Offline -> Servicing -> Tests -> Delivery Status`.

Valeurs autorisées pour `Delivery Status` :

- `PRESENT_EXPLICIT`
- `PARTIAL`
- `ABSENT`
- `BACKEND_ONLY`
- `UX_INSUFFICIENT`
- `PARTNER_OR_REGULATION_DEPENDENT`

Aucun statut ne doit être promu automatiquement parce qu’un document voisin ou une table générique existe.

## 12. Critères de clôture du benchmark

Le benchmark de ce lot n’est considéré documenté correctement que si :

1. chaque capability listée dans 88/89 possède un owner produit/backend clair ;
2. les surfaces Client/Pro/Commerce/POS/Admin/Web/API/Jini concernées sont identifiées ;
3. les fonctions réglementées sont gardées derrière partner/country/legal readiness ;
4. pricing, ledger, settlement et reconciliation sont reliés lorsque financier ;
5. les parcours offline/faible réseau sont explicitement sûrs ;
6. les servicing rights existants ne disparaissent pas lors d’un OFF commercial ;
7. l’exclusion Mode Rue/Safe Contexts reste respectée ;
8. les tests de non-contournement deep-link/API/ancienne app existent ;
9. les matrices 88/89/90 ne se contredisent pas ;
10. les deux dépôts MANSA contiennent le même contenu fonctionnel pour ce lot.
