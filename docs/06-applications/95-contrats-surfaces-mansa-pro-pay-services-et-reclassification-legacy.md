# 95 — Contrats canoniques de surfaces MANSA Pro, MANSA Pay et MANSA Services

> **STATUT : CANONIQUE — COMPLÉMENT DE LA CARTOGRAPHIE 92**
>
> Ce document précise comment les anciennes applications, portails et consoles doivent être implémentés sous les produits parents courants. Il ne supprime aucune exigence métier valide des documents historiques. En cas de conflit de hiérarchie produit, `92-cartographie-produit-canonique-mansa-2026.md` et `93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md` prévalent.

## 1. Règle fondamentale

Une spécification historique peut rester très détaillée sans conserver le statut de produit autonome. Le développement doit distinguer :

- le **produit commercial** ;
- la **surface** mobile/web/terminal ;
- le **workspace** métier ;
- le **module partagé** ;
- le **service backend** ;
- l’**entitlement** donnant accès ;
- les **hard gates** pays, partenaire, conformité, sécurité et risque.

Aucun nouveau package, application distribuée ou ledger ne doit être créé uniquement parce qu’un document legacy utilise les mots `Application`, `Portail`, `Console` ou `Back-office`.

---

## 2. MANSA Pro — enveloppe professionnelle commune

`productId = mansa.pro`.

MANSA Pro couvre les expériences professionnelles autorisées : commerçant, indépendant, artisan, prestataire, restaurant, hôtel, pharmacie, salon, boutique, supermarché, PME, grande entreprise et autres catégories configurables.

Les documents historiques suivants deviennent des sous-spécifications de MANSA Pro :

- `43-application-mansa-agent-...` pour l’espace Agent ;
- `44-application-commerce-...` ;
- `75-application-commercant-mansa.md` ;
- `77-portail-web-commercant-mansa.md` ;
- `78-mansa-pro-enterprise-banking-operations-et-services-professionnels.md` ;
- les documents Commerce transverses compatibles.

### 2.1 Surfaces

MANSA Pro peut exposer :

- application mobile professionnelle ;
- web app professionnelle ;
- tablette / mode caisse métier ;
- surfaces embarquées autorisées ;
- espace Agent conditionnel.

Ces surfaces consomment les mêmes organisations, identités, permissions, catalogues, commandes, factures, stocks, données clients autorisées et services financiers partagés. Elles ne doivent pas créer des silos incompatibles.

### 2.2 Onboarding par métier

Le type d’activité est administrable. Il pilote :

- navigation recommandée ;
- modules visibles ;
- modèles de catalogue ;
- unités métier ;
- stocks ou services non stockables ;
- rendez-vous/réservations ;
- besoins de conformité ;
- périphériques ;
- analytics ;
- offres et entitlements.

Un petit commerce ne doit pas recevoir automatiquement une interface ERP complexe. Une entreprise avancée peut obtenir davantage de modules sans changer de produit.

Aucun nom de plan, tarif, quota ou bundle ne doit être hardcodé.

### 2.3 Multi-activité et organisations

Un même compte peut accéder à plusieurs organisations, enseignes, établissements ou activités. Le changement de contexte doit être explicite. Les données, fonds, settlement accounts, employés, stocks, factures, contrats et permissions restent isolés selon l’entité juridique et le scope autorisé.

---

## 3. Agent dans MANSA Pro

L’Agent est un **workspace de MANSA Pro**, pas un produit autonome.

L’accès est gouverné par un entitlement stable de type `agent.access` ou équivalent canonique.

### 3.1 Cas d’accès

**Agent-only** : l’utilisateur ouvre MANSA Pro et voit uniquement les fonctions Agent autorisées, notamment Accueil Agent, Dépôt, Retrait, Liquidité/Float, Commissions, Historique, Incidents et Support.

**Professionnel sans Agent** : aucun menu Agent, aucune route Agent, aucune API Agent autorisée.

**Professionnel + Agent** : changement d’espace explicite ; les permissions et les scopes serveur sont recalculés selon l’espace actif.

### 3.2 Séparation financière obligatoire

Ne jamais fusionner :

- float Agent ;
- commissions Agent ;
- fonds opérationnels du commerce ;
- revenus du commerce ;
- caisse commerce ;
- payable/settlement du commerce.

L’unification UX n’implique jamais l’unification des comptes ledger. Toute projection de solde doit identifier sa source et son rôle.

### 3.3 Enforcement

Masquer un menu n’est pas une sécurité. `agent.access`, RBAC/ABAC, statut Agent, organisation, pays, conformité, risk et capabilities sont vérifiés côté serveur pour toute opération.

---

## 4. MANSA Pay — parent officiel des surfaces d’acceptation

`productId = mansa.pay`.

Les anciens documents `Application TPE`, `POS/TPE`, SoftPOS et Tap to Pay deviennent des surfaces ou capacités de MANSA Pay.

### 4.1 Surfaces et capacités

Selon les hard gates réels, MANSA Pay peut couvrir :

- TPE Android ;
- terminal POS paiement ;
- SoftPOS ;
- Tap to Pay ;
- QR ;
- liens/checkout et autres canaux d’acceptation autorisés ;
- périphériques et fleet management associés.

La présence d’une capability dans la documentation ne signifie pas qu’elle est commercialement disponible.

### 4.2 Aucun second moteur financier

MANSA Pay réutilise obligatoirement :

- Payment Orchestration ;
- Pricing & Commission Engine ;
- Ledger ;
- Settlement ;
- Reconciliation ;
- Refund/Reversal ;
- Risk/Fraud ;
- KYC/KYB ;
- Audit.

Un terminal ou SoftPOS ne tient jamais un ledger parallèle faisant autorité.

### 4.3 Offres MANSA Pay

Les offres peuvent configurer :

- accès logiciel ;
- TPE physique ;
- SoftPOS ;
- Tap to Pay ;
- nombre d’appareils ;
- remote management ;
- support/maintenance ;
- quotas ;
- frais et commissions ;
- options hardware ;
- pays/devise ;
- provider/acquirer ;
- OS/NFC ;
- KYB ;
- risk/compliance/legal.

Les exemples de prix ne sont jamais des constantes produit. Les hard gates provider/acquirer, certification, appareil, pays, sécurité, Legal, Compliance et Risk ont priorité sur les entitlements commerciaux.

---

## 5. MANSA Services — portail web unique multi-espace

`productId = mansa.services`.

MANSA Services regroupe sous un même produit web les anciennes familles de portails sectoriels.

### 5.1 Espaces canoniques

Les espaces peuvent inclure :

- Gouvernement / collectivités ;
- Institutions ;
- Banques / partenaires financiers ;
- Écoles / universités ;
- Entreprises / employeurs ;
- Développeurs / API ;
- Partenaires ;
- autres catégories activées ultérieurement.

Les documents legacy `50` à `54` et autres specs sectorielles pertinentes deviennent des sous-spécifications de ces espaces.

### 5.2 Ce qui est partagé

Tous les espaces MANSA Services partagent, lorsque pertinent :

- identité / SSO ;
- Organizations/Spaces ;
- design system ;
- audit ;
- sécurité ;
- RBAC/ABAC ;
- Capability Engine ;
- Entitlement Engine ;
- configuration pays ;
- moteur documentaire ;
- notifications ;
- support ;
- observabilité.

### 5.3 Ce qui reste spécifique

Chaque espace peut conserver :

- onboarding et KYB/KYC adaptés ;
- contrats ;
- navigation ;
- dashboards ;
- workflows ;
- branding contextuel ;
- permissions ;
- APIs/scopes ;
- documents légaux ;
- SLA ;
- processus de validation.

L’unification du produit ne doit pas provoquer de fuite de données entre tenants ou secteurs.

### 5.4 Espace Développeurs

Le Developer Portal devient une expérience de MANSA Services. Les APIs, SDK, produits API, scopes, webhooks, sandbox et checkout restent des **capacités techniques/commerciales** indépendamment du lieu où leur UX d’administration est rendue.

Déplacer le portail UX sous MANSA Services ne doit jamais casser les contrats API, versions, credentials ou URLs publiques existantes sans migration formelle.

---

## 6. MANSA Control — reclassification des consoles internes

`productId = mansa.control`.

Les anciennes surfaces suivantes sont des workspaces/surfaces internes de MANSA Control :

- Admin Lite → surface mobile/opérationnelle ;
- Portail Admin Web → surface web principale ;
- Finance/Treasury → workspace ;
- Fraud/Risk → workspace ;
- Security → workspace ;
- Support → workspace ;
- Data/Analytics → workspace ;
- Compliance → workspace ;
- SRE/Observability → workspace ;
- Content/Localization → workspace ;
- Provider Ops / Country Ops → workspaces.

Toutes les vues utilisent la même configuration autoritative. Une équipe ne doit pas maintenir une copie concurrente des règles d’un produit.

---

## 7. Product Registry et renommage commercial

Pour chaque produit, conserver au minimum :

- `productId` stable ;
- `displayName` ;
- `shortName` ;
- descriptions ;
- traductions ;
- icon/branding metadata ;
- type de produit ;
- surfaces ;
- plateformes ;
- audience ;
- ownerTeam ;
- modules ;
- workspaces ;
- canonical docs ;
- legacy docs ;
- lifecycle status.

Un Admin autorisé peut modifier les noms commerciaux et métadonnées sans modifier `productId`, API contract, ledger references, permissions ou analytics historiques. Les changements sont versionnés, audités et soumis à approbation selon criticité.

---

## 8. Bundles et entitlements cross-produits

Une offre peut attribuer des droits à plusieurs produits : MANSA → Hub/Pro/Pay, MANSA Pro → Hub/Pay/API, etc.

Le resolver doit prendre en compte :

- droits directs ;
- plans ;
- add-ons ;
- bundles ;
- promotions ;
- essais ;
- custom contracts ;
- organisation overrides ;
- quotas ;
- pays ;
- dates d’effet/fin ;
- grandfathering ;
- version d’app ;
- hard gates.

Un particulier recevant un droit Pro ne devient jamais automatiquement un faux commerce : il doit créer ou activer une activité/organisation avant d’utiliser les fonctions professionnelles.

Les chevauchements doivent être résolus de façon déterministe afin d’éviter doubles paiements incohérents et droits fantômes.

---

## 9. Pricing, commissions et séparation comptable

Toute surface de ces produits consomme le Pricing & Commission Engine central : fixe, %, fixe+%, min/max, paliers, gratuité, quota, volume, pays, devise, canal, plan, partenaire, utilisateur/organisation, taxes, promotions, dates et snapshot historique.

Règle non négociable :

`Pricing/Commission != Ledger != Settlement != Reconciliation`.

Le pricing détermine l’économie ; le ledger comptabilise ; le settlement exécute les obligations ; la reconciliation vérifie les mouvements externes.

---

## 10. Temps réel transverse

Les surfaces utilisent le backbone événementiel commun. Exemple :

`paiement MANSA Pay → vente MANSA Pro → stock → commande Hub → dashboard Pro → monitoring Control → commission/settlement/reconciliation`.

Le temps réel améliore l’expérience et la supervision mais ne remplace jamais la vérité financière autoritative.

---

## 11. Matrice de migration legacy

| Legacy | Parent canonique | Type courant | Règle |
|---|---|---|---|
| Application Agent | MANSA Pro | workspace/surface | `agent.access`, finances séparées |
| Application Commerce/Commerçant | MANSA Pro | surface métier | conserver fonctions Commerce |
| Portail Web Commerçant | MANSA Pro | web app | même organisation et mêmes services |
| Enterprise/B2B Pro | MANSA Pro | spécialisation | modules selon entitlements |
| Application TPE | MANSA Pay | terminal surface | réutilise finance commune |
| SoftPOS/Tap to Pay | MANSA Pay | capabilities | hard gates appareil/provider/pays |
| Admin Lite | MANSA Control | surface mobile | permissions internes |
| Admin Web | MANSA Control | surface web | cockpit principal |
| Finance/Fraud/Security/Data/Support consoles | MANSA Control | workspaces | même source de config |
| Portail Institutions/Gouvernement | MANSA Services | espace | tenant + workflows spécifiques |
| Portail Banques | MANSA Services | espace | contrats/scopes spécifiques |
| Portail Écoles | MANSA Services | espace | workflows éducation |
| Portail Entreprises | MANSA Services | espace | workflows employeurs |
| Developer Portal | MANSA Services | espace | APIs restent produits techniques |
| Partner Portal | MANSA Services | espace | isolation partenaire stricte |

---

## 12. Règles pour Codex et le développement

Avant de créer une nouvelle app ou un nouveau portail :

1. vérifier la cartographie 92 ;
2. identifier le produit parent ;
3. vérifier si le besoin est une surface, un workspace ou un module ;
4. réutiliser Organizations/Spaces, Identity, Capability, Entitlement, Pricing, Audit et Event Bus ;
5. ne pas créer de ledger ou moteur pricing parallèle ;
6. conserver les hard gates ;
7. ajouter une migration explicite si une URL, app package ou API historique doit changer ;
8. documenter le mapping legacy → parent canonique.

---

## 13. Critères d’acceptation

- Agent-only ne voit aucune fonctionnalité Commerce non autorisée.
- Commerce-only ne voit aucune fonctionnalité Agent.
- Commerce+Agent peut changer d’espace sans fusionner les fonds.
- Un TPE/SoftPOS/Tap to Pay est identifié comme surface/capability MANSA Pay.
- Les offres MANSA Pay restent soumises aux hard gates.
- Les espaces Gouvernement, Banque, École, Entreprise, Développeur et Partenaire utilisent MANSA Services comme produit parent.
- Les consoles internes sont des workspaces MANSA Control.
- Les display names sont modifiables sans changer les IDs techniques.
- Les bundles cross-produits sont résolus côté serveur et versionnés.
- Les anciennes specs détaillées restent consultables et utiles, mais ne recréent pas des produits autonomes.
- Aucun second ledger, pricing engine, settlement engine ou entitlement engine n’est créé par surface.