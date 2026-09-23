# Navigation & Icon Configuration Engine — MANSA

## 1. Statut, objectif et source de vérité

Ce document est la source de vérité transverse pour la configurabilité des noms, labels, traductions, icônes et structures de navigation dans l’écosystème MANSA. Il complète le Design System, l’internationalisation, MANSA Control, les applications Client/Pro/Services/Agent, POS/TPE, Hub/Annuaire, portails web et mécanismes de remote configuration existants sans remplacer leurs responsabilités propres.

Objectif : permettre à MANSA Control de faire évoluer de manière sûre, versionnée et auditée les éléments métier/navigation sans nouvelle publication applicative lorsque la version cliente sait déjà interpréter la configuration correspondante.

Principe fondamental : **le nom visible, l’icône, l’ordre et la visibilité sont de la présentation ; l’identité métier interne ne change jamais**.

Le moteur n’est jamais l’autorité métier pour le ledger, les droits financiers, l’éligibilité produit, le KYC/KYB, la conformité, les limites, le pricing ou les capabilities réglementaires : il ne fait que refléter des capacités réellement autorisées par les services métier.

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
- portails Développeurs et Partenaires ;
- surfaces web authentifiées ;
- toute future surface consommant la configuration distante MANSA.

Chaque surface conserve ses contraintes propres. Un item peut être autorisé sur Client mais interdit sur POS, ou visible sur Pro uniquement pour certains plans, pays, rôles ou entitlements.

---

## 3. Séparation obligatoire : icônes métier vs icônes système

### 3.1 Icônes métier/navigation configurables

Peuvent être configurées depuis MANSA Control, uniquement via un catalogue approuvé : Envoyer, Recevoir, Cartes, Coffres/Épargne/Objectifs, Investir, Assurance, Crédit, Tontine, Cagnotte, Voyage, Récompenses, Services, Agents, Commerce, Factures, Stock, Paiements, Transferts et autres modules métier validés.

### 3.2 Icônes système/UX contrôlées par le Design System

Ne sont pas arbitrairement remplaçables depuis l’Admin : retour, fermer, recherche, paramètres système, menu système, succès/erreur/avertissement standards, chargement, contrôles d’accessibilité, indicateurs de sécurité, confirmations critiques, icônes réglementaires ou réseau imposées.

Cette séparation évite les ambiguïtés de sécurité, les dark patterns, les régressions d’accessibilité et la dérive visuelle.

---

## 4. Modèle canonique `NavigationItem`

```ts
type NavigationItem = {
  id: string;                  // UUID interne immuable
  key: string;                 // ex: client.cards — immuable
  semanticAction?: string;     // ex: OPEN_CARDS
  surface: Surface;
  section: string;
  parentId?: string;           // hiérarchie / sous-navigation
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
  requiredClientCapabilities?: string[];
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

Un simple renommage/rebranding ne change jamais : `id`, `key`, contrats API, permissions, identifiants analytics, références ledger, identifiants de capability ni sémantique de routing interne.

Exemple : `client.savings` peut s’afficher comme « Coffres », « Épargne » ou « Objectifs » selon langue/pays/campagne, mais son identité technique reste `client.savings`.

### 4.2 Hiérarchie et structure

`parentId`, `section` et `order` permettent navigation racine, sous-navigation et regroupement. Le serveur refuse : cycle parent/enfant, parent absent, profondeur supérieure à la capacité de la surface, doublon d’ordre interdit par politique ou enfant visible sous parent indisponible sans règle explicite de reparenting/fallback.

Une modification de structure ne doit jamais modifier silencieusement la route métier ; elle déplace seulement la présentation d’un item déjà supporté.

---

## 5. Traductions et labels

Le moteur est multi-langues et multi-pays.

Ordre de fallback recommandé :

1. langue + pays ;
2. langue globale ;
3. langue par défaut du pays ;
4. français global MANSA ;
5. `fallback.labelKey` embarqué.

Contraintes : limites de caractères par surface, preview sur tailles réelles, warning/refus pour débordement, prise en charge RTL future, lecteurs d’écran, formats typographiques locaux et interdiction de traductions qui masquent la nature réelle d’une action sensible.

Les analytics utilisent `id`/`key`, jamais le texte visible, afin qu’un renommage ne casse pas funnels ni séries temporelles.

---

## 6. `Icon Registry`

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

Sont interdits : emojis comme icône métier officielle, URL distante arbitraire, SVG avec script/iframe/référence externe/payload actif, asset hors limites de poids/dimensions, asset sans licence/provenance ou non approuvé.

Pipeline upload : validation MIME/signature → sanitation SVG → suppression contenu actif/références externes → contrôle dimensions/poids → rendu sandbox → contraste/accessibilité → scan sécurité → droits/licence → REVIEW si nécessaire → publication versionnée.

La dépréciation doit conserver alias et fallback pour anciennes configs ; un asset retiré pour raison juridique/sécurité peut être neutralisé d’urgence avec fallback approuvé.

---

## 7. MANSA Control — `Navigation & Icon Configuration Manager`

L’Admin permet de gérer : `displayName`, `shortName`, description, traductions, icônes normal/selected/disabled, ordre, section, parent, visibilité, pays, segment, plan/entitlement, type utilisateur, campagne, dates d’effet, feature/capability flags, compatibilité version client, light/dark, preview, historique et rollback.

### 7.1 Workflow

`DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> RETIRED`

Maker-checker obligatoire selon politique pour : navigation financière principale, renommage produit réglementé, masquage/affichage massif par pays, changement d’icône pouvant altérer la compréhension, déplacement structurel important, modification massive ou changement lié à Legal/Compliance.

### 7.2 Preview obligatoire

Prévisualisation au minimum : iOS, Android, tablette, web, POS/TPE si ciblé, light/dark, langue/pays choisis, largeur compacte et version cliente représentative.

Le preview doit afficher aussi : item non éligible, item masqué, fallback label/icon, parent absent, ancienne version app, mode offline et conflit capability.

### 7.3 Publication planifiée et concurrence

Chaque draft conserve `baseRevision`. Une publication basée sur une version dépassée échoue en `409 CONFIG_REVISION_CONFLICT`. La publication planifiée enregistre auteur, approbateur, date d’effet, portée, diff, justification et hash.

Rollback = nouvelle version prospective basée sur une version antérieure ; jamais suppression ou réécriture de l’historique.

---

## 8. Remote Configuration et cache

Une configuration distante est appliquée seulement si : schéma supporté, signature valide, checksum valide, version compatible, ciblage valide, routes connues, icônes autorisées et capabilities supportées.

Chaque client garde :

1. config distante courante valide ;
2. `lastKnownGood` ;
3. fallback embarqué.

Résolution : `remote valid -> lastKnownGood -> bundled fallback`.

Le cache utilise version/ETag, TTL contrôlé, invalidation push si supportée, refresh au démarrage/foreground avec throttling et jitter. Une expiration de cache ne doit jamais rendre l’app inutilisable.

Une config corrompue est rejetée atomiquement : aucune application partielle.

### 8.1 Compatibilité anciennes versions

Le serveur ne distribue jamais un item nécessitant une capability absente du client. `appVersionMin`, `appVersionMax` et `requiredClientCapabilities` permettent le filtrage. Les routes non supportées restent invisibles ; les icônes non supportées utilisent un fallback approuvé.

### 8.2 Kill switch et rollback rapide

MANSA Control peut désactiver immédiatement une version/configuration défectueuse ou un asset compromis. Le kill switch n’autorise pas l’Admin à activer un produit métier indisponible ; il ne fait que retirer ou revenir à une présentation sûre.

---

## 9. Validation serveur avant publication

Refus obligatoire si : `id/key` dupliqué, parent invalide/cycle, route inconnue, deep-link invalide, conflit de route, icône non publiée/non autorisée, plage de dates incohérente, pays/segment/plan inconnu, capability impossible, label/fallback requis manquant, version client incompatible, révision obsolète, identifiant immuable modifié, permission Admin insuffisante, asset expiré juridiquement ou structure non supportée par la surface.

Les deep-links et routes sont choisis dans un registre/allowlist de destinations supportées ; aucune URL arbitraire ne doit pouvoir transformer le moteur en mécanisme d’open redirect.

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
POST   /v1/admin/navigation/versions/:version/disable
GET    /v1/admin/icons
POST   /v1/admin/icons/upload
POST   /v1/admin/icons/:id/approve
POST   /v1/admin/navigation/preview
```

Les endpoints clients retournent uniquement une configuration déjà filtrée/validée pour le contexte ou une structure signée permettant un filtrage local sûr.

---

## 11. Événements

Événements minimum : `navigation.config.draft.created`, `navigation.config.review.requested`, `navigation.config.approved`, `navigation.config.published`, `navigation.config.rollback.requested`, `navigation.config.rolled_back`, `navigation.config.disabled`, `navigation.config.client.applied`, `navigation.config.client.fallback_used`, `navigation.config.invalid_detected`, `icon.asset.uploaded`, `icon.asset.approved`, `icon.asset.deprecated`, `icon.asset.blocked`.

Chaque événement conserve `configVersion`, `surface`, `actorId`, `timestamp`, `correlationId` et contexte pertinent.

---

## 12. RBAC / ABAC

Permissions minimales : `navigation.read`, `navigation.edit`, `navigation.review`, `navigation.approve`, `navigation.publish`, `navigation.rollback`, `navigation.disable`, `icon.read`, `icon.upload`, `icon.approve`, `icon.deprecate`.

ABAC peut limiter par pays, marque, surface, entité légale, environnement et responsabilité métier. L’auteur d’un changement sensible ne doit pas être son unique approbateur lorsque maker-checker est requis.

---

## 13. Conformité et garde-fous produit

La configurabilité ne doit jamais servir à : masquer des frais ; camoufler une action sensible ; rendre trompeuse une action de paiement/retrait/crédit/investissement ; présenter un produit réglementé comme disponible là où il ne l’est pas ; contourner entitlement, permission, KYC/KYB, Legal/Compliance ; modifier la sémantique ledger ; transformer une promotion en information réglementaire ; masquer le vrai fournisseur d’un service réglementé.

Les labels réglementaires critiques peuvent être verrouillés ou exiger Legal/Compliance approval.

---

## 14. Offline, faible réseau et POS/TPE

Offline : `lastKnownGood`, puis fallback embarqué. Aucune nouvelle route distante ne devient exécutable sans support local.

Sur POS/TPE et appareils faibles : taille maximale de config/assets, cache borné, décodage limité, absence d’animations lourdes et fallback statique. La récupération de config ne doit pas bloquer l’encaissement.

---

## 15. Analytics et observabilité

Chaque impression/clic conserve au minimum : `navigationItemId`, `navigationItemKey`, `configVersion`, `surface`, `locale`, `country`, segment/plan si privacy-safe, variante et fallback utilisé.

Métriques : fetch/apply success-error, fallback rate, invalid config rate, stale cache age, rendu échoué, icon asset failure, CTR/adoption, adoption avant/après changement, rollback count/time-to-recovery, clients incompatibles, versions encore actives et échecs de deep-link.

Les dashboards doivent permettre de corréler toute variation à la version exacte de configuration.

---

## 16. Audit, versioning et preuves

Chaque publication crée un snapshot immuable avec : version, auteur, approbateurs, diff, raison, ticket/campagne si disponible, date de publication, date d’effet, portée, hash, statut, résultat validations, version de schéma et assets référencés.

Le journal d’audit permet de reconstruire quelle navigation exacte était servie à une surface donnée pour une date/version déterminée.

---

## 17. Matrice de consommation par surface

| Surface | Configurable | Contraintes supplémentaires |
|---|---|---|
| Client | labels, icônes métier, ordre, sections, visibilité | ne jamais casser les cinq espaces/navigation primaire validée sans changement produit explicite ; compatibilité app obligatoire |
| Pro/Commerce | labels, modules, raccourcis, sections | RBAC organisation, plan, métier, site |
| Services | catégories, services, campagnes | disponibilité réelle pays/partenaire/capability |
| Agent | actions métier et services disponibles | droits agent, float/capabilities et conformité |
| POS/TPE | raccourcis et modules métier autorisés | performance, faible ressource, aucune gêne encaissement |
| MANSA Control | modules/menus selon rôle | RBAC/ABAC strict ; pas de masquage d’alertes critiques par simple config |
| Developer/Partner | sections, docs/outils disponibles | entitlement/scopes/contrat |

Cette matrice évite qu’une même configuration soit supposée identique sur toutes les surfaces.

---

## 18. Tests obligatoires

Couvrir au minimum : changement de nom sans changement d’ID ; changement icône normal/selected/disabled ; langue/pays ; fallback traduction ; label trop long ; ordre ; parent/enfant ; cycle hiérarchique ; masquage/affichage ; ciblage pays/segment/plan/entitlement ; scheduling ; rollback ; kill switch ; config corrompue ; absence réseau ; cache obsolète ; ancienne version app ; capability client absente ; icône non supportée ; SVG malveillant ; asset expiré ; conflit de routes ; deep-link invalide/open redirect ; droits insuffisants ; maker-checker ; publication concurrente ; analytics après renommage ; préservation IDs ; dark/light ; accessibilité ; POS/TPE faible ressource ; retour automatique à `lastKnownGood` après hausse d’erreurs.

---

## 19. Critères d’acceptation

Le moteur est acceptable lorsque :

- un Admin autorisé peut renommer/changer l’icône d’un item métier sans release mobile sur versions compatibles ;
- les six dimensions de ciblage et la hiérarchie restent déterministes ;
- aucune modification visuelle ne change l’identité technique ;
- toutes les configs sont versionnées, auditables et rollbackables ;
- les clients survivent à une panne remote config ;
- aucune icône/route arbitraire dangereuse n’est distribuée ;
- l’internationalisation fonctionne avec fallback ;
- anciennes versions et appareils faibles reçoivent uniquement ce qu’ils savent rendre ;
- icônes métier et système restent séparées ;
- analytics restent cohérents après renommage ;
- pays/plan/entitlement/capability ne peuvent pas être contournés ;
- maker-checker s’applique aux changements sensibles ;
- une config invalide n’est jamais appliquée partiellement ;
- logs, analytics et audit identifient la version exacte servie.

---

## 20. Intégration avec les documents canoniques

- Le **Design System** définit les icônes système, règles visuelles, contraste, tailles et états ; ce moteur ne peut pas les contourner.
- Le document **Internationalisation & localisation** définit les locales, fallback linguistique, formats et politique de traduction ; ce moteur consomme ces règles.
- **MANSA Control** fournit workflow, RBAC/ABAC, maker-checker, scheduling, preview, audit et rollback.
- Les **applications** déclarent leurs routes et `clientCapabilities` supportées ; la remote config ne peut pas créer une fonctionnalité absente du binaire.
- Le **Capability/Feature Registry** reste l’autorité de disponibilité produit ; la navigation ne peut qu’en refléter l’état.

Toute évolution future doit compléter cette source de vérité plutôt que recréer un moteur concurrent.
