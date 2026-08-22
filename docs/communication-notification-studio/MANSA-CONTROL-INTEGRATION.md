# MANSA Control — Communication & Notification Studio

MANSA Control doit administrer le Studio sans exposition de secrets fournisseur ni accès direct aux données au-delà des permissions.

Fonctions obligatoires : éditeur bloc par bloc contrôlé, templates/composants réutilisables, preview multi-client, test send interne, draft/review/publish, scheduling, duplication, archivage, rollback prospectif, segmentation, A/B testing, sender profiles, legal blocks, brand profiles, social links, assets versionnés, consent/preference visibility, suppression list, quotas/frequency caps, quiet hours, provider routing/failover policy et campagnes événementielles.

Temps réel : afficher `queued`, `sending`, `delivered`, `failed`, `soft_bounce`, `hard_bounce`, `click`, `unsubscribe`, `spam_complaint`, `provider_degradation`, `rate_limit`, `queue_lag`, alertes et progression campagne. Drill-down au message individuel uniquement avec `message.read_sensitive` et ABAC applicable.

Work queues obligatoires : campagne bloquée, legal review, approval pending, provider incident, template error, variable missing, audience anomaly, bounce spike, complaint spike, link failure et suppression conflict.

Maker-checker configurable pour grandes audiences, messages réglementaires, legal blocks et sender profiles sensibles. Toute action de création/modification/approbation/publication/annulation conserve identité, timestamp, diff, raison et référence de ticket si requise.

MANSA Control doit fournir des kill switches ciblés par campagne, canal, provider, pays, catégorie et template sans couper tout le Notification Engine.