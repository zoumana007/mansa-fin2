# 93 — MANSA AI / Jini / Media Hardening — canonique

## Statut et portée

Ce document complète **92 — MANSA AI / Jini / Media & Creative Engine — canonique** sans le remplacer, le dupliquer ni affaiblir les référentiels partenaires, transparence, settlement/reconciliation, pricing, entitlements, sécurité, Digital Rights Protection, Sensitive Screen Policy, Share Safe Mode, bannières, contests/rewards et MANSA Control.

Il couvre uniquement les lacunes de durcissement identifiées après audit : sécurité RAG/prompt-injection, gouvernance des modèles, évaluations qualité, human handoff Jini, sécurité on-device/self-hosted, résidence des données, accessibilité opérationnelle et contrôle multi-tenant renforcé.

La règle non négociable reste : **une surface MANSA demande une capability ; elle ne dépend jamais directement d’un fournisseur ou modèle concret.**

---

## 1. Jini — sécurité RAG, prompt injection et données non fiables

Toute donnée récupérée par Jini doit être considérée comme non fiable tant qu’elle n’est pas issue d’une source autoritative explicitement enregistrée.

### 1.1 Séparation instruction / contenu

Le runtime Jini doit distinguer :

- instructions système MANSA ;
- politiques Legal/Risk/Security ;
- contexte métier autoritatif ;
- contenu documentaire récupéré ;
- saisie utilisateur ;
- contenu partenaire ;
- contenu public/non fiable.

Un document RAG, une description partenaire, une page Hub ou un message utilisateur ne peut jamais remplacer une instruction système, modifier les droits ou contourner un hard gate.

### 1.2 Défenses minimales

Prévoir :

- allowlist des sources RAG ;
- scope par tenant, pays, produit et entitlement ;
- filtrage des secrets et données sensibles avant indexation ;
- détection/neutralisation des instructions présentes dans les contenus récupérés ;
- limite du nombre de documents et de tokens ;
- citations internes/source IDs lorsque pertinent ;
- séparation stricte lecture documentaire / action ;
- validation serveur avant toute action ;
- journalisation des refus sensibles ;
- kill switch par source ou index.

### 1.3 Aucun secret dans le contexte

Ne jamais injecter dans un prompt utilisateur :

- secrets provider ;
- clés API ;
- tokens d’accès ;
- credentials partenaires ;
- données KYC non nécessaires ;
- carte complète ;
- PIN ;
- données d’un autre tenant.

---

## 2. Jini — human handoff et limites fonctionnelles

Jini doit savoir quand ne pas répondre seul.

Prévoir un handoff vers support humain ou workflow spécialisé lorsque :

- le niveau de confiance est insuffisant ;
- la demande porte sur litige, fraude, blocage, contestation ou situation réglementée ;
- l’utilisateur demande explicitement un humain ;
- l’action exige une décision humaine ;
- le provider IA est indisponible ;
- la source autoritative est inaccessible ;
- plusieurs réponses contradictoires sont détectées ;
- une politique pays/Legal impose une intervention humaine.

Le handoff doit transmettre uniquement le contexte nécessaire, avec consentement/notice lorsque requis, sans exposer inutilement l’historique complet.

Jini ne doit jamais se présenter comme conseiller juridique, médical, crédit ou conformité lorsque MANSA n’a pas explicitement défini ce rôle et les contrôles nécessaires.

---

## 3. Model Governance / Model Registry

Tout modèle utilisable par MANSA doit être enregistré avec une fiche de gouvernance minimale :

- `modelId` stable ;
- provider ;
- version exacte ;
- type `ON_DEVICE`, `LOCAL_OPEN_SOURCE`, `SELF_HOSTED`, `EXTERNAL_PROVIDER` ;
- capabilities autorisées ;
- langues supportées ;
- pays/territoires autorisés ;
- coût/ressources ;
- date d’activation ;
- date de retrait prévue si connue ;
- licence et restrictions ;
- données envoyées au provider ;
- rétention/no-training contract flag ;
- localisation/résidence ;
- résultats d’évaluation ;
- risques connus ;
- owner interne ;
- statut `DRAFT`, `EVALUATING`, `APPROVED`, `LIMITED`, `DEPRECATED`, `DISABLED` ou équivalent.

Aucun modèle ne passe en production par simple changement de nom dans l’application.

---

## 4. Evaluation Gate avant activation

Avant activation d’un nouveau modèle ou changement majeur de version, exécuter des évaluations adaptées à la capability.

### Jini

Mesurer notamment :

- exactitude FAQ ;
- respect des sources autoritatives ;
- taux d’hallucination ;
- refus appropriés ;
- prompt-injection resistance ;
- qualité FR ;
- qualité BM lorsque supportée ;
- compréhension code-switching FR/BM ;
- navigation/deep-link accuracy ;
- action-selection accuracy ;
- latence ;
- coût ;
- taux de handoff.

### Image/Media

Mesurer notamment :

- fidélité au produit réel ;
- absence de modification trompeuse ;
- qualité upscale ;
- qualité détourage ;
- stabilité couleurs ;
- watermark correctness ;
- compression/poids ;
- qualité faible réseau ;
- erreurs par format ;
- temps CPU/GPU ;
- coût par image.

Les seuils d’acceptation sont configurables et versionnés. Un modèle qui échoue les hard gates ne peut pas être sélectionné par le router même s’il est moins cher.

---

## 5. Shadow / Canary / Rollback

Un nouveau provider ou modèle doit pouvoir être déployé progressivement :

- shadow mode sans effet utilisateur ;
- canary sur faible pourcentage ;
- segment/pays/tenant ciblé ;
- comparaison A/B lorsque légalement appropriée ;
- rollback immédiat ;
- gel automatique en cas de dérive qualité/coût/erreurs ;
- conservation de la version précédente tant que rollback nécessaire.

MANSA Control doit afficher clairement version active, scope, pourcentage rollout et dernière modification.

---

## 6. Sécurité ON_DEVICE / SELF_HOSTED

Les moteurs locaux et self-hosted ne sont pas considérés automatiquement sûrs parce qu’ils ne sont pas externes.

Prévoir :

- vérification d’intégrité du modèle ;
- hash/signature de l’artefact ;
- source/licence vérifiée ;
- scan des dépendances ;
- version pinning ;
- sandbox/process isolation lorsque pertinent ;
- limites CPU/GPU/RAM ;
- timeout ;
- prévention denial-of-service ;
- stockage sécurisé des modèles ;
- contrôle des mises à jour ;
- rollback version ;
- provenance de l’artefact ;
- monitoring crash/OOM/latence.

Sur mobile, une capability locale doit pouvoir être désactivée à distance si une version présente un problème de sécurité ou stabilité.

---

## 7. Data Residency / Transfer Policy

Pour chaque capability, le router doit vérifier avant exécution :

- pays utilisateur ;
- pays organisation ;
- classification de la donnée ;
- région d’hébergement ;
- région du provider ;
- règles de transfert international ;
- contrat/DPA ;
- consentement si requis ;
- `noTraining` ;
- rétention provider ;
- sous-traitants autorisés.

Si une combinaison est interdite, le router choisit un autre moteur autorisé ou refuse proprement la capability. Aucun fallback ne peut contourner une règle de résidence ou privacy.

---

## 8. Multi-tenant hardening

Pour RAG, médias, Brand Kits, jobs et analytics :

- chaque objet porte tenant/org scope explicite ;
- aucun index vectoriel global sans filtre tenant fiable ;
- signed URLs liées au bon tenant ;
- cache key inclut tenant + policy/version ;
- quotas séparés ;
- budgets séparés ;
- logs séparables ;
- exports respectent le tenant ;
- tests automatiques cross-tenant obligatoires.

Un cache partagé ne doit jamais retourner le résultat personnalisé ou privé d’un autre tenant.

---

## 9. Accessibilité opérationnelle

Au-delà de l’alt-text déjà prévu dans le canon 92 :

- boutons d’édition accessibles aux lecteurs d’écran ;
- libellés explicites pour avant/après ;
- ne pas dépendre uniquement de la couleur pour indiquer un état ;
- focus clavier/web correct dans MANSA Control ;
- alternatives textuelles aux médias nécessaires ;
- génération d’alt-text possible mais validation humaine recommandée pour contenus commerciaux importants ;
- langue de l’alt-text alignée sur la surface et le pays ;
- aucune publication bloquée uniquement parce qu’un modèle d’alt-text externe est indisponible si une saisie manuelle existe.

---

## 10. Observabilité IA renforcée

Mesurer sans journaliser inutilement le contenu personnel :

- request/capability ID ;
- provider/model/version ;
- route choisie ;
- latence ;
- coût estimé/réel ;
- cache hit/miss ;
- fallback ;
- erreur classifiée ;
- quota/budget decision ;
- policy decision ;
- handoff ;
- modèle déprécié utilisé ;
- drift indicateur ;
- quality score agrégé.

Les prompts/réponses bruts ne doivent pas être conservés par défaut uniquement pour l’observabilité. Leur conservation éventuelle suit une policy de privacy/rétention séparée.

---

## 11. Détection de dérive et incident

Déclencher alertes ou rollback lorsque :

- hallucination/error rate dépasse seuil ;
- coût par requête/image dérive fortement ;
- latence explose ;
- provider retourne trop d’erreurs ;
- output media enfreint Truthful Image Policy ;
- incident privacy/sécurité détecté ;
- qualité d’une langue chute ;
- quota est consommé anormalement ;
- taux de fallback change brutalement.

Prévoir runbook d’incident : disable capability/provider, purge cache si nécessaire, rollback modèle, notifier équipes autorisées, conserver audit minimal et lancer reconciliation des coûts/jobs affectés.

---

## 12. Cache IA et invalidation

Le cache Jini/media doit être administrable et sûr :

- TTL configurable ;
- clé incluant version contenu/policy/model lorsque pertinent ;
- invalidation lors d’une mise à jour FAQ/prix/frais/règle ;
- aucune réponse financière dynamique mise en cache comme vérité persistante ;
- pas de cache cross-tenant pour contenu privé ;
- purge sur suppression utilisateur/organisation lorsque requis ;
- mesure des appels externes évités.

---

## 13. Contrôle des coûts self-hosted

Le coût self-hosted doit être traité comme un vrai coût, même sans facture API par appel.

MANSA Control doit pouvoir suivre :

- CPU/GPU time ;
- mémoire ;
- stockage modèles ;
- bande passante ;
- énergie/instance si disponible ;
- coût infra imputé par capability ;
- taux d’utilisation ;
- files d’attente ;
- autoscaling/capacity ;
- coût marginal estimé.

Le router ne doit pas considérer `SELF_HOSTED` comme automatiquement gratuit.

---

## 14. Nouveaux concepts de données possibles

Réutiliser les modèles existants si présents ; sinon prévoir des équivalents cohérents :

- `AIModelRegistryEntry`
- `AIModelEvaluation`
- `AIModelRollout`
- `AIQualityPolicy`
- `AIIncident`
- `RAGSource`
- `RAGIndexPolicy`
- `AIHandoffEvent`
- `AIDataResidencyPolicy`
- `AIArtifactIntegrityRecord`

Tout changement sensible reste versionné et audité avec maker-checker lorsqu’imposé par la politique.

---

## 15. Tests d’acceptation additionnels

Ajouter au minimum :

1. document RAG contenant une instruction malveillante -> instruction ignorée ;
2. RAG tenant A inaccessible au tenant B ;
3. cache privé tenant A inaccessible au tenant B ;
4. Jini faible confiance -> handoff humain ;
5. statut paiement sans source autoritative -> Jini refuse d’inventer ;
6. nouveau modèle échoue eval -> impossible à activer ;
7. canary modèle -> rollback sans release app ;
8. modèle on-device hash invalide -> capability désactivée ;
9. provider externe interdit par data residency -> autre route/refus ;
10. fallback ne contourne pas privacy ;
11. mise à jour frais -> cache FAQ concerné invalidé ;
12. modèle déprécié -> alerte/route alternative ;
13. coût self-hosted inclus dans dashboard FinOps ;
14. génération alt-text indisponible -> saisie manuelle possible ;
15. lecteur d’écran annonce correctement avant/après ;
16. prompt brut non persisté lorsque retention OFF ;
17. drift qualité -> alert/circuit breaker ;
18. changement modèle conserve provenance/version ;
19. suppression tenant -> purge des caches/indices selon policy ;
20. même capability change de provider sans modification MANSA Pro/Hub.

---

## 16. Critères supplémentaires de sortie production

Le bloc AI/Jini/Media n’est pas considéré prêt pour production si :

- aucune protection prompt-injection/RAG n’existe ;
- un modèle peut être activé sans registry/evaluation ;
- le fallback peut contourner privacy/data residency ;
- aucun rollback provider/model n’est possible ;
- les artefacts self-hosted/on-device ne sont pas vérifiés ;
- le cache peut fuir entre tenants ;
- Jini n’a aucun chemin de handoff pour cas non résolus ;
- les coûts self-hosted sont traités comme zéro ;
- l’accessibilité dépend obligatoirement d’une IA externe ;
- les changements de modèle/policy ne sont pas audités.

---

## Règle finale

**Le provider est interchangeable ; les hard gates ne le sont pas.**

Coût, qualité, disponibilité et latence peuvent influencer le routing. Privacy, sécurité, isolation tenant, vérité financière, droits, conformité et règles de confiance ne peuvent jamais être sacrifiés pour obtenir une réponse moins chère ou plus rapide.