# MANSA — OTP platform capability contract et release gates

## Statut
`SPECIFIED / DOCUMENTED`

> Cette annexe complète les spécifications Identity/OTP existantes (`01` à `04`). Elle ne crée aucun moteur parallèle et ne redéfinit pas les modèles autoritatifs. Son but est de transformer les exigences déjà documentées en **contrat de comportement mesurable par plateforme, application et canal**, avec des critères de release empêchant de promettre une expérience d’AutoFill qu’un OS, un navigateur ou un canal ne garantit pas.

## 1. Principe directeur

MANSA doit viser l’expérience la plus fluide possible :

`code reçu -> champ rempli -> vérification automatique -> étape suivante`

mais uniquement lorsque la plateforme le permet réellement. Le produit applique donc une règle de progressive enhancement stricte :

1. **Auto-retrieval / AutoFill sans action** lorsque supporté et autorisé ;
2. **suggestion système en un tap** lorsque disponible ;
3. **paste intelligent** ;
4. **saisie manuelle accessible** toujours disponible.

Aucun parcours d’inscription, recovery ou vérification de contact ne doit devenir impossible parce qu’un clavier, Google Play Services, un client mail ou une API navigateur est absent.

## 2. Contrat de capacité par plateforme

### 2.1 iOS / iPadOS

Obligatoire :

- champ déclaré avec la sémantique système adaptée au one-time-code ;
- support suggestion au-dessus du clavier ;
- support remplissage issu de la suggestion système ;
- support collage complet ;
- saisie manuelle ;
- auto-submit côté MANSA quand le champ complet est observé et que la policy l’autorise ;
- aucun accès général aux SMS ;
- universal links pour magic links ;
- reprise correcte après background/foreground et changement d’app.

Best effort, jamais garanti par MANSA :

- remplissage totalement silencieux sans tap utilisateur ;
- détection d’un code depuis un client email tiers ;
- comportement identique entre toutes versions iOS/iPadOS.

MANSA ne doit jamais afficher un texte du type « le code sera automatiquement rempli » comme promesse absolue. Préférer : « Le code peut être proposé automatiquement par votre appareil. »

### 2.2 Android

Obligatoire :

- aucun besoin de permission générale de lecture de tous les SMS ;
- implémentation compatible avec les mécanismes OTP/retrieval/autofill autorisés par la stack réelle ;
- fonctionnement même sans Google Play Services ;
- support Gboard et claviers alternatifs sans dépendance à un clavier précis ;
- paste complet ;
- saisie manuelle ;
- auto-submit dès complétion si policy active ;
- reprise après app switching/background ;
- validation serveur idempotente.

Quand SMS Retriever ou mécanisme équivalent est utilisé, le template et l’identifiant/app hash nécessaires doivent être gérés comme configuration/version de template, avec tests sur build signé réel. Les builds debug, staging et production peuvent avoir des signatures/hash différents ; aucune valeur de debug ne doit être promue aveuglément en production.

Best effort :

- auto-retrieval silencieux ;
- suggestion clavier ;
- UI d’autofill exacte, dépendante du constructeur, version Android et services installés.

### 2.3 Web mobile et desktop

Obligatoire :

- `autocomplete`/sémantique adaptée au one-time code quand supportée ;
- type/inputmode cohérents avec le format du code ;
- paste complet ;
- saisie clavier normale ;
- auto-submit après complétion si policy active ;
- aucune dépendance exclusive à WebOTP ou API expérimentale ;
- flow utilisable en navigation privée et avec restrictions raisonnables de stockage ;
- session/challenge liés côté serveur ;
- protection CSRF, fixation de session et open redirect selon le socle sécurité.

Best effort :

- récupération automatique du SMS par navigateur ;
- proposition issue du système d’exploitation ;
- détection d’un OTP email.

### 2.4 Email

Obligatoire :

- code lisible sans image distante ;
- CTA magic link seulement pour les purposes autorisés ;
- lien HTTPS sur domaine MANSA vérifié ;
- expiration et usage unique ;
- texte anti-phishing clair ;
- fallback par code quand le parcours l’exige ;
- aucune donnée sensible inutile dans le sujet ou preview.

AutoFill depuis email reste une capacité externe à MANSA et n’est jamais considérée comme garantie contractuelle.

### 2.5 WhatsApp

WhatsApp est un **canal de livraison**, pas une permission de lecture de conversation pour MANSA.

Obligatoire :

- template approuvé et versionné ;
- code facilement sélectionnable/copiable ;
- retour vers MANSA sans perte du challenge ;
- paste complet et auto-submit après retour ;
- deep link de retour seulement si sûr et utile ;
- aucun contournement des limites resend/fraude lors du passage SMS <-> WhatsApp.

MANSA ne doit pas supposer qu’un OTP reçu dans WhatsApp sera automatiquement lu ou injecté par l’OS.

## 3. Contrat AutoFill -> Auto-Submit

L’auto-submit appartient à MANSA, pas au fournisseur de messagerie.

Déclencheur logique :

- le composant possède exactement `expectedCodeLength` caractères valides ;
- le challenge n’est pas terminal ;
- aucune vérification n’est déjà en vol ;
- `autoSubmitEnabled=true` pour le purpose/app/pays ;
- le champ n’est pas dans un état de correction explicitement bloquant.

Origines autorisées et traitées de façon identique :

- `OS_AUTOFILL` ;
- `KEYBOARD_SUGGESTION` ;
- `ANDROID_RETRIEVAL` ;
- `PASTE` ;
- `MANUAL_ENTRY` ;
- origine inconnue.

L’origine peut être mesurée seulement sous forme non sensible et agrégée. Elle ne modifie jamais la validité cryptographique du code.

### Lock local

Pendant `VERIFYING` :

- ignorer les événements de complétion redondants ;
- désactiver une seconde soumission locale ;
- conserver l’idempotency key du même intent ;
- autoriser l’utilisateur à quitter l’écran sans créer un resend implicite.

### Résultat ambigu réseau

Si la requête `verify` part puis timeout :

- afficher un état de reprise neutre ;
- interroger l’état du challenge ;
- ne pas consommer une nouvelle tentative métier uniquement parce que le client a retry la même intention ;
- ne jamais effacer automatiquement le code en supposant qu’il était faux.

## 4. UX exacte du composant OTP

Le design peut afficher 4, 6 ou N cases, mais l’implémentation accessible doit se comporter comme un seul contrôle logique lorsque cela améliore AutoFill et accessibilité.

Le composant couvre :

- focus d’entrée ;
- curseur/position cohérente ;
- remplacement du code après paste ;
- backspace naturel ;
- sélection/correction ;
- erreur sans secousse agressive ;
- `Vérification…` immédiatement après auto-submit ;
- succès bref avec transition automatique ;
- erreur localisée ;
- cooldown resend ;
- changement de canal ;
- modification du contact selon policy.

Le code ne doit jamais être vocalisé dans une notification push publique ou enregistré dans des traces d’accessibilité/analytics personnalisées.

## 5. Comportement quand l’utilisateur quitte l’app

Cas nominal SMS/WhatsApp/email :

1. challenge créé ;
2. utilisateur quitte MANSA ou ouvre la notification/message ;
3. MANSA passe en background ;
4. message reçu ;
5. utilisateur revient via app switcher, universal/app link ou navigation normale ;
6. MANSA recharge l’état serveur du challenge ;
7. champ prêt à AutoFill/paste ;
8. code complet -> auto-submit ;
9. navigation après succès.

Le retour ne doit pas :

- recréer automatiquement un challenge ;
- réinitialiser le compteur de tentatives ;
- renvoyer un nouveau code ;
- perdre le canal choisi ;
- revenir à l’écran téléphone/email si le challenge est encore valide.

## 6. Contrat par application MANSA

Les policies sont configurées par application réelle et purpose.

### Client

Par défaut :

- inscription téléphone/email selon pays ;
- AutoFill/auto-submit activables ;
- SMS/WhatsApp/email selon disponibilité ;
- push approval préféré pour opération sensible quand possible ;
- OTP financier uniquement fallback/step-up policy-driven.

### Commerce

- vérification contact lors d’onboarding ;
- recovery renforcé ;
- changement de numéro/email avec re-authentication ;
- opérations sensibles via approval forte/MFA selon rôle.

### TPE

- ne pas faire dépendre l’encaissement normal d’un SMS OTP utilisateur ;
- OTP uniquement pour parcours d’enrôlement/recovery/step-up explicitement autorisés ;
- tenir compte des conditions réseau dégradées.

### Mansa Pro / portail partenaire

- email professionnel vérifié ;
- invitation temporaire ;
- passkey/WebAuthn/MFA après enrôlement selon rôle ;
- SMS non utilisé comme facteur systématique si une méthode plus forte existe.

### MANSA Control / Admin

- MFA forte obligatoire selon rôle ;
- passkey/WebAuthn privilégié ;
- changements critiques avec step-up et maker-checker ;
- OTP contact ne suffit jamais seul pour une action d’administration hautement sensible.

## 7. Magic links — distinction open vs consume

Un client mail, proxy sécurité ou scanner anti-phishing peut ouvrir/précharger un lien.

Le système distingue :

- `ISSUED` ;
- `PREFETCHED_OR_SCANNED` si détectable ;
- `OPENED` ;
- `USER_CONFIRMED` si le flow l’exige ;
- `CONSUMED` ;
- `EXPIRED` ;
- `SUPERSEDED`.

Pour un purpose sensible, un simple GET de scanner ne doit pas consommer irréversiblement le challenge. La consommation doit être liée à une session/app context valide et, si nécessaire, à une confirmation utilisateur ou authentification additionnelle.

Les redirect targets sont allowlistées et versionnées. Aucun `redirect=` arbitraire provenant du lien ne doit devenir une navigation ouverte.

## 8. Push approval — contrat anti-fatigue

Une notification push sert seulement à **signaler** une demande.

L’écran MANSA après ouverture doit afficher un snapshot autoritatif de :

- type d’opération ;
- montant/devise si pertinent ;
- destinataire/commerçant/bénéficiaire ;
- contexte temporel ;
- origine/appareil quand utile ;
- avertissement adapté au risque ;
- actions explicites Approuver / Refuser.

Si plusieurs demandes existent, aucune approbation par lot ambiguë n’est autorisée par défaut.

Le système doit éviter le push fatigue : fréquence anormale -> throttling/risk alert ; regroupement visuel seulement sans regrouper la décision ; possibilité de refuser facilement ; centre d’approbations affichant expiré/annulé/décidé.

## 9. Mapping des canaux et niveau d’assurance

Un canal de livraison n’est pas automatiquement un facteur d’assurance fort.

Le moteur de policy conserve une taxonomie claire :

- vérification de possession contact ;
- authentification de session ;
- device trust ;
- MFA ;
- step-up ;
- approval transactionnelle ;
- KYC identité.

Un `verification.succeeded` sur SMS/WhatsApp/email ne doit pas, à lui seul :

- augmenter un niveau KYC ;
- marquer un nouveau device comme hautement fiable ;
- autoriser un mouvement financier déjà bloqué par une règle plus forte ;
- remplacer une approval transactionnelle requise.

## 10. Evidence de release obligatoire

Avant activation d’un nouveau provider, canal, pays ou changement majeur de template, fournir une preuve testable.

### iOS/iPadOS

- capture/test de suggestion One-Time-Code sur build réel ;
- test paste ;
- test auto-submit ;
- test background/foreground ;
- test Dynamic Type ;
- test VoiceOver ;
- test magic link installée/non installée.

### Android

- build signé cible ;
- test mécanisme retrieval/autofill configuré ;
- test sans Play Services lorsque support produit exigé ;
- test clavier alternatif ;
- test paste ;
- test auto-submit ;
- test background ;
- TalkBack ;
- vérification hash/signature/template si mécanisme concerné.

### Web

- Safari mobile ;
- Chrome Android ;
- navigateur desktop principal supporté ;
- paste ;
- auto-submit ;
- navigation privée raisonnable ;
- magic link ;
- session/challenge après refresh.

### Providers

- sandbox ;
- staging ;
- test destination réelle contrôlée quand légalement autorisé ;
- callbacks livraison ;
- timeout ;
- circuit breaker ;
- fallback ;
- coût capturé ;
- sender ID/template correct ;
- aucun OTP en logs.

## 11. Release gates

Une configuration ne passe pas `ACTIVE` si l’un de ces points manque :

- template non approuvé quand approbation requise ;
- sender ID/numéro non prêt ;
- TTL/max attempts/max resends absents ;
- route sans pays/juridiction explicite ;
- callback non authentifié quand utilisé ;
- secret fournisseur hors secret manager ;
- logs contenant OTP ou contact complet ;
- aucun test fallback ;
- aucun test faible réseau ;
- aucun test accessibilité ;
- aucun propriétaire opérationnel/provider health ;
- coûts/quota non définis ;
- absence de rollback ;
- build mobile incompatible avec le template/hash requis.

Activation recommandée : `DRAFT -> REVIEW -> SANDBOX -> PILOT -> ACTIVE`, avec possibilité `DEGRADED`, `DRAINING`, `DISABLED`, `BLOCKED_BY_POLICY`.

## 12. Rollout et rollback

Les changements sont versionnés et feature-flaggés par :

`app + country + purpose + channel + providerRoute + templateVersion + clientVersionRange`

Le rollout peut être progressif. Une alerte coût, fraude ou délivrabilité permet :

- couper une route ;
- drainer vers fallback ;
- désactiver un canal ;
- revenir au template précédent ;
- désactiver auto-submit si bug client sans désactiver la vérification manuelle.

Le rollback ne doit jamais réactiver un template légalement expiré ou un sender ID interdit.

## 13. SLO/SLA internes à mesurer

Sans figer ici des valeurs universelles, Control doit permettre des seuils par pays/provider :

- accept latency ;
- delivery latency p50/p95 ;
- verification completion ;
- resend rate ;
- provider failure rate ;
- fallback rate ;
- cost per successful verification ;
- fraud/pumping ratio ;
- magic-link conversion ;
- approval open/decision latency.

Un SLO de délivrabilité ne doit jamais être interprété comme preuve de réception par une personne spécifique.

## 14. Analytics privacy-safe

Événements autorisés utilisent des IDs opaques et dimensions contrôlées :

- plateforme ;
- app ;
- version client ;
- pays ;
- canal ;
- providerRoute ;
- purpose ;
- résultat ;
- latence bucket ;
- origine AutoFill agrégée si mesurable sans contenu.

Interdits :

- OTP brut ;
- magic token ;
- numéro/email complet ;
- contenu SMS/email/WhatsApp ;
- clipboard content ;
- notification content sensible.

## 15. Administration MANSA Control

Ajouter une vue de matrice de capacité :

`Application x Pays x Purpose x Canal x Provider x Plateforme`

Pour chaque combinaison :

- `SUPPORTED` ;
- `BEST_EFFORT` ;
- `UNSUPPORTED` ;
- version min client ;
- feature flag ;
- template actif ;
- route active ;
- date dernière preuve QA ;
- propriétaire ;
- health ;
- coût ;
- rollback target.

Control doit empêcher qu’une équipe active WhatsApp, magic link ou auto-submit dans une app/version qui ne possède pas le comportement client requis.

## 16. Tests d’acceptation additionnels

### AutoFill/Auto-submit

1. code rempli automatiquement -> `verify` part sans tap sur Continuer ;
2. suggestion clavier -> tap -> même auto-submit ;
3. paste complet -> même auto-submit ;
4. saisie manuelle -> auto-submit au dernier caractère ;
5. événement de remplissage répété -> une seule requête logique ;
6. timeout après submit -> state recovery, pas de nouvelle tentative métier aveugle ;
7. correction après mauvais code ;
8. code plus long/court ignoré selon validation locale sans fuite d’information.

### App switching

9. SMS reçu pendant background ;
10. WhatsApp ouvert puis retour ;
11. email ouvert puis retour ;
12. app tuée puis relancée avec challenge valide ;
13. challenge vérifié sur autre device avant retour ;
14. challenge superseded pendant background.

### Plateformes

15. iPhone récent ;
16. iPad ;
17. Android avec services Google ;
18. Android sans Play Services si cible supportée ;
19. clavier Android alternatif ;
20. Safari mobile ;
21. Chrome mobile ;
22. desktop sans AutoFill.

### Magic link

23. app installée ;
24. app non installée ;
25. lien expiré ;
26. replay ;
27. scanner email ouvre le lien avant l’utilisateur ;
28. redirect non allowlisté rejeté.

### Push approval

29. approve ;
30. reject ;
31. expire ;
32. notification ignorée puis demande retrouvée dans l’app ;
33. décision sur device A invalide la surface device B ;
34. replay d’un deep link ;
35. opération modifiée après émission -> approval refusée ou re-snapshot selon policy.

### Release

36. route sans template approuvé bloquée ;
37. route sans rollback bloquée ;
38. build Android avec hash/template incohérent bloqué ;
39. fuite OTP détectée dans logs -> release bloquée ;
40. accessibilité non testée -> release bloquée.

## 17. Definition of Done

Une expérience OTP MANSA n’est pas considérée prête parce qu’un SMS arrive dans un environnement de test. Elle est prête seulement quand :

- le serveur possède une machine d’états et une idempotence correctes ;
- les clients supportent AutoFill/paste/manual selon leur plateforme ;
- l’auto-submit est sûr et dédupliqué ;
- les fallbacks fonctionnent ;
- les messages sont localisés/validés ;
- le routing est administrable et observable ;
- aucune donnée secrète n’est loggée ;
- les comportements background/recovery sont validés ;
- les scénarios faibles réseaux et multi-device sont testés ;
- accessibilité et sécurité passent les gates ;
- rollback et kill-switch existent ;
- chaque claim UX est aligné avec une capacité réellement supportée.
