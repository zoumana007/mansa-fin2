# 94 — MANSA AI / Jini / Media Runtime Operability — canonique

## Statut et portée

Ce document complète **92 — MANSA AI / Jini / Media & Creative Engine — canonique** et **93 — MANSA AI / Jini / Media Hardening — canonique**. Il ne remplace ni ne duplique leurs règles de Provider Engine, RAG/prompt-injection, Model Registry, evaluation gate, privacy, data residency, multi-tenant, cost governance, truthful image, provenance, accessibilité, cache, rollback ou incident.

Il ajoute uniquement les lacunes d’exploitation identifiées après audit : contrats de capability versionnés, mémoire Jini, fraîcheur des données, sécurité des tool calls, orchestration des jobs média, uploads faibles réseaux, décodage média hostile, métadonnées sensibles, intégrité de stockage, admission/capacity control et garde-fous MANSA Control.

La règle non négociable reste : **une surface demande une capability ; le provider reste interchangeable ; aucun fallback ne contourne un hard gate.**

---

## 1. Capability Contract Registry

Chaque capability IA ou média doit posséder un contrat stable, indépendant du provider concret.

Le registre doit définir au minimum :

- `capabilityId` stable ;
- version de contrat ;
- schéma d’entrée ;
- schéma de sortie ;
- erreurs normalisées ;
- limites de taille/format ;
- comportement idempotent ou non ;
- side effects possibles ;
- timeout recommandé ;
- policy classes requises ;
- surfaces autorisées ;
- exigences de confidentialité ;
- compatibilité minimale client/backend.

Un changement incompatible crée une nouvelle version de contrat. Une application ancienne ne doit pas recevoir silencieusement un payload incompatible après changement de provider.

---

## 2. Jini Conversation Memory Governance

La mémoire Jini est distincte du simple historique de chat et doit être administrable.

Prévoir au minimum :

- `NO_MEMORY` ;
- mémoire de session éphémère ;
- préférences explicitement enregistrées ;
- contexte métier autorisé ;
- mémoire persistante uniquement si policy/consentement/base légale le permettent.

Jini ne doit jamais transformer automatiquement en mémoire durable :

- PIN, secret, OTP ;
- carte complète ;
- document KYC brut ;
- contenu d’un autre tenant ;
- information financière transitoire ;
- donnée sensible sans finalité durable explicite.

L’utilisateur ou l’organisation doit pouvoir supprimer les mémoires supprimables selon la policy applicable. Les suppressions doivent aussi invalider les caches/index dérivés concernés lorsque requis.

---

## 3. Data Freshness & Source Version

Pour toute réponse Jini fondée sur une donnée dynamique ou réglementaire, conserver lorsque pertinent :

- source autoritative ;
- `sourceVersion` ou ETag/hash ;
- timestamp de lecture ;
- TTL métier ;
- statut `FRESH`, `STALE`, `UNKNOWN` ou équivalent.

Un prix, frais, statut paiement, limite, disponibilité partenaire ou règle réglementaire expiré ne doit pas être présenté comme vérité actuelle si la source n’est plus fraîche.

En cas de source inaccessible : Jini indique proprement qu’il ne peut pas confirmer l’état courant et propose la surface native ou le support approprié au lieu d’inventer.

---

## 4. Tool-Call Safety pour Jini

Jini peut proposer ou déclencher des actions MANSA uniquement via un registre d’actions autorisées.

Chaque tool/action doit déclarer :

- `actionId` ;
- paramètres autorisés ;
- scopes ;
- niveau de risque ;
- confirmation requise ou non ;
- idempotency policy ;
- limites ;
- audit requis ;
- rollback/compensation possible ;
- pays/entitlements compatibles.

Aucune chaîne produite par un modèle ne doit devenir directement une requête SQL, commande système, URL arbitraire ou appel partenaire non allowlisté.

Pour une action sensible, le backend reconstruit et valide lui-même la commande finale ; le modèle ne possède jamais l’autorité finale.

---

## 5. Side-Effect Separation

Séparer strictement :

1. compréhension/intention ;
2. proposition d’action ;
3. validation policy/eligibility ;
4. confirmation utilisateur si requise ;
5. exécution ;
6. lecture du résultat autoritatif ;
7. explication à l’utilisateur.

Une réponse générative réussie ne vaut jamais preuve qu’une action financière ou administrative a réussi.

---

## 6. Media Job Orchestration

Les traitements serveur doivent passer par des jobs explicites lorsque leur durée ou leur coût le justifie.

États recommandés :

- `CREATED`
- `QUEUED`
- `RUNNING`
- `SUCCEEDED`
- `FAILED_RETRYABLE`
- `FAILED_FINAL`
- `CANCEL_REQUESTED`
- `CANCELLED`
- `EXPIRED`

Prévoir :

- `jobId` stable ;
- idempotency key ;
- tenant/org scope ;
- capability/version ;
- provider/model/version ;
- priority class ;
- retry policy ;
- max attempts ;
- deadline ;
- coût réservé/consommé ;
- provenance output ;
- cancellation.

Un retry ne doit ni double-consommer le quota ni produire plusieurs versions publiées sans relation claire.

---

## 7. Queue Fairness & Admission Control

Un tenant ou un utilisateur ne doit pas pouvoir saturer le traitement pour tous les autres.

Prévoir :

- limites de concurrence par tenant ;
- limites globales ;
- file séparée ou priorité par classe si nécessaire ;
- rate limits ;
- backpressure ;
- admission selon budget/capacity ;
- circuit breaker ;
- protection contre jobs volontairement énormes.

Si la capacité serveur est insuffisante, MANSA dégrade proprement la capability concernée au lieu de rendre l’ensemble de Pro/Hub indisponible.

---

## 8. Upload faible réseau et reprise

Pour médias volumineux, supporter lorsque pertinent :

- upload multipart/chunked ;
- reprise après coupure ;
- checksum par chunk ou final ;
- `uploadSessionId` stable ;
- expiration de session ;
- déduplication ;
- retry idempotent ;
- progress UI ;
- annulation utilisateur ;
- nettoyage des parties orphelines.

Une reconnexion ne doit pas créer plusieurs assets facturés ou plusieurs publications.

---

## 9. Sécurité de décodage média

Le contrôle MIME seul est insuffisant. Le pipeline doit se protéger contre les médias spécialement construits pour épuiser ou attaquer le système.

Prévoir :

- décodage dans processus isolé/sandbox lorsque pertinent ;
- limites pixels totaux ;
- limites dimensions ;
- limites frames pour GIF/animations ;
- protection decompression bomb ;
- timeout ;
- limites mémoire ;
- rejet des formats non supportés ;
- re-encodage sûr lorsque nécessaire ;
- bibliothèques de décodage maintenues et patchées.

Un fichier qui passe le scan malware peut quand même être refusé par les limites de décodage.

---

## 10. EXIF / Metadata Privacy

Les métadonnées média peuvent contenir des données sensibles : GPS, appareil, date, identifiants logiciels ou auteur.

La policy doit permettre :

- stripping par défaut pour publication publique lorsque approprié ;
- conservation contrôlée pour usages professionnels légitimes ;
- consentement/notice si métadonnées sensibles sont publiées ;
- jamais exposer involontairement une localisation privée via Hub.

La provenance MANSA utile doit être stockée dans son propre modèle de données plutôt que dépendre uniquement de l’EXIF modifiable par le client.

---

## 11. Storage Integrity & Garbage Collection

Pour originaux et dérivés :

- hash d’intégrité lorsque pertinent ;
- vérification après upload/copie ;
- référence explicite parent/enfant ;
- compteur/références d’usage ;
- suppression sûre ;
- protection contre suppression d’un asset encore publié ;
- garbage collection des dérivés orphelins ;
- audit des suppressions importantes.

Un objet supprimé logiquement ne doit pas rester publiquement servi par un CDN indéfiniment : prévoir invalidation/purge selon la criticité.

---

## 12. Publication Transactionnelle

La publication Hub/Marketing ne doit pointer vers un dérivé qu’après validation complète du job et disponibilité effective de l’asset.

Prévoir une transition atomique ou équivalente :

`DRAFT -> VALIDATED -> PUBLISHED`

Si la génération d’un dérivé échoue après validation humaine, conserver l’ancienne version publiée jusqu’à réussite de la nouvelle, sauf obligation de retrait immédiat.

---

## 13. Safe Degradation UX

Lorsque l’IA ou le média avancé est indisponible :

- crop/resize local reste disponible si possible ;
- upload original reste possible si policy l’autorise ;
- édition manuelle reste possible ;
- Jini peut basculer vers FAQ/navigation sans LLM ;
- aucune surface critique de paiement ne dépend du succès d’un provider IA.

L’UI doit distinguer `feature unavailable` de `user not entitled` et de `policy blocked` afin d’éviter les messages trompeurs.

---

## 14. MANSA Control — garde-fous d’exploitation

Pour les changements à fort impact, prévoir selon policy :

- maker-checker ;
- preview ;
- simulation de routing ;
- estimation d’impact/coût ;
- date d’effet ;
- rollback ;
- commentaire obligatoire ;
- scope exact ;
- audit ancienne/nouvelle valeur.

Un admin ne doit pas pouvoir rendre par erreur une capability externe disponible mondialement si le provider n’est contractuellement autorisé que dans certains pays.

Les hard gates Legal/Security/Privacy/Residency restent prioritaires sur les préférences produit et coût.

---

## 15. Emergency Controls

MANSA Control doit permettre une désactivation rapide et ciblée :

- provider ;
- modèle/version ;
- capability ;
- pays ;
- tenant ;
- placement ;
- RAG source ;
- media upload ;
- generative edit ;
- publication publique.

Le kill switch doit être observable, audité et propagé rapidement avec invalidation des caches concernés.

---

## 16. Data Model Concepts additionnels

Réutiliser les entités existantes si déjà présentes ; sinon prévoir des équivalents :

- `AICapabilityContract`
- `JiniMemoryPolicy`
- `JiniMemoryRecord`
- `AuthoritativeSourceSnapshot`
- `AIActionDefinition`
- `AIActionExecution`
- `MediaUploadSession`
- `MediaJob`
- `MediaJobAttempt`
- `MediaDecodePolicy`
- `MediaMetadataPolicy`
- `MediaPublicationBinding`
- `StorageIntegrityRecord`
- `AICapacityPolicy`

Tous les objets multi-tenant portent un scope explicite et les événements restent versionnés/idempotents.

---

## 17. Tests d’acceptation additionnels

1. changement de provider avec même capability contract -> aucune release Pro/Hub ;
2. provider renvoie schéma incompatible -> rejet propre ;
3. mémoire Jini OFF -> aucune mémoire persistante créée ;
4. donnée de paiement stale -> Jini refuse de présenter un statut actuel non confirmé ;
5. tool call contient URL arbitraire -> bloqué ;
6. action sensible sans confirmation requise -> backend refuse ;
7. retry job image -> un seul quota consommé ;
8. tenant A sature sa queue -> tenant B reste servi selon policy ;
9. upload interrompu -> reprise sans asset dupliqué ;
10. decompression bomb -> rejet avant épuisement mémoire ;
11. image GPS EXIF publique -> métadonnée retirée selon policy ;
12. dérivé hash invalide -> non publié ;
13. ancien asset encore référencé -> garbage collector ne le supprime pas ;
14. CDN sert asset retiré -> purge/invalidation déclenchée ;
15. nouveau dérivé échoue -> ancienne version publiée reste active ;
16. provider IA down -> édition locale et FAQ Jini continuent ;
17. policy block et entitlement block affichent des états distincts ;
18. admin tente rollout pays non autorisé -> hard gate bloque ;
19. kill switch provider -> nouvelles requêtes cessent après propagation prévue ;
20. suppression mémoire Jini -> caches/index dérivés supprimés lorsque policy l’impose.

---

## 18. Critères de sortie production additionnels

Le runtime AI/Jini/Media n’est pas considéré prêt si :

- aucun capability contract versionné n’existe ;
- la mémoire Jini persiste sans policy ;
- un modèle peut exécuter directement une commande arbitraire ;
- les jobs ne sont pas idempotents ;
- un tenant peut monopoliser toute la capacité ;
- les uploads faibles réseaux créent des doublons ;
- le pipeline média n’a aucune limite de décodage ;
- les métadonnées GPS peuvent fuiter involontairement en public ;
- la suppression d’asset ne tient pas compte des références ;
- une publication peut pointer vers un dérivé incomplet ;
- un incident IA peut casser une surface critique non IA ;
- les changements Control à fort impact ne sont ni audités ni réversibles.

---

## Règle finale

**L’IA et le média doivent pouvoir échouer sans compromettre la vérité financière, la sécurité, la confidentialité, la disponibilité des fonctions critiques ni l’intégrité des contenus publiés.**