# MANSA — Safeguarding, trésorerie, settlement et liquidité

## 1. Objectif
Définir les conditions opérationnelles permettant de savoir où se trouvent juridiquement et économiquement les fonds des clients, qui les détient, comment ils sont protégés, rapprochés et réglés, et comment MANSA évite toute confusion entre trésorerie d’entreprise et fonds dus aux utilisateurs.

Ce document ne présume d’aucun mécanisme légal particulier. Les exigences de cantonnement, ségrégation, safeguarding, trust, comptes dédiés ou mécanismes équivalents doivent être validées par juridiction et modèle réglementaire.

## 2. Cartographie des fonds
Pour chaque flux financier, documenter :
- origine des fonds ;
- bénéficiaire économique ;
- entité juridique porteuse ;
- établissement qui détient réellement les fonds ;
- compte ou type de compte de settlement ;
- devise ;
- délai de règlement ;
- réserves/hold éventuels ;
- frais et taxes ;
- ledger interne concerné ;
- fichier/API de rapprochement ;
- procédure de remboursement/reversal ;
- traitement en cas d’insolvabilité, panne ou sortie partenaire.

## 3. Séparation fonds clients / fonds propres
MANSA ne doit jamais considérer comme trésorerie disponible un montant qui constitue juridiquement une dette envers un client, commerçant, agent ou partenaire. Toute réutilisation de fonds clients est interdite sauf si le cadre juridique et contractuel applicable l’autorise explicitement et que le modèle a été approuvé.

Finance/Treasury maintient une vue quotidienne distinguant au minimum : fonds clients, fonds commerçants à régler, réserves, commissions MANSA acquises, taxes à reverser, montants en transit, fonds agents, chargebacks potentiels et fonds propres.

## 4. Settlement
Chaque rail définit : cut-off, calendrier ouvré, fuseau horaire, devise, banque/partenaire de règlement, fréquence, net/gross settlement, frais, réserves, délai attendu, preuves et responsables. Les exceptions de calendrier ou de devise doivent être visibles dans l’exploitation.

Un règlement n’est jamais marqué final uniquement parce que MANSA a envoyé une instruction. Il doit être confirmé par la source de vérité contractuelle puis rapproché.

## 5. Réconciliation
Au minimum : ledger MANSA ↔ banque/établissement détenteur ; MANSA ↔ Mobile Money ; MANSA ↔ processeur carte/acquéreur ; MANSA ↔ agents ; MANSA ↔ commerçants ; frais/commissions/taxes ↔ écritures comptables. Les écarts portent un identifiant, montant, devise, ancienneté, cause présumée, owner, statut et date limite.

Aucun écart matériel non expliqué ne doit être masqué par une écriture manuelle sans piste d’audit. Toute correction sensible utilise maker-checker.

## 6. Liquidité
Définir des seuils par devise, compte, partenaire et canal : `NORMAL`, `WATCH`, `LOW`, `CRITICAL`. Les seuils prennent en compte sorties prévues, remboursements, retraits agents, règlements commerçants, réserves, stress de fraude et indisponibilité temporaire d’un rail.

Treasury produit des prévisions court terme et identifie les besoins de prefunding. Les plafonds produits/agents peuvent être abaissés si la liquidité disponible ne permet plus un service sûr.

## 7. Risque de contrepartie
Pour les fonds exposés à un partenaire, enregistrer : montant, devise, durée d’exposition, concentration, qualité/autorisation du partenaire, garanties éventuelles, capacité de récupération, seuils d’exposition et plan de réduction. Éviter qu’un seul fournisseur devienne un point de défaillance financier non maîtrisé.

## 8. Remboursements, reversals et chargebacks
Les obligations potentielles doivent rester visibles jusqu’à extinction du risque. Les réserves commerçants et fonds bloqués restent traçables dans le ledger et ne sont jamais supprimés. Les remboursements suivent le rail approprié, la politique applicable et la preuve de settlement.

## 9. Cash agents
Pour les réseaux physiques, séparer cash détenu localement et float électronique. Définir limites, seuils, réapprovisionnement, clôture de caisse, inventaire, rapprochement, responsabilité en cas d’écart, contrôle surprise et suspension automatique si l’exposition dépasse le niveau autorisé.

## 10. Contrôles et gouvernance
Contrôles minimum : rapprochement quotidien des rails critiques, revue des breaks, approbation des transferts de trésorerie, listes blanches de bénéficiaires, séparation maker-checker, limites de montant, preuves bancaires, audit immuable, accès RBAC/ABAC, revue mensuelle des comptes dormants/anciens écarts et escalade immédiate des écarts matériels.

## 11. Stress scenarios
Tester au minimum : panne banque 48 h ; Mobile Money indisponible ; forte vague de retraits ; partenaire retarde settlement ; fraude créant remboursements massifs ; dévaluation/volatilité d’une devise pertinente ; incident cyber bloquant paiements ; indisponibilité du personnel clé ; fermeture temporaire de cash points.

Chaque scénario précise besoin de liquidité, mesure de réduction de risque, communication, limitations produit et autorité de décision.

## 12. Preuves attendues
- cartographie de fonds signée ;
- comptes/structures de safeguarding validés juridiquement lorsque requis ;
- contrats de settlement ;
- procédures Treasury ;
- rapprochements quotidiens avec taux d’écarts ;
- registre des comptes et signataires ;
- limites et seuils approuvés ;
- rapports de stress test ;
- preuve de maker-checker ;
- procédure de crise liquidité.

Aucune coordonnée bancaire sensible ni secret n’est stocké dans ce dépôt public.

## 13. RACI
Finance/Treasury `R` liquidité/settlement ; Finance Control `R` rapprochement ; Legal/Compliance `C` cadre de protection des fonds ; Risk `R` contrepartie/stress ; Operations `R` cash agents ; Engineering `C` données et contrôles ; Direction/CFO `A` limites et crise liquidité.

## 14. Critères READY
Cartographie complète ; détention des fonds juridiquement validée ; séparation fonds clients/fonds propres démontrée ; settlement testé ; réconciliation automatisable et opérée ; seuils de liquidité définis ; procédure d’écarts active ; scénario de crise exercé ; aucun break matériel non résolu ou non approuvé.

## 15. Checklist opérationnelle
- [ ] Cartographier chaque flux et détenteur réel des fonds.
- [ ] Valider le mécanisme juridique de protection par pays.
- [ ] Recenser comptes, devises, cut-offs et settlement.
- [ ] Vérifier séparation fonds clients/fonds propres.
- [ ] Tester réconciliation de bout en bout.
- [ ] Fixer seuils de liquidité et contrepartie.
- [ ] Tester remboursements/reversals/chargebacks.
- [ ] Tester clôture cash/float agents.
- [ ] Exercer un scénario de stress liquidité.
- [ ] Faire approuver le dossier Treasury avant go-live.