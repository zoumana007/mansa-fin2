# 34 — MANSA Legal & Compliance Center, Legal Center public et Legal-as-Code

## 1. Statut et relation au document 33

Ce document est une extension normative du document canonique `33-cadre-juridique-cgu-contrats-consentements-et-documents-legaux-de-mansa.md`. Il ne remplace aucune règle valide existante. Il formalise les capacités opérationnelles, UX, contractuelles, de preuve, de conformité et d’administration nécessaires pour exploiter le cadre juridique de MANSA sur toutes les surfaces.

Toute divergence doit être arbitrée en faveur de la règle la plus protectrice pour l’utilisateur, la conformité, la traçabilité et la véracité réglementaire, puis soumise à validation Legal/Compliance compétente.

Principes absolus :

- ne jamais présenter MANSA comme banque, assureur, prêteur, émetteur, teneur de compte, prestataire réglementé ou autorité publique si ce rôle n’est pas juridiquement exact ;
- tout produit réglementé reste conditionné au pays, au partenaire, au contrat, aux autorisations et aux capability flags réels ;
- aucun draft automatique ne constitue une validation juridique définitive ;
- aucun document accepté, signé ou publié ne peut être réécrit silencieusement rétroactivement ;
- les frais et disclosures obligatoires doivent être visibles avant l’action concernée ;
- les consentements facultatifs doivent être séparés des acceptations contractuelles obligatoires.

---

## 2. MANSA Legal & Compliance Center

MANSA Control doit intégrer un `Legal & Compliance Center` transverse servant de cockpit unique pour :

- documents juridiques ;
- versions ;
- traductions ;
- pays et juridictions ;
- produits et capabilities ;
- partenaires et rôles réglementaires ;
- contrats marchands, agents, fournisseurs et partenaires ;
- avenants ;
- grilles tarifaires contractuelles ;
- consentements ;
- preuves d’acceptation ;
- signatures ;
- mandats ;
- disclosures ;
- réclamations formelles ;
- obligations ;
- échéances ;
- Legal Holds ;
- politiques de rétention ;
- readiness gates ;
- demandes d’autorités ;
- exports probatoires ;
- dashboards et alertes.

Workflow de base :

`DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> RETIRED`

États complémentaires possibles selon objet :

`NEGOTIATION`, `SIGNATURE_PENDING`, `SIGNED`, `ACTIVE`, `SUSPENDED`, `EXPIRED`, `TERMINATED`, `ARCHIVED`.

Toute publication sensible doit pouvoir exiger maker-checker/four-eyes, séparation des tâches, justification et audit immuable.

---

## 3. MANSA Legal Center public

Le web public doit disposer d’un `Legal Center` accessible sans compte, organisé par catégories, pays, langue, produit et date d’effet.

Catégories minimales :

- CGU générales MANSA ;
- conditions wallet/compte ;
- MANSA Pro ;
- Agent ;
- POS/TPE ;
- MANSA Pay/Checkout ;
- cartes physiques ;
- cartes virtuelles ;
- cartes jetables/temporaires ;
- transferts/paiements ;
- Mobile Money / cash-in / cash-out ;
- prélèvements et mandats ;
- Junior ;
- comptes joints et espaces partagés ;
- MansaPoints, cashback, rewards ;
- Cagnottes ;
- Tontines ;
- MANSA Pass ;
- MANSA Services ;
- Jini ;
- Jini Voice ;
- API/Developers ;
- partenaires ;
- promotions/parrainage ;
- création d’entreprise ;
- facturation/abonnements ;
- marketplace/mini-apps ;
- crédit via partenaire ;
- assurance via partenaire ;
- investissement via partenaire ;
- crypto lorsque légalement disponible ;
- épargne rémunérée lorsque légalement disponible ;
- Open Banking ;
- réclamations ;
- confidentialité ;
- cookies ;
- tarification.

Le Legal Center doit permettre : recherche, filtres, lecture HTML accessible, téléchargement, version imprimable, version/date d’effet, pays, langue, documents remplacés et accès aux versions historiques lorsque pertinent.

---

## 4. Architecture des notices Privacy

La Privacy architecture doit comprendre une politique générale et des notices spécifiques lorsque le traitement le justifie :

- MANSA Pro ;
- Junior ;
- Jini/Jini Voice ;
- Checkout ;
- Agents ;
- AML/KYC/KYB ;
- biométrie lorsque utilisée ;
- géolocalisation lorsque utilisée légitimement ;
- Open Banking ;
- crédit/scoring ;
- investissement ;
- fraude/sécurité ;
- analytics/marketing ;
- SDK/pixels tiers ;
- communications e-mail/SMS/push/WhatsApp lorsque applicables.

Chaque notice doit préciser, selon droit applicable : finalités, catégories de données, bases juridiques à valider, destinataires, partenaires/sous-traitants, transferts, durées, droits, moyens d’exercice, contact et version.

Prévoir des `Just-In-Time Privacy Notices` au moment précis où une donnée ou permission sensible est demandée.

---

## 5. Privacy Preferences Center

L’utilisateur doit pouvoir gérer depuis les paramètres :

- marketing e-mail ;
- marketing SMS ;
- marketing push ;
- communications partenaires lorsque autorisées ;
- personnalisation ;
- cookies et trackers web ;
- certaines autorisations applicatives ;
- consentements révocables ;
- historique des choix.

Le retrait doit être aussi simple que l’octroi lorsque le droit applicable l’exige.

Les communications transactionnelles, sécurité, service ou juridiques nécessaires ne doivent pas être confondues avec le marketing.

---

## 6. Acceptation intégrée à l’inscription

À la fin de l’inscription et avant activation définitive, afficher un écran court, lisible et moderne contenant uniquement les documents réellement applicables au profil.

Résolution dynamique selon au minimum :

- pays/juridiction ;
- âge ;
- type de client ;
- type de compte ;
- organisation ;
- produits activés ;
- partenaires applicables ;
- langue ;
- version effective.

Chaque document doit être ouvrable et téléchargeable avant acceptation.

Séparer clairement :

1. acceptations contractuelles obligatoires ;
2. consentements facultatifs ;
3. disclosures purement informatifs.

Interdiction d’une case trompeuse unique `J’accepte tout` mélangeant contrat et marketing.

---

## 7. Activation de nouveaux produits

Le même mécanisme s’applique avant la première activation de tout produit nécessitant ses propres conditions, notamment :

- Crypto ;
- Investissement ;
- Crédit ;
- Assurance ;
- Junior ;
- Open Banking ;
- compte joint ;
- produit d’épargne réglementé ;
- carte ou offre spécifique ;
- tout nouveau produit soumis à conditions dédiées.

L’utilisateur n’a pas à réaccepter des documents sans rapport avec le produit activé.

---

## 8. Réacceptation et changement de conditions

Pour une nouvelle version importante :

- conserver l’ancienne version ;
- publier la nouvelle version ;
- fournir un résumé clair des changements ;
- afficher la date d’effet ;
- notifier les personnes concernées ;
- permettre l’accès au document complet ;
- déterminer si une réacceptation est juridiquement requise ;
- appliquer un délai/grace period lorsque permis et pertinent ;
- cibler l’Acceptance Gate sur le produit concerné plutôt que bloquer arbitrairement tout le compte.

---

## 9. Preuve d’acceptation immuable

`LegalAcceptance` doit inclure au minimum :

- `acceptanceId` ;
- `subjectType` USER/ORGANIZATION/REPRESENTATIVE ;
- `subjectId` ;
- `documentId` ;
- `documentVersionId` ;
- `documentHash` ;
- `country` ;
- `jurisdiction` si distincte ;
- `language` ;
- `acceptedAt` ;
- `effectiveAt` ;
- `method` ;
- `surface` ;
- `journey` ;
- `signerId` lorsque B2B ;
- `authorityEvidenceId` lorsque nécessaire ;
- références probatoires complémentaires conformes à la politique de minimisation.

Une preuve enregistrée ne peut être éditée. Toute correction doit produire un nouvel événement lié.

---

## 10. Authority Verification et signature B2B

Avant qu’une personne signe pour une organisation, vérifier :

- identité ;
- rôle ;
- mandat ;
- pouvoir de signature ;
- limites de montant ;
- type de contrat ;
- pays ;
- durée du pouvoir ;
- besoin éventuel de double signature.

Ajouter `DelegationOfAuthority` et règles d’approbation interne permettant de définir qui peut engager MANSA et jusqu’à quel niveau.

---

## 11. Accès permanent côté Client

Chemin recommandé :

`Profil / Paramètres -> Informations légales & confidentialité`

Contenu minimal :

- Conditions générales ;
- Conditions du compte ;
- Tarifs et frais ;
- Politique de confidentialité ;
- Cookies & tracking ;
- Mes consentements ;
- Mes autorisations ;
- Partenaires qui fournissent mes services ;
- Réclamations & litiges ;
- Documents précédemment acceptés ;
- `Mes accords`.

`Mes accords` affiche : nom du document, version, date d’acceptation, statut, produit concerné, langue et accès exact à la version acceptée.

---

## 12. Accès permanent côté MANSA Pro

Chemin recommandé :

`Paramètres entreprise -> Contrats & documents légaux`

Afficher selon permissions :

- contrat principal ;
- contrats TPE ;
- avenants ;
- grilles tarifaires ;
- commissions négociées ;
- règles de settlement ;
- API agreements ;
- mandats ;
- signataires ;
- pouvoirs ;
- versions ;
- échéances ;
- documents expirés ;
- preuves de signature ;
- historique.

---

## 13. Autres surfaces

- Agent : contrat Agent, commissions, règles de cash-in/cash-out, obligations et versions ;
- Services : conditions par service activé ;
- Developer Portal : API Terms, Developer Agreement, DPA lorsque applicable ;
- Jini/Jini Voice : conditions, privacy et disclosures adaptés au service ;
- POS/TPE : documents commerçant/TPE disponibles depuis paramètres ;
- web public : Legal Center ;
- MANSA Control : gouvernance complète.

Les informations critiques restent aussi contextuelles près de l’action concernée, par exemple `Frais : ... -> Voir la tarification`.

---

## 14. Tarification juridique et snapshots

La tarification officielle doit être versionnée selon :

- pays ;
- produit ;
- type client ;
- canal ;
- devise ;
- partenaire ;
- plan ;
- date d’effet.

Chaque transaction conserve un snapshot immuable :

- `pricingVersionId` ;
- principal/brut ;
- frais MANSA ;
- part agent ;
- part marchand/partenaire ;
- taxes ;
- coûts réseau connus lorsque pertinent ;
- FX ;
- net ;
- arrondis ;
- règle contractuelle appliquée.

---

## 15. Contract & Commercial Agreement Manager

Gérer au minimum :

- identité juridique des parties ;
- contrat/version ;
- territoire ;
- produits ;
- commission ;
- pricing ;
- SLA ;
- settlement ;
- chargebacks ;
- remboursements ;
- fraude ;
- sécurité ;
- données ;
- confidentialité ;
- durée ;
- renouvellement ;
- résiliation ;
- responsabilité ;
- signataires ;
- preuves ;
- annexes ;
- avenants.

Un avenant complète l’historique et ne remplace jamais silencieusement le contrat antérieur.

---

## 16. Contract-to-Pricing Consistency Check

Avant activation d’une règle commerciale, vérifier automatiquement que :

- le taux/montant correspond à une version contractuelle active ;
- le pays et le produit sont couverts ;
- les dates d’effet sont compatibles ;
- le bénéficiaire de commission existe ;
- les caps/floors/minimums correspondent ;
- la devise est compatible ;
- aucune règle future n’est appliquée rétroactivement.

Toute incohérence déclenche un blocage ou une alerte selon criticité.

---

## 17. Contract-to-Settlement Consistency

Comparer les obligations contractuelles aux règlements réels :

- fréquence ;
- cut-off ;
- devise ;
- net/gross settlement ;
- réserves ;
- retenues ;
- taxes ;
- commissions ;
- destination de payout ;
- SLA ;
- conditions de clawback.

Le système doit remonter tout écart entre contrat, ledger, settlement batch et paiement externe.

---

## 18. Complaints Policy et moteur de réclamation formelle

Une réclamation formelle est distincte d’un ticket support ordinaire.

`ComplaintCase` :

- Case ID ;
- plaignant ;
- catégorie ;
- produit ;
- transaction concernée ;
- horodatage ;
- canal ;
- responsable ;
- SLA ;
- preuves ;
- communications ;
- statut ;
- décision ;
- recours ;
- médiateur/régulateur compétent lorsque applicable.

Catégories minimales : fraude/arnaque, transaction contestée, frais, carte, compte, blocage, remboursement, données, service, contrat, marchand, agent.

---

## 19. Legal Inbox

Créer une inbox dédiée aux communications juridiques importantes :

- nouvelles conditions ;
- échéance de réacceptation ;
- avenant ;
- modification tarifaire ;
- changement partenaire ;
- fermeture produit ;
- réponse à réclamation ;
- demande de signature ;
- renouvellement contractuel.

Les communications doivent rester historisées selon politique de rétention.

---

## 20. Effective Date Engine

Tout document/règle juridique doit pouvoir définir :

- publication ;
- entrée en vigueur ;
- fin d’effet ;
- pays ;
- segment ;
- produit ;
- anciens/nouveaux utilisateurs ;
- grace period ;
- préavis ;
- réacceptation requise ou non.

---

## 21. Withdrawal / Revocation Center

Centraliser les retraits de consentements et mandats révocables.

Le retrait produit un événement append-only et conserve :

- consentement/mandat concerné ;
- version ;
- date ;
- canal ;
- effet ;
- dépendances ;
- notification éventuelle.

---

## 22. Data Rights Center

Lorsque le droit applicable le prévoit, permettre :

- accès ;
- rectification ;
- export ;
- suppression ;
- opposition ;
- restriction ;
- autres droits applicables.

Chaque demande devient un dossier avec identité vérifiée, SLA, exceptions, Legal Hold, statut, responsable et preuve de réponse.

---

## 23. Account Closure Legal Flow

Avant fermeture :

- vérifier solde ;
- opérations en attente ;
- litiges ;
- chargebacks ;
- dette ;
- réserves ;
- mandats ;
- services actifs ;
- obligations réglementaires ;
- documents à conserver ;
- Legal Hold.

Après fermeture : produire une confirmation/attestation si prévue, maintenir les données légalement requises et révoquer les accès non nécessaires.

---

## 24. Death / Incapacity Process

Prévoir un dossier formel distinct avec :

- déclaration ;
- preuve ;
- qualité juridique du demandeur ;
- restriction du compte ;
- impossibilité d’utiliser PIN/mot de passe/biométrie du titulaire ;
- instructions successorales/administratives conformes au pays ;
- maker-checker ;
- ledger immuable ;
- interaction avec partenaire détenteur des fonds ;
- audit complet.

---

## 25. Minor -> Adult Legal Transition

À l’âge/événement juridiquement applicable :

- déterminer les conditions qui cessent ;
- afficher les nouvelles conditions ;
- recueillir les acceptations nécessaires ;
- modifier pouvoirs parentaux ;
- migrer les capacités ;
- conserver historique et preuves.

---

## 26. Power of Attorney / représentants

Permettre des mandats de représentation explicites, limités par :

- périmètre ;
- produit ;
- montant ;
- durée ;
- organisation ;
- actions autorisées ;
- révocation ;
- preuve ;
- juridiction.

---

## 27. Electronic Signature & Evidence Vault

Le coffre probatoire doit conserver :

- document/version ;
- hash ;
- signataire ;
- preuve d’autorité ;
- horodatage ;
- méthode ;
- fournisseur abstrait ;
- résultat ;
- certificats/preuves lorsqu’applicables ;
- journal d’accès ;
- politique de rétention.

L’architecture doit rester indépendante d’un fournisseur unique d’e-signature.

---

## 28. Legal Hold

Un `LegalHold` bloque la suppression/destruction automatique des données et documents couverts par un litige, une enquête, une obligation ou une instruction Legal valide.

Champs : scope, motif, propriétaire, date début, date fin éventuelle, approbateur, objets concernés, statut, audit.

La levée d’un Legal Hold doit être approuvée et auditée.

---

## 29. Retention Schedule Engine

Gérer des politiques par :

- type de donnée ;
- type de document ;
- pays ;
- produit ;
- finalité ;
- contrat ;
- événement de départ ;
- durée ;
- obligation ;
- exception ;
- Legal Hold.

Aucune durée juridique ne doit être hardcodée universellement sans validation locale.

---

## 30. Regulatory Disclosure Engine

Le moteur sélectionne les disclosures adaptés au contexte :

`pays + produit + partenaire + canal + type client + version + date d’effet`.

Exemples : rôle du partenaire, frais, risque, disponibilité, conditions d’éligibilité, information précontractuelle.

---

## 31. Partner Terms Registry

Relier chaque capability à :

- partenaire fournisseur ;
- rôle juridique ;
- contrat ;
- conditions partenaire applicables ;
- pays ;
- période ;
- disclosures ;
- SLA ;
- dépendances ;
- statut réel.

---

## 32. Contract Expiry / Renewal Alerts

Alertes à différents horizons configurables : renouvellement, préavis, certificat, assurance, licence, contrat partenaire, domaine, marque ou document critique.

Une expiration pouvant rendre un produit illégal ou inexécutable doit se connecter au Capability Registry et au Legal Readiness Gate.

---

## 33. Obligation Tracker

Extraire et suivre les obligations issues des contrats : reporting, paiement, audit, SLA, minimum, notification, renouvellement, certification, formation, assurance, conservation, etc.

Chaque obligation possède : owner, fréquence/date, statut, preuve, dépendance, criticité, escalade.

---

## 34. Regulatory Calendar

Calendrier central des :

- déclarations ;
- renouvellements ;
- audits ;
- certifications ;
- revues périodiques ;
- obligations pays ;
- échéances partenaires ;
- obligations corporate.

---

## 35. Legal Incident Link

Un incident sécurité, fraude, disponibilité ou données doit pouvoir être relié aux obligations juridiques correspondantes et déclencher :

- revue Legal ;
- délais de notification à évaluer ;
- partenaires concernés ;
- preuves à préserver ;
- Legal Hold éventuel ;
- communications autorisées ;
- dossier d’incident.

---

## 36. Evidence Package Export

En cas de litige/audit, produire un dossier contrôlé contenant uniquement ce qui est autorisé :

- contrat applicable ;
- version CGU ;
- acceptation ;
- pricing snapshot ;
- transaction ;
- ledger/reconciliation références pertinentes ;
- communications ;
- consentements ;
- audit trail ;
- décisions ;
- signatures.

L’export doit être traçable, signé/hashé lorsque approprié et soumis aux permissions.

---

## 37. Legal Translation Governance

Toute traduction :

- référence une version source ;
- identifie la langue faisant foi lorsque nécessaire ;
- possède statut/reviewer ;
- ne remplace jamais la source ;
- peut exiger revue humaine ;
- conserve date et version.

Les concepts juridiques/culturels ne doivent pas être traduits automatiquement si le sens devient ambigu.

---

## 38. Accessibilité et offline

Documents essentiels :

- lisibles sur mobile ;
- structure sémantique ;
- sommaire ;
- recherche lorsque possible ;
- zoom ;
- screen reader ;
- téléchargement ;
- version texte ;
- consultation de la version acceptée même en réseau faible lorsque raisonnable et sûre.

---

## 39. Legal API centrale

Aucune application ne doit implémenter sa propre vérité juridique.

Exemples :

```http
GET  /legal/applicable?subjectId=&product=&country=&surface=
GET  /legal/documents/{id}/versions/{versionId}
GET  /legal/subjects/{id}/agreements
POST /legal/acceptances
POST /legal/consents/{id}/withdraw
GET  /legal/disclosures/applicable
POST /legal/complaints
GET  /legal/readiness/{capabilityId}
POST /legal/evidence-packages
```

Toutes les APIs sensibles utilisent auth, scopes, audit, idempotence lorsque nécessaire et contrôles anti-IDOR.

---

## 40. Legal Change Impact Analysis

Avant publication, calculer l’impact sur :

- pays ;
- produits ;
- partenaires ;
- contrats ;
- utilisateurs ;
- organisations ;
- tarifs ;
- disclosures ;
- consentements ;
- applications ;
- traductions ;
- campagnes ;
- support ;
- opérations.

La publication peut être bloquée si un impact critique n’a pas de plan de traitement.

---

## 41. Legal Dashboard

Indicateurs :

- utilisateurs devant réaccepter ;
- contrats expirant ;
- obligations proches/échues ;
- consentements retirés ;
- réclamations hors SLA ;
- documents sans traduction ;
- disclosures manquants ;
- conflits pricing/contract/settlement ;
- Legal Holds actifs ;
- readiness gates bloqués ;
- demandes autorités ouvertes.

---

## 42. Legal-as-Code

Les décisions validées peuvent être converties en règles machine versionnées.

Exemple conceptuel :

`country=ML + product=CARD + age>=threshold + issuerPartner=XYZ -> termsVersion + disclosures + pricingSchedule + requiredAcceptances`.

Le moteur n’invente jamais le droit. Les règles sont produites à partir de décisions validées puis revues et approuvées.

Modèle minimal :

- `LegalRuleSet` ;
- `LegalRuleVersion` ;
- conditions ;
- outputs ;
- pays ;
- produits ;
- partenaires ;
- période ;
- reviewer ;
- approver ;
- evidence ;
- status.

---

## 43. Terms Simulator / Preview

MANSA Control doit pouvoir simuler un profil fictif, par exemple : pays, âge, type utilisateur, plan, produits, partenaire et langue.

Le résultat montre exactement :

- documents ;
- versions ;
- disclosures ;
- consentements ;
- tarification ;
- restrictions ;
- readiness state.

La simulation ne modifie aucune donnée de production.

---

## 44. Conflict Detector

Détecter notamment :

- clause contradictoire entre deux documents ;
- date d’effet incohérente ;
- pricing hors contrat ;
- partner terms incompatibles ;
- ancien disclosure actif ;
- traduction obsolète ;
- permission de signataire insuffisante ;
- produit activé sans conditions ;
- clause supprimée mais encore référencée.

---

## 45. Clause Library et versioning par clause

Créer une bibliothèque de clauses approuvées avec :

- `clauseId` stable ;
- type ;
- texte source ;
- variantes pays ;
- version ;
- statut ;
- tags ;
- dépendances ;
- approbateurs ;
- date d’effet ;
- documents utilisant la clause.

Le `Legal Diff` doit afficher les clauses ajoutées, supprimées et modifiées avec impact estimé.

---

## 46. Contract Template Engine

Générer des drafts depuis des templates approuvés :

- Agent ;
- Commerce ;
- TPE ;
- API ;
- partenaire ;
- fournisseur ;
- institution ;
- autres familles validées.

Les variables contractuelles doivent provenir de schémas autorisés, pas de texte libre incontrôlé.

---

## 47. Negotiation Workspace

Pour contrats B2B importants :

- versions ;
- commentaires ;
- propositions ;
- contre-propositions ;
- clauses ouvertes ;
- décisions ;
- responsables ;
- approbations ;
- pièces ;
- historique ;
- version finale signée.

---

## 48. E-sign provider abstraction et Evidence Timestamping

L’intégration de signature doit être abstraite derrière une interface fournisseur.

L’horodatage probatoire doit conserver la source, l’heure, le hash et les références nécessaires sans dépendre d’un unique prestataire.

---

## 49. Regulatory Request Manager

Gérer les demandes officielles reçues :

- autorité ;
- référence ;
- base invoquée ;
- portée ;
- deadline ;
- reviewer Legal ;
- données demandées ;
- données effectivement transmises ;
- approbations ;
- preuve de transmission ;
- audit.

Les demandes judiciaires/law-enforcement utilisent accès strict, minimisation et validation Legal. Ne transmettre que les données légalement requises et autorisées.

---

## 50. Fair Treatment / Dark Pattern Review

Les parcours sensibles doivent être vérifiés contre :

- frais cachés ;
- refus ou résiliation volontairement difficiles ;
- marketing pré-coché lorsque interdit ;
- confusion entre obligatoire/facultatif ;
- CTA trompeurs ;
- formulation créant fausse urgence ;
- disclosures éloignés de l’action ;
- offre réglementée présentée comme garantie.

---

## 51. Vulnerable Customer Policy

Prévoir une politique configurable selon obligations locales pour utilisateurs nécessitant assistance particulière, sans étiquetage discriminatoire arbitraire.

Les adaptations doivent rester proportionnées, documentées et privacy-preserving.

---

## 52. Promotion Legal Approval

Toute campagne sensible portant sur crédit, investissement, rendement, assurance, crypto, cashback, `0 frais`, bonus ou conditions financières doit pouvoir exiger validation Legal/Compliance.

Le `Financial Promotion Rules Engine` contrôle wording, audience, pays, dates, disclosure et partenaire.

---

## 53. Mandatory Disclosure Placement

Certains disclosures doivent être affichés directement près de :

- prix ;
- CTA ;
- rendement/risque ;
- partenaire ;
- confirmation ;
- simulation ;
- consentement.

Ils ne doivent pas être uniquement enterrés dans les CGU.

---

## 54. Fee Transparency Guard

Bloquer les parcours transactionnels où un frais obligatoire n’est découvert qu’après confirmation.

Le guard compare l’écran de confirmation au Pricing Engine effectif.

---

## 55. Partner Responsibility Matrix

Pour chaque capability, documenter :

- qui fournit le service ;
- qui détient les fonds ;
- qui émet ;
- qui acquiert ;
- qui traite la donnée ;
- qui répond au client ;
- qui rembourse ;
- qui gère chargeback ;
- qui notifie incident ;
- qui supporte perte/fraude selon contrat ;
- escalade.

---

## 56. Cross-border Legal Matrix

Indexer :

`origine x destination x devise x rail x produit x partenaire x type client x restriction`.

Elle doit empêcher l’activation d’un flux non validé juridiquement/contractuellement.

---

## 57. Terms Acceptance Analytics

Mesures permises : vue document, ouverture, completion, acceptation, refus, réacceptation, abandon, erreur technique.

Interdiction d’optimiser la présentation vers des dark patterns ou de masquer un droit pour augmenter artificiellement l’acceptation.

---

## 58. Legal Disaster Recovery et Business Continuity

Conserver des copies sécurisées et restaurables des :

- contrats ;
- versions ;
- preuves d’acceptation ;
- signatures ;
- Legal Holds ;
- obligations ;
- réclamations ;
- demandes d’autorités.

Tester restauration, intégrité des hashes et accès en mode dégradé.

---

## 59. Exit / Partner Migration Plan

Lorsqu’un partenaire change ou quitte MANSA :

- identifier utilisateurs et produits touchés ;
- déterminer si nouveaux contrats/consentements sont requis ;
- planifier migration ;
- gérer notices ;
- préserver historique ;
- adapter pricing/settlement ;
- suspendre capability si nécessaire ;
- vérifier données et rétention ;
- clôturer les obligations contractuelles.

---

## 60. Product Shutdown Legal Flow

Pour arrêter un produit/pays :

- décision approuvée ;
- impact analysis ;
- préavis ;
- communication ;
- remboursement/settlement ;
- clôture des opérations ;
- export utilisateur lorsque applicable ;
- traitement partenaires ;
- données/rétention ;
- retrait marketing ;
- désactivation capability ;
- archive probatoire.

---

## 61. Company Legal Register

Registre interne :

- entités juridiques ;
- statuts ;
- licences/autorisations réellement détenues ;
- assurances ;
- marques ;
- domaines ;
- contrats stratégiques ;
- délégations ;
- dirigeants ;
- échéances ;
- preuves.

Aucune licence ne doit être affichée comme détenue sans preuve enregistrée.

---

## 62. Trademark / IP Manager

Gérer : MANSA, Jini, logos, domaines, créations, territoires, classes, dates, renouvellements, licences accordées/reçues, restrictions et preuves.

---

## 63. Board / Corporate Approval Records

Certaines décisions peuvent nécessiter une approbation de gouvernance. Le système conserve : décision, organe, date, participants autorisés, résolution, documents, scope, durée, preuve et liens vers capabilities/contrats concernés.

---

## 64. Legal Readiness Gate

Aucun produit/pays/capability ne doit passer `DEVELOPMENT -> PRODUCTION` tant que les contrôles applicables ne sont pas satisfaits.

Dimensions minimales :

- LEGAL ;
- COMPLIANCE ;
- PRIVACY ;
- SECURITY ;
- PARTNER ;
- PRICING ;
- TERMS ;
- DISCLOSURES ;
- COMPLAINTS_PROCESS ;
- DATA_RETENTION ;
- COUNTRY_ELIGIBILITY.

Chaque dimension contient : statut, owner, preuve, approbateur, date, expiration éventuelle, blocage et commentaire.

Le statut `READY` ne peut pas être une checkbox sans preuve.

---

## 65. Draft juridique assisté

Workflow :

`configuration produit MANSA -> draft juridique structuré -> Legal review -> Compliance review -> Partner review si nécessaire -> approval -> signature/publication -> archive`.

La génération peut utiliser : catalogue produit, pays, partenaires, pricing, responsabilités, capability flags, règles de rétention et disclosures.

Le résultat automatique reste `DRAFT` et ne peut jamais être publié comme document définitif sans les validations requises.

---

## 66. Modèles de données supplémentaires

- LegalCenterEntry
- LegalRuleSet
- LegalRuleVersion
- LegalDisclosure
- LegalDisclosureRule
- LegalAcceptanceEvidence
- AuthorityEvidence
- DelegationOfAuthority
- LegalInboxMessage
- LegalChangeSummary
- LegalImpactAssessment
- LegalHold
- RetentionPolicy
- RetentionRule
- PartnerTermsBinding
- ContractObligation
- RegulatoryCalendarItem
- RegulatoryRequest
- EvidencePackage
- Clause
- ClauseVersion
- ContractTemplate
- NegotiationThread
- ComplaintCase
- LegalReadinessGate
- LegalReadinessEvidence
- CompanyLegalRecord
- IntellectualPropertyRecord

---

## 67. Événements

Événements recommandés :

```text
legal.document.version.created
legal.document.published
legal.document.retired
legal.acceptance.recorded
legal.acceptance.revoked_if_applicable
legal.consent.granted
legal.consent.withdrawn
legal.disclosure.presented
legal.reacceptance.required
legal.contract.signed
legal.contract.amended
legal.contract.expiring
legal.obligation.due
legal.complaint.created
legal.complaint.sla_breached
legal.hold.applied
legal.hold.released
legal.regulatory_request.created
legal.evidence_package.generated
legal.readiness.blocked
legal.readiness.ready
legal.contract_pricing_conflict.detected
legal.contract_settlement_conflict.detected
```

---

## 68. RBAC / ABAC

Permissions indicatives :

```text
legal.center.read
legal.document.manage
legal.document.approve
legal.document.publish
legal.acceptance.read
legal.acceptance.export
legal.consent.manage
legal.contract.manage
legal.contract.approve
legal.signature.manage
legal.clause.manage
legal.template.manage
legal.complaint.manage
legal.hold.manage
legal.retention.manage
legal.regulatory_request.manage
legal.readiness.review
legal.readiness.approve
legal.evidence.export
```

ABAC : pays, entité, contrat, catégorie de données, criticité, rôle, owner, organisation, partenaire et finalité.

---

## 69. Sécurité et privacy

Exigences :

- chiffrement transit/repos ;
- secrets en gestionnaire dédié ;
- aucune clé de signature en clair ;
- liens temporaires pour documents sensibles ;
- anti-IDOR ;
- journaux d’accès ;
- audit append-only ;
- export protégé ;
- minimisation des données ;
- masquage selon rôle ;
- séparation des tenants ;
- rate limits ;
- step-up pour actions critiques ;
- maker-checker ;
- détection d’export massif ;
- sauvegarde/restauration testée.

---

## 70. Réseau faible / offline

Les apps peuvent mettre en cache de manière sûre :

- métadonnées publiques ;
- dernière version acceptée ;
- certains documents publics ;
- statut de consentement non sensible nécessaire à l’UX.

Interdictions :

- créer une acceptation définitive hors ligne sans stratégie de preuve/idempotence validée ;
- afficher une version obsolète comme active sans indicateur ;
- permettre une action réglementée si le Legal Readiness/Capability state ne peut pas être vérifié et que la politique interdit le fallback.

---

## 71. Observabilité

Mesures :

- latence résolution des documents applicables ;
- erreurs de résolution ;
- version inconnue ;
- disclosure manquant ;
- conflit contractuel ;
- retries ;
- queue de signatures ;
- SLA réclamations ;
- obligations échues ;
- readiness blocks ;
- taux d’usage fallback/offline ;
- intégrité des preuves ;
- échecs de génération PDF/export.

Aucune métrique ne doit exposer du contenu juridique sensible inutilement.

---

## 72. Tests d’acceptation obligatoires

Tester au minimum :

1. inscription avec documents applicables corrects ;
2. consentement marketing refusé sans bloquer le compte si facultatif ;
3. activation d’un nouveau produit nécessitant conditions spécifiques ;
4. publication nouvelle version ;
5. résumé des changements ;
6. réacceptation lorsqu’exigée ;
7. ancienne version toujours consultable ;
8. preuve d’acceptation immuable ;
9. signataire B2B non autorisé rejeté ;
10. double signature lorsque requise ;
11. changement de pricing hors contrat détecté ;
12. settlement divergent du contrat détecté ;
13. Legal Diff ;
14. retrait consentement ;
15. fermeture compte avec opérations en attente ;
16. décès/incapacité ;
17. transition mineur->majeur ;
18. Legal Hold empêchant suppression ;
19. document expiré ;
20. partenaire migré ;
21. produit arrêté ;
22. disclosure manquant bloquant l’activation ;
23. traduction obsolète ;
24. réseau faible ;
25. ancienne version d’app ;
26. export dossier de preuve ;
27. demande d’autorité avec scope minimal ;
28. réclamation hors SLA ;
29. readiness gate sans preuve refusé ;
30. capability non autorisée par pays bloquée ;
31. frais absents de confirmation bloqués ;
32. publication concurrente ;
33. rollback prospectif sans réécriture historique ;
34. restauration après incident avec hashes intègres.

---

## 73. Critères de conformité fonctionnelle

Le bloc est considéré complet lorsque :

- le Legal Center public existe dans l’architecture ;
- toutes les apps exposent les documents pertinents après inscription ;
- l’acceptation à l’inscription est courte, ciblée et traçable ;
- les consentements facultatifs sont distincts ;
- chaque produit réglementé peut avoir ses propres conditions ;
- les partenaires réels sont correctement identifiés ;
- les versions acceptées restent consultables ;
- MANSA Control pilote documents, contrats, preuves, obligations et readiness ;
- pricing et settlement sont contrôlés contre les contrats ;
- les droits/privacy/retention/Legal Hold sont intégrés ;
- les réclamations formelles sont suivies ;
- les drafts automatiques nécessitent validation humaine ;
- aucune capability ne passe en production sans preuves de readiness ;
- toutes les actions critiques sont auditables ;
- les deux dépôts MANSA contiennent le même contenu fonctionnel.