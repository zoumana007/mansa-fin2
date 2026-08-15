# MANSA — Comptabilité, fiscalité, clôtures et audit financier

## 1. Objectif
Définir le dispositif non-code permettant de transformer les écritures transactionnelles MANSA en comptabilité d’entreprise fiable, auditable et fiscalement exploitable. Le ledger produit reste une source opérationnelle : il ne remplace pas à lui seul la comptabilité statutaire ni les obligations fiscales de l’entité juridique.

Les règles comptables, fiscales, TVA/taxes, retenues, obligations déclaratives et référentiels applicables doivent être validés pour chaque juridiction par des professionnels compétents avant go-live.

## 2. Périmètre
Couvrir au minimum : revenus MANSA ; commissions agents/commerçants/partenaires ; taxes collectées ou supportées ; frais cartes/KYC/SMS/cloud ; fonds clients et comptes de passage ; réserves/holds ; remboursements ; chargebacks ; créances/dettes partenaires ; immobilisations TPE/cartes/équipements ; paie ; marketing ; provisions ; pertes fraude ; change ; intérêts éventuels ; clôtures mensuelles/annuelles ; déclarations fiscales ; audit externe.

## 3. Séparation ledger / comptabilité légale
Chaque type d’événement financier doit avoir une règle de mapping documentée vers le plan comptable de l’entité concernée. Le mapping précise : événement source, comptes débit/crédit, date comptable, devise, taux de conversion si nécessaire, taxe, centre de coût, entité juridique, justificatif, statut de rapprochement et règle de correction.

Aucune écriture comptable manuelle ne doit servir à masquer un écart du ledger ou du settlement. Les corrections matérielles sont traçables, justifiées et soumises à maker-checker.

## 4. Référentiel comptable et fiscal
Avant lancement, Finance doit faire valider : plan comptable ; politique de reconnaissance du revenu ; traitement des commissions ; règles de cut-off ; immobilisations/amortissements ; provisions fraude/chargebacks ; traitement des fonds clients ; change ; facturation ; taxes indirectes ; retenues éventuelles ; obligations documentaires ; calendriers déclaratifs ; exigences d’archivage.

Toute règle restant incertaine est marquée `A_VALIDER_PAR_JURIDICTION` et bloque la mise en production du produit concerné si son impact est matériel.

## 5. Clôture périodique
Mettre en place une checklist de clôture quotidienne, mensuelle, trimestrielle et annuelle selon besoin. La clôture mensuelle comprend au minimum : rapprochement des comptes financiers ; contrôle des revenus/frais ; analyse des suspens ; cut-off settlement ; provisions ; taxes ; comptes partenaires ; immobilisations ; charges constatées d’avance ; balance âgée ; revue des écritures manuelles ; validation CFO/Finance Lead.

## 6. Facturation et justificatifs
Chaque revenu B2B/B2G ou autre flux facturable doit avoir une règle claire de facture, avoir, date d’exigibilité, devise, taxe, numéro unique, conservation et preuve d’envoi. Les reçus transactionnels clients ne sont pas assimilés automatiquement à des factures fiscales sans validation du cadre applicable.

## 7. Fiscalité
Maintenir un registre fiscal par pays : impôt société, TVA/taxes indirectes, retenues à la source, taxes sur services financiers si applicables, droits/timbres, obligations de facturation électronique éventuelles, taxes paie, échéances, formulaires, responsable, conseil externe et preuve de dépôt/paiement.

Aucune hypothèse fiscale ne doit être codée dans les opérations commerciales avant validation locale.

## 8. Multi-entités et transferts internes
Si MANSA opère via plusieurs sociétés, documenter contrats intercompany, refacturation, prix de transfert, responsabilités, comptes courants, devises et méthode de consolidation. Les transferts entre entités ne doivent jamais être confondus avec des fonds clients.

## 9. Contrôles minimum
- rapprochement ledger ↔ settlement ↔ comptabilité ;
- journal des écritures manuelles ;
- maker-checker pour écritures sensibles ;
- verrouillage des périodes clôturées ;
- séparation préparation/approbation/paiement ;
- contrôle de séquence des factures ;
- revue des comptes d’attente ;
- contrôle des taxes ;
- revue des fournisseurs et bénéficiaires ;
- conservation des pièces justificatives ;
- revue mensuelle des écarts et anomalies.

## 10. Audit externe
Préparer un dossier audit-ready contenant balances, grand livre, rapprochements, confirmations partenaires, contrats, relevés, justificatifs, méthodes comptables, contrôles internes, accès, incidents financiers et suivi des recommandations. Les findings sont classés par criticité, owner, date cible et preuve de remédiation.

## 11. Preuves attendues
- plan comptable validé ;
- mapping événements → comptes ;
- politique comptable signée ;
- calendrier fiscal par pays ;
- modèle de clôture mensuelle ;
- rapprochements de test ;
- registre des écritures manuelles ;
- matrice d’approbation Finance ;
- dossiers de facturation ;
- rapport d’audit ou revue indépendante avant lancement si requis.

## 12. Risques
Reconnaissance erronée du revenu ; double comptabilisation ; taxes non reversées ; écarts de devise ; confusion fonds clients/fonds propres ; fraude interne ; suspens anciens ; clôture incomplète ; absence de justificatif ; dépendance excessive à une seule personne ; erreur intercompany.

## 13. RACI
Finance Accounting `R` comptabilité/clôture ; Tax/Conseil fiscal `R/C` fiscalité ; Treasury `C` settlement/liquidité ; Finance Control `R` rapprochements ; Legal/Compliance `C` obligations locales ; Engineering/Data `C` exports et traçabilité ; CFO/Direction Finance `A` politiques et clôtures.

## 14. Critères READY
Plan comptable et politiques validés ; mapping complet des flux critiques ; rapprochements démontrés ; calendrier fiscal en place ; clôture pilote réussie sans écart matériel non expliqué ; séparation des tâches effective ; pièces disponibles ; aucun point fiscal bloquant non résolu.

## 15. Checklist opérationnelle
- [ ] Valider plan comptable et politiques.
- [ ] Mapper tous les événements financiers.
- [ ] Tester ledger ↔ settlement ↔ comptabilité.
- [ ] Définir clôture quotidienne et mensuelle.
- [ ] Valider facturation et taxes par pays.
- [ ] Mettre en place maker-checker et verrouillage des périodes.
- [ ] Recenser justificatifs obligatoires.
- [ ] Exécuter une clôture pilote complète.
- [ ] Préparer un dossier audit-ready.
- [ ] Obtenir l’approbation Finance avant go-live.