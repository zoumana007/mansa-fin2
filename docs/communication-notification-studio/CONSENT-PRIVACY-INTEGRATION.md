# Consent / Privacy — Communication Studio

Le Studio doit appliquer la séparation stricte entre communications essentielles et marketing. Les catégories transactionnelles, sécurité, service ou légales nécessaires au service/conformité suivent leur base applicable ; le marketing/promotionnel suit les préférences et consentements requis par pays.

Le centre de préférences conserve par utilisateur/canal/catégorie : état, source, timestamp, version de politique, pays, base applicable, retrait et historique. Le désabonnement marketing doit être simple et ne désactive pas les messages essentiels.

La suppression list globale bloque hard bounces, plaintes spam, adresses invalides, désabonnements et suppressions de politique. Aucun réabonnement automatique sans base légitime ou consentement approprié.

Les variables de template sont classifiées `PUBLIC`, `PROFILE`, `FINANCIAL`, `SENSITIVE` avec canaux permis et règles de masquage. PAN complet, CVV, PIN, secrets, tokens, mots de passe et données réglementées non nécessaires sont interdits. Les paramètres d’URL/tracking ne contiennent jamais de PII sensible en clair.

La segmentation est soumise à RBAC/ABAC et doit empêcher exfiltration, ciblage abusif, accès inter-tenant ou export implicite de données. Les previews/test sends utilisent uniquement des données de test ou des données autorisées.

Quiet hours, frequency caps, préférences, pays, âge/entitlement et base légale sont évalués au moment réel de l’envoi, pas uniquement lors de la création de campagne.

Les blocs légaux sont versionnés par pays, entité juridique, produit, partenaire, catégorie et langue. Les mentions réglementaires critiques exigent une version validée ; elles ne sont pas traduites automatiquement sans validation. MANSA ne doit jamais être présenté comme banque, émetteur, assureur ou autre statut réglementé si cela n’est pas juridiquement vrai.

Audit et rétention suivent les politiques de gouvernance des données MANSA, en minimisant les données de communication tout en conservant les preuves nécessaires de consentement, approbation, envoi et désabonnement.