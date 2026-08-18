# 35 — Matrice d’intégration Legal par surface MANSA

## 1. Objet

Ce document ne crée pas un second corpus juridique. Il impose l’intégration opérationnelle du canon défini dans :

- `33-cadre-juridique-cgu-contrats-consentements-et-documents-legaux-de-mansa.md` ;
- `34-legal-compliance-center-et-legal-as-code-mansa.md` ;
- le canon Privacy/Data Governance ;
- le Pricing & Commission Engine ;
- le Settlement/Reconciliation Engine ;
- le Capability & Feature Control Center.

Toute surface MANSA doit consommer les mêmes décisions Legal-as-Code, versions, preuves, disclosures, pricing et capability states. Aucune application ne maintient sa propre vérité juridique locale.

---

## 2. Règles transverses obligatoires

Pour toute surface Client, Pro, Agent, POS/TPE, Web, Jini/Jini Voice, Developer Portal/API, Services ou future mini-app :

1. résoudre les documents applicables selon pays, âge, type de compte, produit, partenaire, langue, canal, plan et version effective ;
2. séparer strictement acceptations contractuelles obligatoires, consentements facultatifs et disclosures informatifs ;
3. ne jamais afficher `J’accepte tout` lorsque cela mélange contrat et marketing/personnalisation ;
4. enregistrer toute acceptation dans le coffre probatoire central avec documentVersionId, hash, date/heure, langue, juridiction, parcours, sujet, signataire et autorité B2B lorsque nécessaire ;
5. empêcher toute réécriture rétroactive d’une version acceptée ;
6. afficher les frais/disclosures obligatoires avant l’action concernée ;
7. identifier le vrai fournisseur/partenaire réglementé lorsqu’il fournit réellement le produit ;
8. ne jamais présenter MANSA comme banque, assureur, prêteur, émetteur ou autre statut réglementé si ce rôle n’est pas juridiquement exact ;
9. respecter le Legal Readiness Gate et le Capability Registry côté serveur ;
10. journaliser toute décision sensible et tout contournement refusé.

---

## 3. Application Client

### 3.1 Fin d’inscription

Avant activation définitive du compte :

`profil résolu -> documents applicables -> écran court -> ouverture/téléchargement possible -> acceptations obligatoires -> consentements facultatifs séparés -> preuve append-only -> activation si readiness OK`.

Le refus d’un consentement marketing facultatif ne bloque pas le compte. Une condition obligatoire non acceptée peut bloquer uniquement le service concerné lorsque le droit applicable le permet.

### 3.2 Profil / Paramètres

Créer ou maintenir :

`Profil / Paramètres -> Informations légales & confidentialité`

avec : CGU, conditions compte/wallet, tarifs/frais, politique de confidentialité, cookies/tracking, consentements, autorisations, partenaires fournisseurs, réclamations/litiges, documents précédemment acceptés et `Mes accords`.

`Mes accords` affiche au minimum : document, produit, version, date d’acceptation, langue, statut, date d’effet et téléchargement exact de la version acceptée.

### 3.3 Activation de produits sensibles

Avant première activation de Crypto, Investissement, Crédit, Assurance, Junior, Open Banking, compte joint, épargne rémunérée, carte spécifique ou autre produit réglementé : résoudre et présenter uniquement les conditions/disclosures applicables à ce produit.

### 3.4 Parcours transactionnels

Avant confirmation d’un paiement, transfert, carte, cash-in/cash-out, prélèvement, cagnotte, tontine ou autre opération payante : afficher le breakdown des frais réellement applicable et le partenaire concerné lorsque pertinent. Le Fee Transparency Guard bloque toute confirmation si un frais obligatoire n’a pas été présenté.

---

## 4. MANSA Pro / Commerce

Créer ou maintenir :

`Paramètres entreprise -> Contrats & documents légaux`

avec : contrat principal, contrats TPE/POS, avenants, commissions négociées, PricingVersion contractuelle, règles de settlement, API agreements, mandats, signataires, délégations de pouvoir, échéances, historique et preuves.

Toute acceptation/signature B2B doit vérifier Authority Verification, RBAC/ABAC, Delegation of Authority et maker-checker lorsqu’exigé.

Avant activation d’un pricing ou settlement négocié :

- exécuter `Contract-to-Pricing Consistency Check` ;
- exécuter `Contract-to-Settlement Consistency` ;
- bloquer ou escalader toute divergence critique.

Les rapports transactionnels doivent conserver le PricingVersion snapshot immuable et les références de contrat applicables.

---

## 5. Application Agent

L’Agent doit accéder à : contrat Agent, avenants, commissions, règles de cash-in/cash-out, obligations, limites, tarification, disclosures client applicables, versions, échéances et historique.

Avant une opération Agent :

- récupérer pricing/capability/legal state côté serveur ;
- afficher frais client et commission Agent lorsque la politique l’autorise ;
- empêcher toute opération hors territoire, rôle, limite, contrat ou capability ;
- conserver preuve transactionnelle et version tarifaire.

Les changements de commissions Agent doivent être versionnés, notifiés et liés au contrat/avenant actif.

---

## 6. POS / TPE / SoftPOS

Le TPE doit consommer le même Pricing Engine et Legal-as-Code que MANSA Pro.

Exigences :

- afficher le montant final et frais lorsque le marchand/client doit les voir ;
- ne jamais permettre au terminal de modifier localement une règle juridique ou tarifaire ;
- rattacher le terminal au contrat marchand/TPE actif ;
- bloquer un terminal si le contrat, capability, pays, partenaire ou readiness est expiré/suspendu ;
- conserver transaction, terminalId, merchantId, pricingVersionId et références de settlement.

---

## 7. Web public et MANSA Legal Center

Le site public doit exposer un `MANSA Legal Center` accessible sans compte.

Navigation minimale : pays, langue, produit, type de document et date d’effet.

Catégories : CGU générales, wallet/compte, Pro, Agent, POS/TPE, Checkout, cartes, transferts/paiements, Mobile Money/cash-in/cash-out, prélèvements/mandats, Junior, espaces partagés, rewards, Cagnottes, Tontines, Pass, Services, Jini/Jini Voice, API/Developers, partenaires, promotions/parrainage, création d’entreprise, facturation/abonnements, marketplace/mini-apps, produits réglementés via partenaires, confidentialité, cookies, réclamations et tarification.

Le site doit servir les mêmes LegalDocumentVersion publiées que les applications ; aucune copie éditoriale manuelle divergente ne devient la source de vérité.

---

## 8. Developer Portal / API

Le Developer Portal doit présenter : API Terms, Developer Agreement, DPA lorsque pertinent, Privacy notices, conditions Checkout/Payment Links, pricing, rate limits, partner responsibilities et conditions de Production.

Le passage Sandbox -> Production est bloqué tant que les dimensions applicables du Legal Readiness Gate ne sont pas READY avec preuves : Legal, Compliance, Privacy, Security, Partner, Pricing, Terms, Disclosures, Complaints Process, Data Retention et Country Eligibility.

Les credentials Production ne sont jamais délivrés uniquement parce que l’intégration technique fonctionne.

Les API publiques/partenaires doivent permettre, selon scope :

- lire les documents applicables ;
- récupérer versions et disclosures ;
- enregistrer acceptations autorisées ;
- gérer webhooks liés aux changements juridiques lorsque prévu ;
- consulter readiness/capabilities ;
- obtenir le pricing applicable sans exposer les règles internes confidentielles.

---

## 9. Jini / Jini Voice

Jini et Jini Voice doivent avoir notices spécifiques lorsque les traitements le justifient : données conversationnelles, transcription, traduction, enregistrement si activé, rétention, sous-traitants, usage IA, sécurité et droits applicables.

Toute collecte sensible doit utiliser une Just-In-Time Privacy Notice lorsque requise. Les fonctions d’enregistrement/transcription/traduction sont gouvernées par capability, consentement/base applicable, politique pays et contrat organisation.

Les données Jini ne doivent jamais être réutilisées pour marketing ou entraînement externe sans base/autorisation explicite conforme à la politique applicable.

---

## 10. Privacy Preferences Center

Le centre de préférences doit être commun aux surfaces concernées et couvrir, selon droit applicable :

- marketing e-mail ;
- marketing SMS ;
- push marketing ;
- WhatsApp marketing ;
- personnalisation ;
- analytics non essentiels ;
- cookies/pixels/SDK tiers ;
- communications partenaires autorisées ;
- historique et retrait des consentements.

Les communications transactionnelles, sécurité, conformité, service et juridiques nécessaires restent séparées du marketing.

Tout retrait crée un événement append-only ; les services dépendants sont recalculés sans effacer les preuves historiques nécessaires.

---

## 11. Réclamations et litiges

Chaque surface doit permettre soit le dépôt direct d’une réclamation formelle, soit l’escalade claire depuis le support vers le `ComplaintCase` central.

Une réclamation formelle conserve : Case ID, horodatage, catégorie, pays, produit, transaction, SLA, responsable, preuves, communications, décision, recours et médiateur/régulateur compétent lorsque applicable.

Le support ordinaire ne peut pas fermer silencieusement une réclamation réglementée sans workflow prévu.

---

## 12. Changements de conditions

Lors d’une nouvelle version importante :

- conserver l’ancienne version ;
- publier Legal Diff et résumé clair ;
- définir date d’effet ;
- notifier les sujets concernés ;
- déterminer besoin de réacceptation ;
- appliquer Grace Period lorsque permis ;
- cibler l’Acceptance Gate sur le produit concerné ;
- préserver l’accès à la version précédemment acceptée.

Aucune surface ne peut contourner une réacceptation exigée par la règle centrale.

---

## 13. Offline / réseau faible

Les surfaces peuvent mettre en cache de manière sûre : documents publics, métadonnées, dernière version acceptée et éléments nécessaires à la consultation.

Une acceptation financière/réglementaire définitive hors ligne est interdite sauf stratégie explicitement validée de preuve, idempotence, horodatage et synchronisation.

Si l’état Legal Readiness/Capability ne peut pas être vérifié et qu’aucun fallback autorisé n’existe, l’action sensible reste bloquée avec message clair.

---

## 14. API et événements communs

Endpoints conceptuels :

```http
GET  /legal/applicable
GET  /legal/documents/{id}/versions/{versionId}
GET  /legal/subjects/{id}/agreements
POST /legal/acceptances
GET  /legal/disclosures/applicable
GET  /legal/readiness/{capabilityId}
POST /legal/complaints
POST /legal/consents/{id}/withdraw
```

Événements conceptuels :

```text
legal.document.published
legal.reacceptance.required
legal.acceptance.recorded
legal.consent.withdrawn
legal.disclosure.presented
legal.contract.expiring
legal.contract_pricing_conflict.detected
legal.contract_settlement_conflict.detected
legal.readiness.blocked
legal.readiness.ready
```

Tous les appels sensibles appliquent auth, RBAC/ABAC, tenant isolation, anti-IDOR, audit, chiffrement et idempotence lorsque nécessaire.

---

## 15. Tests de non-contournement par surface

Tester au minimum :

1. Client refuse marketing facultatif mais active son compte ;
2. Client tente d’activer un produit sans conditions spécifiques acceptées ;
3. ancienne app tente d’utiliser une capability devenue légalement indisponible ;
4. Pro tente d’activer un pricing absent du contrat ;
5. settlement réel diverge du contrat ;
6. signataire B2B sans pouvoir ;
7. Agent tente une opération hors capability/contrat ;
8. TPE offline tente une action réglementée sans état valide ;
9. Web affiche une ancienne version alors qu’une nouvelle est effective ;
10. Developer Portal tente Production sans Legal Readiness ;
11. API directe tente de contourner un blocage UI ;
12. disclosure obligatoire absent ;
13. frais différents entre écran et PricingVersion ;
14. consentement retiré mais marketing encore envoyé ;
15. réacceptation requise non appliquée ;
16. document accepté modifié rétroactivement ;
17. partenaire réglementé mal identifié ;
18. Jini enregistre/transcrit alors que capability/policy interdit ;
19. tenant A tente de lire agreements de tenant B ;
20. export de preuve contient plus de données que le scope autorisé.

---

## 16. Critères d’acceptation

L’intégration Legal par surface est validée lorsque :

- chaque surface utilise le canon Legal central ;
- aucune logique juridique critique n’existe uniquement dans l’UI ;
- Client, Pro, Agent, TPE, Web, Jini et API exposent les documents/consentements/disclosures adaptés ;
- `Mes accords` et `Contrats & documents légaux` sont définis ;
- les preuves sont append-only et vérifiables ;
- les frais visibles correspondent au Pricing Engine ;
- les contrats gouvernent pricing/settlement ;
- le Legal Readiness Gate protège Production ;
- les partenaires réels sont correctement identifiés ;
- les consentements facultatifs restent séparés des obligations ;
- les tests de non-contournement passent côté serveur ;
- le contenu fonctionnel est identique dans les deux dépôts MANSA.
