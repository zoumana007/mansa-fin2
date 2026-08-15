# MANSA — Partenaires, contrats, due diligence et SLA

## 1. Objectif
Définir les conditions minimales permettant à MANSA de dépendre d’un tiers pour une fonction critique sans confondre intégration technique, disponibilité commerciale et droit réel d’opérer. Aucun fournisseur n’est considéré `READY` parce qu’un SDK, une API publique ou un bac à sable existe.

## 2. Catégories de partenaires
Le registre couvre au minimum : banque/établissement financier, Mobile Money, acquéreur/émetteur cartes, processeur, KYC/KYB, sanctions/PEP, SMS, e-mail, push, cloud, assurance, crédit, investissement, crypto, change, téléphonie, logistique cartes/TPE, support externalisé, hébergement, audit et sécurité.

## 3. Lifecycle partenaire
Étapes normalisées : `DISCOVERY → DUE_DILIGENCE → LEGAL_REVIEW → COMMERCIAL_REVIEW → SECURITY_REVIEW → CONTRACTING → TECHNICAL_CERTIFICATION → PILOT → ACTIVE → RESTRICTED/SUSPENDED → EXITED`.

Le passage en `ACTIVE` exige les approbations prévues et les preuves contractuelles. Un partenariat expiré, suspendu ou non certifié doit être reflété dans les feature flags et plans de continuité.

## 4. Due diligence
Pour chaque partenaire, vérifier selon criticité : identité juridique, propriétaires/dirigeants pertinents, autorisations nécessaires, réputation, sanctions, solidité financière, assurance, historique incidents, sécurité, privacy, sous-traitants, localisation données, continuité, capacité opérationnelle, support, auditabilité et stratégie de sortie.

Classer la criticité `LOW/MEDIUM/HIGH/CRITICAL`. Les partenaires qui détiennent des fonds, exécutent des paiements, décident KYC, émettent des cartes ou rendent le service indisponible en cas de panne sont présumés au moins `HIGH` jusqu’à analyse contraire.

## 5. Clauses contractuelles minimales
Selon le service : objet et territoire, rôles réglementaires, responsabilités, SLA/SLO, horaires support, maintenance, prix/frais/taxes, settlement, réconciliation, sécurité, confidentialité, données personnelles, notification incidents, sous-traitance, audit, propriété intellectuelle, réversibilité, portabilité données, responsabilité/indemnisation, assurance, fraude/chargeback, reporting, changement tarifaire, suspension, résiliation, période de transition, conservation/suppression et droit applicable.

Pour un partenaire réglementé, annexer un `Responsibility Schedule` indiquant précisément qui porte KYC, AML/CFT, safeguarding, reporting, réclamations, fonds clients, émission et règlement.

## 6. SLA et SLO
Chaque dépendance critique doit définir : disponibilité cible, latence, taux de succès, fenêtres de maintenance, RTO/RPO si applicable, support P1/P2/P3, délais d’accusé/résolution, seuils d’escalade, taux d’erreur, capacités, quotas, limites de transaction, délais settlement et production des fichiers de rapprochement.

Les SLA contractuels ne remplacent pas les SLO internes MANSA : MANSA doit surveiller sa propre expérience client de bout en bout.

## 7. Failover et sortie
Pour chaque partenaire critique, documenter : dépendances propriétaires, possibilité d’un second fournisseur, format d’export, délai de migration, traitement des transactions en vol, soldes/réserves, tokens/cartes, numéros/identifiants, données historiques, obligations clients et communication. Le failover n’est jamais déclaré fonctionnel sans exercice réel.

## 8. Changements partenaire
Tout changement d’API, prix, SLA, pays, sous-traitant, modèle de données ou responsabilité déclenche une analyse d’impact. Les changements sensibles requièrent maker-checker et une date d’effet contrôlée.

## 9. Contrôle financier partenaire
Finance/Treasury doit connaître pour chaque flux : compte de settlement, devise, cut-off, frais, réserves, chargebacks, remboursements, fichier/source de vérité, fréquence de réconciliation, seuils d’écart, propriétaire des breaks et délai de résolution.

## 10. Preuves attendues
- fiche de due diligence datée ;
- résultat Legal/Compliance/Security/Finance review ;
- contrat signé et annexes ;
- matrice responsabilités ;
- preuve de certification/production si requise ;
- runbook incident/escalade ;
- test de rapprochement ;
- test de sortie/failover pour les dépendances critiques ;
- owner et date de renouvellement.

Les contrats et secrets ne sont pas stockés dans ce dépôt public.

## 11. RACI
Partner Management `R` relation et registre ; Legal `R` contrat ; Compliance `C/A` obligations réglementaires ; Security `R` revue cyber ; Finance/Treasury `R` settlement/réconciliation ; Product/Engineering `R` certification technique ; Direction `A` partenaires critiques.

## 12. Critères READY
Partenaire identifié et due diligence valide ; contrat en vigueur ; rôle juridique clair ; environnement de production réellement obtenu ; credentials gérés hors dépôt ; SLA/escalades documentés ; réconciliation testée si flux financier ; continuité/sortie définie ; monitoring actif ; aucune dépendance critique non contractée.

## 13. Checklist opérationnelle
- [ ] Classer la criticité du partenaire.
- [ ] Finaliser due diligence Legal/Compliance/Security/Finance.
- [ ] Signer contrat et annexes pertinentes.
- [ ] Vérifier rôle réglementaire et territoire.
- [ ] Valider tarifs, settlement et réconciliation.
- [ ] Valider SLA, support et escalades.
- [ ] Tester production/certification.
- [ ] Configurer monitoring et limites.
- [ ] Documenter failover et exit plan.
- [ ] Enregistrer renouvellement, owner et preuves.