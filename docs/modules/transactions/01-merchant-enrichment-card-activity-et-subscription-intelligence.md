# MANSA — Merchant Enrichment, Card Activity & Subscription Intelligence

## Statut
`SPECIFIED / DOCUMENTED`

Ce document spécifie l’expérience d’activité carte même lorsque le commerçant n’utilise aucune application MANSA. Il ne constitue pas une preuve que la banque, le processeur, Visa/Mastercard ou un autre partenaire fournit déjà tous les champs cités : les champs réellement disponibles dépendent du contrat et de l’intégration.

## 1. Objectif
Quand une carte du programme MANSA est utilisée chez un commerçant externe, MANSA doit pouvoir afficher une activité compréhensible à partir des événements autorisés fournis par l’émetteur/processeur/rail carte, puis enrichir cette activité sans modifier la donnée financière brute.

Chaîne conceptuelle : `Carte MANSA -> TPE/acquéreur externe -> réseau carte -> émetteur/processeur MANSA -> webhook/API -> Payment/Card Transaction Core -> Merchant Resolution -> Activity Feed`.

Le commerçant n’a donc pas besoin d’avoir MANSA Pro, MANSA Pay ou Hub pour qu’une transaction carte puisse apparaître dans l’activité du porteur, sous réserve que le programme carte transmette les événements nécessaires à MANSA.

## 2. Données brutes à demander au partenaire carte
Selon disponibilité contractuelle/technique : transaction/provider ID, authorization ID, amount, currency, billing amount/currency, timestamps, status, merchant descriptor/name, merchant/acquirer identifiers, MCC, country, city/location fields disponibles, card-present/e-commerce indicators, recurring/credential-on-file indicators, authorization/capture/reversal/refund data, network references, terminal/acquirer metadata autorisée, decline/reason codes normalisés et settlement references.

MANSA ne suppose jamais qu’un champ est disponible avant certification de l’intégration.

## 3. Raw vs Display
Conserver séparément :
- `rawMerchantDescriptor` : valeur originale reçue ;
- `rawMerchantData` : snapshot immuable/minimal de la donnée source autorisée ;
- `resolvedMerchantId` : identité commerçant résolue par MANSA ;
- `displayMerchantName` : nom lisible ;
- `resolutionConfidence` : confiance ;
- `resolutionEvidence` : références internes non exposées intégralement au client ;
- `enrichmentVersion` : version de l’enrichissement.

Un enrichissement ne réécrit jamais l’historique financier source.

## 4. Merchant Resolution Engine
Pipeline : normalisation Unicode/casse/espaces -> suppression prudente de tokens techniques -> extraction chaîne/ville/pays -> MCC -> identifiants stables disponibles -> matching avec Merchant Graph -> matching Hub vérifié -> sources externes autorisées -> score de confiance -> résultat ou `UNRESOLVED`.

Ne jamais forcer une correspondance faible uniquement pour obtenir un joli logo.

## 5. Merchant Identity Graph
Une marque peut avoir plusieurs établissements, descriptors et acquéreurs. Modèle : `Brand -> Merchant Entity -> Location -> Acquirer/MID aliases -> Descriptor aliases -> Hub profile`.

Le graph conserve les alias historiques et permet de corriger un mapping sans perdre les transactions passées.

## 6. Niveaux de confiance
Exemple : `VERIFIED_EXACT`, `HIGH`, `MEDIUM`, `LOW`, `UNRESOLVED`, `DISPUTED`.

Logo, adresse exacte, lien Hub et actions riches ne sont affichés que si le niveau et les preuves atteignent le seuil configuré. Une transaction peut afficher uniquement le descriptor propre si la résolution est insuffisante.

## 7. Hub / Annuaire comme source d’enrichissement
Si un commerce possède une fiche MANSA vérifiée et que le matching est suffisamment fiable, Activity peut utiliser son nom officiel, logo vérifié, catégorie, établissement exact et lien Hub. Cela ne change ni montant ni merchant descriptor brut.

Actions possibles selon capacités réelles : `Voir le commerce`, `Voir le reçu`, `Commander à nouveau`, `Itinéraire`, `Contacter`, `Fidélité`, `Promotions`, `Signaler un problème`. Chaque action est capability-gated.

## 8. Commerce non-MANSA
Pour un commerce totalement externe, afficher ce que MANSA sait avec certitude : nom normalisé/descriptor, montant, devise, date/heure, statut, catégorie issue du MCC si fiable, pays/ville si fournis. Ne pas inventer logo, adresse ou identité juridique.

## 9. Activity Feed
Chaque ligne peut présenter : logo/monogramme, nom lisible, catégorie, montant signé, devise, état pending/completed/reversed/refunded/declined, date relative. Le détail peut présenter timeline authorization/capture/refund, localisation disponible, carte utilisée masquée, taux de change/frais réellement appliqués, reçu disponible, notes/tags/budget et support/dispute selon droits.

## 10. Pending vs Completed
Une autorisation `PENDING` peut avoir descriptor/montant provisoire. MANSA doit supporter montant final différent, tips, préautorisation, partial capture, reversal et expiry. Ne pas figer l’enrichissement sur la première autorisation si les données finales corrigent le marchand.

## 11. Déduplication
Authorization, clearing/capture, webhook retry et settlement ne sont pas quatre achats. Créer une transaction logique corrélée avec les événements sources. Utiliser network/provider references, idempotency, amount/time/merchant et règles provider spécifiques.

## 12. Refunds et reversals
Relier remboursement/reversal à la transaction originale lorsque les références le permettent. Support total/partiel, plusieurs remboursements, refund sans référence parfaite -> reconciliation/review. L’Activity doit expliquer clairement `Remboursé`, `Partiellement remboursé`, `Annulé`.

## 13. Merchant correction
Le client peut signaler `Ce n’est pas le bon commerce` sans modifier la donnée source. La correction devient un signal pour review/matching. Un commerce vérifié peut demander correction d’alias via workflow MANSA Services/Pro, avec preuve et approbation.

## 14. Merchant alias crowdsourcing contrôlé
Les signaux utilisateurs peuvent aider, mais aucun changement global automatique sur un seul signal. Agrégation, confiance, anti-abus, review et rollback. Ne jamais exposer données d’autres utilisateurs.

## 15. Catégorisation
MCC est une donnée utile mais parfois trop large. MANSA peut produire une catégorie UX distincte (`Restaurant`, `Transport`, `Supermarché`, etc.) tout en conservant le MCC original. Catégorisation versionnée et explicable en interne.

## 16. Subscription Intelligence
MANSA peut détecter un abonnement sans partenariat marchand à partir de transactions autorisées : même merchant résolu/alias, périodicité, montants proches, recurring/credential-on-file indicators lorsqu’ils sont fournis, historique et score statistique.

États : `POSSIBLE`, `LIKELY`, `CONFIRMED_BY_USER`, `CONFIRMED_BY_PROVIDER`, `ENDED`, `PAUSED`, `UNKNOWN`.

## 17. Ce que MANSA peut déduire
Exemples : marchand, montant courant, fréquence probable, dernière facturation, prochaine date estimée, hausse/baisse de prix observée, dépenses annuelles estimées, mois sans prélèvement, doublons probables.

Toujours présenter les dates futures comme estimées lorsque le fournisseur n’a pas transmis une échéance contractuelle.

## 18. Ce que MANSA ne connaît pas automatiquement
Sans API/partenariat/autre source autorisée, MANSA ne prétend pas connaître formule exacte, nombre d’écrans, email du compte marchand, date contractuelle exacte, conditions de résiliation ou capacité réelle à résilier. Différencier `Abonnement détecté par MANSA` de `Abonnement connecté au fournisseur`.

## 19. Hausse de prix
Comparer les montants récurrents normalisés en tenant compte FX, taxes/tips et variations raisonnables. Alerte seulement avec confiance suffisante : `Votre paiement récurrent chez X est passé de A à B` plutôt que prétendre que le fournisseur a officiellement augmenté son tarif.

## 20. Prochaine échéance
Prédiction par cadence observée avec intervalle de confiance. Une échéance estimée ne doit pas déclencher automatiquement un paiement ni être présentée comme une facture officielle.

## 21. Abonnements oubliés
Score possible combinant durée, régularité, montant, absence d’interaction MANSA et confirmation utilisateur. Ne pas affirmer qu’un abonnement est inutile ; proposer `Vous payez ce service depuis X mois — le reconnaissez-vous ?`.

## 22. Recurring transaction vs installment
Distinguer autant que possible abonnement, échéance de crédit/installment, carte enregistrée utilisée irrégulièrement, assurance, facture récurrente et simple coïncidence. Utiliser network indicators/provider metadata quand disponibles et modèles séparés.

## 23. Merchant-Initiated Transactions
Lorsque les indicateurs réseau sont disponibles, conserver distinction CIT/MIT, credential-on-file et recurring. Ne pas exposer des codes techniques incompréhensibles au client ; les utiliser pour la classification et le support.

## 24. Card-not-present et marketplaces
Pour marketplaces/payment facilitators, descriptor peut représenter plateforme, sous-marchand ou les deux. Conserver hiérarchie `payment facilitator -> submerchant` lorsque fournie. Ne pas remplacer automatiquement Amazon/marketplace par un vendeur supposé sans preuve.

## 25. Wallets/tokenized cards
Apple Pay/Google Pay/autres tokenisations peuvent modifier les identifiants de carte mais l’activité doit se rattacher au bon compte/carte logique via données processor/token autorisées. Ne jamais stocker des secrets de wallet inutiles.

## 26. FX et voyages
Si transaction étrangère : original amount/currency, billing amount, taux et frais réellement appliqués lorsqu’ils sont fournis/calculables selon ledger. Merchant location ne doit pas être déduite uniquement de la devise.

## 27. Offline/transport tips
Certains secteurs ont capture différée, tips ou montant ajusté. Activity doit pouvoir montrer `montant provisoire` puis final, sans notification trompeuse de double débit.

## 28. Disputes
Depuis transaction : `Je ne reconnais pas`, `Montant incorrect`, `Paiement dupliqué`, etc. Le workflow réel dépend de l’émetteur/processor/scheme. Préremplir transaction refs, merchant data, device/card context autorisé et timeline. Ne pas promettre chargeback instantané.

## 29. Merchant Insights pour le client
Dépenses chez ce marchand, fréquence, moyenne, dernière visite, budget/catégorie, abonnement associé. Calculs privacy-safe et uniquement sur les données du client.

## 30. Enrichissement par reçu MANSA
Chez un commerce MANSA intégré, une transaction peut être liée à Order/Receipt : articles, taxes, remises, fidélité, retour, SAV. Chez un commerce externe, ne jamais inventer le détail du panier à partir du montant carte.

## 31. Liaison commerce externe -> futur commerce MANSA
Si un commerce rejoint MANSA plus tard, un workflow peut réclamer ses aliases/MIDs/descriptors historiques. Après vérification, MANSA peut améliorer l’affichage historique si policy l’autorise, tout en conservant l’enrichmentVersion et les raw values.

## 32. Notifications
Exemples : paiement autorisé/terminé, remboursement, transaction refusée, abonnement détecté, hausse observée, échéance estimée, anomalie. Push/in-app privilégié ; SMS/WhatsApp uniquement selon Communication/Verification policy, pas par défaut pour chaque achat.

## 33. Temps réel
Authorization webhook peut alimenter rapidement Activity, mais `temps réel` dépend du processor. UI distingue `En attente` de `Terminé`. Clearing/settlement met à jour l’objet sans créer une nouvelle activité.

## 34. Architecture
Modules : `CardTransactionIngestion`, `TransactionNormalizer`, `MerchantResolution`, `MerchantGraph`, `MerchantEnrichment`, `ActivityFeed`, `RecurringDetection`, `SubscriptionIntelligence`, `TransactionReconciliation`, `DisputeLink`, `EnrichmentAdmin`, `ProviderAdapter`.

## 35. Modèles conceptuels
`CardTransaction`, `CardTransactionEvent`, `MerchantRawSnapshot`, `MerchantEntity`, `MerchantLocation`, `MerchantAlias`, `MerchantResolution`, `MerchantEnrichmentSnapshot`, `RecurringSeries`, `SubscriptionDetection`, `SubscriptionPrediction`, `MerchantCorrection`, `EnrichmentSource`, `ReconciliationCase`, `AuditLog`.

## 36. Provider Adapter
Chaque processor/issuer adapter mappe ses champs vers le modèle canonique MANSA. Unknown fields conservés seulement si nécessaires/autorisé. Mapping versionné. Un changement provider ne doit pas obliger les apps à changer leur Activity UI.

## 37. Contrat partenaire carte — exigences à négocier
Demander explicitement : authorization webhooks, clearing/capture events, reversals, refunds, disputes, merchant descriptor, MCC, country/city fields, merchant/acquirer IDs autorisés, recurring/credential-on-file/MIT indicators si disponibles, network references, token/wallet indicators nécessaires, settlement/reconciliation exports, sandbox, webhook retries/signatures, SLA, data retention/use rights et coûts.

L’accès à ces métadonnées doit être juridiquement et contractuellement autorisé ; MANSA ne doit pas scraper ou contourner le processor.

## 38. Webhooks
Signature, timestamp, anti-replay, idempotency, retries, dead-letter queue, schema version, provider event ID, correlation ID, observabilité. Réponse webhook rapide puis traitement asynchrone.

## 39. Privacy / minimisation
Collecter uniquement les données nécessaires aux services autorisés. Séparer données transactionnelles, analytics et enrichissement. RBAC/ABAC, chiffrement, retention policy, audit, export/suppression lorsque juridiquement applicable. Pas de vente ou exposition de l’historique transactionnel à des commerces.

## 40. Sécurité
PAN complet/CVV jamais dans Merchant Intelligence. Token/reference seulement. Secrets provider en Vault. Logs redacted. Enrichment admin protégé. Toute correction globale auditée avec maker-checker si impact élevé.

## 41. Anti-fraude
Merchant resolution peut aider Risk Engine mais ne remplace pas les signaux processor. Descriptor inconnu, pays inhabituel, velocity ou MCC peuvent alimenter le risque. Ne pas bloquer une carte uniquement parce qu’un logo n’a pas été résolu.

## 42. MANSA Control — Merchant Intelligence
Dashboard : unresolved descriptors, mappings à faible confiance, aliases, disputes liés à mauvais merchant, provider data quality, subscription precision, enrichment coverage, top unknown descriptors, mapping changes, rollback et audit.

## 43. KPIs
Enrichment coverage, exact-match rate, false-match rate, unresolved rate, median resolution latency, Hub-link coverage, recurring detection precision/recall mesurée, user correction rate, provider field completeness, duplicate transaction rate, reconciliation break rate, activity freshness.

## 44. UX premium
Activity doit rester calme et lisible : nom marchand dominant, logo uniquement vérifié/fiable sinon monogramme propre, montant très lisible, catégorie secondaire, états cohérents, skeleton loading, transitions sobres, dark/light, accessibilité, localisation non surchargée. Le détail révèle progressivement les informations avancées.

## 45. Recherche Activity
Recherche par nom enrichi, descriptor brut normalisé, catégorie, montant, date, pays/ville, abonnement et statut. Index sans exposer secrets/PII inutiles.

## 46. Filtres
Carte, compte, catégorie, période, pays, pending/completed/refunded/declined, abonnements, paiements MANSA vs externes, montant.

## 47. Export/relevés
Les relevés officiels utilisent les données comptables/ledger et les libellés réglementaires nécessaires. Le joli display name ne doit pas remplacer arbitrairement un libellé requis légalement. Export peut inclure nom enrichi en champ complémentaire.

## 48. Cache
Cache merchant enrichment pour performance avec version/invalidation. Les corrections critiques peuvent invalider immédiatement. Raw transaction n’est jamais dépendante du cache d’enrichissement.

## 49. International
Merchant Graph et normalization supportent Unicode, alphabets, translittération prudente, formats d’adresse variés, MCC internationaux, multi-devises et providers par pays. Ne pas supposer qu’un nom identique dans deux pays est la même entreprise.

## 50. Multi-tenant / séparation
Les mappings globaux vérifiés peuvent être partagés comme référentiel, mais données individuelles de transaction restent isolées. Les organisations partenaires ne voient jamais les achats d’un utilisateur sans base légale/consentement et produit explicitement prévu.

## 51. Feature flags
Activer progressivement enrichment, Hub matching, recurring detection, predictions et merchant corrections par pays/provider. Si données provider insuffisantes, fallback sur Activity brute propre.

## 52. Dégradation élégante
Si enrichment service tombe : paiement continue. Activity affiche descriptor brut normalisé. Merchant enrichment n’est jamais une dépendance bloquante de l’autorisation carte.

## 53. Observabilité
Provider ingestion lag, webhook error, normalization failure, resolution latency, cache hit, enrichment failures, recurring model drift, reconciliation queues. Alertes sans données carte sensibles.

## 54. Backfill
Lorsqu’un nouvel algorithme/source est validé, backfill asynchrone possible sur les transactions autorisées selon retention/policy. Versionner résultat et permettre rollback. Ne jamais modifier ledger.

## 55. Human review
Queue pour mappings à fort impact : grande marque, milliers de transactions, conflit de localisation, merchant claim, forte correction utilisateur. Reviewer voit preuves minimales nécessaires et historique des versions.

## 56. APIs internes
Endpoints/services conceptuels : ingest provider event, get activity, get transaction detail, resolve merchant, report merchant mismatch, list recurring series, confirm/dismiss subscription, get subscription prediction, admin review mapping. AuthN/AuthZ et scopes stricts.

## 57. Events internes
`CARD_AUTH_RECEIVED`, `CARD_TRANSACTION_UPDATED`, `MERCHANT_RESOLUTION_REQUESTED`, `MERCHANT_RESOLVED`, `MERCHANT_ENRICHMENT_UPDATED`, `MERCHANT_MAPPING_DISPUTED`, `RECURRING_SERIES_DETECTED`, `SUBSCRIPTION_DETECTED`, `SUBSCRIPTION_PRICE_CHANGE_OBSERVED`, `SUBSCRIPTION_PREDICTION_UPDATED`, `CARD_REFUND_RECEIVED`, `CARD_TRANSACTION_RECONCILIATION_REQUIRED`.

## 58. Tests minimum
1. commerce externe apparaît sans compte MANSA ; 2. raw descriptor préservé ; 3. mauvais matching faible n’affiche pas logo ; 4. Hub exact enrichit ; 5. pending devient completed sans doublon ; 6. reversal corrélé ; 7. partial refund corrélé ; 8. duplicate webhook idempotent ; 9. marketplace ne force pas sous-marchand inconnu ; 10. FX conserve original/billing amounts ; 11. abonnement mensuel détecté avec confiance ; 12. série irrégulière non déclarée certaine ; 13. hausse observée correctement formulée ; 14. date future marquée estimée ; 15. connected subscription distingué de detected ; 16. user correction ne réécrit pas raw ; 17. merchant claim passe review ; 18. provider sans MCC dégrade proprement ; 19. enrichment outage ne bloque pas paiement ; 20. backfill ne touche pas ledger ; 21. Activity search fonctionne ; 22. statement garde libellé requis ; 23. Control rollback mapping ; 24. PAN/CVV absent ; 25. tenant isolation ; 26. recurring MIT metadata utilisée seulement si fournie ; 27. tokenized wallet rattache bonne carte logique ; 28. tip/capture adjustment ne crée pas double achat ; 29. dispute prérempli ; 30. provider contract capability gates UI.

## 59. Dépendances
Product Taxonomy Authority ; Cards/Issuing ; Payments/Ledger ; Settlement/Reconciliation ; Hub/Annuaire ; Abonnements avancés ; Fraud/Risk ; Notifications/Verification ; Support/Disputes ; Provider Registry ; Multi-country ; Privacy/Security ; Design System ; Public API uniquement pour les surfaces explicitement exposées.

## 60. Règle finale
MANSA doit pouvoir offrir une activité carte riche même chez un commerçant totalement externe, mais seulement à partir de données légitimement reçues et d’enrichissements suffisamment fiables. Les données financières originales restent la vérité ; l’enrichissement améliore l’expérience sans inventer des faits.
