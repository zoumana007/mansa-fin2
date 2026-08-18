# 45 — Application TPE Mansa (SoftPOS & Terminaux Android)

## 1. Objet du document

Ce document définit l'architecture officielle de **l'application TPE Mansa**.

Elle permet d'accepter des paiements professionnels sur :

- terminaux Android certifiés ;
- SoftPOS sur smartphone compatible ;
- terminaux partenaires ;
- futurs terminaux Mansa.

Elle couvre :

- paiements carte ;
- paiements Wallet Mansa ;
- QR ;
- NFC ;
- Mobile Money ;
- paiements mixtes ;
- remboursements ;
- annulations ;
- préautorisations ;
- capture ;
- pourboires ;
- reçus ;
- mode hors ligne contrôlé ;
- sécurité PCI ;
- gestion des terminaux ;
- supervision ;
- maintenance ;
- mises à jour ;
- administration ;
- analytics.

L'objectif est de proposer un terminal professionnel comparable aux meilleures solutions du marché tout en étant totalement intégré à l'écosystème Mansa.

---

# 2. Principes fondamentaux

## 2.1 Le TPE est une application indépendante

Le TPE ne doit pas dépendre de l'application Commerce.

Il peut fonctionner :

- seul ;
- avec Commerce ;
- avec Agent ;
- avec l'API publique ;
- avec un ERP partenaire.

---

## 2.2 Toute validation financière vient du backend

Le terminal ne décide jamais seul :

- qu'un paiement est accepté ;
- qu'un remboursement est validé ;
- qu'un règlement est effectué ;
- qu'une commission est calculée.

Il affiche uniquement le résultat officiel.

---

## 2.3 Aucun montant critique en dur

Tous les paramètres doivent être administrables :

- plafonds ;
- délais ;
- frais ;
- commissions ;
- limites ;
- timeout ;
- règles offline ;
- moyens de paiement.

---

## 2.4 Le terminal appartient toujours à une organisation

Chaque terminal est lié à :

- un commerçant ;
- un établissement ;
- éventuellement une caisse ;
- éventuellement un employé.

---

# 3. Plateformes supportées

L'application doit pouvoir fonctionner sur :

- Android certifié ;
- PAX ;
- Sunmi ;
- Newland ;
- Castles ;
- SoftPOS Android ;
- futurs terminaux partenaires.

---

# 4. Architecture

Structure recommandée :

```text
src/
├── auth/
├── activation/
├── dashboard/
├── payments/
├── refunds/
├── preauthorizations/
├── tips/
├── receipts/
├── printer/
├── qr/
├── nfc/
├── cards/
├── wallet/
├── mobile-money/
├── offline/
├── terminal/
├── diagnostics/
├── updates/
├── settings/
├── security/
├── sync/
├── support/
└── analytics/
```

---

# 5. Activation du terminal

Le terminal doit être activé par :

- QR d'activation ;
- code d'activation ;
- administrateur ;
- portail commerce ;
- administration Mansa.

Chaque activation crée :

- identifiant terminal ;
- certificat ;
- association établissement ;
- journal d'activation.

---

# 6. Tableau de bord

Afficher :

- statut terminal ;
- dernière synchronisation ;
- batterie ;
- connexion ;
- ventes du jour ;
- remboursements ;
- montant encaissé ;
- état imprimante ;
- mises à jour ;
- alertes.

---

# 7. Moyens de paiement acceptés

Le terminal peut accepter :

- Carte Visa ;
- Mastercard ;
- cartes locales compatibles ;
- Wallet Mansa ;
- QR Mansa ;
- NFC Wallet ;
- Mobile Money ;
- paiement mixte ;
- paiement par lien (si initié ailleurs).

---

# 8. Paiement par carte

Le parcours comprend :

1. saisie du montant ;
2. présentation de la carte ;
3. lecture NFC, puce ou bande (si autorisée) ;
4. vérifications backend ;
5. authentification si nécessaire ;
6. autorisation ;
7. impression ou reçu numérique.

---

# 9. Paiement Wallet Mansa

Le client peut payer via :

- QR dynamique ;
- QR statique ;
- NFC ;
- identifiant Mansa si autorisé.

---

# 10. Paiement Mobile Money

Selon les intégrations disponibles :

- sélection opérateur ;
- validation backend ;
- confirmation ;
- reçu.

---

# 11. Paiement mixte

Une transaction peut être répartie entre :

- carte ;
- Wallet Mansa ;
- Mobile Money ;
- espèces (si Commerce associé).

Chaque partie est enregistrée séparément.

---

# 12. Pourboires

Le terminal peut proposer :

- aucun pourboire ;
- pourcentage ;
- montant libre ;
- suggestions rapides.

Cette fonction est activable par commerce.

---

# 13. Préautorisation

Support des opérations :

- création ;
- extension ;
- réduction ;
- capture totale ;
- capture partielle ;
- annulation.

---

# 14. Remboursements

Types :

- total ;
- partiel ;
- technique ;
- commercial.

Les permissions dépendent des rôles.

---

# 15. Annulation

Une opération peut être annulée uniquement selon les règles backend.

Toutes les annulations sont journalisées.

---

# 16. Reçus

Formats :

- impression ;
- numérique ;
- SMS ;
- e-mail ;
- QR.

Le reçu contient :

- référence ;
- terminal ;
- commerçant ;
- établissement ;
- montant ;
- moyen de paiement ;
- date ;
- statut.

---

# 17. Impression

Support :

- imprimante intégrée ;
- Bluetooth ;
- USB ;
- réseau (si compatible).

---

# 18. Gestion du terminal

Le système suit :

- numéro de série ;
- modèle ;
- fabricant ;
- version ;
- certificat ;
- propriétaire ;
- établissement ;
- état.

---

# 19. Diagnostic

Le terminal peut tester :

- réseau ;
- NFC ;
- lecteur carte ;
- imprimante ;
- batterie ;
- stockage ;
- sécurité.

---

# 20. Mises à jour

Support :

- OTA ;
- téléchargement sécurisé ;
- validation de signature ;
- retour arrière contrôlé.

---

# 21. Mode réseau faible

Le terminal doit gérer :

- reprise automatique ;
- synchronisation ;
- file d'attente ;
- états explicites.

---

# 22. Mode hors ligne

Uniquement selon les règles définies par l'administration.

Les plafonds offline doivent être configurables.

Chaque transaction offline doit être resynchronisée.

---

# 23. Sécurité

Le terminal doit intégrer :

- chiffrement ;
- certificats ;
- PIN sécurisé ;
- biométrie si disponible ;
- Secure Element selon matériel ;
- détection root ;
- détection jailbreak (si applicable) ;
- audit.

---

# 24. Permissions

Exemples :

```text
terminal.payment.create
terminal.refund.request
terminal.refund.approve
terminal.receipt.print
terminal.receipt.send
terminal.settings.manage
terminal.diagnostics.run
terminal.update.install
terminal.support.open
```

---

# 25. Administration

L'administration peut gérer :

- activation ;
- désactivation ;
- affectation ;
- changement d'établissement ;
- mises à jour ;
- certificats ;
- plafonds ;
- moyens de paiement ;
- règles offline ;
- journaux.

---

# 26. Analytics

Événements :

```text
terminal_activated
terminal_payment_started
terminal_payment_completed
terminal_payment_failed
terminal_refund_completed
terminal_offline_transaction
terminal_sync_completed
terminal_update_installed
terminal_diagnostic_completed
terminal_security_alert
```

---

# 27. API

Exemples :

```http
POST /terminal/activate
GET  /terminal/status
POST /terminal/payments
POST /terminal/refunds
POST /terminal/preauthorizations
POST /terminal/capture
GET  /terminal/receipts
POST /terminal/sync
GET  /terminal/updates
POST /terminal/diagnostics
```

---

# 28. Modèles

- Terminal
- TerminalActivation
- TerminalCertificate
- TerminalPayment
- TerminalRefund
- TerminalReceipt
- TerminalPrinter
- TerminalUpdate
- TerminalDiagnostic
- TerminalSecurityEvent
- TerminalOfflineTransaction

---

# 29. Tests

- activation ;
- paiement carte ;
- paiement QR ;
- paiement Wallet ;
- paiement Mobile Money ;
- paiement mixte ;
- remboursement ;
- préautorisation ;
- capture ;
- impression ;
- hors ligne ;
- synchronisation ;
- diagnostics ;
- mises à jour ;
- sécurité.

---

# 30. Règles métier

1. Le terminal appartient à un commerce.
2. Toutes les validations viennent du backend.
3. Les paramètres sont administrables.
4. Les transactions possèdent une référence unique.
5. Les remboursements sont tracés.
6. Les opérations offline sont limitées.
7. Les mises à jour sont signées.
8. Les certificats sont obligatoires.
9. Les journaux sont immuables.
10. Les permissions sont appliquées à chaque action.

---

# 31. Critères d'acceptation

L'application TPE est validée lorsque :

- le terminal peut être activé ;
- les paiements fonctionnent ;
- les remboursements sont sécurisés ;
- les reçus sont générés ;
- le mode hors ligne respecte les règles ;
- les mises à jour sont sécurisées ;
- les diagnostics fonctionnent ;
- les terminaux sont administrables ;
- les tests critiques sont validés.

---

# 32. Intégration obligatoire au MANSA Legal & Compliance Center

Le TPE ne porte jamais une logique juridique autonome. Il consomme les décisions, documents, disclosures et règles machine du canon central défini dans `docs/01-gouvernance-securite/33-cadre-juridique-cgu-contrats-consentements-et-documents-legaux-de-mansa.md` et des modules Privacy, Pricing, Settlement, Compliance et MANSA Control.

Avant activation d'un terminal ou d'une capacité réglementée, le backend doit déterminer selon pays, organisation, rôle, partenaire, produit et version les documents et accords applicables : contrat marchand/Pro, contrat ou conditions TPE/SoftPOS, grille tarifaire versionnée, conditions d'acceptation cartes/Wallet/QR/Mobile Money lorsque nécessaires, règles de settlement, confidentialité, données, sécurité, réclamations et éventuels avenants.

Le TPE ne doit jamais présenter MANSA comme banque, acquéreur, émetteur, assureur, prêteur ou autre fournisseur réglementé lorsque le service est juridiquement fourni par un partenaire. L'identité du véritable fournisseur, du partenaire ou de l'entité responsable doit être affichée dans les documents/disclosures applicables.

---

# 33. Activation juridique du terminal

Le parcours d'activation doit intégrer un `Legal Readiness Gate` serveur. Un terminal ne passe pas à `ACTIVE` pour une capacité donnée si les exigences applicables ne sont pas satisfaites : contrat valide, signataire autorisé, version acceptée, pricing contractuel cohérent, pays/produit éligible, partenaire actif, disclosures disponibles, privacy/compliance/security validés et preuves présentes.

Pour les organisations, l'acceptation doit vérifier le pouvoir du signataire et respecter RBAC/ABAC, délégations d'autorité et maker-checker lorsque requis. La preuve contient au minimum organisation, signataire, autorité, document, version, hash, langue, juridiction, terminal/surface, date/heure et méthode. Une version déjà acceptée n'est jamais réécrite silencieusement.

Une nouvelle version ou un avenant important doit être présenté avec résumé clair, date d'effet, accès au document complet et réacceptation lorsqu'elle est juridiquement requise. Le refus ne doit bloquer que la capacité concernée lorsque la réglementation et le contrat permettent un gate ciblé.

---

# 34. Transparence des frais et du settlement sur TPE

Avant toute opération, le terminal affiche les informations obligatoires applicables au payeur ou au commerçant sans dark pattern. Les frais obligatoires connus ne peuvent pas être révélés seulement après confirmation.

Le TPE doit consommer le Pricing & Commission Engine central et un `PricingVersion` effectif. Il ne calcule pas une commission contractuelle en local. Les opérations conservent un snapshot immuable du breakdown applicable : brut, frais MANSA, commissions agent/marchand/partenaire lorsque pertinentes, taxes, FX/réseau et net attendu.

Les contrats commerciaux sont reliés au Pricing Engine et au Settlement Engine. Les contrôles `Contract-to-Pricing Consistency` et `Contract-to-Settlement Consistency` doivent détecter toute divergence entre contrat signé, grille active et règlement réellement exécuté. Un paiement accepté ne signifie pas automatiquement qu'un settlement marchand est final.

---

# 35. Réclamations, contestations et preuves

Depuis le TPE ou MANSA Pro associé, un utilisateur habilité doit pouvoir ouvrir une réclamation formelle distincte du support ordinaire pour transaction contestée, fraude/arnaque, frais, remboursement, chargeback, incident de terminal ou règlement. Le dossier reçoit un Case ID, horodatage, catégorie, SLA, responsable, preuves, communications, décision, recours et statut.

Les reçus, logs d'autorisation, identifiants terminal, versions applicatives, pricing snapshot, contrat/version, événements de paiement et preuves pertinentes doivent pouvoir alimenter un dossier probatoire sans exposer PAN, PIN, CVV, secret ou donnée personnelle inutile.

Les données soumises à Legal Hold ne peuvent pas être supprimées par un processus normal de rétention tant que le hold est actif.

---

# 36. Privacy, consentements et communications

Le TPE applique la minimisation des données. Les notices just-in-time doivent apparaître lorsque le terminal collecte une donnée qui nécessite une information contextuelle particulière. Les consentements marketing ou de personnalisation sont séparés de l'acceptation contractuelle obligatoire ; aucun `J'accepte tout` ne doit fusionner ces finalités.

L'envoi d'un reçu par SMS/e-mail/WhatsApp ne doit pas transformer automatiquement les coordonnées en consentement marketing. Les préférences et retraits sont pilotés par le Privacy Preferences Center central.

Analytics, crash reporting, SDK tiers et outils de diagnostic doivent respecter la gouvernance Privacy : masquage des données, finalités documentées, rétention, pays, fournisseur, base juridique à valider par juridiction et désactivation lorsque nécessaire.

---

# 37. Réseau faible, offline et documents légaux

Le mode offline ne permet jamais de contourner un Legal Readiness Gate, un changement tarifaire critique, une révocation contractuelle, une suspension partenaire ou un contrôle réglementaire nécessitant une décision serveur fraîche.

Les informations légales déjà publiées et nécessaires à l'usage raisonnable du terminal peuvent être conservées en cache signé/versionné pour consultation offline. Une acceptation ou modification contractuelle exigeant une preuve serveur doit rester `PENDING_SYNC` jusqu'à synchronisation sûre ; aucune preuve définitive n'est fabriquée localement.

À la reconnexion, le terminal vérifie versions, effective dates, contrats, pricing, partenaires et capabilities avant de poursuivre les opérations sensibles.

---

# 38. API, événements et observabilité Legal TPE

APIs conceptuelles complémentaires :

```http
GET  /legal/applicability?surface=TPE
GET  /legal/documents/:id/version/:version
POST /legal/acceptances
GET  /organizations/:id/legal-readiness
GET  /organizations/:id/contracts/active
GET  /pricing/effective
GET  /settlements/:id/status
POST /complaints
```

Événements conceptuels :

```text
terminal.legal_readiness.failed
terminal.contract.accepted
terminal.contract.reacceptance_required
terminal.pricing_version.changed
terminal.disclosure.missing
terminal.complaint.created
terminal.legal_hold.applied
terminal.partner_terms.changed
```

Tous les événements sont versionnés, idempotents lorsque nécessaire, corrélables et audités. Les dashboards MANSA Control doivent permettre de voir les terminaux bloqués pour motif juridique/compliance, les versions de contrats actives, les expirations, les réacceptations requises, les incohérences pricing/settlement et les incidents associés.

---

# 39. Tests Legal obligatoires TPE

Ajouter au plan de tests :

- activation avec contrat valide ;
- activation refusée si contrat ou Legal Readiness manquant ;
- signataire B2B non autorisé ;
- délégation expirée ;
- nouvelle version avec réacceptation ;
- consentement marketing refusé sans blocage du paiement ;
- disclosure/frais manquant avant paiement ;
- changement tarifaire non cohérent avec contrat ;
- settlement divergent du contrat ;
- partenaire suspendu ;
- document expiré ;
- Legal Hold ;
- réclamation formelle ;
- reçu numérique sans opt-in marketing implicite ;
- terminal offline avec version légale périmée ;
- ancienne version d'app ;
- export d'un dossier de preuve ;
- audit d'une acceptation/version ;
- impossibilité de réécrire rétroactivement une preuve.

Le TPE n'est production-ready que si ces scénarios, en plus des tests fonctionnels et sécurité existants, sont validés.