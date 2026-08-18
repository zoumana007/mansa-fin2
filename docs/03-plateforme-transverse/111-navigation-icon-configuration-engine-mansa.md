# Navigation & Icon Configuration Engine — MANSA

## 1. Statut et objectif

Ce document est la source de vérité transverse pour la configurabilité des noms, labels, traductions, icônes et structures de navigation dans l’écosystème MANSA. Il complète le Design System, l’internationalisation, MANSA Control, les applications Client/Pro/Services, POS/TPE et les mécanismes de remote configuration existants sans remplacer leurs responsabilités propres.

Objectif : permettre à MANSA Control de faire évoluer de manière sûre et auditée les éléments métier/navigation sans nouvelle publication applicative lorsque la capacité technique de la version cliente le permet, tout en préservant les identifiants techniques, la sécurité, l’accessibilité, la conformité, les analytics, les routes et les contrats API.

Principe fondamental : **le nom visible et l’icône sont de la présentation ; l’identité métier interne ne change jamais**.

---

## 2. Périmètre transverse

Le moteur couvre au minimum :

- MANSA Client ;
- MANSA Pro / Commerce ;
- MANSA Services ;
- MANSA Control / Admin ;
- MANSA Agent ;
- POS / TPE / SoftPOS ;
- Hub / Annuaire lorsque pertinent ;
- portails développeurs, partenaires et surfaces web authentifiées ;
- toute future surface qui consomme une navigation/configuration distante MANSA.

Chaque surface garde ses contraintes propres. Un élément peut être autorisé sur mobile Client mais interdit sur POS, ou visible sur Pro uniquement pour certains plans/pays.

---

## 3. Séparation obligatoire : icônes métier vs icônes système

### 3.1 Icônes métier/navigation configurables

Peuvent être configurées depuis MANSA Control, uniquement via un catalogue approuvé :

- Envoyer ;
- Recevoir ;
- Cartes ;
- Coffres / Épargne / Objectifs ;
- Investir ;
- Assurance ;
- Crédit ;
- Tontine ;
- Cagnotte ;
- Voyage ;
- Récompenses ;
- Services ;
- Agents ;
- Commerce ;
- Factures ;
- Stock ;
- Paiements ;
- Transferts ;
- autres modules métier validés.

### 3.2 Icônes système/UX non arbitrairement configurables

Restent sous contrôle du Design System et ne peuvent pas être remplacées librement depuis l’Admin :

- retour ;
- fermer ;
- recherche ;
- paramètres de base ;
- menu système ;
- succès/erreur/avertissement standards ;
- chargement ;
- contrôles d’accessibilité ;
- indicateurs de sécurité ;
- confirmations critiques ;
- icônes réglementaires ou réseau imposées.

Cette séparation évite une dérive visuelle, des ambiguïtés de sécurité, des dark patterns et des régressions d’accessibilité.

---

## 4. Modèle canonique `NavigationItem`

Chaque élément configurable possède un identifiant technique stable. Exemple conceptuel :

```ts
type NavigationItem = {
  id: string;
  key: string;
  semanticAction?: string;
  surface: Surface;
  section: string;
  route: string;
  deepLink?: string;
  displayName: LocalizedText;
  shortName?: LocalizedText;
  description?: LocalizedText;
  iconId: string;
  selectedIconId?: string;
  disabledIconId?: string;
  order: number;
  visible: boolean;
  active: boolean;
  countries?: string[];
  segments?: string[];
  plans?: string[];
  entitlements?: string[];
  userTypes?: string[];
  campaigns?: string[];
  startAt?: string;
  endAt?: string;
  featureFlags?: string[];
  capabilityFlags?: string[];
  appVersionMin?: string;
  appVersionMax?: string;
  accessibility: {
    ariaLabel?: LocalizedText;
    hint?: LocalizedText;
    role?: string;
  };
  visualVariants?: {
    lightIconId?: string;
    darkIconId?: string;
  };
  fallback: {
    labelKey: string;
    iconId: string;
    route: string;
  };
  revision: number;
};
```

### 4.1 Champs immuables

Les champs suivants ne doivent jamais être modifiés lors d’un simple renommage/rebranding :

- `id` ;
- `key` ;
- contrats API ;
- permissions ;
- identifiants analytics ;
- références ledger ;
- identifiants de capability ;
- logique de routing interne.

Exemple : `client.savings` peut être affiché comme « Coffres », « Épargne » ou « Objectifs » selon langue/pays/campagne, mais l’identifiant métier reste `client.savings`.

---

## 5. Traductions et labels

Le moteur est multi-langues et multi-pays.

### 5.1 Fallback recommandé

Ordre de résolution :

1. langue + pays ;
2. langue globale ;
3. langue par défaut du pays ;
4. français global MANSA ;
5. `fallback.labelKey` local embarqué.

### 5.2 Contraintes UX

- limites de caractères par surface ;
- validation automatique du débordement ;
- preview sur tailles d’écran réelles ;
- refus ou warning pour labels trop longs ;
- prise en charge RTL future si nécessaire ;
- accessibilité et lecteurs d’écran ;
- aucune traduction ne doit masquer la nature réelle d’une action sensible.

### 5.3 Analytics

Les analytics utilisent `item.key`/`id`, jamais le texte visible. Ainsi, un renommage n’interrompt ni les funnels ni les séries temporelles.

---

## 6. Icon Registry

MANSA maintient un catalogue versionné d’icônes autorisées.

### 6.1 Modèle conceptuel

```ts
type IconAsset = {
  id: string;
  family: string;
  name: string;
  version: string;
  assetType: 'SVG' | 'LOTTIE_STATIC_FRAME' | 'BUNDLED_ASSET';
  normalAsset: string;
  selectedAsset?: string;
  disabledAsset?: string;
  width: number;
  height: number;
  strokeMode?: string;
  fillMode?: string;
  contrastRating: string;
  accessibleName?: string;
  allowedSurfaces: Surface[];
  rights: {
    owner: string;
    license: string;
    attributionRequired: boolean;
    expiresAt?: string;
  };
  status: 'DRAFT' | 'REVIEW' | 'APPROVED' | 'PUBLISHED' | 'DEPRECATED' | 'RETIRED';
  aliases?: string[];
  replacesIconId?: string;
  fallbackIconId?: string;
};
```

### 6.2 Upload et sécurité

Sont interdits :

- emoji comme icône métier officielle ;
- URL distante arbitraire ;
- SVG avec script, iframe, external references ou payload actif ;
- fichier dépassant les limites de poids/dimensions ;
- asset sans licence/provenance ;
- contenu non approuvé ou dangereux.

Pipeline upload :

1. validation MIME/signature ;
2. sanitation SVG ;
3. suppression scripts/références externes ;
4. contrôle dimensions/poids ;
5. rendu sandbox ;
6. contrôle contraste ;
7. scan sécurité ;
8. vérification droits/licence ;
9. REVIEW si asset nouveau ;
10. publication dans le registry versionné.

---

## 7. MANSA Control — Navigation & Icon Configuration Manager

Le portail Admin expose un espace dédié avec :

- recherche par surface/section/item ;
- édition `displayName`, `shortName`, description ;
- traductions ;
- choix icône normale/sélectionnée ;
- ordre ;
- section ;
- visibilité ;
- pays ;
- segment ;
- plan/entitlement ;
- type utilisateur ;
- campagne ;
- dates d’effet ;
- feature/capability flags ;
- compatibilité version app ;
- preview ;
- historique ;
- rollback.

### 7.1 Workflow de publication

États : `DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> RETIRED`.

Pour changement sensible ou massif : maker-checker obligatoire.

Exemples sensibles :

- modification de navigation financière principale ;
- renommage d’un produit réglementé ;
- masquage/affichage massif par pays ;
- changement d’icône pouvant modifier la perception d’une action ;
- modification de plus d’un seuil configurable d’items dans une publication.

### 7.2 Preview obligatoire

Avant publication, preview au minimum :

- iOS ;
- Android ;
- tablette ;
- web ;
- POS/TPE si ciblé ;
- light/dark ;
- langue/pays choisis ;
- ancien appareil/largeur compacte lorsque pertinent.

---

## 8. Remote Configuration et cache

### 8.1 Principe

La configuration distante est signée/versionnée et consommée par les clients uniquement si :

- schéma supporté ;
- signature valide ;
- version compatible ;
- checksum valide ;
- contraintes de ciblage valides ;
- routes/icônes reconnues.

### 8.2 Stratégie de cache

Chaque client garde :

1. config publiée courante valide ;
2. dernière config connue saine (`lastKnownGood`) ;
3. fallback embarqué dans l’application.

Résolution : `remote valid -> lastKnownGood -> bundled fallback`.

L’expiration du cache ne doit jamais rendre l’app inutilisable.

### 8.3 Invalidation

- ETag/version ;
- TTL contrôlé ;
- invalidation push lorsque supportée ;
- refresh au démarrage et reprise foreground avec throttling ;
- jitter pour éviter thundering herd ;
- rollback serveur immédiatement propagé autant que possible.

---

## 9. Validation serveur avant publication

Le serveur doit refuser une config si :

- `id/key` dupliqué ;
- route inconnue ;
- deep-link invalide ;
- conflit de route ;
- icône non publiée/non autorisée sur la surface ;
- plage de dates incohérente ;
- pays/segment/plan invalide ;
- capability impossible ;
- label requis manquant ;
- fallback manquant ;
- version client ciblée incompatible ;
- publication concurrente basée sur une révision obsolète ;
- tentative de modifier un identifiant technique immuable ;
- permission Admin insuffisante.

Optimistic locking : chaque draft/publication transporte `baseRevision` et échoue en `409 CONFIG_REVISION_CONFLICT` si la source a changé.

---

## 10. API canonique

```text
GET    /v1/navigation/config?surface=CLIENT&country=ML&locale=fr
GET    /v1/navigation/config/:version
GET    /v1/admin/navigation/items
POST   /v1/admin/navigation/drafts
PATCH  /v1/admin/navigation/drafts/:id
POST   /v1/admin/navigation/drafts/:id/submit-review
POST   /v1/admin/navigation/drafts/:id/approve
POST   /v1/admin/navigation/drafts/:id/publish
POST   /v1/admin/navigation/versions/:version/rollback
GET    /v1/admin/icons
POST   /v1/admin/icons/upload
POST   /v1/admin/icons/:id/approve
POST   /v1/admin/navigation/preview
```

Les endpoints clients ne retournent que la configuration validée/compatible pour le contexte demandé ou une structure signée permettant un filtrage local sûr selon l’architecture retenue.

---

## 11. Événements

Événements recommandés :

- `navigation.config.draft.created` ;
- `navigation.config.review.requested` ;
- `navigation.config.approved` ;
- `navigation.config.published` ;
- `navigation.config.rollback.requested` ;
- `navigation.config.rolled_back` ;
- `navigation.config.client.applied` ;
- `navigation.config.client.fallback_used` ;
- `navigation.config.invalid_detected` ;
- `icon.asset.uploaded` ;
- `icon.asset.approved` ;
- `icon.asset.deprecated`.

Chaque événement conserve `configVersion`, `surface`, `actorId`, `timestamp`, `correlationId` et contexte pertinent.

---

## 12. RBAC / ABAC

Permissions minimales :

- `navigation.read` ;
- `navigation.edit` ;
- `navigation.review` ;
- `navigation.approve` ;
- `navigation.publish` ;
- `navigation.rollback` ;
- `icon.read` ;
- `icon.upload` ;
- `icon.approve` ;
- `icon.deprecate`.

ABAC peut limiter par pays, marque, surface, entité légale, rôle ou environnement.

Principe de séparation des tâches : l’auteur d’un changement sensible ne doit pas être son unique approbateur lorsque maker-checker est requis.

---

## 13. Conformité et garde-fous produit

La configurabilité ne doit jamais servir à :

- masquer des frais ;
- camoufler une action sensible ;
- rendre trompeuse une action de paiement/retrait/crédit/investissement ;
- présenter un produit réglementé comme disponible là où il ne l’est pas ;
- contourner un entitlement, une permission ou une obligation KYC/KYB ;
- modifier la sémantique comptable/ledger ;
- faire passer une promotion pour une information réglementaire.

Les labels réglementaires critiques peuvent être verrouillés ou nécessiter Compliance/Legal approval.

---

## 14. Offline, faible réseau et anciennes versions

### Offline

L’application utilise `lastKnownGood`, puis fallback embarqué. Les routes non présentes dans la version locale restent invisibles.

### Ancienne version d’app

Chaque config peut déclarer `appVersionMin/appVersionMax` ou capabilities requises. Un client ancien ne reçoit jamais un item qu’il ne sait pas rendre/exécuter.

### Icône non supportée

Le client utilise `fallback.iconId` approuvé et émet un événement de fallback.

### Config corrompue

La config est rejetée atomiquement : pas d’application partielle. Retour à `lastKnownGood`.

---

## 15. Analytics et observabilité

Chaque impression/clic conserve au minimum :

- `navigationItemId` ;
- `navigationItemKey` ;
- `configVersion` ;
- `surface` ;
- `locale` ;
- `country` ;
- `segment/plan` si privacy-safe ;
- variante ;
- fallback utilisé ou non.

Métriques :

- config fetch success/error ;
- config apply success/error ;
- fallback rate ;
- invalid config rate ;
- stale cache age ;
- rendu échoué ;
- icon asset failure ;
- CTR/adoption par item ;
- adoption avant/après changement ;
- rollback count/time-to-recovery.

Les dashboards doivent permettre de corréler toute variation à la version exacte de configuration.

---

## 16. Audit et versioning

Chaque publication crée un snapshot immuable incluant :

- version ;
- auteur ;
- approbateur(s) ;
- diff ;
- raison ;
- ticket/campagne associé si disponible ;
- date publication ;
- date effet ;
- portée ;
- hash de config ;
- statut ;
- résultat des validations.

Rollback = nouvelle version prospective basée sur une version antérieure, jamais suppression/réécriture de l’historique.

---

## 17. Tests obligatoires

Couverture minimale :

1. changement de nom sans changement d’ID ;
2. changement d’icône ;
3. selected/unselected icon ;
4. changement de langue ;
5. traduction manquante et fallback ;
6. label trop long ;
7. ordre ;
8. masquage/affichage ;
9. ciblage pays ;
10. ciblage segment ;
11. ciblage plan/entitlement ;
12. scheduling début/fin ;
13. rollback ;
14. config corrompue ;
15. absence réseau ;
16. cache obsolète ;
17. ancienne version app ;
18. icône non supportée ;
19. asset SVG malveillant ;
20. conflit de routes ;
21. deep-link invalide ;
22. droits insuffisants ;
23. maker-checker ;
24. publication concurrente ;
25. analytics après renommage ;
26. préservation IDs techniques ;
27. reduced-motion/accessibilité si l’icône/élément comporte une animation ;
28. dark/light ;
29. POS/TPE faible ressource ;
30. rollback suite à hausse erreurs rendu.

---

## 18. Critères d’acceptation

Le moteur est acceptable lorsque :

- un Admin autorisé peut renommer et changer l’icône d’un item métier sans release mobile pour les versions compatibles ;
- aucune modification visuelle ne change l’identité technique ;
- toutes les configs sont versionnées, auditables et rollbackables ;
- les clients survivent à une panne de remote config ;
- aucune icône arbitraire dangereuse n’est distribuée ;
- l’internationalisation fonctionne avec fallback ;
- les anciennes versions d’app ne reçoivent pas de config incompatible ;
- le système distingue clairement icônes métier et système ;
- les analytics restent cohérents après renommage ;
- les règles de pays/plan/entitlement ne peuvent pas être contournées ;
- les changements sensibles suivent maker-checker ;
- une config invalide n’est jamais appliquée partiellement ;
- la même version de configuration peut être identifiée dans logs, analytics et audit.

---

## 19. Règle de gouvernance transverse

Le `Navigation & Icon Configuration Engine` est un moteur de présentation et de distribution de configuration. Il ne devient jamais une autorité métier pour les droits financiers, le ledger, le KYC/KYB, la conformité, les limites, l’éligibilité ou le statut réglementaire d’un produit. Ces décisions restent dans leurs services métier respectifs ; la navigation ne fait que refléter une capacité réellement autorisée.
