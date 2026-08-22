# MANSA — OTP API, state machine et contrat de concurrence

## Statut
`SPECIFIED / DOCUMENTED`

> Cette annexe complète les documents Identity/OTP `01` à `05`. Elle ne crée aucun moteur d’authentification parallèle. Les modèles IAM, device trust, risk, MFA et approval existants restent autoritatifs. Son but est de rendre les exigences OTP multi-canal directement implémentables et testables, en verrouillant les contrats API, la machine d’états serveur, l’auto-submit, le resend, les erreurs, la concurrence multi-device, la reprise réseau et les preuves de non-régression.

## 1. Principe d’architecture

Un OTP est un **challenge serveur**, pas un simple écran client.

Le client mobile ou web ne décide jamais seul :

- si un code est encore valide ;
- si un nouveau code peut être envoyé ;
- si un resend remplace le code précédent ;
- si une tentative doit être comptabilisée ;
- si un changement de canal est autorisé ;
- si le challenge est suffisamment fort pour le `purpose` demandé ;
- si une vérification de contact suffit à poursuivre le parcours.

Le serveur reste la source de vérité pour l’état, les limites, l’expiration, le canal, le fournisseur, la policy et le résultat.

## 2. Purposes explicites

Chaque challenge porte un `purpose` versionné, par exemple :

- `SIGNUP_PHONE_VERIFY` ;
- `SIGNUP_EMAIL_VERIFY` ;
- `ACCOUNT_RECOVERY` ;
- `CHANGE_PHONE` ;
- `CHANGE_EMAIL` ;
- `PROFESSIONAL_INVITE_ACCEPT` ;
- `STEP_UP_CONTACT_PROOF` seulement si policy l’autorise ;
- autres purposes futurs enregistrés dans un catalogue de policy.

Interdit : réutiliser un challenge d’inscription pour recovery, changement de contact ou approval transactionnelle.

Le binding minimal comprend :

`challengeId + subject/anonymousFlowId + purpose + app + normalizedContact + country + policyVersion + session/device context + createdAt + expiresAt`

Selon le parcours, le challenge peut aussi être lié à un `intentId` métier ou une invitation, mais jamais par une donnée libre non vérifiée envoyée par le client.

## 3. Machine d’états serveur

États canoniques recommandés :

- `CREATED` : challenge enregistré, aucun envoi accepté ;
- `DISPATCHING` : tentative d’envoi en cours ;
- `SENT` : fournisseur a accepté la demande ;
- `DELIVERED` : callback de livraison fiable reçu si disponible ;
- `VERIFYING` : une tentative de vérification autoritative est en cours ;
- `VERIFIED` : succès terminal ;
- `EXPIRED` : TTL dépassé ;
- `LOCKED` : max attempts/risk block ;
- `CANCELLED` : abandonné explicitement ;
- `SUPERSEDED` : remplacé par un nouveau challenge selon policy ;
- `DELIVERY_FAILED` : aucune route viable après policy/fallback ;
- `BLOCKED_BY_POLICY` : risk/regulatory/policy empêche émission ou continuation.

`DELIVERED` ne signifie jamais que la personne a lu le message.

Transitions terminales : `VERIFIED`, `EXPIRED`, `LOCKED`, `CANCELLED`, `SUPERSEDED`, `BLOCKED_BY_POLICY`.

Une transition terminale est idempotente et ne peut pas redevenir active.

## 4. Contrat `POST /verification-challenges`

But : créer ou réutiliser proprement un challenge pour un intent donné.

Entrée conceptuelle :

```json
{
  "purpose": "SIGNUP_PHONE_VERIFY",
  "app": "CLIENT",
  "contact": "+223...",
  "preferredChannel": "SMS",
  "locale": "fr-ML",
  "clientRequestId": "opaque-id"
}
```

Le serveur :

1. normalise le contact ;
2. résout le pays/juridiction ;
3. charge la policy active ;
4. applique anti-enumeration et risk ;
5. choisit canal/provider/template ;
6. crée ou réutilise l’intent selon idempotence ;
7. déclenche la livraison si autorisée ;
8. retourne uniquement les métadonnées nécessaires.

Réponse conceptuelle :

```json
{
  "challengeId": "vc_...",
  "status": "SENT",
  "channel": "SMS",
  "maskedContact": "+223 •• •• 42",
  "expectedCodeLength": 6,
  "expiresAt": "...",
  "resendAvailableAt": "...",
  "remainingAttempts": 5,
  "allowedAlternateChannels": ["WHATSAPP"],
  "autoSubmitAllowed": true
}
```

Ne jamais retourner : OTP en clair, hash OTP, secret provider, score risk brut, numéro/email non masqué si inutile.

## 5. Idempotence création/envoi

`clientRequestId` ou `Idempotency-Key` est requis pour les intents pouvant être rejoués par réseau faible.

Même clé + même intent logique :

- ne crée pas plusieurs challenges ;
- ne facture pas plusieurs SMS ;
- ne consomme pas plusieurs quotas ;
- retourne le résultat connu ou l’état courant.

Même clé + payload métier différent : erreur `IDEMPOTENCY_CONFLICT`.

L’idempotence doit survivre à un redémarrage client, pas seulement à une variable mémoire locale.

## 6. Contrat `POST /verification-challenges/{id}/verify`

Entrée conceptuelle :

```json
{
  "code": "123456",
  "verificationRequestId": "opaque-id",
  "source": "OS_AUTOFILL"
}
```

`source` est facultatif, analytics-safe et ne modifie jamais la sécurité du code.

Origines admises :

- `OS_AUTOFILL` ;
- `ANDROID_RETRIEVAL` ;
- `KEYBOARD_SUGGESTION` ;
- `PASTE` ;
- `MANUAL_ENTRY` ;
- `UNKNOWN`.

Le serveur vérifie de manière atomique :

- challenge existant ;
- non terminal ;
- non expiré ;
- binding purpose/contact/session correct ;
- tentative non déjà traitée ;
- compteur/risk ;
- comparaison du code via secret/hash sécurisé ;
- usage unique.

En succès : passage atomique à `VERIFIED`, émission de l’event métier associé, invalidation du secret du challenge selon stratégie, aucun second succès possible.

## 7. AutoFill + Auto-Submit sans double vérification

L’auto-submit client est déclenché quand :

- la longueur exacte attendue est présente ;
- les caractères respectent le format ;
- `autoSubmitAllowed=true` ;
- aucune requête verify n’est déjà en vol ;
- le challenge n’est pas terminal.

Le même chemin s’applique à AutoFill, suggestion clavier, Android retrieval, paste ou saisie manuelle.

Le client génère un `verificationRequestId` stable pour la tentative logique. Si timeout réseau puis retry, il réutilise le même ID jusqu’à obtention d’un résultat autoritatif.

Un debounce visuel peut éviter les événements UI multiples, mais la sécurité ne dépend jamais du debounce : le backend doit être idempotent.

## 8. Résultat réseau ambigu

Cas : le client envoie le bon code, le serveur vérifie, mais la réponse est perdue.

Le client ne doit pas afficher immédiatement « code incorrect » ni demander automatiquement un nouveau code.

Stratégie :

1. afficher `Vérification…` puis état neutre de reprise si timeout ;
2. interroger `GET /verification-challenges/{id}` ou rejouer la même verify avec le même `verificationRequestId` ;
3. si `VERIFIED`, poursuivre ;
4. si actif et tentative non consommée, permettre retry contrôlé ;
5. si terminal, afficher le statut réel.

Une répétition technique du même intent ne doit pas décrémenter plusieurs fois `remainingAttempts`.

## 9. Contrat `POST /verification-challenges/{id}/resend`

Le resend est une action serveur explicite, jamais automatique après timeout UI.

Préconditions :

- cooldown atteint ;
- challenge non terminal ou policy de remplacement définie ;
- max resends non dépassé ;
- risk/pumping limits OK ;
- route disponible.

Réponse : nouvel `resendAvailableAt`, statut et éventuellement nouvelles métadonnées de canal.

### Politique du code après resend

La policy doit choisir explicitement l’un de ces modes :

- `ROTATE_CODE_INVALIDATE_PREVIOUS` recommandé pour la plupart des flows ;
- `REUSE_ACTIVE_CODE_WITHIN_TTL` seulement si justifié et contrôlé.

Le mode est versionné par purpose/provider/pays. Le client n’infère jamais ce comportement.

Si rotation : l’ancien code doit échouer avec une raison générique, sans révéler qu’un code plus récent existe.

## 10. Changement de canal

Endpoint conceptuel :

`POST /verification-challenges/{id}/channel`

Exemple SMS -> WhatsApp ou SMS -> email seulement si `allowedAlternateChannels` le permet.

Changer de canal :

- ne remet pas les compteurs fraude à zéro ;
- ne contourne pas cooldown global ;
- conserve purpose/binding ;
- peut créer une nouvelle `DeliveryAttempt` ;
- suit la policy de rotation de code ;
- est audité.

Le client ne doit jamais afficher WhatsApp/email si le serveur ne les autorise pas pour ce challenge.

## 11. Lecture d’état

`GET /verification-challenges/{id}` retourne un snapshot minimal :

- `status` ;
- `maskedContact` ;
- `channel` ;
- `expiresAt` ;
- `resendAvailableAt` ;
- `remainingAttempts` si policy produit l’autorise ;
- `allowedAlternateChannels` ;
- `autoSubmitAllowed` ;
- `nextAction` optionnelle (`ENTER_CODE`, `WAIT`, `CHANGE_CHANNEL`, `RESTART`, `CONTACT_SUPPORT`, `DONE`).

Ce endpoint permet reprise après :

- background/foreground ;
- kill/relaunch de l’app ;
- retour depuis Mail/WhatsApp ;
- refresh web ;
- réseau intermittent ;
- timeout verify.

## 12. Erreurs API stables et UX

Utiliser des codes métier stables, pas des messages provider.

Exemples :

- `VERIFICATION_CODE_INVALID` ;
- `VERIFICATION_EXPIRED` ;
- `VERIFICATION_ALREADY_USED` ;
- `VERIFICATION_LOCKED` ;
- `RESEND_COOLDOWN_ACTIVE` ;
- `RESEND_LIMIT_REACHED` ;
- `CHANNEL_NOT_AVAILABLE` ;
- `DELIVERY_TEMPORARILY_UNAVAILABLE` ;
- `VERIFICATION_POLICY_BLOCKED` ;
- `IDEMPOTENCY_CONFLICT` ;
- `CHALLENGE_SUPERSEDED` ;
- `NETWORK_RESULT_UNKNOWN` côté client seulement.

Le mapping UX est localisé. Les détails internes/provider/risk ne sont pas exposés.

Anti-enumeration : les réponses à la création/recovery ne doivent pas révéler inutilement si un compte existe.

## 13. Tentatives, lock et brute-force

Les limites sont configurables par :

`app + country + purpose + risk bucket + channel`

Compteurs possibles :

- attempts par challenge ;
- challenges par contact ;
- sends/resends par contact ;
- sends par IP/device/network ;
- taux global provider/pays ;
- velocity corrélée à plusieurs contacts.

Un `verify` idempotent rejoué avec le même `verificationRequestId` ne compte qu’une fois.

Après lock : aucune nouvelle tentative sur le même challenge. La possibilité de recréer un challenge dépend de cooldown/risk, pas d’un simple bouton client.

## 14. Anti-SMS-pumping / toll fraud

Avant toute livraison coûteuse :

- normalisation stricte du numéro ;
- validation pays/prefix selon policy ;
- quotas et velocity ;
- scoring IP/device/network ;
- surveillance destinations coûteuses ;
- seuil de coût par provider/pays ;
- détection de pics send->no-verify ;
- circuit breaker ;
- blocklist/allowlist selon contexte ;
- alertes et audit.

Le fallback provider ne doit pas transformer une attaque en double facturation. Une route secondaire n’est essayée que selon orchestration idempotente et état clair de la route précédente.

## 15. Modèle conceptuel minimal

Réutiliser les modèles existants et enrichir si nécessaire :

### `VerificationChallenge`

- `id` ;
- `purpose` ;
- `app` ;
- `subjectId/anonymousFlowId` ;
- `normalizedContactRef` ou référence protégée ;
- `maskedContactSnapshot` ;
- `country` ;
- `locale` ;
- `status` ;
- `expectedCodeLength` ;
- `expiresAt` ;
- `verifiedAt` ;
- `policyVersion` ;
- `activeDeliveryAttemptId` ;
- `attemptCount` ;
- `resendCount` ;
- `createdAt/updatedAt`.

### `DeliveryAttempt`

- `id` ;
- `challengeId` ;
- `channel` ;
- `providerRouteId` ;
- `templateVersion` ;
- `providerMessageRef` hashé/référence ;
- `status` (`QUEUED/ACCEPTED/DELIVERED/FAILED/UNKNOWN`) ;
- `costMinor/currency` si disponible ;
- `failureClass` ;
- timestamps.

### `OtpAttempt`

- `id` ;
- `challengeId` ;
- `verificationRequestId` unique ;
- `result` ;
- `source` agrégée ;
- `riskDecisionRef` ;
- timestamp.

Jamais de code OTP en clair dans ces modèles d’observabilité.

## 16. Transactionnalité et concurrence

Le passage `ACTIVE -> VERIFIED` doit être atomique.

Deux devices peuvent envoyer le même bon code presque simultanément :

- un seul remporte la transition ;
- l’autre reçoit un résultat idempotent indiquant que le challenge est déjà vérifié ;
- aucun double event `verification.succeeded` ;
- aucune double création de compte/liaison de contact en aval.

Même principe pour resend concurrent : une seule décision de rotation/envoi par idempotency key.

Les side effects métier après succès doivent être déclenchés via transaction/outbox ou mécanisme équivalent afin d’éviter `VERIFIED` sans propagation ou propagation dupliquée.

## 17. Events

Events recommandés :

- `verification.challenge.created` ;
- `verification.delivery.requested` ;
- `verification.delivery.accepted` ;
- `verification.delivery.delivered` ;
- `verification.delivery.failed` ;
- `verification.code.submitted` ;
- `verification.succeeded` ;
- `verification.failed` ;
- `verification.expired` ;
- `verification.locked` ;
- `verification.resent` ;
- `verification.channel_changed` ;
- `verification.superseded` ;
- `verification.cancelled`.

Payloads : IDs opaques, purpose/app/country/channel/providerRoute/version et métriques techniques nécessaires. Pas d’OTP, pas de contact complet.

## 18. Magic link — contrat parallèle mais lié

Un magic link utilise son propre secret/challenge mais le même principe d’intent, usage unique, expiration, binding et idempotence.

Important :

- `GET` initial peut être ouvert par scanner mail ;
- ne pas consommer irréversiblement un purpose sensible sur un simple prefetch ;
- universal/app link allowlisté ;
- fallback web sécurisé ;
- redirection finale liée à un `nextAction` autorisé par serveur ;
- pas d’open redirect ;
- event `opened` distinct de `verified/consumed`.

Quand un challenge OTP et un magic link coexistent pour le même intent, la policy doit définir s’ils sont alternatifs et lequel supersede l’autre après succès.

## 19. Push approval — ne pas confondre avec OTP

L’approval transactionnelle reste un objet distinct.

Contrat minimal :

`ApprovalRequest` lié à : utilisateur, device/session admissible, opération, snapshot montant/devise/destinataire/type, expiration, risk/policy version.

États : `PENDING`, `OPENED`, `APPROVED`, `REJECTED`, `EXPIRED`, `CANCELLED`, `SUPERSEDED`.

La notification push ne change jamais l’état en `APPROVED`.

Le deep link ouvre la demande ; l’app recharge le snapshot serveur ; authentification/step-up si requis ; décision signée/attachée au contexte ; transition atomique ; audit.

Si push ignorée : la demande reste dans le centre d’approbations jusqu’à expiration/cancel/decision.

OTP n’est utilisé comme fallback que si la policy du produit/réglementation/partenaire l’exige explicitement.

## 20. Contrat frontend par plateforme

### iOS/iPadOS

- champ sémantique one-time-code ;
- pas de permission SMS générale ;
- composant logique unique même si 6 cases sont rendues ;
- paste complet ;
- auto-submit après complétion ;
- état restauré après retour de Messages/Mail ;
- universal link pour magic link ;
- VoiceOver/Dynamic Type.

### Android

- aucun READ_SMS général ;
- mécanisme retrieval/autofill autorisé si présent ;
- fallback sans Play Services ;
- app hash/template versionné quand requis ;
- retour d’app conservant challenge ;
- TalkBack ;
- auto-submit identique quelle que soit l’origine du code.

### Web

- `autocomplete="one-time-code"` ou sémantique équivalente supportée ;
- `inputmode` cohérent ;
- paste ;
- auto-submit ;
- refresh/reprise via état serveur ;
- aucune dépendance exclusive à WebOTP ;
- protection CSRF/session/open redirect selon socle.

## 21. Admin / Control

Configuration versionnée par :

`app + country + purpose + channel + providerRoute + riskTier + clientVersionRange`

Paramètres :

- channels autorisés et défaut ;
- provider priority/fallback ;
- template ;
- code length/type ;
- TTL ;
- resend cooldown ;
- max attempts ;
- max resends ;
- code rotation policy ;
- auto-submit allowed ;
- magic link allowed ;
- costs/quotas ;
- sender ID ;
- rollout/feature flags ;
- minimum client version ;
- policy d’anti-pumping.

Maker-checker, audit, preview, sandbox et rollback obligatoires pour changements sensibles.

## 22. Observabilité

Dashboard par pays/app/purpose/channel/provider :

- challenges created ;
- sends accepted/delivered/failed ;
- delivery latency p50/p95 ;
- verification success ;
- time-to-verify ;
- resend rate ;
- channel switch rate ;
- invalid/expired/locked ratio ;
- fallback rate ;
- coût/message ;
- coût/vérification réussie ;
- send-without-verify anomaly ;
- pumping alerts ;
- auto-submit completion agrégée si mesurable sans PII ;
- ambiguous network recovery rate.

Corrélation par IDs opaques uniquement.

## 23. Tests d’acceptation minimum

1. iOS suggestion code puis auto-submit.
2. iOS paste 6 chiffres puis auto-submit.
3. Android retrieval supporté sans permission générale SMS.
4. Android sans Play Services -> saisie/paste fonctionne.
5. Web autocomplete/paste -> auto-submit.
6. AutoFill génère plusieurs événements UI -> une seule verify serveur.
7. Verify réussie mais réponse perdue -> reprise retourne `VERIFIED` sans nouvelle tentative.
8. Double tap/retry même `verificationRequestId` -> un seul attempt métier.
9. Mauvais code -> compteur décrémenté une fois.
10. Code expiré -> pas de verify possible.
11. Resend avant cooldown -> refus sans SMS envoyé.
12. Deux resend concurrents -> au plus un nouvel envoi logique.
13. Rotation active -> ancien code invalidé.
14. Changement SMS -> WhatsApp conserve limites globales.
15. Provider A timeout ambigu -> fallback ne crée pas deux codes concurrents.
16. Challenge actif, app kill/relaunch -> reprise du même challenge.
17. Multi-device même bon code -> un seul `verification.succeeded`.
18. Challenge déjà vérifié -> deuxième verify idempotente, pas de double side effect.
19. Brute force -> `LOCKED` selon policy.
20. SMS pumping pattern -> circuit breaker/risk block.
21. Recovery ne révèle pas si compte existe.
22. Numéro/email affiché masqué.
23. Aucun OTP dans logs, traces, analytics, crash reports.
24. Magic link scanner GET ne consomme pas un purpose sensible.
25. Magic link installée -> app link ; non installée -> fallback web sûr.
26. Push approval ignorée -> demande retrouvée dans l’app.
27. Push tap ne valide jamais l’opération directement.
28. Approval approve/reject/expire atomiques.
29. OTP financier non déclenché si policy privilégie approval in-app.
30. Config Control sans TTL/max attempts/template approuvé -> release gate bloque activation.
31. Faible réseau lors de create/resend/verify -> aucune double facturation ni double attempt.
32. VoiceOver/TalkBack lisent le champ comme un contrôle compréhensible.
33. Changement langue après création -> challenge conservé, copy localisée sans recréer l’OTP.
34. Contact modifié -> ancien challenge cancelled/superseded selon policy.
35. Clock skew client -> expiration déterminée par serveur.
36. Provider callback dupliqué -> DeliveryAttempt idempotent.

## 24. Invariants de production

Les invariants suivants doivent être observables et testables :

- un challenge a au plus un succès terminal ;
- un même intent idempotent ne provoque pas deux envois facturables ;
- un retry réseau de verify ne consomme pas deux tentatives ;
- un resend ne contourne pas les limites globales ;
- aucun OTP en clair n’est stocké dans logs/analytics/support ;
- aucune plateforme n’est bloquée si AutoFill n’est pas disponible ;
- OTP de contact n’est pas assimilé à KYC ou approval transactionnelle ;
- push notification seule ne peut pas approuver une opération ;
- une policy inactive/non validée ne peut pas être utilisée en production ;
- toute modification sensible de routing/template/TTL/limites est versionnée et auditée.

## 25. Critère de complétude

Cette annexe est considérée spécifiée lorsque les implémentations futures peuvent démontrer, par tests et observabilité, le parcours :

`création challenge -> livraison -> AutoFill/paste/saisie -> auto-submit -> verify idempotente -> succès terminal -> continuation`

ainsi que les variantes : resend, changement de canal, timeout ambigu, multi-device, provider failure, magic link et push approval, sans double envoi, double vérification, fuite de secret ou confusion entre vérification de contact et autorisation financière.
