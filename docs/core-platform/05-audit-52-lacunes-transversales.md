# MANSA Core Platform — Audit complet des 52 lacunes transversales

## 1. But

Cette matrice vérifie explicitement les 52 exigences transversales identifiées pour MANSA. Le statut `COUVERT` signifie qu’un ou plusieurs cahiers des charges dédiés existent et que l’exigence est désormais explicitement traitée. `PARTIEL` signifie que le sujet existe mais reste à consolider. `MANQUANT` signifie qu’aucune spécification exploitable n’a été retrouvée.

Les chemins cités sont des références principales ; plusieurs autres documents peuvent également couvrir le même sujet.

## 2. Résultat de l’audit

| # | Exigence | Statut | Références principales |
|---|---|---|---|
| 1 | Ledger financier en partie double | COUVERT | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md`, `docs/02-architecture-financiere/10-architecture-du-ledger-financier-de-mansa.md` |
| 2 | Rapprochement financier automatique | COUVERT | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md`, `docs/03-plateforme-transverse/111-rapprochement-reglement-tresorerie-mansa.md` |
| 3 | Moteur risque et fraude | COUVERT | `docs/modules/conformite-risque/18-conformite-fraude-risques-avances.md`, `docs/03-plateforme-transverse/104-fraude-risque-transactionnel-mansa.md` |
| 4 | Statuts transactionnels complets | COUVERT | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md` |
| 5 | Gestion erreurs et reprises automatiques | COUVERT | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md`, `docs/04-exploitation/18-gestion-des-erreurs-incidents-et-resilience-de-mansa.md` |
| 6 | Idempotence des paiements | COUVERT | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md`, `docs/05-socle-technique/24-architecture-evenementielle-files-webhooks-et-traitements-asynchrones-de-mansa.md` |
| 7 | Liquidité des agents | COUVERT | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md`, `docs/06-applications/43-application-mansa-agent-cash-network-gestion-du-float-depots-retraits-commissions-et-dab.md` |
| 8 | Back-office opérationnel avancé | COUVERT | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md`, `docs/06-applications/49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md` |
| 9 | Double validation opérations sensibles | COUVERT | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md`, `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md` |
| 10 | Moteur frais et commissions | COUVERT | `docs/modules/pricing-commission/20-pricing-commission-engine-central.md` |
| 11 | Rentabilité par transaction | COUVERT | `docs/modules/pricing-commission/20-pricing-commission-engine-central.md`, `docs/06-applications/57-console-finance-tresorerie-comptabilite-mansa-ledger-cantonnement-liquidite-reglements-commissions-revenus-rapprochements-clotures-et-reporting-financier.md` |
| 12 | Gestion avancée des plafonds | COUVERT | `docs/risk/transaction-limits-controls.md`, `docs/modules/conformite-risque/18-conformite-fraude-risques-avances.md` |
| 13 | Litiges et chargebacks | COUVERT | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md`, `docs/03-plateforme-transverse/98-litiges-chargebacks-reclamations-mansa.md` |
| 14 | Réserves commerçants | COUVERT | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` |
| 15 | Règlements commerçants | COUVERT | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md`, `docs/06-applications/44-application-commerce-mansa-gestion-entreprise-ventes-catalogue-stock-employes-paiements-et-reglements.md` |
| 16 | Suspensions et gels de fonds | COUVERT | `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md` |
| 17 | Recovery de compte sécurisé | COUVERT | `docs/account-recovery-trusted-access.md`, `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md` |
| 18 | Multi-appareils et sessions | COUVERT | `docs/03-plateforme-transverse/86-compatibilite-multi-appareils-synchronisation-et-continuite-de-session-mansa.md` |
| 19 | Device fingerprinting | COUVERT | `docs/security/device-trust-mobile-security.md`, `docs/account-recovery-trusted-access.md` |
| 20 | Centre de consentement | COUVERT | `docs/data-governance/privacy-retention-consent-and-data-lifecycle.md`, `docs/03-plateforme-transverse/101-identite-numerique-consentements-credentials-mansa.md` |
| 21 | Conservation des données | COUVERT | `docs/data-governance-retention.md`, `docs/data-privacy-retention-and-consent.md` |
| 22 | Export et suppression des données | COUVERT | `docs/01-gouvernance-securite/36-protection-des-donnees-personnelles-confidentialite-droits-utilisateurs-et-gouvernance-des-donnees-de-mansa.md` |
| 23 | Audit logs immuables | COUVERT | `docs/01-gouvernance-securite/13-journal-daudit-global-de-mansa.md` |
| 24 | Rôles et permissions avancés | COUVERT | `docs/01-gouvernance-securite/07-gestion-des-roles-et-permissions-de-mansa.md`, `docs/01-gouvernance-securite/16-gestion-globale-des-roles-permissions-et-controle-dacces-rbac-de-mansa.md` |
| 25 | Secrets et clés cryptographiques | COUVERT | `docs/security/key-management-kms-hsm-secrets.md`, `docs/06-applications/63-infrastructure-cloud-devops-deploiement-mansa-environnements-ci-cd-conteneurs-securite-secrets-reseau-haute-disponibilite-mises-a-jour-rollback-et-administration-centralisee.md` |
| 26 | HSM/KMS | COUVERT | `docs/security/cryptographic-key-management-hsm.md`, `docs/security/key-management-kms-hsm-secrets.md` |
| 27 | Monitoring et observabilité | COUVERT | `docs/04-exploitation/19-observabilite-monitoring-et-supervision-globale-de-mansa.md`, `docs/06-applications/64-observabilite-supervision-gestion-incidents-techniques-mansa-logs-metriques-traces-alertes-sla-slo-centre-incidents-astreinte-communication-post-mortem-et-administration-centralisee.md` |
| 28 | Alertes automatiques d’incident | COUVERT | `docs/operations/observability-sre-monitoring-alerting.md`, `docs/06-applications/64-observabilite-supervision-gestion-incidents-techniques-mansa-logs-metriques-traces-alertes-sla-slo-centre-incidents-astreinte-communication-post-mortem-et-administration-centralisee.md` |
| 29 | Disaster Recovery | COUVERT | `docs/05-socle-technique/29-sauvegarde-restauration-haute-disponibilite-et-plan-de-reprise-de-mansa.md`, `docs/operations/backup-disaster-recovery.md` |
| 30 | Business Continuity Plan | COUVERT | `docs/05-operations/backup-disaster-recovery-business-continuity-mansa.md`, `docs/06-applications/65-continuite-activite-haute-disponibilite-reprise-apres-sinistre-mansa-pca-pra-sauvegardes-replication-bascule-resilience-crise-restauration-et-administration-centralisee.md` |
| 31 | Feature flags | COUVERT | `docs/03-plateforme-transverse/14-gestion-globale-des-feature-flags-et-du-deploiement-progressif-de-mansa.md`, `docs/feature-flags-configuration-rollouts.md` |
| 32 | Configuration par pays | COUVERT | `docs/02-architecture-financiere/08-gestion-multi-pays-de-mansa.md`, `docs/03-plateforme-transverse/15-gestion-des-parametres-globaux-et-de-la-configuration-centrale-de-mansa.md` |
| 33 | Gestion centralisée fournisseurs | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/05-socle-technique/25-architecture-des-integrations-partenaires-banques-mobile-money-reseaux-cartes-et-services-externes-de-mansa.md` |
| 34 | Failover fournisseur | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/04-exploitation/18-gestion-des-erreurs-incidents-et-resilience-de-mansa.md` |
| 35 | Sandbox partenaires | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/06-applications/50-portail-partenaires-developpeurs-mansa-api-integrations-webhooks-sandbox-cles-documentation-et-supervision.md` |
| 36 | Portail API / développeurs | COUVERT | `docs/modules/api-developpeurs/12-api-publiques-portail-developpeurs.md`, `docs/03-plateforme-transverse/90-api-publiques-portail-developpeur-ecosysteme-partenaires-mansa.md` |
| 37 | Webhooks clients | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/developer-platform-api-webhooks.md` |
| 38 | Versioning API | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/03-plateforme-transverse/17-gestion-des-versions-compatibilite-et-mises-a-jour-de-mansa.md` |
| 39 | Centre de notifications | COUVERT | `docs/03-plateforme-transverse/108-notifications-multicanales-mansa.md`, `docs/06-applications/58-systeme-notifications-communications-omnicanales-mansa-push-sms-emails-messages-in-app-campagnes-alertes-preferences-et-supervision.md` |
| 40 | Modèles de notification langue/pays | COUVERT | `docs/03-plateforme-transverse/12-systeme-global-de-notifications-et-communications-de-mansa.md`, `docs/architecture/i18n-localisation-accessibilite.md` |
| 41 | Support client structuré | COUVERT | `docs/06-applications/55-portail-support-centre-relation-client-mansa-tickets-assistance-omnicanale-reclamations-litiges-remboursements-sla-et-supervision.md` |
| 42 | Réclamations réglementaires séparées | COUVERT | `docs/01-gouvernance-securite/35-support-client-reclamations-litiges-mediation-et-resolution-des-incidents-de-mansa.md`, `docs/03-plateforme-transverse/109-support-client-litiges-reclamations-mansa.md` |
| 43 | Bénéficiaires enregistrés / confiance | COUVERT | `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md`, `docs/payments/transferts-p2p-et-beneficiaires.md` |
| 44 | Héritiers / succession / titulaire décédé | COUVERT | `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md`, `docs/account-lifecycle-closure.md` |
| 45 | Comptes mineurs / sous contrôle | COUVERT | `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md` |
| 46 | Comptes dormants | COUVERT | `docs/core-platform/03-funds-account-lifecycle-beneficiaries.md`, `docs/account-lifecycle-closure.md` |
| 47 | Reporting financier interne | COUVERT | `docs/modules/reporting-bi/17-reporting-bi-avance.md`, `docs/06-applications/57-console-finance-tresorerie-comptabilite-mansa-ledger-cantonnement-liquidite-reglements-commissions-revenus-rapprochements-clotures-et-reporting-financier.md` |
| 48 | Reporting conformité | COUVERT | `docs/modules/reporting-bi/17-reporting-bi-avance.md`, `docs/modules/conformite-risque/18-conformite-fraude-risques-avances.md` |
| 49 | Reporting partenaires | COUVERT | `docs/modules/reporting-bi/17-reporting-bi-avance.md`, `docs/06-applications/52-portail-banques-mobile-money-partenaires-financiers-mansa-liquidite-comptes-paiements-reglements-reconciliation-et-supervision.md` |
| 50 | Moteur de règles configurable | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/06-applications/69-gouvernance-parametres-globaux-moteur-configuration-mansa.md` |
| 51 | Versions CGU/politiques + preuve acceptation | COUVERT | `docs/01-gouvernance-securite/33-cadre-juridique-cgu-contrats-consentements-et-documents-legaux-de-mansa.md`, `docs/data-governance/privacy-retention-consent-and-data-lifecycle.md` |
| 52 | Responsabilités MANSA/partenaires | COUVERT | `docs/core-platform/04-rules-provider-liability-governance.md`, `docs/01-gouvernance-securite/34-gestion-des-partenaires-contrats-sla-certification-et-gouvernance-des-integrations-de-mansa.md` |

## 3. Conclusion

Après ajout des documents Core Platform `01` à `04` et du module 20, aucun des 52 points n’est laissé sans spécification documentaire identifiable. Cela ne signifie pas que les fonctions sont codées ou déployées : la matrice mesure la couverture de la documentation fonctionnelle/technique.

La priorité de réalisation reste :

1. transaction engine + ledger + reconciliation ;
2. pricing/commissions/limites/fraude dans le chemin transactionnel ;
3. liquidité agents, règlements, réserves et litiges ;
4. gels/recovery/cycle de vie compte ;
5. rules engine et provider orchestration ;
6. sécurité/KMS, observabilité, PRA/PCA et opérations ;
7. API/webhooks/notifications/reporting.

## 4. Règle de maintenance

Toute nouvelle fonctionnalité financière doit indiquer les impacts sur : ledger, statuts transactionnels, idempotence, rapprochement, pricing, limites, risque/fraude, rôles, audit, données personnelles, pays/devise, fournisseur, notification, monitoring, PRA/PCA et responsabilité partenaire. Aucun nouveau module ne doit contourner ces services centraux.