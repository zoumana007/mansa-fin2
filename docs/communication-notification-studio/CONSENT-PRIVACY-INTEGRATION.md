# Consent / Privacy — Communication Studio

## 1. Rôle et articulation canonique

Ce document définit l’intégration entre le Communication / Notification Studio et les moteurs canoniques MANSA `Privacy`, `Consent`, `Legal`, `Settings`, `Control`, `Security`, `Data Governance` et `Notifications`.

Il ne crée pas un second moteur de consentement. Les décisions de consentement restent autoritatives dans le `Consent Ledger` et la `Consent API` définis par le domaine Privacy canonique, notamment `docs/01-gouvernance-securite/36A-cookies-traceurs-consentement-et-privacy-control-extension-normative-mansa.md`.

Les règles applicables doivent être déterminées par des `JurisdictionRuleSet` validés pays par pays. Ne pas copier automatiquement une règle européenne au Mali/UEMOA, ni l’inverse.

---

## 2. Séparation stricte entre cookies/traceurs et communications

Les choix relatifs aux cookies, SDK, analytics, personnalisation ou autres technologies de traçage ne doivent jamais être confondus avec les autorisations de communication.

Un utilisateur peut par exemple :

- refuser des analytics facultatifs ;
- accepter les notifications push de service ;
- refuser les SMS marketing ;
- accepter les e-mails de promotions ;
- continuer à recevoir les alertes de sécurité ou reçus nécessaires.

Chaque décision conserve sa propre finalité, son canal, sa base applicable, son contexte et sa version de politique.

---

## 3. Taxonomie minimale des communications

Le Studio doit distinguer au minimum les catégories suivantes, ou leurs équivalents configurés :

```text
TRANSACTIONAL
SECURITY
SERVICE
LEGAL_OR_REGULATORY
SUPPORT
MARKETING
PROMOTIONAL
LOYALTY
SURVEY
PRODUCT_EDUCATION
```

La catégorie n’est jamais suffisante à elle seule pour décider qu’un envoi est autorisé. Le moteur doit aussi évaluer la finalité réelle, le pays/juridiction, le canal, le type de compte, l’âge lorsque pertinent, la relation contractuelle, les préférences, la base applicable, les suppressions et les contraintes du fournisseur.

Un message marketing ne peut pas être reclassifié arbitrairement en `TRANSACTIONAL` pour contourner un refus.

---

## 4. Consentement et préférences par canal

Le centre de préférences doit pouvoir conserver et évaluer séparément :

```text
EMAIL
SMS
PUSH
IN_APP
PHONE
WHATSAPP_OR_EQUIVALENT
OTHER_SUPPORTED_CHANNEL
```

Un canal n’est activé que s’il existe réellement dans la configuration MANSA et si le fournisseur/capability correspondant est disponible.

Pour chaque utilisateur, organisation ou contact selon le contexte, l’état doit pouvoir inclure :

- finalité/catégorie ;
- canal ;
- état effectif ;
- source de la décision ;
- date/heure ;
- pays/juridiction ;
- `ruleSetVersion` ;
- version de politique/notice ;
- base applicable ;
- surface de capture ;
- méthode de capture ;
- retrait ;
- historique ;
- expiration ou réévaluation éventuelle si la règle le prévoit ;
- identifiant du `ConsentReceipt` autoritatif lorsque applicable.

---

## 5. États et priorité de décision

Le moteur peut utiliser des états tels que :

```text
ALLOWED
DENIED
NOT_REQUIRED
UNKNOWN
SUPPRESSED
PENDING
EXPIRED
REVIEW_REQUIRED
```

La résolution doit être déterministe. Les contraintes légales/juridictionnelles et suppressions obligatoires priment sur un simple réglage UI local.

`UNKNOWN` ne doit jamais être interprété comme une acceptation implicite lorsqu’un consentement positif est requis.

Un refus explicite connu ne doit pas être écrasé par :

- une reconnexion ;
- un changement d’appareil ;
- une réinstallation ;
- un import CRM ;
- un changement de fournisseur ;
- un merge visiteur → compte connecté ;
- une synchronisation retardée.

---

## 6. Consent Ledger et Consent API

Le Studio ne stocke pas une copie concurrente de la vérité de consentement.

Au moment de l’envoi, il doit interroger ou utiliser un cache cohérent de la décision effective fournie par la `Consent API`.

Les écritures de consentement, retrait et préférence doivent être idempotentes et produire une preuve versionnée dans le `Consent Ledger` lorsque cela est requis.

Une décision locale temporaire peut être utilisée pour l’UX offline uniquement si elle respecte les règles de synchronisation du domaine Privacy ; elle ne doit pas écraser une décision serveur plus récente.

---

## 7. Centre de préférences / Privacy Center

Le Privacy Center Web/Mobile et les paramètres de communication doivent exposer des contrôles compréhensibles, par exemple :

- e-mails marketing ;
- SMS marketing ;
- notifications push promotionnelles ;
- offres de fidélité ;
- enquêtes facultatives ;
- communications téléphoniques commerciales lorsque utilisées ;
- services/partenaires connectés lorsque pertinent.

Le désabonnement marketing doit être simple et ne doit pas désactiver les messages essentiels de sécurité, paiement, reçu, support ou obligation réglementaire qui reposent sur une autre base valide.

Le retrait doit être propagé rapidement au moteur d’envoi, aux files, campagnes actives et partenaires réellement concernés.

---

## 8. Désabonnement et suppression list

La suppression list globale doit pouvoir bloquer au minimum :

- hard bounces ;
- plaintes spam ;
- adresses ou numéros invalides ;
- désabonnements ;
- blocages fraude/abus lorsqu’ils sont légitimes ;
- suppressions imposées par politique ;
- canaux interdits par le rule set.

Aucun réabonnement automatique ne doit intervenir sans base légitime ou consentement approprié selon la juridiction.

Un import de contacts ne peut pas supprimer silencieusement une suppression existante.

Les suppressions critiques doivent être vérifiées juste avant dispatch, et pas seulement lors de la création de campagne.

---

## 9. Évaluation au moment réel de l’envoi

Avant chaque envoi, le moteur doit vérifier au minimum :

```text
jurisdiction/rule set
legal basis or consent state
purpose/category
channel preference
suppression state
quiet hours
frequency caps
age/minor restrictions where relevant
entitlement/capability/provider availability
campaign status
recipient validity
risk/abuse controls
```

Les préférences, pays, âge, entitlement et base applicable sont évalués au moment réel de l’envoi, pas uniquement lors de la conception de la campagne.

Une campagne planifiée pendant plusieurs jours doit donc réévaluer la décision pour chaque destinataire lors de chaque tentative.

---

## 10. Messages essentiels vs marketing

Les catégories transactionnelles, sécurité, service ou légales nécessaires au service/conformité suivent leur base applicable ; le marketing/promotionnel suit les préférences et consentements requis par pays.

Le moteur doit empêcher les contournements suivants :

- insérer une promotion dans un message de sécurité uniquement pour éviter un opt-out ;
- envoyer un message marketing après retrait sous prétexte qu’il contient aussi une information de service ;
- utiliser un consentement à une newsletter comme autorisation générale pour tous les canaux ;
- déduire un consentement SMS à partir d’un consentement e-mail.

Les messages mixtes doivent être traités selon la règle la plus protectrice ou être séparés en messages distincts lorsque nécessaire.

---

## 11. BYOP et fournisseurs MANSA

Les règles de consentement restent les mêmes que l’envoi passe par :

- un fournisseur MANSA ;
- un fournisseur apporté par le client/business (`BYOP`) ;
- une intégration partenaire ;
- une infrastructure interne.

Le changement de fournisseur ne doit jamais réinitialiser les choix utilisateur.

Lorsque le fournisseur propose des listes de suppression, webhooks de désabonnement ou plaintes, MANSA doit les réconcilier avec son état autoritatif sans laisser le fournisseur devenir une seconde source de vérité non maîtrisée.

Les identifiants, credentials et secrets fournisseur restent hors CMS/remote config et suivent la gouvernance Secrets/KMS.

---

## 12. Propagation partenaire

Lorsqu’une révocation ou préférence doit réellement être propagée vers un partenaire, utiliser le workflow du domaine Privacy avec états explicites tels que :

```text
PENDING
ACTIVE
REVOKE_PENDING
REVOKED
FAILED
```

Le système doit gérer retries, backoff, dead-letter, idempotence, réconciliation et preuve.

MANSA ne doit pas afficher « révocation appliquée chez le partenaire » avant confirmation lorsque cette confirmation est nécessaire pour l’affirmer.

---

## 13. Données et templates

Les variables de template sont classifiées selon la taxonomie de données MANSA, par exemple :

```text
PUBLIC
INTERNAL
PERSONAL
SENSITIVE
FINANCIAL
SECRET
```

ou les équivalents canoniques existants.

Chaque classe définit les canaux autorisés, le niveau de masquage et les conditions d’utilisation.

Sont interdits dans les templates ordinaires et paramètres d’URL/tracking :

- PAN complet ;
- CVV/CVC ;
- PIN ;
- OTP ;
- mots de passe ;
- secrets ;
- tokens persistants ;
- documents KYC bruts ;
- données sensibles non nécessaires.

Les liens sensibles utilisent des jetons opaques, temporaires et liés au bon contexte plutôt que des données personnelles en clair.

---

## 14. Tracking de communication

Les pixels d’ouverture, click tracking, attribution, paramètres UTM enrichis, fingerprints ou technologies équivalentes sont des traitements distincts de l’envoi du message lui-même.

Ils doivent être :

- inventoriés dans le registre Privacy ;
- rattachés à un vendor et une finalité ;
- évalués selon le `JurisdictionRuleSet` ;
- désactivés lorsque la règle ou le choix utilisateur l’exige ;
- absents des messages lorsque leur chargement est interdit.

L’envoi d’un e-mail ne constitue pas automatiquement un consentement à son tracking marketing.

Les mécanismes server-side de mesure doivent suivre les mêmes règles que les pixels côté client.

---

## 15. Segmentation et ciblage

La segmentation est soumise à RBAC/ABAC et doit empêcher :

- exfiltration ;
- ciblage abusif ;
- accès inter-tenant ;
- export implicite de données ;
- discrimination non autorisée ;
- création d’audiences à partir de données sensibles sans base valide ;
- réutilisation incompatible avec la finalité initiale.

Les previews et test sends utilisent des données de test, synthétiques ou explicitement autorisées.

Une audience calculée ne fige pas l’autorisation d’envoi : chaque destinataire est réévalué à l’exécution.

---

## 16. Mineurs / Junior

Si une surface Junior est activée, les règles de communication doivent pouvoir dépendre :

- de l’âge ;
- de la juridiction ;
- du type de message ;
- du rôle du représentant légal ;
- des restrictions marketing/profilage ;
- des préférences autorisées.

Aucune règle mineur ne doit être activée dans un pays sans validation juridique du rule set.

---

## 17. Quiet hours et fréquence

Le Studio doit gérer :

- quiet hours ;
- fuseau horaire ;
- fréquence maximale ;
- cooldown ;
- caps par campagne ;
- caps cross-campagnes ;
- exceptions pour sécurité/urgence réellement nécessaires ;
- règles par pays/canal.

Ces mécanismes ne remplacent jamais l’évaluation du consentement ou de la base applicable.

---

## 18. Documents légaux et textes

Les blocs légaux sont versionnés par :

- pays/juridiction ;
- entité juridique ;
- produit ;
- partenaire ;
- catégorie ;
- canal ;
- langue ;
- date d’effet.

Les mentions réglementaires critiques exigent une version validée ; elles ne sont pas traduites automatiquement sans validation.

MANSA ne doit jamais être présenté comme banque, émetteur, assureur ou autre statut réglementé si cela n’est pas juridiquement vrai.

Le template ou la campagne doit conserver une référence à la version juridique effectivement utilisée au moment de l’envoi lorsque cela est nécessaire à la preuve.

---

## 19. Mansa Control

Mansa Control doit permettre, selon permissions :

- gérer catégories/finalités de communication ;
- gérer canaux ;
- lier les règles aux pays/juridictions ;
- gérer textes et traductions ;
- définir quiet hours et frequency caps ;
- voir les suppressions sans exposer inutilement les données ;
- gérer les fournisseurs et capacités ;
- prévisualiser les décisions par pays/canal/type de message ;
- simuler un envoi sans le déclencher ;
- activer un kill switch de canal/campagne/vendor lorsque nécessaire ;
- auditer les changements ;
- imposer maker-checker pour les modifications sensibles.

Un opérateur marketing ne doit pas pouvoir reclasser seul un type de message ou modifier la base juridique afin de contourner les règles Privacy.

---

## 20. Résilience

Le moteur de communication doit adopter un comportement fail-safe :

- si le consentement requis est `UNKNOWN` ou le service Consent indisponible, le marketing concerné n’est pas envoyé ;
- une panne du moteur marketing ne bloque pas les paiements ;
- les alertes de sécurité ou communications réglementaires utilisent leur base propre et ne doivent pas être arbitrairement bloquées par une panne du consentement marketing ;
- les décisions et suppressions récentes doivent invalider les caches ;
- les files retardées doivent réévaluer le destinataire avant dispatch ;
- les retries restent idempotents et ne créent pas de doublons.

---

## 21. Audit et rétention

Audit et rétention suivent les politiques de gouvernance des données MANSA, en minimisant les données de communication tout en conservant les preuves nécessaires de consentement, approbation, envoi, échec, désabonnement et propagation.

Les journaux ne doivent pas contenir le contenu sensible complet du message lorsque ce n’est pas nécessaire.

Les preuves de consentement et les journaux d’envoi peuvent avoir des durées différentes, définies par les rule sets de rétention applicables.

La suppression d’un compte ne doit pas effacer des preuves devant légalement être conservées ; elle doit suivre l’Account Deletion Orchestrator canonique.

---

## 22. Observabilité

Métriques et alertes possibles :

```text
communication_consent_denied
communication_consent_unknown
communication_suppression_hit
communication_dispatch_blocked
communication_optout_propagation_lag
communication_partner_revoke_failed
communication_tracking_blocked
communication_frequency_cap_hit
communication_quiet_hour_deferred
communication_policy_version_stale
```

Aucune PII sensible ne doit être placée dans les labels de métriques.

Les correlation IDs permettent de relier décision de consentement, campagne, dispatch et retour fournisseur sans exposer de secrets.

---

## 23. Tests d’acceptation

Le bloc Communication / Consent n’est pas prêt sans tests couvrant au minimum :

- opt-in e-mail marketing mais refus SMS ;
- refus analytics sans désactivation des reçus transactionnels ;
- retrait marketing immédiat ;
- refus explicite préservé après reconnexion ;
- merge visiteur → connecté ;
- multi-device ;
- import CRM avec contact déjà supprimé ;
- BYOP vs fournisseur MANSA ;
- changement de fournisseur sans perte des préférences ;
- hard bounce et plainte spam ;
- suppression list ;
- message mixte transactionnel + promotionnel ;
- tracking e-mail désactivé indépendamment de l’envoi ;
- pixel/click tracking soumis au bon rule set ;
- permission push OS distincte du consentement juridique ;
- quiet hours ;
- frequency caps ;
- mineur lorsque le produit Junior est activé ;
- panne Consent API ;
- campagne planifiée dont le consentement est retiré avant dispatch ;
- retry fournisseur sans doublon ;
- partner revoke `PENDING`/`FAILED` ;
- RBAC/ABAC et maker-checker ;
- tenant isolation ;
- logs redacted ;
- version juridique correcte ;
- absence de PII sensible dans URL/tracking ;
- aucun contournement par reclassification `TRANSACTIONAL`.

---

## 24. Critères de complétude

L’intégration Privacy du Communication Studio est considérée complète lorsque :

1. le Consent Ledger reste autoritatif et aucune copie concurrente n’est créée ;
2. les décisions sont évaluées par finalité **et** par canal ;
3. cookies/trackers et communications marketing restent deux sujets distincts ;
4. un refus est aussi simple à appliquer qu’une acceptation lorsqu’un consentement est requis ;
5. les messages essentiels ne sont pas désactivés par un opt-out marketing ;
6. les suppressions sont vérifiées juste avant dispatch ;
7. tracking de message et envoi sont gouvernés séparément ;
8. BYOP et fournisseurs MANSA appliquent les mêmes règles Privacy ;
9. les partenaires reçoivent les révocations avec statut et preuve lorsque requis ;
10. les règles restent multi-pays, versionnées et validées juridiquement ;
11. les pannes échouent de façon protectrice sans bloquer les fonctions transactionnelles essentielles ;
12. les tests couvrent canaux, fournisseurs, retries, offline, multi-device, tracking et suppressions.