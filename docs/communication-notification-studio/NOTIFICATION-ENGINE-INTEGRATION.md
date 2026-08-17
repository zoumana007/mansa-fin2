# Notification Engine — intégration Communication Studio

Le Notification Engine central reste l’unique couche d’exécution des communications. Le MANSA Communication & Notification Studio fournit les capacités d’authoring, segmentation, personnalisation, localisation, branding, approbation et campagne.

Invariants :
- tout envoi passe par le moteur central et ses adaptateurs multi-provider ;
- idempotence, déduplication, retry, DLQ, failover et statuts restent centralisés ;
- les catégories `TRANSACTIONAL`, `SECURITY`, `SERVICE`, `LEGAL`, `SUPPORT`, `MARKETING`, `PROMOTIONAL`, `SURVEY`, `PARTNER_B2B`, `SYSTEM_INCIDENT` sont normatives ;
- les templates utilisent un schéma de variables autorisées et des fallbacks ;
- les événements métier déclenchent les campagnes événementielles via le bus MANSA ;
- les états campagne/message sont publiés vers MANSA Control en quasi temps réel ;
- les pièces jointes et documents utilisent des liens temporaires sécurisés et des contrôles d’entitlement ;
- un failover fournisseur ne crée jamais de doublon ;
- les opens e-mail ne sont pas assimilés à une preuve absolue de lecture ;
- le moteur applique consentements, suppression list, quiet hours, frequency caps, quotas et politiques pays avant dispatch.

APIs/events et modèles détaillés sont définis dans `MANSA-COMMUNICATION-NOTIFICATION-STUDIO.md`.