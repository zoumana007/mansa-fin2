# MANSA — OTP contact lifecycle, routage par juridiction et recovery

## Statut
`SPECIFIED / DOCUMENTED`

> Cette annexe **complète** les spécifications OTP/Identity existantes. Elle ne crée aucun moteur concurrent. `VerificationChallenge`, `OtpAttempt`, `DeliveryAttempt`, `MagicLinkChallenge`, `ApprovalRequest`, `TrustedDevice`, le Risk Engine, le Communication Provider Router et les politiques IAM existantes restent autoritatifs.

## 1. Objectif

Le socle existant couvre déjà AutoFill iOS/Android/Web, auto-submit, magic links, changement de canal, anti-pumping, multi-device, SIM-swap, push approvals et preuves de production. Cette annexe verrouille les zones opérationnelles encore nécessaires pour une implémentation multi-pays fiable :

- cycle de vie serveur exact d’un challenge ;
- normalisation et versionnement du contact ;
- comportement faible réseau / timeout / reprise ;
- routage fournisseur dépendant du pays et de la juridiction ;
- récupération de compte sans affaiblir la sécurité ;
- gestion support sans accès au code ;
- contrôle des templates et sender IDs ;
- métriques coût/délivrabilité par route ;
- contrats API et états exposés aux clients ;
- tests négatifs et de concurrence.

## 2. Cycle de vie autoritatif du challenge

Un `VerificationChallenge` suit une machine d’états serveur explicite. Les noms exacts peuvent différer dans le modèle existant, mais la sémantique doit couvrir au minimum :

- `CREATED` : challenge créé, aucune livraison confirmée ;
- `DISPATCHING` : tentative d’envoi en cours ;
- `SENT` ou équivalent : provider a accepté l’envoi ;
- `DELIVERY_UNKNOWN` : timeout/ambiguïté fournisseur ;
- `DELIVERED` lorsque le provider expose un statut fiable ;
- `VERIFYING` seulement comme état transitoire côté client, pas comme vérité durable ;
- `VERIFIED` : succès final, usage consommé ;
- `EXPIRED` ;
- `LOCKED` : trop de tentatives / risque ;
- `CANCELLED` : flow abandonné ou remplacé ;
- `SUPERSEDED` : ancien challenge rendu obsolète par un nouveau ;
- `FAILED` uniquement pour une impossibilité terminale connue.

`DELIVERED` ne signifie jamais `VERIFIED`. `SENT` ne signifie jamais que le client a reçu le message.

Le backend est la seule source de vérité pour `expiresAt`, `attemptsRemaining`, `resendAvailableAt`, `activeChannel`, `activeRoute`, `verifiedAt` et le statut terminal.

## 3. Contrat client de reprise

Les clients iOS, Android et Web peuvent conserver localement uniquement des identifiants non secrets nécessaires à la reprise du flow :

- `flowId` opaque ;
- `challengeId` opaque ;
- `purpose` non sensible ;
- écran courant ;
- canal affiché ;
- timestamps serveur safe si nécessaires à l’UX.

Le code OTP n’est jamais persisté durablement. Après relance de l’app, le client interroge le serveur pour reconstruire l’état du challenge.

Le client doit supporter :

- app tuée avant réception du code ;
- app tuée après saisie partielle ;
- changement de réseau Wi-Fi <-> mobile ;
- retour après expiration ;
- retour après vérification réussie sur un autre appareil ;
- retour après remplacement du challenge par un resend/changement de canal.

## 4. Normalisation et versionnement du contact

Avant création du challenge, téléphone et email sont normalisés dans un format canonique.

### Téléphone

- conserver une forme normalisée internationale adaptée au backend ;
- séparer valeur canonique et présentation locale ;
- ne jamais comparer des numéros uniquement sur leur chaîne brute saisie ;
- conserver le pays de contexte ayant servi à l’interprétation ;
- gérer explicitement extensions, préfixes trunk et formats locaux ;
- refuser les entrées ambiguës plutôt que deviner silencieusement.

### Email

- normalisation prudente ;
- ne pas appliquer de transformations destructrices propres à un fournisseur spécifique ;
- conserver la valeur saisie utile à l’affichage et une valeur canonique de comparaison si définie par la politique Identity ;
- masquer les détails dans les écrans et logs support.

Chaque changement de contact déjà lié au compte crée une nouvelle version logique. Un challenge portant sur `contactVersion=N` ne peut jamais valider `contactVersion=N+1`.

## 5. Vérification et identité ne sont pas synonymes

Le modèle distingue explicitement :

- possession récente d’un téléphone ;
- possession récente d’un email ;
- identité KYC vérifiée ;
- appareil de confiance ;
- facteur MFA fort ;
- session authentifiée.

Un OTP réussi atteste seulement la possession du canal dans le contexte du challenge. Il ne doit pas faire passer automatiquement un utilisateur à un niveau KYC supérieur.

Les règles de produit peuvent exiger plusieurs preuves, par exemple :

`session authentifiée + ancien device fiable + nouveau téléphone OTP`

ou

`recovery renforcé + nouveau téléphone OTP + cooling-off`.

## 6. Faible réseau, timeout et idempotence

Les endpoints `send`, `resend`, `verify`, `change-channel` et `consume-magic-link` sont idempotents selon le contexte.

### Verify

Si le client envoie le code puis perd le réseau :

- il ne suppose ni succès ni échec ;
- il peut réinterroger l’état du challenge ;
- un retry du même intent ne consomme pas une seconde tentative métier lorsque la première a déjà été traitée ;
- un succès déjà enregistré retourne un résultat cohérent.

### Resend

Un timeout provider ne déclenche pas automatiquement plusieurs messages. Le système distingue :

- requête non transmise ;
- requête acceptée ;
- acceptation inconnue ;
- delivery callback ultérieur.

Le resend utilisateur pendant un statut ambigu suit une policy claire : attente courte, réutilisation du même secret si policy le permet, ou création contrôlée d’un nouveau challenge. Jamais deux codes concurrents sans règle explicite.

## 7. API contractuelle minimale

Sans imposer un framework, le contrat fonctionnel doit permettre :

### Créer un challenge

Entrées : `purpose`, cible, app, pays, canal préféré, contexte de session/risk.

Sortie safe : `challengeId`, `maskedTarget`, `channel`, `expiresAt`, `resendAvailableAt`, `allowedAlternateChannels`, `expectedCodeLength`, `status`.

### Vérifier

Entrées : `challengeId`, code, `idempotencyKey`, contexte device/session.

Sortie : résultat terminal ou erreur métier structurée, sans révéler si un compte différent existe.

### Lire l’état

Retour safe : statut, expiration, cooldown, canal, nombre de tentatives restant si la politique accepte de l’exposer, résultat déjà terminal.

### Renvoyer

Ne crée pas implicitement un nouveau challenge sans que la policy le définisse.

### Changer de canal

Réutilise ou remplace le challenge selon la policy, sans remettre à zéro les limites fraude.

## 8. Erreurs métier normalisées

Les clients utilisent des codes d’erreur stables, par exemple :

- `OTP_INVALID` ;
- `OTP_EXPIRED` ;
- `OTP_ALREADY_USED` ;
- `CHALLENGE_SUPERSEDED` ;
- `CHALLENGE_LOCKED` ;
- `RESEND_COOLDOWN` ;
- `MAX_RESENDS_REACHED` ;
- `CHANNEL_UNAVAILABLE` ;
- `ROUTE_TEMPORARILY_UNAVAILABLE` ;
- `RISK_STEP_UP_REQUIRED` ;
- `CONTACT_CHANGED` ;
- `FLOW_CANCELLED`.

Les messages UI restent humains et localisés. Les erreurs publiques ne doivent pas permettre l’énumération de comptes.

## 9. Routage par pays et juridiction

Le choix fournisseur ne dépend pas uniquement du coût. Le routeur tient compte de :

- pays de destination ;
- legal entity MANSA ;
- type d’application ;
- canal ;
- sender ID autorisé ou pré-enregistré ;
- exigences locales de template ;
- restrictions WhatsApp / messaging ;
- taux de délivrabilité historique ;
- latence ;
- coût ;
- disponibilité ;
- quota fournisseur ;
- risque de fraude/pumping ;
- exigences de résidence/traitement des données si applicables ;
- fenêtre horaire ou contraintes réglementaires lorsque pertinentes.

Une route peut être `ENABLED`, `DEGRADED`, `DRAINING`, `DISABLED`, `BLOCKED_BY_POLICY`.

Le fallback automatique n’est autorisé que vers une route compatible avec le même niveau de sécurité et la même juridiction.

## 10. Sender IDs, numéros d’envoi et templates

Control gère les ressources d’envoi comme objets versionnés :

- sender ID ;
- numéro long/short code/toll-free si utilisé ;
- compte WhatsApp Business ;
- domaine email ;
- template ;
- langue ;
- pays ;
- provider ;
- statut d’approbation ;
- date d’effet ;
- owner ;
- preuves d’enregistrement si nécessaires.

Une modification de template critique peut exiger maker-checker et validation technique automatique :

- présence du placeholder OTP ;
- longueur maximale ;
- présence de l’app hash Android si requis ;
- association domaine/code si utilisée ;
- pas de lien non allowlisté ;
- pas de donnée financière inutile ;
- pas de formulation demandant de partager le code.

## 11. WhatsApp comme canal OTP

WhatsApp est traité comme canal de vérification distinct, pas comme simple SMS alternatif.

Exigences :

- template approuvé lorsque la plateforme l’exige ;
- identifiant business vérifié ;
- fallback seulement si autorisé ;
- métriques séparées du SMS ;
- aucun secret supplémentaire dans le message ;
- deep link éventuel borné ;
- le changement SMS -> WhatsApp conserve les limites anti-abus globales ;
- l’utilisateur voit clairement où le code a été envoyé.

La disponibilité WhatsApp peut varier par pays et provider et ne doit jamais être promise globalement.

## 12. Email OTP et magic links

Email OTP et magic link peuvent coexister, mais ne doivent pas créer deux succès indépendants pour le même purpose.

Le système peut utiliser :

- un seul `VerificationChallenge` avec deux mécanismes liés ; ou
- des sous-challenges liés à un `flowId` qui partagent une règle `first-success-wins`.

Après succès d’un mécanisme, les autres deviennent non consommables.

Les liens expirés, déjà utilisés ou ouverts sur un contexte incompatible affichent un écran sûr avec option de reprendre le parcours sans exposer d’information sensible.

## 13. Recovery de compte

Le recovery est un produit de sécurité à part entière. Il ne doit jamais être réduit à « envoyer un OTP au nouveau numéro ».

Le moteur peut combiner selon le risque :

- ancien appareil reconnu ;
- passkey ;
- ancien email ;
- ancien numéro ;
- nouveau canal vérifié ;
- données KYC existantes ;
- contrôle documentaire/liveness selon cadre ;
- cooling-off ;
- revue humaine exceptionnelle.

Les actions post-recovery à risque peuvent être limitées pendant une période définie : changement supplémentaire de facteurs, transfert vers nouveau bénéficiaire, modification de coordonnées critiques, etc.

L’utilisateur est notifié sur les anciens canaux/devices lorsque possible et pertinent.

## 14. Support et opérations

Le support n’a jamais accès au code OTP, au hash du code, à un magic-link secret ou à un token d’approbation.

Les vues support peuvent afficher :

- challenge ID ;
- purpose ;
- cible masquée ;
- canal ;
- provider ;
- statuts d’envoi ;
- timestamps ;
- erreurs provider redacted ;
- cooldown ;
- verrouillage ;
- signal qu’un challenge a réussi ou expiré ;
- historique des changements de canal ;
- risk outcome résumé selon droits.

Toute action support `resend`, `unlock` ou `cancel` est permissionnée, auditée et soumise aux mêmes limites que le parcours normal. Le support ne peut pas marquer manuellement un contact « vérifié » sans procédure d’exception formelle distincte.

## 15. Anti-abus et budget fraude

Les limites combinent plusieurs dimensions :

- compte ;
- contact ;
- IP / ASN ;
- device ;
- installation ;
- pays ;
- provider route ;
- préfixe téléphonique ;
- plage de numéros ;
- velocity temporelle ;
- coût cumulé ;
- taux de succès ;
- signaux réputationnels disponibles.

Le système peut dégrader progressivement :

1. cooldown plus long ;
2. CAPTCHA/challenge anti-bot sur Web si approprié ;
3. canal alternatif ;
4. blocage temporaire ;
5. step-up ;
6. revue fraude.

L’anti-abus ne doit pas révéler à un attaquant si le contact correspond à un compte existant.

## 16. Observabilité orientée route

Les métriques sont ventilées par app/pays/canal/provider/template/version sans PII brute :

- request rate ;
- provider acceptance ;
- delivery rate quand disponible ;
- latency p50/p95/p99 ;
- verify success rate ;
- time-to-verify ;
- resend rate ;
- channel switch rate ;
- autofill-assisted completion lorsque mesurable de façon privacy-safe ;
- cost per send ;
- cost per successful verification ;
- pumping/fraud block rate ;
- provider timeout/unknown rate ;
- magic-link scanner-open suspicion ;
- recovery success/failure reason categories.

Une alerte peut être déclenchée sur chute soudaine de délivrabilité, hausse de coût, spike sur un préfixe, ou divergence delivery->verify.

## 17. Gouvernance de configuration

Toute policy sensible est versionnée avec `effectiveFrom` et audit :

- TTL ;
- longueur/type du code ;
- max attempts ;
- max resends ;
- cooldown ;
- validité du précédent code ;
- canaux autorisés ;
- provider priority ;
- fallback ;
- sender/template ;
- risk thresholds ;
- recovery rules ;
- app/pays/legal entity scope.

Un challenge continue d’utiliser la version de policy capturée à sa création sauf règle d’urgence explicitement prévue. Un changement admin ne doit pas modifier silencieusement la sémantique d’un challenge déjà en cours.

## 18. Accessibilité et localisation

Le champ OTP segmenté reste un contrôle accessible unique lorsque cela améliore la compatibilité lecteur d’écran.

Exigences :

- VoiceOver/TalkBack annoncent le nombre de chiffres attendus ;
- erreurs annoncées sans déplacer brutalement le focus ;
- code non lu publiquement par notification ;
- ordre de focus stable ;
- Dynamic Type / taille police système ;
- contraste conforme ;
- clavier numérique uniquement si code numérique ;
- RTL pris en charge si langues futures concernées ;
- textes de cooldown localisés ;
- numéro/email masqué selon conventions locales.

## 19. Tests d’acceptation supplémentaires

1. challenge créé puis app tuée : reprise sans nouvel envoi automatique ;
2. challenge vérifié sur device A : device B affiche succès terminal après refresh ;
3. challenge remplacé : ancien code retourne `CHALLENGE_SUPERSEDED` ;
4. contact modifié entre send et verify : vérification refusée ;
5. retry verify après timeout : une seule consommation ;
6. retry resend après timeout provider ambigu : pas de double code non contrôlé ;
7. cooldown calculé depuis serveur après changement d’heure locale ;
8. route pays A ne peut pas être utilisée pour pays B si policy l’interdit ;
9. sender ID non approuvé ne peut pas être publié ;
10. template Android sans app hash requis échoue en validation Control ;
11. fallback provider incompatible juridiction refusé ;
12. SMS -> WhatsApp ne réinitialise ni maxResends ni anti-pumping ;
13. email OTP puis magic-link : premier succès invalide l’autre ;
14. recovery avec nouveau numéro seul est refusé quand policy exige facteur existant ;
15. ancien appareil reçoit notification de changement de contact si policy ;
16. support ne voit jamais OTP/hash/token ;
17. support resend est auditée et respecte cooldown ;
18. une policy modifiée pendant un challenge ne change pas son TTL capturé ;
19. API state ne révèle pas existence d’un compte tiers ;
20. métriques coût/délivrabilité ne contiennent ni numéro ni email brut ;
21. téléphone local ambigu est refusé ou clarifié, jamais normalisé silencieusement ;
22. resend sur réseau faible conserve le même intent idempotent ;
23. route `DEGRADED` peut être drainée sans casser les challenges actifs ;
24. rollback de template conserve traçabilité/version ;
25. lecteur d’écran peut saisir/coller/faire AutoFill et corriger le code ;
26. code alphanumérique futur ne subit pas une normalisation numérique destructive ;
27. contact déjà vérifié sur autre flow ne court-circuite pas un purpose exigeant fraîcheur ;
28. `DELIVERED` provider ne marque jamais le compte comme vérifié ;
29. reprise après expiration conserve le contexte et propose un nouvel envoi contrôlé ;
30. blocage anti-pumping n’expose pas la raison détaillée à un attaquant.

## 20. Définition de terminé

Cette annexe reste `SPECIFIED / DOCUMENTED` tant que les preuves d’implémentation ne sont pas disponibles.

La capacité est considérée complète seulement si :

- l’état serveur du challenge est autoritatif et récupérable ;
- la normalisation/version du contact est liée au challenge ;
- tous les endpoints sensibles sont idempotents ;
- les timeouts provider sont traités comme ambigus lorsque nécessaire ;
- les routes respectent pays/juridiction/sender/template ;
- recovery ne repose pas naïvement sur un nouvel OTP ;
- support n’accède jamais aux secrets ;
- policy/config est versionnée et auditée ;
- les métriques coût/délivrabilité/fraude sont exploitables sans PII brute ;
- faible réseau, multi-device et concurrence sont testés ;
- aucun document ne présente ces capacités comme livrées avant preuves techniques.