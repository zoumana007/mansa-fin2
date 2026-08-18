# 69 — Gouvernance, paramètres globaux et moteur de configuration Mansa

## 1. Objet du document

Ce document définit l'architecture officielle du **moteur de gouvernance et de configuration centralisée de Mansa**.

L'objectif est que **100 % des paramètres métier, techniques, financiers, réglementaires et fonctionnels destinés à évoluer par configuration** puissent être administrés sans modifier le code source. Cette règle n'autorise jamais MANSA Control à inventer une fonctionnalité absente du binaire, à contourner une capability métier, une exigence de sécurité, une obligation réglementaire ou un contrat partenaire.

Le moteur doit permettre :

- l'activation ou la désactivation de fonctionnalités ;
- la configuration des règles métier ;
- la gestion des pays ;
- la gestion des devises ;
- la gestion des commissions ;
- la gestion des plafonds ;
- la gestion des rôles ;
- la gestion des produits ;
- la gestion des partenaires ;
- la gestion des applications ;
- la gestion des API ;
- la gestion des services ;
- la gestion des workflows ;
- la gestion des notifications ;
- la gestion des campagnes ;
- la gestion des risques ;
- la gestion des paramètres de sécurité ;
- la gestion des paramètres IA ;
- la gestion des intégrations.

---

# 2. Principes

Le moteur doit être :

- centralisé ;
- sécurisé ;
- versionné ;
- auditable ;
- multi-pays ;
- multi-langues ;
- multi-devises ;
- hautement disponible ;
- extensible ;
- compatible avec tous les modules Mansa.

---

# 3. Paramètres globaux

Configuration de :

- nom commercial ;
- logo ;
- identité visuelle ;
- couleurs ;
- domaines ;
- URLs ;
- fuseaux horaires ;
- langues ;
- formats de date ;
- formats numériques ;
- formats monétaires ;
- unités de mesure.

---

# 4. Gestion des pays

Chaque pays possède sa configuration propre :

- devise ;
- langue ;
- fuseau horaire ;
- réglementation ;
- KYC ;
- KYB ;
- plafonds ;
- frais ;
- partenaires bancaires ;
- Mobile Money ;
- taxes ;
- services disponibles.

---

# 5. Activation des modules

Activation indépendante de :

- Cartes ;
- Wallet ;
- Mobile Money ;
- QR Payment ;
- NFC ;
- TPE ;
- GAB/DAB ;
- Agents ;
- Commerçants ;
- Bourses ;
- Paiement État ;
- Paiement scolaire ;
- Marketplace ;
- Jini IA ;
- Cashback ;
- Fidélité ;
- Coffres ;
- Cartes virtuelles ;
- Cartes jetables.

L'activation fonctionnelle reste séparée de la simple visibilité d'un item de navigation. Une fonctionnalité masquée n'est pas nécessairement désactivée ; une fonctionnalité désactivée doit être refusée côté backend lorsqu'elle concerne une nouvelle opération.

---

# 6. Paramètres financiers

Configuration de :

- frais ;
- commissions ;
- TVA ;
- minimum ;
- maximum ;
- arrondis ;
- partage des revenus ;
- remises ;
- promotions.

---

# 7. Paramètres de sécurité

Configuration de :

- MFA ;
- biométrie ;
- PIN ;
- durée des sessions ;
- verrouillage ;
- appareils autorisés ;
- géolocalisation lorsqu'elle est légitime et explicitement prévue ;
- chiffrement ;
- HSM ;
- clés ;
- certificats ;
- signatures.

Les paramètres de sécurité critiques ne doivent jamais être abaissés par un simple changement de présentation/navigation.

---

# 8. Paramètres des utilisateurs

Gestion de :

- types de comptes ;
- limites ;
- KYC ;
- statut ;
- suspension ;
- clôture ;
- préférences ;
- langues ;
- notifications.

---

# 9. Paramètres des cartes

Configuration de :

- réseaux réellement supportés par les partenaires, notamment Visa ou Mastercard lorsque contractuellement disponibles ;
- cartes virtuelles ;
- cartes physiques ;
- cartes premium ;
- cartes temporaires ;
- cartes jetables ;
- plafonds ;
- PIN ;
- activation.

---

# 10. Paramètres GAB/DAB

Configuration de :

- types de machines ;
- retrait ;
- dépôt ;
- consultation ;
- limites ;
- billets ;
- cassettes ;
- maintenance ;
- sécurité ;
- supervision.

---

# 11. Paramètres TPE

Gestion de :

- modèles ;
- firmware ;
- NFC ;
- QR ;
- imprimante ;
- mode hors ligne ;
- mises à jour ;
- terminaux.

---

# 12. Paramètres Mobile Money

Configuration de :

- opérateurs réellement intégrés ;
- frais ;
- limites ;
- disponibilité ;
- délais ;
- commissions.

---

# 13. Paramètres IA

Gestion de Jini :

- modèles IA ;
- prompts ;
- langues ;
- restrictions ;
- historique ;
- confidentialité ;
- niveau d'autonomie.

---

# 14. Paramètres API

Configuration de :

- références de clés API et politiques associées, jamais les secrets en clair ;
- quotas ;
- webhooks ;
- environnements ;
- Sandbox ;
- versions ;
- authentification.

---

# 15. Paramètres Notifications

Gestion de :

- SMS ;
- Email ;
- Push ;
- WhatsApp si partenariat et canal activés ;
- modèles ;
- langues ;
- priorités ;
- horaires.

---

# 16. Paramètres Workflow

Configuration de :

- validations ;
- approbations ;
- escalades ;
- rappels ;
- délais ;
- SLA.

---

# 17. Paramètres de conformité

Gestion de :

- AML ;
- CFT ;
- sanctions ;
- PEP ;
- gel des avoirs ;
- conservation ;
- audit.

---

# 18. Journal des modifications

Toute modification doit enregistrer :

- utilisateur ;
- ancienne valeur ;
- nouvelle valeur ;
- date ;
- heure ;
- justification ;
- approbateur ;
- pays concerné.

Le journal est append-only/immuable selon l'architecture d'audit MANSA et doit permettre de reconstruire la configuration effective à un instant donné.

---

# 19. Versionnement

Chaque changement de configuration est versionné et peut être restauré de manière prospective. Une restauration publie une nouvelle version basée sur un état antérieur ; elle ne réécrit pas l'historique.

---

# 20. Critères d'acceptation

Le moteur est validé lorsque :

- toutes les configurations destinées à être administrables sont centralisées ;
- un changement de configuration supporté n'impose pas une recompilation ;
- aucune configuration ne peut créer une capacité absente du client ou contourner une décision backend ;
- toutes les modifications sont historisées ;
- les paramètres sont multi-pays ;
- les paramètres sont sécurisés ;
- les restaurations fonctionnent ;
- les permissions sont respectées ;
- les audits sont complets.

---

# 21. Navigation, labels, traductions et icônes — intégration canonique

La source de vérité détaillée est :

`docs/03-plateforme-transverse/111-navigation-icon-configuration-engine-mansa.md`

Le moteur global de configuration ne doit pas recréer un second système de navigation. Il délègue au **Navigation & Icon Configuration Engine** tout ce qui concerne les éléments de navigation et d'affichage métier sur MANSA Client, MANSA Pro/Commerce, MANSA Services, MANSA Agent, MANSA Control, POS/TPE, Hub/Annuaire, portails Développeurs/Partenaires et autres surfaces compatibles.

Pour chaque item de navigation configurable, MANSA Control doit pouvoir gérer, lorsque la surface cliente le supporte déjà :

- identifiant interne stable et clé métier immuable ;
- `displayName` localisé, `shortName`, description et métadonnées d'accessibilité ;
- `icon`, `selectedIcon`, état disabled et variantes light/dark ;
- ordre, section, parent/hiérarchie ;
- route/deep-link provenant d'un registre autorisé ;
- visibilité et état actif/inactif ;
- pays, segment, plan/entitlement, type utilisateur, campagne ;
- date de début/fin ;
- feature flags/capability flags ;
- compatibilité versions clientes et capabilities de rendu ;
- fallback label, icône et route sûrs.

Un changement de nom ou d'icône ne modifie jamais ID, clé technique, contrat API, permission, analytics, ledger ou identité métier.

---

# 22. Icon Registry et séparation métier/système

Les **icônes métier/navigation** peuvent être choisies depuis un `Icon Registry` approuvé et versionné. Les **icônes système/UX critiques** — retour, fermer, recherche, états standard, accessibilité, indicateurs de sécurité et autres contrôles Design System — restent contrôlées par le Design System et ne sont pas librement remplaçables dans MANSA Control.

Le `Icon Registry` conserve au minimum : famille, nom, version, asset autorisé, dimensions, stroke/fill, états normal/selected/disabled, surfaces autorisées, contraste, accessibilité, propriétaire/licence, aliases, remplacement, dépréciation et fallback.

Interdits pour les icônes métier officielles : emojis, URLs distantes arbitraires, SVG actifs ou non sanitizés, scripts, iframes, références externes non approuvées, assets sans licence/provenance et fichiers hors limites techniques.

---

# 23. Remote config, cache, faible réseau et ancienne version d'app

La configuration distante doit être versionnée, validée atomiquement et appliquée seulement si son schéma, sa signature/checksum, son ciblage, ses routes, ses assets et ses capabilities sont compatibles.

Chaque client conserve :

1. la configuration distante valide courante ;
2. une `lastKnownGood` ;
3. un fallback embarqué.

Résolution : `remote valid -> lastKnownGood -> bundled fallback`.

Prévoir ETag/version, TTL, invalidation contrôlée, refresh avec jitter et mécanisme de rollback/killswitch. Une configuration corrompue ne doit jamais être appliquée partiellement. En réseau faible ou hors ligne, une ancienne navigation sûre reste utilisable ; aucune nouvelle route distante ne devient exécutable si la version cliente ne sait pas la gérer.

---

# 24. Workflow MANSA Control

Les configurations de navigation et d'icônes suivent au minimum :

`DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> RETIRED`

Avec : preview mobile/tablette/web/POS, light/dark et plusieurs langues/pays ; scheduling ; historique ; diff ; publication concurrente protégée par révision ; rollback prospectif ; maker-checker pour changements sensibles ou massifs ; RBAC/ABAC par pays, surface, environnement et responsabilité.

Le moteur doit permettre d'expliquer pourquoi un item est visible, masqué, en fallback ou indisponible, sans laisser entendre qu'une simple configuration visuelle a activé un produit réglementé.

---

# 25. Analytics et observabilité de navigation

Les analytics doivent utiliser l'identifiant stable de l'item, jamais son libellé comme clé primaire. Chaque impression/clic doit pouvoir être corrélé à : `navigationItemId`, `navigationItemKey`, `configVersion`, surface, locale, pays, variante et fallback utilisé lorsque privacy-safe.

Surveiller : succès/échec de récupération et application, âge du cache, fallback rate, config invalide, erreur d'asset, deep-link échoué, versions clientes incompatibles, adoption/CTR avant et après changement, rollback et temps de récupération.

---

# 26. Tests transverses Navigation & Icon Configuration

Couvrir au minimum : changement de nom sans changement d'ID ; changement icône normal/selected/disabled ; changement de langue/pays ; traduction manquante ; label trop long ; changement d'ordre/section/parent ; masquage/affichage ; ciblage pays/segment/plan ; scheduling ; rollback ; config corrompue ; absence réseau ; cache obsolète ; ancienne version app ; icon non supportée ; SVG malveillant ; conflit de routes ; deep-link invalide ; droits Admin insuffisants ; maker-checker ; publication concurrente ; dark/light ; accessibilité ; POS/TPE faible ressource ; analytics cohérents après renommage ; préservation stricte des IDs techniques.

---

# 27. Documents canoniques reliés

Ce document doit être lu avec :

- `docs/03-plateforme-transverse/111-navigation-icon-configuration-engine-mansa.md` pour navigation/icônes/remote config de présentation ;
- `docs/00-fondations/04-design-system-global-de-mansa.md` et les documents Design System pour règles visuelles et icônes système ;
- `docs/03-plateforme-transverse/11-internationalisation-langues-et-localisation-de-mansa.md` pour locales et fallback de traduction ;
- `docs/06-applications/49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md` pour l'expérience MANSA Control ;
- les documents Capabilities/Entitlements et disponibilité produit pour l'autorité métier réelle.

Aucun de ces documents ne doit réimplémenter un deuxième moteur concurrent : chacun conserve son rôle et référence le moteur transverse approprié.

---

# 28. Intégration obligatoire du MANSA Legal & Compliance Center

Le moteur global de configuration doit consommer le canon juridique situé dans :

`docs/01-gouvernance-securite/33-cadre-juridique-cgu-contrats-consentements-et-documents-legaux-de-mansa.md`

et, lorsqu'il existe comme complément spécialisé, le document Legal-as-Code associé. MANSA Control ne doit pas recréer un second registre juridique : il orchestre les versions, scopes, dates d'effet et workflows issus du même référentiel.

Pour chaque produit, pays, segment, plan, partenaire ou capability, la configuration effective doit pouvoir résoudre au minimum :

- documents obligatoires ;
- disclosures contextuels ;
- consentements facultatifs ;
- base de présentation légale validée ;
- partenaire/fournisseur juridiquement responsable ;
- version de conditions applicable ;
- tarification contractuelle applicable ;
- règle de réacceptation ;
- période de grâce lorsque permise ;
- état de Legal Readiness ;
- obligations de servicing d'un produit déjà souscrit.

Une configuration produit ne devient jamais `PRODUCTION_READY` uniquement parce qu'un Product Admin a activé un toggle.

---

# 29. Legal Readiness Gate et hard gates de publication

Avant toute transition `DEVELOPMENT -> PRODUCTION`, le moteur doit interroger le `Legal Readiness Gate` et les autres hard gates applicables : Legal, Compliance, Privacy, Security, Partner, Pricing, Terms, Disclosures, Complaints Process, Data Retention, Country Eligibility et contrôles réglementaires spécifiques.

Chaque gate conserve : statut, preuves, version, approbateur, date de revue, expiration éventuelle, périmètre, motif, caractère waivable/non-waivable et audit. Un contrôle `nonWaivable=true` ne peut pas être contourné par Super Admin, Product Admin ou Country Admin via une simple configuration.

Les activations planifiées doivent être réévaluées au moment effectif de publication. Si un contrat expire ou si `legalReady=false` entre l'approbation et la date de lancement, l'activation est automatiquement bloquée ou basculée vers l'état sûr défini par la politique.

---

# 30. Documents, consentements et preuves dans MANSA Control

MANSA Control doit permettre aux rôles autorisés de gérer, sans réécriture rétroactive :

- document/version/langue/pays/produit/partenaire ;
- cycle `DRAFT / REVIEW / APPROVED / PUBLISHED / RETIRED` ;
- date d'effet, scheduling et retrait prospectif ;
- Legal Diff et résumé des changements ;
- traductions et langue de référence ;
- Acceptance Gate par parcours ;
- règles de réacceptation ;
- consentements et retraits ;
- preuves d'acceptation immuables ;
- signataires B2B, Authority Verification et Delegation of Authority ;
- Legal Hold et politique de rétention ;
- Contract & Commercial Agreement Manager ;
- Partner Terms Registry ;
- Complaints Policy et dossiers de réclamation formelle ;
- Legal Inbox, obligations, calendrier réglementaire et alertes d'expiration.

Les preuves d'acceptation, signatures et snapshots historiques ne peuvent pas être modifiés par rollback de configuration. Un rollback est toujours prospectif.

---

# 31. Consistency checks contrat, pricing et settlement

Toute publication impactant frais, commissions, partage de revenus, settlement, remboursement, chargeback, réserve, taxes ou périmètre partenaire doit déclencher :

1. `Contract-to-Pricing Consistency Check` ;
2. `Contract-to-Settlement Consistency` ;
3. vérification de PricingVersion active et date d'effet ;
4. validation du partenaire et du territoire ;
5. contrôle des obligations/disclosures utilisateur ;
6. blocage ou maker-checker renforcé si divergence.

La transaction historique conserve le snapshot exact de la règle appliquée et les références de contrat/version/pricing. Aucun changement Admin futur ne réécrit l'économie historique d'une transaction.

---

# 32. Tests Legal-as-Code et critères additionnels

Ajouter aux tests de ce moteur :

- inscription avec documents obligatoires différents selon pays/âge/type de compte ;
- refus d'un consentement marketing facultatif sans blocage du service nécessaire ;
- activation d'un produit réglementé sans Legal Readiness ;
- partenaire contractuellement expiré ;
- pricing ne correspondant pas au contrat ;
- settlement incompatible avec l'avenant actif ;
- signataire B2B sans autorité ;
- publication d'une nouvelle version de conditions avec réacceptation ciblée ;
- retrait de consentement ;
- produit arrêté avec servicing existant maintenu ;
- Legal Hold ;
- traduction absente ou non validée ;
- ancienne version d'application ;
- faible réseau/offline avec last-known-good légalement sûre ;
- tentative de rollback modifiant une preuve historique ;
- Terms Simulator et décision Legal-as-Code explicable ;
- activation planifiée dont le Legal Readiness devient faux avant la date d'effet.

Le moteur n'est pas validé tant qu'une configuration peut publier une capacité réglementée sans satisfaire ses hard gates, ou tant qu'une modification peut altérer rétroactivement une acceptation, une preuve, un contrat ou un snapshot tarifaire historique.