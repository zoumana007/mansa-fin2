# Matrice d’accès API MANSA

589 déclarations HTTP statiques dans les sources suivies par Git. APP_GUARD applique ThrottlerGuard, AccessTokenGuard, MfaGuard et PermissionsGuard. SELF n’établit pas à lui seul la propriété d’un objet. Les rôles effectivement accordés ne sont pas résolus par cette première passe.

## Routes sans politique explicite ou avec @Public non documenté

Aucune détectée par ce contrôle statique.

### Routes publiques documentées

- `GET /health` : Sonde de disponibilité.
- `POST /v1/auth/register` : Inscription avant session.
- `POST /v1/auth/login` : Établissement de session.
- `POST /v1/auth/password-recovery` : Démarrage de la récupération avant session.
- `POST /v1/auth/password-recovery/verify` : Vérification de la preuve de récupération.
- `POST /v1/auth/password-recovery/complete` : Finalisation par preuve de récupération.
- `POST /v1/auth/refresh` : Renouvellement par jeton de rafraîchissement.
- `POST /v1/auth/logout` : Révocation par jeton de rafraîchissement.
- `GET /v1/transfers/receipts/verify/:verificationCode` : Vérification de reçu par code dédié.
- `GET /v1/payments/qr-receipts/verify/:verificationCode` : Vérification de reçu QR par code dédié.
- `GET /v1/cash-receipts/verify/:verificationCode` : Vérification de reçu cash par code dédié.

## Propriété : vérification distincte à terminer

L’écriture des préférences d’alerte Budget est confirmée en HTTP dans les deux sens : refus 409 du tiers sans changement des seuils, du réglage de dépassement ni de la révision ; modification par le titulaire et rejeu identique sans nouvelle révision. La preuve se trouve dans le pilote P0, après la modification des réglages Budget.

Le pilote P0 a confirmé la pause d’un budget : 409 pour le tiers sans modification du budget ni événement d’audit ; pause par le titulaire, rejeu identique sans mutation ni second audit, puis réactivation. Cette preuve ne couvre pas l’archivage.

360 déclarations avec paramètre de chemin restent à qualifier. Cela ne signifie pas que leur contrôle de propriété est absent. Les identifiants en corps, requête et relations imbriquées nécessitent également une revue.

### Budget et Cash client — contrôles relevés et vérifications ciblées

- Budget : le [contrôleur](../../apps/api-gateway/src/budget/budget.controller.ts#L102) transmet l’identité de session. Le service associe `budgetId` à `ownerUserId` pour [l’historique](../../apps/api-gateway/src/budget/budget.service.ts#L163), [les exports](../../apps/api-gateway/src/budget/budget.service.ts#L220), [les prévisions](../../apps/api-gateway/src/budget/budget.service.ts#L824), [les comparaisons](../../apps/api-gateway/src/budget/budget.service.ts#L867) et [les dépenses](../../apps/api-gateway/src/budget/budget.service.ts#L919).
- Cash client : le [contrôleur](../../apps/api-gateway/src/agent/client-cash.controller.ts#L19) transmet l’identité de session. Le service vérifie le [wallet client](../../apps/api-gateway/src/agent/client-cash.service.ts#L39), le titulaire de [l’autorisation de retrait](../../apps/api-gateway/src/agent/client-cash.service.ts#L128) et du [reçu](../../apps/api-gateway/src/agent/client-cash.service.ts#L277), et le propriétaire du wallet pour [ouvrir un litige](../../apps/api-gateway/src/agent/client-cash.service.ts#L286).

Ce relevé est statique et partiel : il ne remplace pas les preuves HTTP entre comptes ni la revue des écritures et des relations imbriquées. Les routes restent dans la liste de suivi jusqu’à qualification complète.

Le [pilote Cash client](../../apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts#L358) a confirmé l’isolation de la liste des agents par wallet dans les deux sens : accès par le titulaire et refus `404` pour l’autre compte.

Le pilote HTTP a confirmé la [lecture d’une autorisation de retrait](../../apps/api-gateway/src/agent/client-cash.controller.ts#L60) : le titulaire lit son autorisation et le compte propriétaire de l’agent lié reçoit un refus `404`.

Le scénario HTTP d’[annulation](../../apps/api-gateway/src/agent/client-cash.controller.ts#L44) a confirmé le contrôle de propriété : après MFA pour les deux comptes, le tiers reçoit `404` sans changement de statut et le titulaire fait passer l’autorisation à `CANCELLED`. Le pilote était rouge sur l’annulation par le titulaire (HTTP `500`) avant la correction du [champ Prisma d’audit](../../apps/api-gateway/src/agent/client-cash.service.ts#L168), puis vert après.

Le pilote HTTP a aussi confirmé l’isolation du [reçu privé](../../apps/api-gateway/src/agent/client-cash.controller.ts#L92) et des [litiges sur dépôt et retrait](../../apps/api-gateway/src/agent/client-cash.controller.ts#L75) : accès par le titulaire, refus `404` du compte lié à l’agent, absence de ticket après la tentative refusée et création d’un ticket au nom du titulaire après sa propre demande. Le rejeu renvoie le même ticket pour chaque opération, sans doublon.

Le [pilote Budget](../../apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts#L375) active la fonctionnalité sur la base de test. Il a confirmé la lecture des réglages et de l’historique dans les deux sens : succès pour le titulaire et refus `409` avec le message du contrôle de propriété pour l’autre compte. Il a également confirmé que le refus d’écriture laisse le titre, le montant et la révision inchangés en base, et que le titulaire peut appliquer la modification.

Le pilote HTTP confirme aussi l’isolation des dépenses, des prévisions, de la comparaison et des préférences d’alerte Budget : lecture autorisée au titulaire et refus `409` pour l’autre compte, dans les deux sens.

Les [exports CSV et PDF](../../apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts#L630) ont passé les assertions de propriété dans les deux sens, avec MFA et permission `budget.export.self` pour les deux comptes : téléchargement et audit pour le titulaire, refus `409` sans entrée d’export réussi pour le tiers. Le pilote global a ensuite échoué sur le scénario distinct des paiements QR concurrents (`201/500` au lieu de `201/409`). Les autres écritures Budget restent à qualifier.

<details><summary>Routes avec paramètre restant à qualifier</summary>

- `GET /v1/address-modes/:countryCode`
- `POST /v1/admin/address-modes/:id/submit`
- `POST /v1/admin/address-modes/:id/approve`
- `POST /v1/admin/address-modes/:id/publish`
- `GET /v1/agents/:agentId`
- `PATCH /v1/agents/:agentId/status`
- `GET /v1/agent/receipts/:receiptId`
- `GET /v1/cash-receipts/verify/:verificationCode`
- `POST /v1/agent-fee-rules/:ruleId/activate`
- `POST /v1/agent-limit-rules/:ruleId/activate`
- `GET /v1/budgets/merchants/:walletId`
- `GET /v1/budgets/groups/:walletId`
- `GET /v1/budgets/projects/:walletId`
- `GET /v1/budgets/:budgetId/project-transactions`
- `POST /v1/budgets/:budgetId/project-transactions/:transactionId`
- `GET /v1/capabilities/:capabilityKey`
- `PATCH /v1/admin/capability-rules/:ruleId/presentation`
- `POST /v1/admin/capability-rules/:ruleId/submit`
- `POST /v1/admin/capability-rules/:ruleId/approve`
- `POST /v1/admin/capability-rules/:ruleId/publish`
- `POST /v1/client-subscriptions/:id`
- `POST /v1/client-subscriptions/:id/archive`
- `POST /v1/client-subscriptions/:id/status`
- `POST /v1/client-subscriptions/:id/transactions/:transactionId`
- `GET /v1/client-subscriptions/:id/price-history`
- `GET /v1/client-subscriptions/:id/transactions`
- `POST /v1/client-subscriptions/:id/transactions/:transactionId/unlink`
- `GET /v1/financial-documents/me/:documentId`
- `GET /v1/financial-documents/wallets/:walletId/statement-time-zone`
- `POST /v1/financial-documents/me/wallets/:walletId/statement-periods/resolve`
- `PATCH /v1/financial-documents/wallets/:walletId/statement-time-zone`
- `POST /v1/financial-documents/me/wallet-statements/:reference/archive`
- `POST /v1/financial-documents/me/wallets/:walletId/statements`
- `GET /v1/financial-documents/me/wallet-statements/:reference`
- `POST /v1/financial-documents/me/wallets/:walletId/statements/abandon`
- `GET /v1/financial-documents/me/wallet-statements/:reference/csv`
- `GET /v1/financial-documents/me/wallet-statements/:reference/pdf`
- `DELETE /v1/identity/passkeys/:passkeyId`
- `DELETE /v1/identity/access/sessions/:sessionId`
- `POST /v1/verification-challenges/:challengeId/verify`
- `POST /v1/verification-challenges/:challengeId/contact-proof`
- `GET /v1/verification-challenges/:challengeId`
- `POST /v1/kyc/me/documents/:id/upload-url`
- `POST /v1/kyc/me/documents/:id/confirm-upload`
- `POST /v1/kyc/me/documents/:id/remove`
- `GET /v1/kyc/:profileId/documents`
- `GET /v1/kyc/:profileId/documents/:id/file`
- `POST /v1/kyc/:id/review`
- `GET /v1/ledger/accounts/:accountId`
- `GET /v1/ledger/accounts/:accountId/balance`
- `GET /v1/ledger/accounts/:accountId/entries`
- `GET /v1/ledger/transactions/:transactionId`
- `GET /v1/admin/loyalty/programs/:programId/campaigns`
- `POST /v1/admin/loyalty/programs/:programId/campaigns/drafts`
- `POST /v1/admin/loyalty/programs/:programId/campaigns/:campaignId/review`
- `POST /v1/admin/loyalty/programs/:programId/campaigns/:campaignId/activate`
- `POST /v1/admin/loyalty/programs/:programId/campaigns/:campaignId/pause`
- `PATCH /v1/admin/loyalty/programs/:programId`
- `POST /v1/admin/loyalty/programs/:programId/submit`
- `POST /v1/admin/loyalty/programs/:programId/review`
- `POST /v1/admin/loyalty/programs/:programId/activate`
- `POST /v1/admin/loyalty/programs/:programId/pause`
- `GET /v1/admin/loyalty/programs/:programId/rules`
- `POST /v1/admin/loyalty/programs/:programId/rules/drafts`
- `POST /v1/admin/loyalty/programs/:programId/rules/:ruleId/versions/drafts`
- `POST /v1/admin/loyalty/programs/:programId/rules/versions/:versionId/submit`
- `POST /v1/admin/loyalty/programs/:programId/rules/versions/:versionId/review`
- `POST /v1/admin/loyalty/programs/:programId/rules/versions/:versionId/activate`
- `POST /v1/admin/loyalty/programs/:programId/rules/:ruleId/pause`
- `POST /v1/loyalty/programs/:programId/join`
- `POST /v1/loyalty/programs/:programId/leave`
- `PATCH /v1/admin/mansa-plus/snapshots/:snapshotId`
- `POST /v1/admin/mansa-plus/snapshots/:snapshotId/submit`
- `POST /v1/admin/mansa-plus/snapshots/:snapshotId/review`
- `POST /v1/admin/mansa-plus/snapshots/:snapshotId/approve`
- `POST /v1/admin/mansa-plus/snapshots/:snapshotId/publish`
- `PATCH /v1/merchant/catalog/categories/:categoryId/archive`
- `PATCH /v1/merchant/catalog/products/:itemId`
- `GET /v1/merchant/catalog/products/:itemId/variants`
- `POST /v1/merchant/catalog/products/:itemId/variants`
- `PATCH /v1/merchant/catalog/variants/:variantId`
- `GET /v1/merchant/catalog/products/:itemId/options`
- `POST /v1/merchant/catalog/products/:itemId/options`
- `PATCH /v1/merchant/catalog/options/:optionId`
- `POST /v1/merchant/inventory/transfers/:id/request`
- `POST /v1/merchant/inventory/transfers/:id/approve`
- `POST /v1/merchant/inventory/transfers/:id/dispatch`
- `POST /v1/merchant/inventory/transfers/:id/receive`
- `POST /v1/merchant/inventory/transfers/:id/cancel`
- `PATCH /v1/merchant/inventory/balances/:balanceId/thresholds`
- `PATCH /v1/merchant/inventory/counts/:countId/lines/:lineId`
- `POST /v1/merchant/inventory/counts/:countId/review`
- `POST /v1/merchant/inventory/counts/:countId/validate`
- `GET /v1/merchant/returns/:id`
- `POST /v1/merchant/returns/:id/decisions`
- `POST /v1/merchant/returns/:id/receipts`
- `GET /v1/merchant/orders/:id`
- `POST /v1/merchant/orders/:id/transitions`
- `POST /v1/merchant/orders/:id/lines/:lineId/preparation-transitions`
- `POST /v1/merchant/orders/:id/fulfillment-proofs`
- `POST /v1/merchant/orders/:id/stock-reservation`
- `POST /v1/merchant/orders/:id/stock-reservation/release`
- `POST /v1/merchant/orders/:id/stock-reservation/consume`
- `PATCH /v1/merchants/me/qr/:qrId/cancel`
- `GET /v1/merchants/identity/:reference`
- `PATCH /v1/merchants/:id/kyb`
- `PATCH /v1/merchants/:id/status`
- `GET /v1/pay/organizations/:organizationId/stores`
- `GET /v1/pay/organizations/:organizationId/registers`
- `GET /v1/pay/organizations/:organizationId/terminals`
- `POST /v1/pay/organizations/:organizationId/terminal-bindings`
- `DELETE /v1/pay/organizations/:organizationId/terminal-bindings/:bindingId`
- `POST /v1/pay/organizations/:organizationId/operator-sessions/self`
- `DELETE /v1/pay/operator-sessions/self/:sessionId`
- `PUT /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/method-capabilities`
- `POST /v1/pay/control/organizations/:organizationId/method-capabilities/:capabilityId/entitlements`
- `POST /v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/approve`
- `POST /v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/activate`
- `POST /v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/suspend`
- `POST /v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/retire`
- `GET /v1/pay/control/organizations/:organizationId/operating-contexts`
- `GET /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/submit`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/approve`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/activate`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/suspend`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/retire`
- `POST /v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/pricing-rules`
- `POST /v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/submit`
- `POST /v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/approve`
- `POST /v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/activate`
- `POST /v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/retire`
- `POST /v1/pay/organizations/:organizationId/payment-requests`
- `GET /v1/pay/organizations/:organizationId/payment-requests`
- `GET /v1/pay/organizations/:organizationId/payment-requests/:id`
- `POST /v1/pay/organizations/:organizationId/payment-requests/:id/cancel`
- `GET /v1/payment-conversations/me/thread/:publicReference`
- `GET /v1/payment-conversations/:publicReference/messages`
- `GET /v1/payment-conversations/:publicReference/expense-shares`
- `GET /v1/payment-conversations/:publicReference/transfers`
- `GET /v1/payment-conversations/:publicReference/device-keys`
- `POST /v1/payment-conversations/:publicReference/messages`
- `GET /v1/privacy/requests/me/:requestId`
- `POST /v1/privacy/requests/me/:requestId/cancel`
- `PUT /v1/profiles/me/addresses/:addressId`
- `DELETE /v1/profiles/me/addresses/:addressId`
- `DELETE /v1/profiles/me/addresses/:addressId/location`
- `GET /v1/profiles/recipients/:handle`
- `GET /v1/projects/:projectId/history`
- `GET /v1/projects/:projectId/reminders`
- `POST /v1/projects/:projectId/reminders`
- `POST /v1/projects/:projectId/reminders/:reminderId/dismiss`
- `GET /v1/projects/:projectId/deadlines`
- `POST /v1/projects/:projectId/deadlines`
- `POST /v1/projects/:projectId/deadlines/:deadlineId/status`
- `GET /v1/projects/:projectId/checklist`
- `POST /v1/projects/:projectId/checklist`
- `POST /v1/projects/:projectId/checklist/:itemId`
- `POST /v1/projects/:projectId/status`
- `POST /v1/admin/roles/:roleId/assignments`
- `DELETE /v1/admin/assignments/:assignmentId`
- `GET /v1/admin/savings/reconciliation/reviews/:reviewId/resolution`
- `POST /v1/admin/savings/reconciliation/reviews/:reviewId/repair`
- `GET /v1/admin/savings/reconciliation/reviews/:reviewId`
- `POST /v1/admin/savings/reconciliation/reviews/:reviewId/decision`
- `GET /v1/admin/savings/reconciliation/withdrawals/:requestId`
- `GET /v1/admin/savings/reconciliation/rule-runs/:runId`
- `POST /v1/savings/:vaultId/participants`
- `GET /v1/savings/:vaultId/participants`
- `POST /v1/savings/:vaultId/withdrawal-requests`
- `POST /v1/savings/:vaultId/withdrawal-requests/:requestId/decision`
- `GET /v1/savings/:vaultId/withdrawal-requests`
- `POST /v1/savings/:vaultId/rules/:ruleId/status`
- `POST /v1/savings/:vaultId/fund`
- `POST /v1/savings/:vaultId/withdraw`
- `POST /v1/savings/:vaultId/status`
- `GET /v1/savings/:vaultId/rules`
- `POST /v1/savings/:vaultId/rules`
- `POST /v1/admin/subscriptions/plans/:publicReference/versions`
- `POST /v1/admin/subscriptions/plans/:publicReference/activate`
- `POST /v1/admin/subscriptions/plans/:publicReference/countries`
- `POST /v1/admin/subscriptions/plans/invoices/:publicReference/issue`
- `POST /v1/subscriptions/me/:publicReference/change-plan/quote`
- `POST /v1/subscriptions/me/:publicReference/change-plan`
- `POST /v1/subscriptions/me/:publicReference/pause`
- `POST /v1/subscriptions/me/:publicReference/resume`
- `POST /v1/subscriptions/me/:publicReference/cancel-at-period-end`
- `GET /v1/subscriptions/me/:publicReference`
- `GET /v1/subscriptions/invoices/:publicReference`
- `GET /v1/subscriptions/invoices/:publicReference/pdf`
- `GET /v1/support/tickets/operations/:ticketId`
- `POST /v1/support/tickets/operations/:ticketId/messages`
- `POST /v1/support/tickets/me/scheduled-runs/:runId`
- `GET /v1/support/tickets/me/:ticketId`
- `POST /v1/support/tickets/me/:ticketId/messages`
- `GET /v1/tontines/:reference/cancellation`
- `POST /v1/tontines/:reference/cancellation`
- `GET /v1/tontines/:reference/archive`
- `POST /v1/tontines/:reference/archive`
- `GET /v1/tontines/:reference/completion`
- `POST /v1/tontines/:reference/completion/configuration`
- `POST /v1/tontines/:reference/completion`
- `GET /v1/tontines/contributions/:reference/receipt`
- `GET /v1/tontines/contributions/:reference/receipt/pdf`
- `GET /v1/tontines/:reference/refund-replans/:decision/deferred-application`
- `POST /v1/tontines/:reference/refund-replans/:decision/deferred-application`
- `GET /v1/tontines/:reference/deferred-applications/:application/compliance`
- `GET /v1/tontines/:reference/deferred-applications/:application/fraud`
- `GET /v1/tontines/:reference/deferred-applications/:application/execution`
- `POST /v1/tontines/:reference/deferred-applications/:application/compliance-review`
- `POST /v1/tontines/:reference/deferred-applications/:application/fraud-review`
- `POST /v1/tontines/:reference/deferred-applications/:application/apply`
- `GET /v1/tontines/:reference/reduced-preparations/:preparation/execution`
- `POST /v1/tontines/:reference/reduced-preparations/:preparation/execute`
- `GET /v1/tontines/:reference/reduced-preparations/:preparation/receipt`
- `GET /v1/tontines/:reference/reduced-preparations/:preparation/receipt/pdf`
- `GET /v1/tontines/:reference/refund-replans/:decision/reduced-preparation`
- `POST /v1/tontines/:reference/refund-replans/:decision/reduced-preparation`
- `GET /v1/tontines/:reference/reduced-preparations/:preparation/compliance`
- `GET /v1/tontines/:reference/reduced-preparations/:preparation/fraud`
- `POST /v1/tontines/:reference/reduced-preparations/:preparation/compliance-review`
- `POST /v1/tontines/:reference/reduced-preparations/:preparation/fraud-review`
- `GET /v1/tontines/:publicReference/refunds/me`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/receipt`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/receipt/pdf`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/settlement-preview`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/settlement`
- `POST /v1/tontines/:publicReference/refund-instructions/:refundReference/settlement`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/refund-replan`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/refund-replan-preview`
- `POST /v1/tontines/:publicReference/rounds/:roundNumber/refund-replans`
- `POST /v1/tontines/:publicReference/refund-replans/:decisionReference/votes`
- `GET /v1/tontines/:publicReference/contributions/:contributionReference/automatic-refund-quote`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/consent-preview`
- `POST /v1/tontines/:publicReference/refund-instructions/:refundReference/consent`
- `POST /v1/tontines/:publicReference/refund-consents/:decisionReference/votes`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/compliance`
- `GET /v1/tontines/:publicReference/refund-instructions/:refundReference/fraud`
- `POST /v1/tontines/:publicReference/contributions/:contributionReference/refund-instructions`
- `POST /v1/tontines/:publicReference/contributions/:contributionReference/automatic-refund-instructions`
- `POST /v1/tontines/:publicReference/refund-instructions/:refundReference/compliance-review`
- `POST /v1/tontines/:publicReference/refund-instructions/:refundReference/fraud-review`
- `GET /v1/tontines/:publicReference/refund-mode`
- `GET /v1/tontines/:publicReference/contributions/:contributionReference/refund-assessment`
- `POST /v1/tontines/:publicReference/refund-mode`
- `POST /v1/tontines/:publicReference/payout-pricing`
- `POST /v1/tontines/:publicReference/rounds/:roundNumber/payout-prepare`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/payout-entitlements`
- `POST /v1/tontines/:publicReference/rounds/:roundNumber/payout-compliance-review`
- `POST /v1/tontines/:publicReference/rounds/:roundNumber/payout-fraud-review`
- `POST /v1/tontines/:publicReference/rounds/:roundNumber/payout-execute`
- `GET /v1/tontines/:publicReference/payouts`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/payout-receipt`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/payout-receipt/pdf`
- `GET /v1/tontines/:publicReference`
- `GET /v1/tontines/:publicReference/start-readiness`
- `GET /v1/tontines/:publicReference/rounds`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/payout-readiness`
- `POST /v1/tontines/:publicReference/rounds/:roundNumber/payout-review`
- `GET /v1/tontines/:publicReference/rounds/:roundNumber/reconciliation`
- `GET /v1/tontines/:publicReference/contributions/me`
- `GET /v1/tontines/:publicReference/dashboard`
- `GET /v1/tontines/:publicReference/metrics`
- `GET /v1/tontines/:publicReference/late-members`
- `GET /v1/tontines/:publicReference/members`
- `GET /v1/tontines/:publicReference/participation-shares`
- `GET /v1/tontines/:publicReference/participation-shares/calendar-preview`
- `POST /v1/tontines/:publicReference/participation-shares`
- `POST /v1/tontines/:publicReference/participation-shares/:shareReference/accept`
- `GET /v1/tontines/:publicReference/audit`
- `POST /v1/tontines/contributions/:contributionReference/quote`
- `POST /v1/tontines/contributions/:contributionReference/initiate`
- `POST /v1/tontines/contributions/:contributionReference/settle`
- `POST /v1/tontines/:publicReference/membership/exit-requests`
- `GET /v1/tontines/:publicReference/membership/exit-requests`
- `POST /v1/tontines/:publicReference/membership/exit-requests/:exitRequestReference/cancel`
- `POST /v1/tontines/:publicReference/membership/exit-requests/:exitRequestReference/replacement-proposals`
- `GET /v1/tontines/:publicReference/replacement-decisions/:decisionReference/terms`
- `POST /v1/tontines/:publicReference/replacement-decisions/:decisionReference/accept`
- `POST /v1/tontines/:publicReference/replacement-decisions/:decisionReference/execute`
- `GET /v1/tontines/:publicReference/replacement-decisions/:decisionReference/readiness`
- `POST /v1/tontines/invitations/:publicReference/accept`
- `POST /v1/tontines/:publicReference/invitations`
- `GET /v1/tontines/:publicReference/invitations`
- `POST /v1/tontines/:publicReference/invitations/:invitationReference/revoke`
- `POST /v1/tontines/:publicReference/membership/refresh-kyc`
- `POST /v1/tontines/:publicReference/membership/accept-terms`
- `GET /v1/tontines/:publicReference/membership/terms`
- `POST /v1/tontines/:publicReference/disputes`
- `GET /v1/tontines/:publicReference/disputes`
- `POST /v1/tontines/:publicReference/members/:memberHandle/incidents`
- `GET /v1/tontines/:publicReference/member-incidents`
- `GET /v1/tontines/:publicReference/member-incidents/:incidentReference/review`
- `POST /v1/tontines/:publicReference/member-incidents/:incidentReference/evidence`
- `POST /v1/tontines/:publicReference/member-incidents/:incidentReference/documents/upload`
- `POST /v1/tontines/:publicReference/member-incidents/:incidentReference/documents/:documentReference/confirm`
- `GET /v1/tontines/:publicReference/member-incidents/:incidentReference/evidence`
- `GET /v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/review`
- `GET /v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download`
- `GET /v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download/review`
- `POST /v1/tontines/:publicReference/member-incidents/:incidentReference/review`
- `POST /v1/tontines/:publicReference/disputes/:disputeReference/review`
- `GET /v1/tontines/:publicReference/disputes/:disputeReference/review`
- `GET /v1/tontines/:publicReference/disputes/:disputeReference/evidence/:evidenceReference/pdf/review`
- `POST /v1/tontines/:publicReference/disputes/:disputeReference/evidence`
- `GET /v1/tontines/:publicReference/disputes/:disputeReference/evidence`
- `GET /v1/tontines/:publicReference/disputes/:disputeReference/evidence/review`
- `POST /v1/tontines/:publicReference/start`
- `GET /v1/tontines/:publicReference/decisions`
- `POST /v1/tontines/:publicReference/lifecycle-proposals`
- `POST /v1/tontines/:publicReference/rotation-swap-proposals`
- `POST /v1/tontines/:publicReference/initial-rotation-proposals`
- `POST /v1/tontines/:publicReference/initial-share-rotation-proposals`
- `POST /v1/tontines/:publicReference/share-rotation-swap-proposals`
- `POST /v1/tontines/:publicReference/round-due-date-proposals`
- `POST /v1/tontines/:publicReference/decisions/:decisionReference/vote`
- `GET /v1/transaction-category-splits/:transactionId/context`
- `GET /v1/transaction-category-splits/:transactionId`
- `PUT /v1/transaction-category-splits/:transactionId`
- `GET /v1/transaction-categories/summary/home/countries/:countryCode/payments`
- `POST /v1/transaction-categories/summary/subscriptions/:merchantId/:currencyCode/decision`
- `POST /v1/transaction-categories/:transactionId`
- `PUT /v1/transaction-notes/:transactionId`
- `POST /v1/transaction-tags/:transactionId`
- `DELETE /v1/transaction-tags/:transactionId/:tag`
- `POST /v1/transfers/admin/scheduled-reconciliation/:runId`
- `POST /v1/transfers/mansa/:transferId/reconfirm`
- `POST /v1/transfers/:transferId/cancel`
- `POST /v1/transfers/:transferId/review`
- `GET /v1/transfers/scheduled/:publicReference/runs`
- `POST /v1/transfers/scheduled/:publicReference/pause`
- `POST /v1/transfers/scheduled/:publicReference/resume`
- `POST /v1/transfers/scheduled/:publicReference/cancel`
- `PATCH /v1/transfers/beneficiaries/:beneficiaryId`
- `POST /v1/transfers/beneficiaries/:beneficiaryId/reports`
- `PATCH /v1/transfers/beneficiary-reports/:reportId`
- `GET /v1/transfers/expense-shares/me/source/:transactionId`
- `GET /v1/transfers/expense-shares/me/reference/:publicReference`
- `POST /v1/transfers/expense-shares/:publicReference/cancel`
- `POST /v1/transfers/expense-shares/:publicReference/close`
- `POST /v1/transfers/expense-shares/:publicReference/send/:participantId`
- `POST /v1/transfers/expense-shares/:publicReference/remind/:participantId`
- `POST /v1/transfers/payment-requests/:publicReference/quote`
- `GET /v1/transfers/payment-requests/shared/:publicReference`
- `GET /v1/transfers/payment-requests/:publicReference/terminal`
- `POST /v1/transfers/payment-requests/:publicReference/accept/reconcile`
- `POST /v1/transfers/payment-requests/:publicReference/accept`
- `POST /v1/transfers/payment-requests/:publicReference/decline`
- `POST /v1/transfers/payment-requests/:publicReference/cancel`
- `GET /v1/transfers/me/receipts/:receiptId`
- `GET /v1/transfers/receipts/verify/:verificationCode`
- `GET /v1/transfers/me/receipts/:receiptId/pdf`
- `GET /v1/transfers/me/:transferId`
- `GET /v1/transfers/:transferId/admin`
- `GET /v1/wallets/me/:walletId`
- `GET /v1/wallets/me/:walletId/balance`
- `GET /v1/wallets/me/:walletId/history`
- `GET /v1/wallets/me/:walletId/history/annotations`
- `PATCH /v1/wallets/:walletId/status`

</details>

## Vérification complémentaire — paiements

Le détail et les listes de paiements, la liste des reçus et les refus d’administration ont été confirmés en HTTP par le pilote P0 : détail réservé à l’initiateur (404 pour le marchand et le tiers), listes isolées, et 403 sur les deux lectures administratives pour les comptes client avec MFA valide. Le décompte des routes à qualifier porte sur le traçage statique, pas sur les résultats HTTP.

La relance avec `PILOT_DIAGNOSTICS=1` et une assertion identifiant le chemin d’export a réussi. Le 500 intermittent sur l’export Budget ne s’est pas reproduit : sa cause reste ouverte. Le journal d’erreur de cette relance correspond à l’injection volontaire `pilot injected failure after Payment and Ledger posting`, attendue par le scénario de rollback.

Le pilote HTTP P0 a confirmé les deux lectures privées du reçu QR, JSON et PDF : succès pour le payeur et le marchand, refus `404` pour un troisième compte disposant aussi de `payment.self.read`. La vérification publique fonctionne sans session avec un code valide et renvoie le même `404` pour un code mal formé ou inconnu. Le test fige les champs actuellement visibles : détail du paiement et montants, références, nom commercial, identité masquée du payeur et lien de vérification. La minimisation de cette réponse et la protection HTTP du lien restent à décider. Le scénario QR concurrent a réussi lors de cette relance ; les échecs intermittents précédents restent à diagnostiquer.

Les réponses réussies des deux vérifications publiques, QR et Cash, portent désormais `Cache-Control: private, no-store`, confirmé en HTTP par le pilote P0. Cela ne change ni l’accès par code ni les données retournées, et ne couvre pas la journalisation des URL.

## Opérations internes exposées en HTTP : revue du lot 1

- Ledger et binding de tarification : des appelants Control existent ; ne pas retirer sans migration.
- POST racine Notifications : supprimé ; l’appel par service est conservé.
- Expiration des réservations : permission de gestion d’inventaire existante ; qualification de l’usage marchand ou interne à terminer.

### Éléments de preuve du lot 1

- Ledger : les huit méthodes HTTP du [contrôleur](../../apps/api-gateway/src/ledger/ledger.controller.ts#L11) héritent du MFA et déclarent une permission par méthode. Le [pilote](../../apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts) vérifie que le client sans permission Ledger est refusé, même après élévation MFA. La lecture autorisée sert de contrôle positif. Conservation pour Control.
- Binding tarifaire : le [contrôleur](../../apps/api-gateway/src/transfer/transfer.controller.ts#L128) exige le MFA et `transfer.pricing.manage`, comme [Control](../../apps/admin-web/src/pricing/internal-transfer-pricing-client.ts#L3). Le pilote vérifie le refus d’un opérateur habilité sans MFA et l’accès à la validation après MFA, sans créer de liaison comptable.
- Expiration de stock : [contrôleur](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L47) protégé par `inventoryManage` en portée SELF. Le [service](../../apps/api-gateway/src/merchant/merchant-order-stock.service.ts#L213) résout le marchand à partir de l’utilisateur, puis borne les lectures et la revendication des réservations par `merchantProfileId`. Après correction de l’import du DTO utilisé par la validation, le [scénario HTTP](../../apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts#L907) a confirmé le refus d’un client ordinaire, l’isolation entre deux marchands habilités et le rejeu. Les fixtures n’incluent pas de lignes de stock ; les usages hors dépôt restent inconnus.

## Inventaire des contrôleurs

| Méthode | Route | Métadonnées de contrôle | Propriété | Source |
|---|---|---|---|---|
| GET | `/v1/address-modes/:countryCode` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/address-mode/address-mode.controller.ts:31](../../apps/api-gateway/src/address-mode/address-mode.controller.ts#L31) |
| GET | `/v1/admin/address-modes` | RequirePermissions(ADDRESS_MODE_PERMISSIONS.read); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/address-mode/address-mode.controller.ts:44](../../apps/api-gateway/src/address-mode/address-mode.controller.ts#L44) |
| POST | `/v1/admin/address-modes/drafts` | RequirePermissions(ADDRESS_MODE_PERMISSIONS.create); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/address-mode/address-mode.controller.ts:50](../../apps/api-gateway/src/address-mode/address-mode.controller.ts#L50) |
| POST | `/v1/admin/address-modes/:id/submit` | RequirePermissions(ADDRESS_MODE_PERMISSIONS.submit); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/address-mode/address-mode.controller.ts:56](../../apps/api-gateway/src/address-mode/address-mode.controller.ts#L56) |
| POST | `/v1/admin/address-modes/:id/approve` | RequirePermissions(ADDRESS_MODE_PERMISSIONS.approve); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/address-mode/address-mode.controller.ts:66](../../apps/api-gateway/src/address-mode/address-mode.controller.ts#L66) |
| POST | `/v1/admin/address-modes/:id/publish` | RequirePermissions(ADDRESS_MODE_PERMISSIONS.publish); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/address-mode/address-mode.controller.ts:76](../../apps/api-gateway/src/address-mode/address-mode.controller.ts#L76) |
| POST | `/v1/agents` | RequirePermissions(AGENT_PERMISSIONS.manage) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:34](../../apps/api-gateway/src/agent/agent.controller.ts#L34) |
| GET | `/v1/agents` | RequirePermissions(AGENT_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:41](../../apps/api-gateway/src/agent/agent.controller.ts#L41) |
| GET | `/v1/agents/:agentId` | RequirePermissions(AGENT_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:48](../../apps/api-gateway/src/agent/agent.controller.ts#L48) |
| PATCH | `/v1/agents/:agentId/status` | RequirePermissions(AGENT_PERMISSIONS.manage) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:55](../../apps/api-gateway/src/agent/agent.controller.ts#L55) |
| GET | `/v1/agent/float` | RequireSelfPermissions(AGENT_PERMISSIONS.selfFloatRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:66](../../apps/api-gateway/src/agent/agent.controller.ts#L66) |
| GET | `/v1/agents-audit` | RequirePermissions(AGENT_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:74](../../apps/api-gateway/src/agent/agent.controller.ts#L74) |
| POST | `/v1/agent/cash-register/open` | RequireSelfPermissions(AGENT_PERMISSIONS.cashRegisterOpen) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:81](../../apps/api-gateway/src/agent/agent.controller.ts#L81) |
| POST | `/v1/agent/cash-register/declarations` | RequireSelfPermissions(AGENT_PERMISSIONS.cashRegisterDeclare) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:89](../../apps/api-gateway/src/agent/agent.controller.ts#L89) |
| POST | `/v1/agent/cash-register/close` | RequireSelfPermissions(AGENT_PERMISSIONS.cashRegisterClose) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:97](../../apps/api-gateway/src/agent/agent.controller.ts#L97) |
| POST | `/v1/agent/deposits` | RequireSelfPermissions(AGENT_PERMISSIONS.depositCreate) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:105](../../apps/api-gateway/src/agent/agent.controller.ts#L105) |
| GET | `/v1/agent/transactions` | RequireSelfPermissions(AGENT_PERMISSIONS.transactionRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:113](../../apps/api-gateway/src/agent/agent.controller.ts#L113) |
| GET | `/v1/agent/receipts` | RequireSelfPermissions(AGENT_PERMISSIONS.receiptRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:121](../../apps/api-gateway/src/agent/agent.controller.ts#L121) |
| GET | `/v1/agent/receipts/:receiptId` | RequireSelfPermissions(AGENT_PERMISSIONS.receiptRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:129](../../apps/api-gateway/src/agent/agent.controller.ts#L129) |
| GET | `/v1/cash-receipts/verify/:verificationCode` | Public() | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:140](../../apps/api-gateway/src/agent/agent.controller.ts#L140) |
| POST | `/v1/agent/withdrawal-authorizations` | RequireSelfPermissions(AGENT_PERMISSIONS.withdrawalAuthorize) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:147](../../apps/api-gateway/src/agent/agent.controller.ts#L147) |
| POST | `/v1/agent/withdrawals` | RequireSelfPermissions(AGENT_PERMISSIONS.withdrawalCreate) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:158](../../apps/api-gateway/src/agent/agent.controller.ts#L158) |
| POST | `/v1/agent-fee-rules` | RequirePermissions(AGENT_PERMISSIONS.feeRuleManage) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:169](../../apps/api-gateway/src/agent/agent.controller.ts#L169) |
| POST | `/v1/agent-fee-rules/:ruleId/activate` | RequirePermissions(AGENT_PERMISSIONS.feeRuleManage) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:176](../../apps/api-gateway/src/agent/agent.controller.ts#L176) |
| GET | `/v1/agent-fee-rules` | RequirePermissions(AGENT_PERMISSIONS.feeRuleRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:186](../../apps/api-gateway/src/agent/agent.controller.ts#L186) |
| POST | `/v1/agent-limit-rules` | RequirePermissions(AGENT_PERMISSIONS.limitRuleManage) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:193](../../apps/api-gateway/src/agent/agent.controller.ts#L193) |
| POST | `/v1/agent-limit-rules/:ruleId/activate` | RequirePermissions(AGENT_PERMISSIONS.limitRuleApprove) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:200](../../apps/api-gateway/src/agent/agent.controller.ts#L200) |
| GET | `/v1/agent-limit-rules` | RequirePermissions(AGENT_PERMISSIONS.limitRuleRead) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:210](../../apps/api-gateway/src/agent/agent.controller.ts#L210) |
| POST | `/v1/agent/fee-quotes` | RequireSelfPermissions(AGENT_PERMISSIONS.feeQuote) | À tracer dans le service | [apps/api-gateway/src/agent/agent.controller.ts:217](../../apps/api-gateway/src/agent/agent.controller.ts#L217) |
| GET | `/v1/client/cash/wallets/:walletId/agents` | RequireAuthenticated() | Wallet actif du titulaire (client-cash.service.ts:24) | [apps/api-gateway/src/agent/client-cash.controller.ts:19](../../apps/api-gateway/src/agent/client-cash.controller.ts#L19) |
| POST | `/v1/client/cash/fee-quotes` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/agent/client-cash.controller.ts:28](../../apps/api-gateway/src/agent/client-cash.controller.ts#L28) |
| POST | `/v1/client/cash/withdrawal-authorizations` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/agent/client-cash.controller.ts:34](../../apps/api-gateway/src/agent/client-cash.controller.ts#L34) |
| POST | `/v1/client/cash/withdrawal-authorizations/:authorizationId/cancel` | RequireMfa(); RequireAuthenticated() | ID et customerUserId (client-cash.service.ts:128) | [apps/api-gateway/src/agent/client-cash.controller.ts:44](../../apps/api-gateway/src/agent/client-cash.controller.ts#L44) |
| GET | `/v1/client/cash/withdrawal-authorizations` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/agent/client-cash.controller.ts:54](../../apps/api-gateway/src/agent/client-cash.controller.ts#L54) |
| GET | `/v1/client/cash/withdrawal-authorizations/:authorizationId` | RequireAuthenticated() | ID et customerUserId (client-cash.service.ts:208) | [apps/api-gateway/src/agent/client-cash.controller.ts:60](../../apps/api-gateway/src/agent/client-cash.controller.ts#L60) |
| GET | `/v1/client/cash/transactions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/agent/client-cash.controller.ts:69](../../apps/api-gateway/src/agent/client-cash.controller.ts#L69) |
| POST | `/v1/client/cash/transactions/:transactionId/disputes` | RequireMfa(); RequireAuthenticated() | Wallet du titulaire du dépôt ou retrait (client-cash.service.ts:286) | [apps/api-gateway/src/agent/client-cash.controller.ts:75](../../apps/api-gateway/src/agent/client-cash.controller.ts#L75) |
| GET | `/v1/client/cash/receipts` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/agent/client-cash.controller.ts:86](../../apps/api-gateway/src/agent/client-cash.controller.ts#L86) |
| GET | `/v1/client/cash/receipts/:receiptId` | RequireAuthenticated() | ID et customerUserId (client-cash.service.ts:277) | [apps/api-gateway/src/agent/client-cash.controller.ts:92](../../apps/api-gateway/src/agent/client-cash.controller.ts#L92) |
| GET | `/v1/budgets/access` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:97](../../apps/api-gateway/src/budget/budget.controller.ts#L97) |
| GET | `/v1/budgets/:budgetId/expenses` | RequireAuthenticated() | ID et ownerUserId (budget.service.ts:933) | [apps/api-gateway/src/budget/budget.controller.ts:102](../../apps/api-gateway/src/budget/budget.controller.ts#L102) |
| GET | `/v1/budgets/:budgetId/forecast` | RequireAuthenticated() | ID et ownerUserId (budget.service.ts:830) | [apps/api-gateway/src/budget/budget.controller.ts:114](../../apps/api-gateway/src/budget/budget.controller.ts#L114) |
| GET | `/v1/budgets/:budgetId/comparison` | RequireAuthenticated() | ID et ownerUserId (budget.service.ts:873) | [apps/api-gateway/src/budget/budget.controller.ts:120](../../apps/api-gateway/src/budget/budget.controller.ts#L120) |
| GET | `/v1/budgets/:budgetId/history` | RequireAuthenticated() | ID et ownerUserId (budget.service.ts:171) | [apps/api-gateway/src/budget/budget.controller.ts:126](../../apps/api-gateway/src/budget/budget.controller.ts#L126) |
| GET | `/v1/budgets/:budgetId/csv` | RequireMfa(); RequireSelfPermissions("budget.export.self"); RequireAuthenticated() | ID et ownerUserId (budget.service.ts:227) | [apps/api-gateway/src/budget/budget.controller.ts:133](../../apps/api-gateway/src/budget/budget.controller.ts#L133) |
| GET | `/v1/budgets/:budgetId/pdf` | RequireMfa(); RequireSelfPermissions("budget.export.self"); RequireAuthenticated() | ID et ownerUserId (budget.service.ts:227) | [apps/api-gateway/src/budget/budget.controller.ts:148](../../apps/api-gateway/src/budget/budget.controller.ts#L148) |
| GET | `/v1/budgets/:budgetId/settings` | RequireAuthenticated() | ID et ownerUserId (budget.service.ts:1435) | [apps/api-gateway/src/budget/budget.controller.ts:163](../../apps/api-gateway/src/budget/budget.controller.ts#L163) |
| POST | `/v1/budgets/:budgetId/settings` | RequireAuthenticated() | Verrou et filtre ownerUserId (budget.service.ts:1507) | [apps/api-gateway/src/budget/budget.controller.ts:169](../../apps/api-gateway/src/budget/budget.controller.ts#L169) |
| GET | `/v1/budgets/:budgetId/alerts` | RequireAuthenticated() | ID et ownerUserId (budget.service.ts:1641) | [apps/api-gateway/src/budget/budget.controller.ts:176](../../apps/api-gateway/src/budget/budget.controller.ts#L176) |
| POST | `/v1/budgets/:budgetId/alerts` | RequireAuthenticated() | Verrou et filtre ownerUserId (budget.service.ts:1675) | [apps/api-gateway/src/budget/budget.controller.ts:182](../../apps/api-gateway/src/budget/budget.controller.ts#L182) |
| GET | `/v1/budgets` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:189](../../apps/api-gateway/src/budget/budget.controller.ts#L189) |
| GET | `/v1/budgets/usage` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:192](../../apps/api-gateway/src/budget/budget.controller.ts#L192) |
| GET | `/v1/budgets/merchants/:walletId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:197](../../apps/api-gateway/src/budget/budget.controller.ts#L197) |
| POST | `/v1/budgets` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:204](../../apps/api-gateway/src/budget/budget.controller.ts#L204) |
| GET | `/v1/budgets/groups/:walletId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:207](../../apps/api-gateway/src/budget/budget.controller.ts#L207) |
| POST | `/v1/budgets/:budgetId/status` | RequireAuthenticated() | Recherche et mutation par ownerUserId (budget.service.ts:539) | [apps/api-gateway/src/budget/budget.controller.ts:214](../../apps/api-gateway/src/budget/budget.controller.ts#L214) |
| GET | `/v1/budgets/projects/:walletId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:221](../../apps/api-gateway/src/budget/budget.controller.ts#L221) |
| GET | `/v1/budgets/:budgetId/project-transactions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:228](../../apps/api-gateway/src/budget/budget.controller.ts#L228) |
| POST | `/v1/budgets/:budgetId/project-transactions/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/budget/budget.controller.ts:237](../../apps/api-gateway/src/budget/budget.controller.ts#L237) |
| GET | `/v1/capabilities/:capabilityKey` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/capability/capability-client.controller.ts:12](../../apps/api-gateway/src/capability/capability-client.controller.ts#L12) |
| GET | `/v1/admin/capability-rules/definitions` | RequirePermissions(CAPABILITY_PERMISSIONS.definitionRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:46](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L46) |
| GET | `/v1/admin/capability-rules` | RequirePermissions(CAPABILITY_PERMISSIONS.definitionRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:52](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L52) |
| POST | `/v1/admin/capability-rules/drafts` | RequirePermissions(CAPABILITY_PERMISSIONS.ruleCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:58](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L58) |
| PATCH | `/v1/admin/capability-rules/:ruleId/presentation` | RequirePermissions(CAPABILITY_PERMISSIONS.ruleCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:69](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L69) |
| POST | `/v1/admin/capability-rules/:ruleId/submit` | RequirePermissions(CAPABILITY_PERMISSIONS.ruleSubmit); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:79](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L79) |
| POST | `/v1/admin/capability-rules/:ruleId/approve` | RequirePermissions(CAPABILITY_PERMISSIONS.ruleApprove); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:89](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L89) |
| POST | `/v1/admin/capability-rules/:ruleId/publish` | RequirePermissions(CAPABILITY_PERMISSIONS.rulePublish); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/capability/capability-governance.controller.ts:99](../../apps/api-gateway/src/capability/capability-governance.controller.ts#L99) |
| GET | `/v1/cards/runtime` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/cards/cards.controller.ts:12](../../apps/api-gateway/src/cards/cards.controller.ts#L12) |
| GET | `/v1/client-subscriptions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:50](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L50) |
| GET | `/v1/client-subscriptions/page` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:55](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L55) |
| GET | `/v1/client-subscriptions/budgets` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:63](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L63) |
| POST | `/v1/client-subscriptions/budgets` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:68](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L68) |
| POST | `/v1/client-subscriptions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:73](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L73) |
| POST | `/v1/client-subscriptions/:id` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:82](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L82) |
| POST | `/v1/client-subscriptions/:id/archive` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:91](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L91) |
| POST | `/v1/client-subscriptions/:id/status` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:96](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L96) |
| POST | `/v1/client-subscriptions/:id/transactions/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:105](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L105) |
| GET | `/v1/client-subscriptions/:id/price-history` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:114](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L114) |
| GET | `/v1/client-subscriptions/:id/transactions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:119](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L119) |
| POST | `/v1/client-subscriptions/:id/transactions/:transactionId/unlink` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/client-subscription/client-subscription.controller.ts:127](../../apps/api-gateway/src/client-subscription/client-subscription.controller.ts#L127) |
| GET | `/v1/financial-documents/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/financial-document/financial-document.controller.ts:11](../../apps/api-gateway/src/financial-document/financial-document.controller.ts#L11) |
| GET | `/v1/financial-documents/me/page` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/financial-document/financial-document.controller.ts:16](../../apps/api-gateway/src/financial-document/financial-document.controller.ts#L16) |
| GET | `/v1/financial-documents/me/:documentId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/financial-document/financial-document.controller.ts:22](../../apps/api-gateway/src/financial-document/financial-document.controller.ts#L22) |
| GET | `/v1/financial-documents/wallets/:walletId/statement-time-zone` | RequirePermissions("statement.period.manage"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement-period.controller.ts:46](../../apps/api-gateway/src/financial-document/wallet-statement-period.controller.ts#L46) |
| POST | `/v1/financial-documents/me/wallets/:walletId/statement-periods/resolve` | RequireSelfPermissions("statement.generate.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement-period.controller.ts:52](../../apps/api-gateway/src/financial-document/wallet-statement-period.controller.ts#L52) |
| PATCH | `/v1/financial-documents/wallets/:walletId/statement-time-zone` | RequirePermissions("statement.period.manage"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement-period.controller.ts:62](../../apps/api-gateway/src/financial-document/wallet-statement-period.controller.ts#L62) |
| POST | `/v1/financial-documents/me/wallet-statements/:reference/archive` | RequireSelfPermissions("statement.generate.self", "statement.export.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement.controller.ts:52](../../apps/api-gateway/src/financial-document/wallet-statement.controller.ts#L52) |
| POST | `/v1/financial-documents/me/wallets/:walletId/statements` | RequireSelfPermissions("statement.generate.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement.controller.ts:59](../../apps/api-gateway/src/financial-document/wallet-statement.controller.ts#L59) |
| GET | `/v1/financial-documents/me/wallet-statements/:reference` | RequireSelfPermissions("statement.read.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement.controller.ts:70](../../apps/api-gateway/src/financial-document/wallet-statement.controller.ts#L70) |
| POST | `/v1/financial-documents/me/wallets/:walletId/statements/abandon` | RequireSelfPermissions("statement.generate.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement.controller.ts:77](../../apps/api-gateway/src/financial-document/wallet-statement.controller.ts#L77) |
| GET | `/v1/financial-documents/me/wallet-statements/:reference/csv` | RequireSelfPermissions("statement.export.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement.controller.ts:88](../../apps/api-gateway/src/financial-document/wallet-statement.controller.ts#L88) |
| GET | `/v1/financial-documents/me/wallet-statements/:reference/pdf` | RequireSelfPermissions("statement.export.self"); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/financial-document/wallet-statement.controller.ts:99](../../apps/api-gateway/src/financial-document/wallet-statement.controller.ts#L99) |
| GET | `/health` | Public() | À tracer dans le service | [apps/api-gateway/src/health/health.controller.ts:10](../../apps/api-gateway/src/health/health.controller.ts#L10) |
| POST | `/v1/auth/register` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:23](../../apps/api-gateway/src/identity/auth.controller.ts#L23) |
| POST | `/v1/auth/login` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:30](../../apps/api-gateway/src/identity/auth.controller.ts#L30) |
| POST | `/v1/auth/password-recovery` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:38](../../apps/api-gateway/src/identity/auth.controller.ts#L38) |
| POST | `/v1/auth/password-recovery/verify` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:45](../../apps/api-gateway/src/identity/auth.controller.ts#L45) |
| POST | `/v1/auth/password-recovery/complete` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:56](../../apps/api-gateway/src/identity/auth.controller.ts#L56) |
| POST | `/v1/auth/refresh` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:63](../../apps/api-gateway/src/identity/auth.controller.ts#L63) |
| POST | `/v1/auth/logout` | Public() | À tracer dans le service | [apps/api-gateway/src/identity/auth.controller.ts:70](../../apps/api-gateway/src/identity/auth.controller.ts#L70) |
| GET | `/v1/identity/passkeys` | RequireSelfPermissions("identity.passkey.manage") | À tracer dans le service | [apps/api-gateway/src/identity/passkey.controller.ts:30](../../apps/api-gateway/src/identity/passkey.controller.ts#L30) |
| POST | `/v1/identity/passkeys/registration/options` | RequireSelfPermissions("identity.passkey.manage") | À tracer dans le service | [apps/api-gateway/src/identity/passkey.controller.ts:37](../../apps/api-gateway/src/identity/passkey.controller.ts#L37) |
| POST | `/v1/identity/passkeys/registration/verify` | RequireSelfPermissions("identity.passkey.manage") | À tracer dans le service | [apps/api-gateway/src/identity/passkey.controller.ts:46](../../apps/api-gateway/src/identity/passkey.controller.ts#L46) |
| POST | `/v1/identity/passkeys/authentication/options` | RequireSelfPermissions("identity.passkey.manage") | À tracer dans le service | [apps/api-gateway/src/identity/passkey.controller.ts:57](../../apps/api-gateway/src/identity/passkey.controller.ts#L57) |
| POST | `/v1/identity/passkeys/authentication/verify` | RequireSelfPermissions("identity.passkey.manage") | À tracer dans le service | [apps/api-gateway/src/identity/passkey.controller.ts:66](../../apps/api-gateway/src/identity/passkey.controller.ts#L66) |
| DELETE | `/v1/identity/passkeys/:passkeyId` | RequireMfa(); RequireSelfPermissions("identity.passkey.manage") | À tracer dans le service | [apps/api-gateway/src/identity/passkey.controller.ts:78](../../apps/api-gateway/src/identity/passkey.controller.ts#L78) |
| GET | `/v1/identity/access/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/identity/session-access.controller.ts:13](../../apps/api-gateway/src/identity/session-access.controller.ts#L13) |
| GET | `/v1/identity/access/sessions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/identity/session-access.controller.ts:20](../../apps/api-gateway/src/identity/session-access.controller.ts#L20) |
| DELETE | `/v1/identity/access/sessions/:sessionId` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/identity/session-access.controller.ts:26](../../apps/api-gateway/src/identity/session-access.controller.ts#L26) |
| DELETE | `/v1/identity/access/sessions` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/identity/session-access.controller.ts:36](../../apps/api-gateway/src/identity/session-access.controller.ts#L36) |
| POST | `/v1/verification-challenges` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/identity/verification-challenge.controller.ts:33](../../apps/api-gateway/src/identity/verification-challenge.controller.ts#L33) |
| POST | `/v1/verification-challenges/:challengeId/verify` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/identity/verification-challenge.controller.ts:57](../../apps/api-gateway/src/identity/verification-challenge.controller.ts#L57) |
| POST | `/v1/verification-challenges/:challengeId/contact-proof` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/identity/verification-challenge.controller.ts:73](../../apps/api-gateway/src/identity/verification-challenge.controller.ts#L73) |
| GET | `/v1/verification-challenges/:challengeId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/identity/verification-challenge.controller.ts:86](../../apps/api-gateway/src/identity/verification-challenge.controller.ts#L86) |
| POST | `/v1/jini/context` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/jini/jini.controller.ts:23](../../apps/api-gateway/src/jini/jini.controller.ts#L23) |
| GET | `/v1/kyc/me/runtime` | RequireSelfPermissions(KYC_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:36](../../apps/api-gateway/src/kyc/kyc.controller.ts#L36) |
| GET | `/v1/kyc/me` | RequireSelfPermissions(KYC_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:43](../../apps/api-gateway/src/kyc/kyc.controller.ts#L43) |
| POST | `/v1/kyc/me/start` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:50](../../apps/api-gateway/src/kyc/kyc.controller.ts#L50) |
| POST | `/v1/kyc/me/submit` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:56](../../apps/api-gateway/src/kyc/kyc.controller.ts#L56) |
| POST | `/v1/kyc/me/documents` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:62](../../apps/api-gateway/src/kyc/kyc.controller.ts#L62) |
| GET | `/v1/kyc/me/documents` | RequireSelfPermissions(KYC_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:68](../../apps/api-gateway/src/kyc/kyc.controller.ts#L68) |
| POST | `/v1/kyc/me/documents/prepare` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:75](../../apps/api-gateway/src/kyc/kyc.controller.ts#L75) |
| POST | `/v1/kyc/me/documents/:id/upload-url` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:85](../../apps/api-gateway/src/kyc/kyc.controller.ts#L85) |
| POST | `/v1/kyc/me/documents/:id/confirm-upload` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:95](../../apps/api-gateway/src/kyc/kyc.controller.ts#L95) |
| POST | `/v1/kyc/me/documents/submit` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:105](../../apps/api-gateway/src/kyc/kyc.controller.ts#L105) |
| POST | `/v1/kyc/me/documents/:id/remove` | RequireSelfPermissions(KYC_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:111](../../apps/api-gateway/src/kyc/kyc.controller.ts#L111) |
| GET | `/v1/kyc` | RequireMfa(); RequirePermissions(KYC_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:117](../../apps/api-gateway/src/kyc/kyc.controller.ts#L117) |
| GET | `/v1/kyc/:profileId/documents` | RequireMfa(); RequirePermissions(KYC_PERMISSIONS.review) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:124](../../apps/api-gateway/src/kyc/kyc.controller.ts#L124) |
| GET | `/v1/kyc/:profileId/documents/:id/file` | RequireMfa(); RequirePermissions(KYC_PERMISSIONS.review) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:132](../../apps/api-gateway/src/kyc/kyc.controller.ts#L132) |
| POST | `/v1/kyc/:id/review` | RequireMfa(); RequirePermissions(KYC_PERMISSIONS.review) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:155](../../apps/api-gateway/src/kyc/kyc.controller.ts#L155) |
| GET | `/v1/kyc/audit` | RequireMfa(); RequirePermissions(KYC_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/kyc/kyc.controller.ts:166](../../apps/api-gateway/src/kyc/kyc.controller.ts#L166) |
| POST | `/v1/ledger/accounts` | RequirePermissions(LEDGER_PERMISSIONS.accountCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:16](../../apps/api-gateway/src/ledger/ledger.controller.ts#L16) |
| GET | `/v1/ledger/accounts` | RequirePermissions(LEDGER_PERMISSIONS.accountRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:23](../../apps/api-gateway/src/ledger/ledger.controller.ts#L23) |
| GET | `/v1/ledger/accounts/:accountId` | RequirePermissions(LEDGER_PERMISSIONS.accountRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:30](../../apps/api-gateway/src/ledger/ledger.controller.ts#L30) |
| GET | `/v1/ledger/accounts/:accountId/balance` | RequirePermissions(LEDGER_PERMISSIONS.accountRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:37](../../apps/api-gateway/src/ledger/ledger.controller.ts#L37) |
| GET | `/v1/ledger/accounts/:accountId/entries` | RequirePermissions(LEDGER_PERMISSIONS.accountRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:44](../../apps/api-gateway/src/ledger/ledger.controller.ts#L44) |
| POST | `/v1/ledger/transactions` | RequirePermissions(LEDGER_PERMISSIONS.transactionCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:51](../../apps/api-gateway/src/ledger/ledger.controller.ts#L51) |
| GET | `/v1/ledger/transactions/:transactionId` | RequirePermissions(LEDGER_PERMISSIONS.transactionRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:58](../../apps/api-gateway/src/ledger/ledger.controller.ts#L58) |
| GET | `/v1/ledger/audit` | RequirePermissions(LEDGER_PERMISSIONS.auditRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/ledger/ledger.controller.ts:65](../../apps/api-gateway/src/ledger/ledger.controller.ts#L65) |
| GET | `/v1/admin/loyalty/programs/:programId/campaigns` | RequirePermissions(LOYALTY_PERMISSIONS.campaignRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts:21](../../apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts#L21) |
| POST | `/v1/admin/loyalty/programs/:programId/campaigns/drafts` | RequirePermissions(LOYALTY_PERMISSIONS.campaignCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts:26](../../apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts#L26) |
| POST | `/v1/admin/loyalty/programs/:programId/campaigns/:campaignId/review` | RequirePermissions(LOYALTY_PERMISSIONS.campaignReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts:44](../../apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts#L44) |
| POST | `/v1/admin/loyalty/programs/:programId/campaigns/:campaignId/activate` | RequirePermissions(LOYALTY_PERMISSIONS.campaignReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts:51](../../apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts#L51) |
| POST | `/v1/admin/loyalty/programs/:programId/campaigns/:campaignId/pause` | RequirePermissions(LOYALTY_PERMISSIONS.campaignReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts:58](../../apps/api-gateway/src/loyalty/loyalty-campaign-governance.controller.ts#L58) |
| GET | `/v1/admin/loyalty/programs` | RequirePermissions(LOYALTY_PERMISSIONS.programRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:37](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L37) |
| POST | `/v1/admin/loyalty/programs/drafts` | RequirePermissions(LOYALTY_PERMISSIONS.programCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:43](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L43) |
| PATCH | `/v1/admin/loyalty/programs/:programId` | RequirePermissions(LOYALTY_PERMISSIONS.programUpdate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:53](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L53) |
| POST | `/v1/admin/loyalty/programs/:programId/submit` | RequirePermissions(LOYALTY_PERMISSIONS.programSubmit); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:68](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L68) |
| POST | `/v1/admin/loyalty/programs/:programId/review` | RequirePermissions(LOYALTY_PERMISSIONS.programReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:77](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L77) |
| POST | `/v1/admin/loyalty/programs/:programId/activate` | RequirePermissions(LOYALTY_PERMISSIONS.programActivate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:86](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L86) |
| POST | `/v1/admin/loyalty/programs/:programId/pause` | RequirePermissions(LOYALTY_PERMISSIONS.programPause); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-governance.controller.ts:95](../../apps/api-gateway/src/loyalty/loyalty-governance.controller.ts#L95) |
| GET | `/v1/admin/loyalty/programs/:programId/rules` | RequirePermissions(LOYALTY_PERMISSIONS.ruleRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:39](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L39) |
| POST | `/v1/admin/loyalty/programs/:programId/rules/drafts` | RequirePermissions(LOYALTY_PERMISSIONS.ruleCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:45](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L45) |
| POST | `/v1/admin/loyalty/programs/:programId/rules/:ruleId/versions/drafts` | RequirePermissions(LOYALTY_PERMISSIONS.ruleUpdate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:60](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L60) |
| POST | `/v1/admin/loyalty/programs/:programId/rules/versions/:versionId/submit` | RequirePermissions(LOYALTY_PERMISSIONS.ruleUpdate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:75](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L75) |
| POST | `/v1/admin/loyalty/programs/:programId/rules/versions/:versionId/review` | RequirePermissions(LOYALTY_PERMISSIONS.ruleReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:84](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L84) |
| POST | `/v1/admin/loyalty/programs/:programId/rules/versions/:versionId/activate` | RequirePermissions(LOYALTY_PERMISSIONS.ruleReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:93](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L93) |
| POST | `/v1/admin/loyalty/programs/:programId/rules/:ruleId/pause` | RequirePermissions(LOYALTY_PERMISSIONS.ruleReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts:102](../../apps/api-gateway/src/loyalty/loyalty-rule-governance.controller.ts#L102) |
| GET | `/v1/loyalty/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty.controller.ts:18](../../apps/api-gateway/src/loyalty/loyalty.controller.ts#L18) |
| GET | `/v1/loyalty/programs` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty.controller.ts:23](../../apps/api-gateway/src/loyalty/loyalty.controller.ts#L23) |
| POST | `/v1/loyalty/programs/:programId/join` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty.controller.ts:28](../../apps/api-gateway/src/loyalty/loyalty.controller.ts#L28) |
| POST | `/v1/loyalty/programs/:programId/leave` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/loyalty/loyalty.controller.ts:37](../../apps/api-gateway/src/loyalty/loyalty.controller.ts#L37) |
| GET | `/v1/admin/mansa-plus/snapshots` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:25](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L25) |
| POST | `/v1/admin/mansa-plus/snapshots/drafts` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:31](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L31) |
| PATCH | `/v1/admin/mansa-plus/snapshots/:snapshotId` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotUpdate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:41](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L41) |
| POST | `/v1/admin/mansa-plus/snapshots/:snapshotId/submit` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotSubmit); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:56](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L56) |
| POST | `/v1/admin/mansa-plus/snapshots/:snapshotId/review` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotReview); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:65](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L65) |
| POST | `/v1/admin/mansa-plus/snapshots/:snapshotId/approve` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotApprove); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:74](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L74) |
| POST | `/v1/admin/mansa-plus/snapshots/:snapshotId/publish` | RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotPublish); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts:83](../../apps/api-gateway/src/mansa-plus/mansa-plus-governance.controller.ts#L83) |
| GET | `/v1/mansa-plus/runtime` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/mansa-plus/mansa-plus.controller.ts:14](../../apps/api-gateway/src/mansa-plus/mansa-plus.controller.ts#L14) |
| GET | `/v1/merchant/catalog/products` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:21](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L21) |
| GET | `/v1/merchant/catalog/categories` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:27](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L27) |
| POST | `/v1/merchant/catalog/categories` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:33](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L33) |
| PATCH | `/v1/merchant/catalog/categories/:categoryId/archive` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:39](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L39) |
| POST | `/v1/merchant/catalog/products` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:49](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L49) |
| PATCH | `/v1/merchant/catalog/products/:itemId` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:55](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L55) |
| GET | `/v1/merchant/catalog/products/:itemId/variants` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:65](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L65) |
| POST | `/v1/merchant/catalog/products/:itemId/variants` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:74](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L74) |
| PATCH | `/v1/merchant/catalog/variants/:variantId` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:84](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L84) |
| GET | `/v1/merchant/catalog/products/:itemId/options` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:94](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L94) |
| POST | `/v1/merchant/catalog/products/:itemId/options` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:103](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L103) |
| PATCH | `/v1/merchant/catalog/options/:optionId` | RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-catalog.controller.ts:113](../../apps/api-gateway/src/merchant/merchant-catalog.controller.ts#L113) |
| GET | `/v1/merchant/inventory/transfers` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:15](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L15) |
| POST | `/v1/merchant/inventory/transfers` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:20](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L20) |
| POST | `/v1/merchant/inventory/transfers/:id/request` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:29](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L29) |
| POST | `/v1/merchant/inventory/transfers/:id/approve` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:38](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L38) |
| POST | `/v1/merchant/inventory/transfers/:id/dispatch` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:47](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L47) |
| POST | `/v1/merchant/inventory/transfers/:id/receive` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:56](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L56) |
| POST | `/v1/merchant/inventory/transfers/:id/cancel` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts:65](../../apps/api-gateway/src/merchant/merchant-inventory-transfer.controller.ts#L65) |
| GET | `/v1/merchant/inventory/locations` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:29](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L29) |
| POST | `/v1/merchant/inventory/locations` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:35](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L35) |
| GET | `/v1/merchant/inventory/balances` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:41](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L41) |
| PATCH | `/v1/merchant/inventory/balances/:balanceId/thresholds` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:47](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L47) |
| GET | `/v1/merchant/inventory/alerts` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:57](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L57) |
| GET | `/v1/merchant/inventory/counts` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:63](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L63) |
| POST | `/v1/merchant/inventory/counts` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:69](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L69) |
| PATCH | `/v1/merchant/inventory/counts/:countId/lines/:lineId` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:75](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L75) |
| POST | `/v1/merchant/inventory/counts/:countId/review` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:86](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L86) |
| POST | `/v1/merchant/inventory/counts/:countId/validate` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:96](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L96) |
| GET | `/v1/merchant/inventory/movements` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:106](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L106) |
| POST | `/v1/merchant/inventory/movements` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-inventory.controller.ts:112](../../apps/api-gateway/src/merchant/merchant-inventory.controller.ts#L112) |
| GET | `/v1/merchant/returns` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order-return.controller.ts:16](../../apps/api-gateway/src/merchant/merchant-order-return.controller.ts#L16) |
| POST | `/v1/merchant/returns` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order-return.controller.ts:22](../../apps/api-gateway/src/merchant/merchant-order-return.controller.ts#L22) |
| GET | `/v1/merchant/returns/:id` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order-return.controller.ts:32](../../apps/api-gateway/src/merchant/merchant-order-return.controller.ts#L32) |
| POST | `/v1/merchant/returns/:id/decisions` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order-return.controller.ts:38](../../apps/api-gateway/src/merchant/merchant-order-return.controller.ts#L38) |
| POST | `/v1/merchant/returns/:id/receipts` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order-return.controller.ts:49](../../apps/api-gateway/src/merchant/merchant-order-return.controller.ts#L49) |
| GET | `/v1/merchant/orders` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:25](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L25) |
| GET | `/v1/merchant/orders/:id` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:31](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L31) |
| POST | `/v1/merchant/orders` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:37](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L37) |
| POST | `/v1/merchant/orders/stock-reservations/expire-due` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:47](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L47) |
| POST | `/v1/merchant/orders/:id/transitions` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:57](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L57) |
| POST | `/v1/merchant/orders/:id/lines/:lineId/preparation-transitions` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:68](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L68) |
| POST | `/v1/merchant/orders/:id/fulfillment-proofs` | RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:80](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L80) |
| POST | `/v1/merchant/orders/:id/stock-reservation` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:91](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L91) |
| POST | `/v1/merchant/orders/:id/stock-reservation/release` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:102](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L102) |
| POST | `/v1/merchant/orders/:id/stock-reservation/consume` | RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant-order.controller.ts:113](../../apps/api-gateway/src/merchant/merchant-order.controller.ts#L113) |
| POST | `/v1/merchants/me` | RequireSelfPermissions(MERCHANT_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:30](../../apps/api-gateway/src/merchant/merchant.controller.ts#L30) |
| POST | `/v1/merchants/me/qr/dynamic` | RequireSelfPermissions(MERCHANT_PERMISSIONS.qrCreate) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:36](../../apps/api-gateway/src/merchant/merchant.controller.ts#L36) |
| POST | `/v1/merchants/qr/resolve` | RequireSelfPermissions(MERCHANT_PERMISSIONS.qrResolve) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:41](../../apps/api-gateway/src/merchant/merchant.controller.ts#L41) |
| GET | `/v1/merchants/me/qr` | RequireSelfPermissions(MERCHANT_PERMISSIONS.qrRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:46](../../apps/api-gateway/src/merchant/merchant.controller.ts#L46) |
| GET | `/v1/merchants/me/qr-summary` | RequireSelfPermissions(MERCHANT_PERMISSIONS.qrRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:51](../../apps/api-gateway/src/merchant/merchant.controller.ts#L51) |
| GET | `/v1/merchants/me/receipts` | RequireSelfPermissions(MERCHANT_PERMISSIONS.qrRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:59](../../apps/api-gateway/src/merchant/merchant.controller.ts#L59) |
| PATCH | `/v1/merchants/me/qr/:qrId/cancel` | RequireSelfPermissions(MERCHANT_PERMISSIONS.qrCancel) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:68](../../apps/api-gateway/src/merchant/merchant.controller.ts#L68) |
| GET | `/v1/merchants/me` | RequireSelfPermissions(MERCHANT_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:77](../../apps/api-gateway/src/merchant/merchant.controller.ts#L77) |
| GET | `/v1/merchants/identity/:reference` | RequireSelfPermissions(MERCHANT_PERMISSIONS.identityRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:82](../../apps/api-gateway/src/merchant/merchant.controller.ts#L82) |
| GET | `/v1/merchants` | RequirePermissions(MERCHANT_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:87](../../apps/api-gateway/src/merchant/merchant.controller.ts#L87) |
| GET | `/v1/merchants/audit` | RequirePermissions(MERCHANT_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:90](../../apps/api-gateway/src/merchant/merchant.controller.ts#L90) |
| PATCH | `/v1/merchants/:id/kyb` | RequirePermissions(MERCHANT_PERMISSIONS.kybReview) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:93](../../apps/api-gateway/src/merchant/merchant.controller.ts#L93) |
| PATCH | `/v1/merchants/:id/status` | RequirePermissions(MERCHANT_PERMISSIONS.manage) | À tracer dans le service | [apps/api-gateway/src/merchant/merchant.controller.ts:100](../../apps/api-gateway/src/merchant/merchant.controller.ts#L100) |
| GET | `/v1/notifications/me` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:26](../../apps/api-gateway/src/notification/notification.controller.ts#L26) |
| GET | `/v1/notifications/me/page` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:32](../../apps/api-gateway/src/notification/notification.controller.ts#L32) |
| GET | `/v1/notifications/me/preferences` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:38](../../apps/api-gateway/src/notification/notification.controller.ts#L38) |
| PATCH | `/v1/notifications/me/preferences` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfUpdate) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:44](../../apps/api-gateway/src/notification/notification.controller.ts#L44) |
| GET | `/v1/notifications/me/:notificationId` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfRead) | Filtre id + recipientUserId (notification.service.ts:160). | [apps/api-gateway/src/notification/notification.controller.ts:53](../../apps/api-gateway/src/notification/notification.controller.ts#L53) |
| POST | `/v1/notifications/me/read-all` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfUpdate) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:62](../../apps/api-gateway/src/notification/notification.controller.ts#L62) |
| POST | `/v1/notifications/me/:notificationId/read` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfUpdate) | Recherche id + recipientUserId (notification.service.ts:172). | [apps/api-gateway/src/notification/notification.controller.ts:68](../../apps/api-gateway/src/notification/notification.controller.ts#L68) |
| POST | `/v1/notifications/me/:notificationId/archive` | RequireSelfPermissions(NOTIFICATION_PERMISSIONS.selfUpdate) | Recherche id + recipientUserId (notification.service.ts:224). | [apps/api-gateway/src/notification/notification.controller.ts:77](../../apps/api-gateway/src/notification/notification.controller.ts#L77) |
| GET | `/v1/notifications/audit` | RequirePermissions(NOTIFICATION_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:86](../../apps/api-gateway/src/notification/notification.controller.ts#L86) |
| GET | `/v1/notifications` | RequirePermissions(NOTIFICATION_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/notification/notification.controller.ts:92](../../apps/api-gateway/src/notification/notification.controller.ts#L92) |
| GET | `/v1/pay/organizations/self` | RequireSelfPermissions(PAY_PERMISSIONS.organizationRead) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:28](../../apps/api-gateway/src/pay/pay-access.controller.ts#L28) |
| GET | `/v1/pay/organizations/:organizationId/stores` | RequireSelfPermissions(PAY_PERMISSIONS.organizationRead) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:34](../../apps/api-gateway/src/pay/pay-access.controller.ts#L34) |
| GET | `/v1/pay/organizations/:organizationId/registers` | RequireSelfPermissions(PAY_PERMISSIONS.organizationRead) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:44](../../apps/api-gateway/src/pay/pay-access.controller.ts#L44) |
| GET | `/v1/pay/organizations/:organizationId/terminals` | RequireSelfPermissions(PAY_PERMISSIONS.organizationRead) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:54](../../apps/api-gateway/src/pay/pay-access.controller.ts#L54) |
| POST | `/v1/pay/organizations/:organizationId/terminal-bindings` | RequireSelfPermissions(PAY_PERMISSIONS.terminalBind) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:64](../../apps/api-gateway/src/pay/pay-access.controller.ts#L64) |
| DELETE | `/v1/pay/organizations/:organizationId/terminal-bindings/:bindingId` | RequireSelfPermissions(PAY_PERMISSIONS.terminalBind) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:80](../../apps/api-gateway/src/pay/pay-access.controller.ts#L80) |
| POST | `/v1/pay/organizations/:organizationId/operator-sessions/self` | RequireSelfPermissions(PAY_PERMISSIONS.operatorSession) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:98](../../apps/api-gateway/src/pay/pay-access.controller.ts#L98) |
| DELETE | `/v1/pay/operator-sessions/self/:sessionId` | RequireSelfPermissions(PAY_PERMISSIONS.operatorSession) | À tracer dans le service | [apps/api-gateway/src/pay/pay-access.controller.ts:114](../../apps/api-gateway/src/pay/pay-access.controller.ts#L114) |
| PUT | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/method-capabilities` | RequireSelfPermissions(PAY_PERMISSIONS.methodCapabilityManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-capability.controller.ts:17](../../apps/api-gateway/src/pay/pay-capability.controller.ts#L17) |
| POST | `/v1/pay/control/organizations/:organizationId/method-capabilities/:capabilityId/entitlements` | RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-capability.controller.ts:35](../../apps/api-gateway/src/pay/pay-capability.controller.ts#L35) |
| POST | `/v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/approve` | RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-capability.controller.ts:53](../../apps/api-gateway/src/pay/pay-capability.controller.ts#L53) |
| POST | `/v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/activate` | RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-capability.controller.ts:71](../../apps/api-gateway/src/pay/pay-capability.controller.ts#L71) |
| POST | `/v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/suspend` | RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-capability.controller.ts:89](../../apps/api-gateway/src/pay/pay-capability.controller.ts#L89) |
| POST | `/v1/pay/control/organizations/:organizationId/entitlements/:entitlementId/retire` | RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-capability.controller.ts:107](../../apps/api-gateway/src/pay/pay-capability.controller.ts#L107) |
| GET | `/v1/pay/control/organizations/:organizationId/operating-contexts` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextRead) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:16](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L16) |
| GET | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextRead) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:25](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L25) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextCreate) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:35](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L35) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/submit` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextSubmit) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:51](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L51) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/approve` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextApprove) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:69](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L69) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/activate` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextActivate) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:87](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L87) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/suspend` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextSuspend) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:105](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L105) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/retire` | RequireSelfPermissions(PAY_PERMISSIONS.operatingContextRetire) | À tracer dans le service | [apps/api-gateway/src/pay/pay-operating-context.controller.ts:123](../../apps/api-gateway/src/pay/pay-operating-context.controller.ts#L123) |
| POST | `/v1/pay/control/organizations/:organizationId/operating-contexts/:contextId/pricing-rules` | RequireSelfPermissions(PAY_PERMISSIONS.pricingManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-pricing.controller.ts:13](../../apps/api-gateway/src/pay/pay-pricing.controller.ts#L13) |
| POST | `/v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/submit` | RequireSelfPermissions(PAY_PERMISSIONS.pricingManage) | À tracer dans le service | [apps/api-gateway/src/pay/pay-pricing.controller.ts:31](../../apps/api-gateway/src/pay/pay-pricing.controller.ts#L31) |
| POST | `/v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/approve` | RequireSelfPermissions(PAY_PERMISSIONS.pricingApprove) | À tracer dans le service | [apps/api-gateway/src/pay/pay-pricing.controller.ts:49](../../apps/api-gateway/src/pay/pay-pricing.controller.ts#L49) |
| POST | `/v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/activate` | RequireSelfPermissions(PAY_PERMISSIONS.pricingApprove) | À tracer dans le service | [apps/api-gateway/src/pay/pay-pricing.controller.ts:67](../../apps/api-gateway/src/pay/pay-pricing.controller.ts#L67) |
| POST | `/v1/pay/control/organizations/:organizationId/pricing-rules/:ruleId/retire` | RequireSelfPermissions(PAY_PERMISSIONS.pricingApprove) | À tracer dans le service | [apps/api-gateway/src/pay/pay-pricing.controller.ts:85](../../apps/api-gateway/src/pay/pay-pricing.controller.ts#L85) |
| POST | `/v1/pay/organizations/:organizationId/payment-requests` | RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestCreate) | À tracer dans le service | [apps/api-gateway/src/pay/payment-request.controller.ts:17](../../apps/api-gateway/src/pay/payment-request.controller.ts#L17) |
| GET | `/v1/pay/organizations/:organizationId/payment-requests` | RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestRead) | À tracer dans le service | [apps/api-gateway/src/pay/payment-request.controller.ts:33](../../apps/api-gateway/src/pay/payment-request.controller.ts#L33) |
| GET | `/v1/pay/organizations/:organizationId/payment-requests/:id` | RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestRead) | À tracer dans le service | [apps/api-gateway/src/pay/payment-request.controller.ts:48](../../apps/api-gateway/src/pay/payment-request.controller.ts#L48) |
| POST | `/v1/pay/organizations/:organizationId/payment-requests/:id/cancel` | RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestCancel) | À tracer dans le service | [apps/api-gateway/src/pay/payment-request.controller.ts:65](../../apps/api-gateway/src/pay/payment-request.controller.ts#L65) |
| GET | `/v1/payment-conversations/device-keys/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:61](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L61) |
| PUT | `/v1/payment-conversations/device-keys/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:66](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L66) |
| GET | `/v1/payment-conversations` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:74](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L74) |
| GET | `/v1/payment-conversations/me/thread/:publicReference` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:79](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L79) |
| GET | `/v1/payment-conversations/:publicReference/messages` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:88](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L88) |
| GET | `/v1/payment-conversations/:publicReference/expense-shares` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:101](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L101) |
| GET | `/v1/payment-conversations/:publicReference/transfers` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:115](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L115) |
| GET | `/v1/payment-conversations/:publicReference/device-keys` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:124](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L124) |
| POST | `/v1/payment-conversations/:publicReference/messages` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts:132](../../apps/api-gateway/src/payment-conversation/payment-conversation.controller.ts#L132) |
| POST | `/v1/payments/internal` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/payment/payment.controller.ts:29](../../apps/api-gateway/src/payment/payment.controller.ts#L29) |
| POST | `/v1/payments/qr` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/payment/payment.controller.ts:35](../../apps/api-gateway/src/payment/payment.controller.ts#L35) |
| POST | `/v1/payments/qr/resolve-pending` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/payment/payment.controller.ts:41](../../apps/api-gateway/src/payment/payment.controller.ts#L41) |
| GET | `/v1/payments/me` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead) | Initiateur (payment.service.ts:580) | [apps/api-gateway/src/payment/payment.controller.ts:47](../../apps/api-gateway/src/payment/payment.controller.ts#L47) |
| GET | `/v1/payments/me/receipts` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead) | Payeur ou propriétaire marchand (payment.service.ts:585) | [apps/api-gateway/src/payment/payment.controller.ts:53](../../apps/api-gateway/src/payment/payment.controller.ts#L53) |
| GET | `/v1/payments/me/receipts/:receiptId` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead) | Payeur ou propriétaire marchand (payment.service.ts:599) | [apps/api-gateway/src/payment/payment.controller.ts:59](../../apps/api-gateway/src/payment/payment.controller.ts#L59) |
| GET | `/v1/payments/qr-receipts/verify/:verificationCode` | Public() | Public par code dédié, sans contrôle de titulaire (payment.service.ts:614) | [apps/api-gateway/src/payment/payment.controller.ts:69](../../apps/api-gateway/src/payment/payment.controller.ts#L69) |
| GET | `/v1/payments/me/receipts/:receiptId/pdf` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead) | Même contrôle que le reçu JSON (payment.service.ts:599) | [apps/api-gateway/src/payment/payment.controller.ts:76](../../apps/api-gateway/src/payment/payment.controller.ts#L76) |
| GET | `/v1/payments/me/:paymentId` | RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead) | ID et initiateur (payment.service.ts:636) | [apps/api-gateway/src/payment/payment.controller.ts:92](../../apps/api-gateway/src/payment/payment.controller.ts#L92) |
| GET | `/v1/payments` | RequireMfa(); RequirePermissions(PAYMENT_PERMISSIONS.read) | Administration : payment.read et MFA, sans filtre utilisateur | [apps/api-gateway/src/payment/payment.controller.ts:101](../../apps/api-gateway/src/payment/payment.controller.ts#L101) |
| GET | `/v1/payments/audit` | RequireMfa(); RequirePermissions(PAYMENT_PERMISSIONS.auditRead) | Administration : payment.audit.read et MFA, sans filtre utilisateur | [apps/api-gateway/src/payment/payment.controller.ts:108](../../apps/api-gateway/src/payment/payment.controller.ts#L108) |
| POST | `/v1/privacy/requests/me` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/privacy/privacy-request.controller.ts:14](../../apps/api-gateway/src/privacy/privacy-request.controller.ts#L14) |
| GET | `/v1/privacy/requests/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/privacy/privacy-request.controller.ts:22](../../apps/api-gateway/src/privacy/privacy-request.controller.ts#L22) |
| GET | `/v1/privacy/requests/me/:requestId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/privacy/privacy-request.controller.ts:29](../../apps/api-gateway/src/privacy/privacy-request.controller.ts#L29) |
| POST | `/v1/privacy/requests/me/:requestId/cancel` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/privacy/privacy-request.controller.ts:39](../../apps/api-gateway/src/privacy/privacy-request.controller.ts#L39) |
| GET | `/v1/profiles/me` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:28](../../apps/api-gateway/src/profile/profile.controller.ts#L28) |
| PUT | `/v1/profiles/me` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:33](../../apps/api-gateway/src/profile/profile.controller.ts#L33) |
| GET | `/v1/profiles/me/addresses` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:39](../../apps/api-gateway/src/profile/profile.controller.ts#L39) |
| POST | `/v1/profiles/me/addresses` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:45](../../apps/api-gateway/src/profile/profile.controller.ts#L45) |
| PUT | `/v1/profiles/me/addresses/:addressId` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:50](../../apps/api-gateway/src/profile/profile.controller.ts#L50) |
| DELETE | `/v1/profiles/me/addresses/:addressId` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:59](../../apps/api-gateway/src/profile/profile.controller.ts#L59) |
| DELETE | `/v1/profiles/me/addresses/:addressId/location` | RequireSelfPermissions(PROFILE_PERMISSIONS.selfWrite) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:68](../../apps/api-gateway/src/profile/profile.controller.ts#L68) |
| GET | `/v1/profiles/recipients/:handle` | RequireSelfPermissions(PROFILE_PERMISSIONS.recipientResolve) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:76](../../apps/api-gateway/src/profile/profile.controller.ts#L76) |
| POST | `/v1/profiles/recipients/contacts` | RequireSelfPermissions(PROFILE_PERMISSIONS.recipientResolve) | À tracer dans le service | [apps/api-gateway/src/profile/profile.controller.ts:82](../../apps/api-gateway/src/profile/profile.controller.ts#L82) |
| GET | `/v1/projects` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:67](../../apps/api-gateway/src/project/project.controller.ts#L67) |
| POST | `/v1/projects` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:70](../../apps/api-gateway/src/project/project.controller.ts#L70) |
| POST | `/v1/projects/calculator` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:73](../../apps/api-gateway/src/project/project.controller.ts#L73) |
| POST | `/v1/projects/purchase-planner` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:79](../../apps/api-gateway/src/project/project.controller.ts#L79) |
| GET | `/v1/projects/:projectId/history` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:85](../../apps/api-gateway/src/project/project.controller.ts#L85) |
| GET | `/v1/projects/:projectId/reminders` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:91](../../apps/api-gateway/src/project/project.controller.ts#L91) |
| POST | `/v1/projects/:projectId/reminders` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:97](../../apps/api-gateway/src/project/project.controller.ts#L97) |
| POST | `/v1/projects/:projectId/reminders/:reminderId/dismiss` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:104](../../apps/api-gateway/src/project/project.controller.ts#L104) |
| GET | `/v1/projects/:projectId/deadlines` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:111](../../apps/api-gateway/src/project/project.controller.ts#L111) |
| POST | `/v1/projects/:projectId/deadlines` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:117](../../apps/api-gateway/src/project/project.controller.ts#L117) |
| POST | `/v1/projects/:projectId/deadlines/:deadlineId/status` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:124](../../apps/api-gateway/src/project/project.controller.ts#L124) |
| GET | `/v1/projects/:projectId/checklist` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:137](../../apps/api-gateway/src/project/project.controller.ts#L137) |
| POST | `/v1/projects/:projectId/checklist` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:143](../../apps/api-gateway/src/project/project.controller.ts#L143) |
| POST | `/v1/projects/:projectId/checklist/:itemId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:150](../../apps/api-gateway/src/project/project.controller.ts#L150) |
| POST | `/v1/projects/:projectId/status` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/project/project.controller.ts:163](../../apps/api-gateway/src/project/project.controller.ts#L163) |
| GET | `/v1/admin/permissions` | RequirePermissions(RBAC_PERMISSIONS.permissionRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/rbac/rbac.controller.ts:27](../../apps/api-gateway/src/rbac/rbac.controller.ts#L27) |
| GET | `/v1/admin/roles` | RequirePermissions(RBAC_PERMISSIONS.roleRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/rbac/rbac.controller.ts:34](../../apps/api-gateway/src/rbac/rbac.controller.ts#L34) |
| POST | `/v1/admin/roles` | RequirePermissions(RBAC_PERMISSIONS.roleCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/rbac/rbac.controller.ts:41](../../apps/api-gateway/src/rbac/rbac.controller.ts#L41) |
| POST | `/v1/admin/roles/:roleId/assignments` | RequirePermissions(RBAC_PERMISSIONS.assignmentCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/rbac/rbac.controller.ts:48](../../apps/api-gateway/src/rbac/rbac.controller.ts#L48) |
| DELETE | `/v1/admin/assignments/:assignmentId` | RequirePermissions(RBAC_PERMISSIONS.assignmentRevoke); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/rbac/rbac.controller.ts:59](../../apps/api-gateway/src/rbac/rbac.controller.ts#L59) |
| GET | `/v1/admin/savings/reconciliation/reviews/:reviewId/resolution` | RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:32](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L32) |
| POST | `/v1/admin/savings/reconciliation/reviews/:reviewId/repair` | RequirePermissions(LEDGER_PERMISSIONS.auditRead, SAVINGS_REPAIR_PERMISSION); RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:38](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L38) |
| GET | `/v1/admin/savings/reconciliation/reviews/:reviewId` | RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:49](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L49) |
| POST | `/v1/admin/savings/reconciliation/reviews` | RequirePermissions(LEDGER_PERMISSIONS.auditRead, SAVINGS_REVIEW_PERMISSIONS.propose); RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:55](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L55) |
| POST | `/v1/admin/savings/reconciliation/reviews/:reviewId/decision` | RequirePermissions(LEDGER_PERMISSIONS.auditRead, SAVINGS_REVIEW_PERMISSIONS.decide); RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:67](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L67) |
| GET | `/v1/admin/savings/reconciliation/withdrawals/:requestId` | RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:78](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L78) |
| GET | `/v1/admin/savings/reconciliation/rule-runs/:runId` | RequireMfa(); RequirePermissions(LEDGER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/savings/savings-reconciliation.controller.ts:84](../../apps/api-gateway/src/savings/savings-reconciliation.controller.ts#L84) |
| GET | `/v1/savings` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:23](../../apps/api-gateway/src/savings/savings.controller.ts#L23) |
| POST | `/v1/savings` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:30](../../apps/api-gateway/src/savings/savings.controller.ts#L30) |
| POST | `/v1/savings/:vaultId/participants` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:36](../../apps/api-gateway/src/savings/savings.controller.ts#L36) |
| GET | `/v1/savings/:vaultId/participants` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:45](../../apps/api-gateway/src/savings/savings.controller.ts#L45) |
| POST | `/v1/savings/:vaultId/withdrawal-requests` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:53](../../apps/api-gateway/src/savings/savings.controller.ts#L53) |
| POST | `/v1/savings/:vaultId/withdrawal-requests/:requestId/decision` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:62](../../apps/api-gateway/src/savings/savings.controller.ts#L62) |
| GET | `/v1/savings/:vaultId/withdrawal-requests` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:72](../../apps/api-gateway/src/savings/savings.controller.ts#L72) |
| POST | `/v1/savings/:vaultId/rules/:ruleId/status` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:81](../../apps/api-gateway/src/savings/savings.controller.ts#L81) |
| POST | `/v1/savings/:vaultId/fund` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:91](../../apps/api-gateway/src/savings/savings.controller.ts#L91) |
| POST | `/v1/savings/:vaultId/withdraw` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:100](../../apps/api-gateway/src/savings/savings.controller.ts#L100) |
| POST | `/v1/savings/:vaultId/status` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:109](../../apps/api-gateway/src/savings/savings.controller.ts#L109) |
| GET | `/v1/savings/:vaultId/rules` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:118](../../apps/api-gateway/src/savings/savings.controller.ts#L118) |
| POST | `/v1/savings/:vaultId/rules` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/savings/savings.controller.ts:126](../../apps/api-gateway/src/savings/savings.controller.ts#L126) |
| GET | `/v1/services/runtime` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/services/services.controller.ts:12](../../apps/api-gateway/src/services/services.controller.ts#L12) |
| GET | `/v1/subscriptions/billing-profile` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-billing-profile.controller.ts:18](../../apps/api-gateway/src/subscription/subscription-billing-profile.controller.ts#L18) |
| POST | `/v1/subscriptions/billing-profile` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-billing-profile.controller.ts:21](../../apps/api-gateway/src/subscription/subscription-billing-profile.controller.ts#L21) |
| GET | `/v1/admin/subscriptions/credit-notes` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.creditNoteRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-credit-note.controller.ts:34](../../apps/api-gateway/src/subscription/subscription-credit-note.controller.ts#L34) |
| POST | `/v1/admin/subscriptions/credit-notes` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.creditNoteCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-credit-note.controller.ts:40](../../apps/api-gateway/src/subscription/subscription-credit-note.controller.ts#L40) |
| GET | `/v1/admin/subscriptions/plans` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.planRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-governance.controller.ts:58](../../apps/api-gateway/src/subscription/subscription-governance.controller.ts#L58) |
| POST | `/v1/admin/subscriptions/plans` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.planCreate); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-governance.controller.ts:63](../../apps/api-gateway/src/subscription/subscription-governance.controller.ts#L63) |
| POST | `/v1/admin/subscriptions/plans/:publicReference/versions` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.planVersion); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-governance.controller.ts:68](../../apps/api-gateway/src/subscription/subscription-governance.controller.ts#L68) |
| POST | `/v1/admin/subscriptions/plans/:publicReference/activate` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.planPublish); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-governance.controller.ts:82](../../apps/api-gateway/src/subscription/subscription-governance.controller.ts#L82) |
| POST | `/v1/admin/subscriptions/plans/:publicReference/countries` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.planPublish); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-governance.controller.ts:87](../../apps/api-gateway/src/subscription/subscription-governance.controller.ts#L87) |
| POST | `/v1/admin/subscriptions/plans/invoices/:publicReference/issue` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.invoiceIssue); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-governance.controller.ts:92](../../apps/api-gateway/src/subscription/subscription-governance.controller.ts#L92) |
| GET | `/v1/admin/subscriptions/legal-entities` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.legalEntityRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-legal-entity.controller.ts:24](../../apps/api-gateway/src/subscription/subscription-legal-entity.controller.ts#L24) |
| POST | `/v1/admin/subscriptions/legal-entities` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.legalEntityWrite); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-legal-entity.controller.ts:30](../../apps/api-gateway/src/subscription/subscription-legal-entity.controller.ts#L30) |
| GET | `/v1/admin/subscriptions/reporting/summary` | RequirePermissions(SUBSCRIPTION_PERMISSIONS.reportRead); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription-reporting.controller.ts:12](../../apps/api-gateway/src/subscription/subscription-reporting.controller.ts#L12) |
| GET | `/v1/subscriptions/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:33](../../apps/api-gateway/src/subscription/subscription.controller.ts#L33) |
| POST | `/v1/subscriptions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:39](../../apps/api-gateway/src/subscription/subscription.controller.ts#L39) |
| POST | `/v1/subscriptions/me/:publicReference/change-plan/quote` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:44](../../apps/api-gateway/src/subscription/subscription.controller.ts#L44) |
| POST | `/v1/subscriptions/me/:publicReference/change-plan` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:53](../../apps/api-gateway/src/subscription/subscription.controller.ts#L53) |
| POST | `/v1/subscriptions/me/:publicReference/pause` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:62](../../apps/api-gateway/src/subscription/subscription.controller.ts#L62) |
| POST | `/v1/subscriptions/me/:publicReference/resume` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:67](../../apps/api-gateway/src/subscription/subscription.controller.ts#L67) |
| POST | `/v1/subscriptions/me/:publicReference/cancel-at-period-end` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:72](../../apps/api-gateway/src/subscription/subscription.controller.ts#L72) |
| GET | `/v1/subscriptions/me/:publicReference` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:80](../../apps/api-gateway/src/subscription/subscription.controller.ts#L80) |
| GET | `/v1/subscriptions/invoices/:publicReference` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:86](../../apps/api-gateway/src/subscription/subscription.controller.ts#L86) |
| GET | `/v1/subscriptions/invoices/:publicReference/pdf` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/subscription/subscription.controller.ts:98](../../apps/api-gateway/src/subscription/subscription.controller.ts#L98) |
| GET | `/v1/support/tickets/operations` | RequireMfa(); RequirePermissions(SUPPORT_PERMISSIONS.operatorRead) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:36](../../apps/api-gateway/src/support/support.controller.ts#L36) |
| GET | `/v1/support/tickets/operations/:ticketId` | RequireMfa(); RequirePermissions(SUPPORT_PERMISSIONS.operatorRead) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:44](../../apps/api-gateway/src/support/support.controller.ts#L44) |
| POST | `/v1/support/tickets/operations/:ticketId/messages` | RequireMfa(); RequirePermissions(SUPPORT_PERMISSIONS.operatorReply) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:52](../../apps/api-gateway/src/support/support.controller.ts#L52) |
| POST | `/v1/support/tickets/me` | RequireSelfPermissions(SUPPORT_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:64](../../apps/api-gateway/src/support/support.controller.ts#L64) |
| POST | `/v1/support/tickets/me/scheduled-runs/:runId` | RequireSelfPermissions(SUPPORT_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:78](../../apps/api-gateway/src/support/support.controller.ts#L78) |
| GET | `/v1/support/tickets/me` | RequireSelfPermissions(SUPPORT_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:87](../../apps/api-gateway/src/support/support.controller.ts#L87) |
| GET | `/v1/support/tickets/me/:ticketId` | RequireSelfPermissions(SUPPORT_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:94](../../apps/api-gateway/src/support/support.controller.ts#L94) |
| POST | `/v1/support/tickets/me/:ticketId/messages` | RequireSelfPermissions(SUPPORT_PERMISSIONS.selfReply) | À tracer dans le service | [apps/api-gateway/src/support/support.controller.ts:104](../../apps/api-gateway/src/support/support.controller.ts#L104) |
| GET | `/v1/tontines/:reference/cancellation` | RequirePermissions(TONTINE_PERMISSIONS.cancellationExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:26](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L26) |
| POST | `/v1/tontines/:reference/cancellation` | RequirePermissions(TONTINE_PERMISSIONS.cancellationExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:41](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L41) |
| GET | `/v1/tontines/:reference/archive` | RequirePermissions(TONTINE_PERMISSIONS.archiveExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:57](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L57) |
| POST | `/v1/tontines/:reference/archive` | RequirePermissions(TONTINE_PERMISSIONS.archiveExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:72](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L72) |
| GET | `/v1/tontines/:reference/completion` | RequirePermissions(TONTINE_PERMISSIONS.completionExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:88](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L88) |
| POST | `/v1/tontines/:reference/completion/configuration` | RequirePermissions(TONTINE_PERMISSIONS.completionConfigure); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:98](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L98) |
| POST | `/v1/tontines/:reference/completion` | RequirePermissions(TONTINE_PERMISSIONS.completionExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-completion.controller.ts:114](../../apps/api-gateway/src/tontine/tontine-completion.controller.ts#L114) |
| GET | `/v1/tontines/contributions/:reference/receipt` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-contribution-receipt.controller.ts:10](../../apps/api-gateway/src/tontine/tontine-contribution-receipt.controller.ts#L10) |
| GET | `/v1/tontines/contributions/:reference/receipt/pdf` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-contribution-receipt.controller.ts:15](../../apps/api-gateway/src/tontine/tontine-contribution-receipt.controller.ts#L15) |
| GET | `/v1/tontines/:reference/refund-replans/:decision/deferred-application` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:27](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L27) |
| POST | `/v1/tontines/:reference/refund-replans/:decision/deferred-application` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:38](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L38) |
| GET | `/v1/tontines/:reference/deferred-applications/:application/compliance` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:49](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L49) |
| GET | `/v1/tontines/:reference/deferred-applications/:application/fraud` | RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:66](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L66) |
| GET | `/v1/tontines/:reference/deferred-applications/:application/execution` | RequirePermissions(TONTINE_PERMISSIONS.deferredRoundApply); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:83](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L83) |
| POST | `/v1/tontines/:reference/deferred-applications/:application/compliance-review` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:100](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L100) |
| POST | `/v1/tontines/:reference/deferred-applications/:application/fraud-review` | RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:117](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L117) |
| POST | `/v1/tontines/:reference/deferred-applications/:application/apply` | RequirePermissions(TONTINE_PERMISSIONS.deferredRoundApply); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts:134](../../apps/api-gateway/src/tontine/tontine-deferred-round.controller.ts#L134) |
| GET | `/v1/tontines/:reference/reduced-preparations/:preparation/execution` | RequirePermissions(TONTINE_PERMISSIONS.reducedPayoutExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:42](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L42) |
| POST | `/v1/tontines/:reference/reduced-preparations/:preparation/execute` | RequirePermissions(TONTINE_PERMISSIONS.reducedPayoutExecute); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:53](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L53) |
| GET | `/v1/tontines/:reference/reduced-preparations/:preparation/receipt` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:64](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L64) |
| GET | `/v1/tontines/:reference/reduced-preparations/:preparation/receipt/pdf` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:77](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L77) |
| GET | `/v1/tontines/:reference/refund-replans/:decision/reduced-preparation` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:96](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L96) |
| POST | `/v1/tontines/:reference/refund-replans/:decision/reduced-preparation` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:107](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L107) |
| GET | `/v1/tontines/:reference/reduced-preparations/:preparation/compliance` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:118](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L118) |
| GET | `/v1/tontines/:reference/reduced-preparations/:preparation/fraud` | RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:135](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L135) |
| POST | `/v1/tontines/:reference/reduced-preparations/:preparation/compliance-review` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:146](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L146) |
| POST | `/v1/tontines/:reference/reduced-preparations/:preparation/fraud-review` | RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts:163](../../apps/api-gateway/src/tontine/tontine-reduced-payout.controller.ts#L163) |
| GET | `/v1/tontines/:publicReference/refunds/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-refund-receipt.controller.ts:10](../../apps/api-gateway/src/tontine/tontine-refund-receipt.controller.ts#L10) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/receipt` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-refund-receipt.controller.ts:15](../../apps/api-gateway/src/tontine/tontine-refund-receipt.controller.ts#L15) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/receipt/pdf` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-refund-receipt.controller.ts:24](../../apps/api-gateway/src/tontine/tontine-refund-receipt.controller.ts#L24) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/settlement-preview` | RequireAuthenticated(); RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.refundExecute) | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-refund-settlement.controller.ts:27](../../apps/api-gateway/src/tontine/tontine-refund-settlement.controller.ts#L27) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/settlement` | RequireAuthenticated(); RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.refundExecute) | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-refund-settlement.controller.ts:38](../../apps/api-gateway/src/tontine/tontine-refund-settlement.controller.ts#L38) |
| POST | `/v1/tontines/:publicReference/refund-instructions/:refundReference/settlement` | RequireAuthenticated(); RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.refundExecute) | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-refund-settlement.controller.ts:49](../../apps/api-gateway/src/tontine/tontine-refund-settlement.controller.ts#L49) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/refund-replan` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-round-replan.controller.ts:41](../../apps/api-gateway/src/tontine/tontine-round-replan.controller.ts#L41) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/refund-replan-preview` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-round-replan.controller.ts:52](../../apps/api-gateway/src/tontine/tontine-round-replan.controller.ts#L52) |
| POST | `/v1/tontines/:publicReference/rounds/:roundNumber/refund-replans` | RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-round-replan.controller.ts:63](../../apps/api-gateway/src/tontine/tontine-round-replan.controller.ts#L63) |
| POST | `/v1/tontines/:publicReference/refund-replans/:decisionReference/votes` | RequireAuthenticated(); RequireMfa() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine-round-replan.controller.ts:74](../../apps/api-gateway/src/tontine/tontine-round-replan.controller.ts#L74) |
| GET | `/v1/tontines/:publicReference/contributions/:contributionReference/automatic-refund-quote` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:268](../../apps/api-gateway/src/tontine/tontine.controller.ts#L268) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/consent-preview` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:285](../../apps/api-gateway/src/tontine/tontine.controller.ts#L285) |
| POST | `/v1/tontines/:publicReference/refund-instructions/:refundReference/consent` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:295](../../apps/api-gateway/src/tontine/tontine.controller.ts#L295) |
| POST | `/v1/tontines/:publicReference/refund-consents/:decisionReference/votes` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:305](../../apps/api-gateway/src/tontine/tontine.controller.ts#L305) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/compliance` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:315](../../apps/api-gateway/src/tontine/tontine.controller.ts#L315) |
| GET | `/v1/tontines/:publicReference/refund-instructions/:refundReference/fraud` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:327](../../apps/api-gateway/src/tontine/tontine.controller.ts#L327) |
| POST | `/v1/tontines/:publicReference/contributions/:contributionReference/refund-instructions` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:339](../../apps/api-gateway/src/tontine/tontine.controller.ts#L339) |
| POST | `/v1/tontines/:publicReference/contributions/:contributionReference/automatic-refund-instructions` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:350](../../apps/api-gateway/src/tontine/tontine.controller.ts#L350) |
| POST | `/v1/tontines/:publicReference/refund-instructions/:refundReference/compliance-review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:366](../../apps/api-gateway/src/tontine/tontine.controller.ts#L366) |
| POST | `/v1/tontines/:publicReference/refund-instructions/:refundReference/fraud-review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:385](../../apps/api-gateway/src/tontine/tontine.controller.ts#L385) |
| GET | `/v1/tontines/:publicReference/refund-mode` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:404](../../apps/api-gateway/src/tontine/tontine.controller.ts#L404) |
| GET | `/v1/tontines/:publicReference/contributions/:contributionReference/refund-assessment` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:411](../../apps/api-gateway/src/tontine/tontine.controller.ts#L411) |
| POST | `/v1/tontines/:publicReference/refund-mode` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:429](../../apps/api-gateway/src/tontine/tontine.controller.ts#L429) |
| POST | `/v1/tontines/:publicReference/payout-pricing` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:439](../../apps/api-gateway/src/tontine/tontine.controller.ts#L439) |
| POST | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-prepare` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:454](../../apps/api-gateway/src/tontine/tontine.controller.ts#L454) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-entitlements` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:463](../../apps/api-gateway/src/tontine/tontine.controller.ts#L463) |
| POST | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-compliance-review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:473](../../apps/api-gateway/src/tontine/tontine.controller.ts#L473) |
| POST | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-fraud-review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.fraudReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:491](../../apps/api-gateway/src/tontine/tontine.controller.ts#L491) |
| POST | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-execute` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:509](../../apps/api-gateway/src/tontine/tontine.controller.ts#L509) |
| GET | `/v1/tontines/:publicReference/payouts` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:518](../../apps/api-gateway/src/tontine/tontine.controller.ts#L518) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-receipt` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:531](../../apps/api-gateway/src/tontine/tontine.controller.ts#L531) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-receipt/pdf` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:546](../../apps/api-gateway/src/tontine/tontine.controller.ts#L546) |
| POST | `/v1/tontines` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:569](../../apps/api-gateway/src/tontine/tontine.controller.ts#L569) |
| GET | `/v1/tontines/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:572](../../apps/api-gateway/src/tontine/tontine.controller.ts#L572) |
| GET | `/v1/tontines/invitations/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:575](../../apps/api-gateway/src/tontine/tontine.controller.ts#L575) |
| GET | `/v1/tontines/:publicReference` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:578](../../apps/api-gateway/src/tontine/tontine.controller.ts#L578) |
| GET | `/v1/tontines/:publicReference/start-readiness` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:584](../../apps/api-gateway/src/tontine/tontine.controller.ts#L584) |
| GET | `/v1/tontines/:publicReference/rounds` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:590](../../apps/api-gateway/src/tontine/tontine.controller.ts#L590) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-readiness` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:596](../../apps/api-gateway/src/tontine/tontine.controller.ts#L596) |
| POST | `/v1/tontines/:publicReference/rounds/:roundNumber/payout-review` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:607](../../apps/api-gateway/src/tontine/tontine.controller.ts#L607) |
| GET | `/v1/tontines/:publicReference/rounds/:roundNumber/reconciliation` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:618](../../apps/api-gateway/src/tontine/tontine.controller.ts#L618) |
| GET | `/v1/tontines/:publicReference/contributions/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:629](../../apps/api-gateway/src/tontine/tontine.controller.ts#L629) |
| GET | `/v1/tontines/:publicReference/dashboard` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:635](../../apps/api-gateway/src/tontine/tontine.controller.ts#L635) |
| GET | `/v1/tontines/:publicReference/metrics` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:641](../../apps/api-gateway/src/tontine/tontine.controller.ts#L641) |
| GET | `/v1/tontines/:publicReference/late-members` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:647](../../apps/api-gateway/src/tontine/tontine.controller.ts#L647) |
| GET | `/v1/tontines/:publicReference/members` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:653](../../apps/api-gateway/src/tontine/tontine.controller.ts#L653) |
| GET | `/v1/tontines/:publicReference/participation-shares` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:659](../../apps/api-gateway/src/tontine/tontine.controller.ts#L659) |
| GET | `/v1/tontines/:publicReference/participation-shares/calendar-preview` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:665](../../apps/api-gateway/src/tontine/tontine.controller.ts#L665) |
| POST | `/v1/tontines/:publicReference/participation-shares` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:674](../../apps/api-gateway/src/tontine/tontine.controller.ts#L674) |
| POST | `/v1/tontines/:publicReference/participation-shares/:shareReference/accept` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:685](../../apps/api-gateway/src/tontine/tontine.controller.ts#L685) |
| GET | `/v1/tontines/:publicReference/audit` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:696](../../apps/api-gateway/src/tontine/tontine.controller.ts#L696) |
| POST | `/v1/tontines/contributions/:contributionReference/quote` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:702](../../apps/api-gateway/src/tontine/tontine.controller.ts#L702) |
| POST | `/v1/tontines/contributions/:contributionReference/initiate` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:713](../../apps/api-gateway/src/tontine/tontine.controller.ts#L713) |
| POST | `/v1/tontines/contributions/:contributionReference/settle` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:724](../../apps/api-gateway/src/tontine/tontine.controller.ts#L724) |
| POST | `/v1/tontines/:publicReference/membership/exit-requests` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:730](../../apps/api-gateway/src/tontine/tontine.controller.ts#L730) |
| GET | `/v1/tontines/:publicReference/membership/exit-requests` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:737](../../apps/api-gateway/src/tontine/tontine.controller.ts#L737) |
| POST | `/v1/tontines/:publicReference/membership/exit-requests/:exitRequestReference/cancel` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:743](../../apps/api-gateway/src/tontine/tontine.controller.ts#L743) |
| POST | `/v1/tontines/:publicReference/membership/exit-requests/:exitRequestReference/replacement-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:754](../../apps/api-gateway/src/tontine/tontine.controller.ts#L754) |
| GET | `/v1/tontines/:publicReference/replacement-decisions/:decisionReference/terms` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:768](../../apps/api-gateway/src/tontine/tontine.controller.ts#L768) |
| GET | `/v1/tontines/replacement-invitations/me` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:779](../../apps/api-gateway/src/tontine/tontine.controller.ts#L779) |
| POST | `/v1/tontines/:publicReference/replacement-decisions/:decisionReference/accept` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:782](../../apps/api-gateway/src/tontine/tontine.controller.ts#L782) |
| POST | `/v1/tontines/:publicReference/replacement-decisions/:decisionReference/execute` | RequireMfa(); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:796](../../apps/api-gateway/src/tontine/tontine.controller.ts#L796) |
| GET | `/v1/tontines/:publicReference/replacement-decisions/:decisionReference/readiness` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:809](../../apps/api-gateway/src/tontine/tontine.controller.ts#L809) |
| POST | `/v1/tontines/invitations/:publicReference/accept` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:820](../../apps/api-gateway/src/tontine/tontine.controller.ts#L820) |
| POST | `/v1/tontines/:publicReference/invitations` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:826](../../apps/api-gateway/src/tontine/tontine.controller.ts#L826) |
| GET | `/v1/tontines/:publicReference/invitations` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:833](../../apps/api-gateway/src/tontine/tontine.controller.ts#L833) |
| POST | `/v1/tontines/:publicReference/invitations/:invitationReference/revoke` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:839](../../apps/api-gateway/src/tontine/tontine.controller.ts#L839) |
| POST | `/v1/tontines/:publicReference/membership/refresh-kyc` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:850](../../apps/api-gateway/src/tontine/tontine.controller.ts#L850) |
| POST | `/v1/tontines/:publicReference/membership/accept-terms` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:856](../../apps/api-gateway/src/tontine/tontine.controller.ts#L856) |
| GET | `/v1/tontines/:publicReference/membership/terms` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:867](../../apps/api-gateway/src/tontine/tontine.controller.ts#L867) |
| POST | `/v1/tontines/:publicReference/disputes` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:873](../../apps/api-gateway/src/tontine/tontine.controller.ts#L873) |
| GET | `/v1/tontines/review/disputes` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.disputeResolve); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:880](../../apps/api-gateway/src/tontine/tontine.controller.ts#L880) |
| GET | `/v1/tontines/:publicReference/disputes` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:887](../../apps/api-gateway/src/tontine/tontine.controller.ts#L887) |
| POST | `/v1/tontines/:publicReference/members/:memberHandle/incidents` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:893](../../apps/api-gateway/src/tontine/tontine.controller.ts#L893) |
| GET | `/v1/tontines/review/member-incidents` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:907](../../apps/api-gateway/src/tontine/tontine.controller.ts#L907) |
| GET | `/v1/tontines/:publicReference/member-incidents` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:914](../../apps/api-gateway/src/tontine/tontine.controller.ts#L914) |
| GET | `/v1/tontines/:publicReference/member-incidents/:incidentReference/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:920](../../apps/api-gateway/src/tontine/tontine.controller.ts#L920) |
| POST | `/v1/tontines/:publicReference/member-incidents/:incidentReference/evidence` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:930](../../apps/api-gateway/src/tontine/tontine.controller.ts#L930) |
| POST | `/v1/tontines/:publicReference/member-incidents/:incidentReference/documents/upload` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:945](../../apps/api-gateway/src/tontine/tontine.controller.ts#L945) |
| POST | `/v1/tontines/:publicReference/member-incidents/:incidentReference/documents/:documentReference/confirm` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:959](../../apps/api-gateway/src/tontine/tontine.controller.ts#L959) |
| GET | `/v1/tontines/:publicReference/member-incidents/:incidentReference/evidence` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:973](../../apps/api-gateway/src/tontine/tontine.controller.ts#L973) |
| GET | `/v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:985](../../apps/api-gateway/src/tontine/tontine.controller.ts#L985) |
| GET | `/v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:994](../../apps/api-gateway/src/tontine/tontine.controller.ts#L994) |
| GET | `/v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1015](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1015) |
| POST | `/v1/tontines/:publicReference/member-incidents/:incidentReference/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.complianceReview); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1041](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1041) |
| POST | `/v1/tontines/:publicReference/disputes/:disputeReference/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.disputeResolve); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1058](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1058) |
| GET | `/v1/tontines/:publicReference/disputes/:disputeReference/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.disputeResolve); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1075](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1075) |
| GET | `/v1/tontines/:publicReference/disputes/:disputeReference/evidence/:evidenceReference/pdf/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.disputeResolve); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1085](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1085) |
| POST | `/v1/tontines/:publicReference/disputes/:disputeReference/evidence` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1108](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1108) |
| GET | `/v1/tontines/:publicReference/disputes/:disputeReference/evidence` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1122](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1122) |
| GET | `/v1/tontines/:publicReference/disputes/:disputeReference/evidence/review` | RequireMfa(); RequirePermissions(TONTINE_PERMISSIONS.disputeResolve); RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1134](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1134) |
| POST | `/v1/tontines/:publicReference/start` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1143](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1143) |
| GET | `/v1/tontines/:publicReference/decisions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1149](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1149) |
| POST | `/v1/tontines/:publicReference/lifecycle-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1155](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1155) |
| POST | `/v1/tontines/:publicReference/rotation-swap-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1167](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1167) |
| POST | `/v1/tontines/:publicReference/initial-rotation-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1174](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1174) |
| POST | `/v1/tontines/:publicReference/initial-share-rotation-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1186](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1186) |
| POST | `/v1/tontines/:publicReference/share-rotation-swap-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1198](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1198) |
| POST | `/v1/tontines/:publicReference/round-due-date-proposals` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1211](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1211) |
| POST | `/v1/tontines/:publicReference/decisions/:decisionReference/vote` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/tontine/tontine.controller.ts:1224](../../apps/api-gateway/src/tontine/tontine.controller.ts#L1224) |
| GET | `/v1/transaction-category-splits/:transactionId/context` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/analytical-split.controller.ts:40](../../apps/api-gateway/src/transaction-category/analytical-split.controller.ts#L40) |
| GET | `/v1/transaction-category-splits/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/analytical-split.controller.ts:48](../../apps/api-gateway/src/transaction-category/analytical-split.controller.ts#L48) |
| PUT | `/v1/transaction-category-splits/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/analytical-split.controller.ts:56](../../apps/api-gateway/src/transaction-category/analytical-split.controller.ts#L56) |
| GET | `/v1/transaction-categories` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:27](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L27) |
| GET | `/v1/transaction-categories/summary` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:30](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L30) |
| GET | `/v1/transaction-categories/summary/home` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:33](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L33) |
| GET | `/v1/transaction-categories/summary/home/countries` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:38](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L38) |
| GET | `/v1/transaction-categories/summary/home/countries/:countryCode/payments` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:52](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L52) |
| GET | `/v1/transaction-categories/summary/periods` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:72](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L72) |
| GET | `/v1/transaction-categories/summary/merchants` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:75](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L75) |
| GET | `/v1/transaction-categories/summary/subscriptions` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:78](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L78) |
| GET | `/v1/transaction-categories/summary/subscriptions/overview` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:81](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L81) |
| GET | `/v1/transaction-categories/summary/subscriptions/price-changes` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:86](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L86) |
| GET | `/v1/transaction-categories/summary/unusual` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:91](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L91) |
| POST | `/v1/transaction-categories/summary/subscriptions/:merchantId/:currencyCode/decision` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:94](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L94) |
| POST | `/v1/transaction-categories/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-category/transaction-category.controller.ts:108](../../apps/api-gateway/src/transaction-category/transaction-category.controller.ts#L108) |
| GET | `/v1/transaction-notes` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-note/transaction-note.controller.ts:13](../../apps/api-gateway/src/transaction-note/transaction-note.controller.ts#L13) |
| PUT | `/v1/transaction-notes/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-note/transaction-note.controller.ts:16](../../apps/api-gateway/src/transaction-note/transaction-note.controller.ts#L16) |
| GET | `/v1/transaction-tags` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-tag/transaction-tag.controller.ts:13](../../apps/api-gateway/src/transaction-tag/transaction-tag.controller.ts#L13) |
| POST | `/v1/transaction-tags/:transactionId` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-tag/transaction-tag.controller.ts:16](../../apps/api-gateway/src/transaction-tag/transaction-tag.controller.ts#L16) |
| DELETE | `/v1/transaction-tags/:transactionId/:tag` | RequireAuthenticated() | À tracer dans le service | [apps/api-gateway/src/transaction-tag/transaction-tag.controller.ts:23](../../apps/api-gateway/src/transaction-tag/transaction-tag.controller.ts#L23) |
| GET | `/v1/transfers/admin/scheduled-reconciliation` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.scheduledReconciliationManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:68](../../apps/api-gateway/src/transfer/transfer.controller.ts#L68) |
| POST | `/v1/transfers/admin/scheduled-reconciliation/:runId` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.scheduledReconciliationManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:75](../../apps/api-gateway/src/transfer/transfer.controller.ts#L75) |
| GET | `/v1/transfers/admin/scheduled-retry-policy` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.scheduledRetryManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:86](../../apps/api-gateway/src/transfer/transfer.controller.ts#L86) |
| PATCH | `/v1/transfers/admin/scheduled-retry-policy` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.scheduledRetryManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:93](../../apps/api-gateway/src/transfer/transfer.controller.ts#L93) |
| GET | `/v1/transfers/admin/request-expiry-policy` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.requestExpiryManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:103](../../apps/api-gateway/src/transfer/transfer.controller.ts#L103) |
| PATCH | `/v1/transfers/admin/request-expiry-policy` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.requestExpiryManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:110](../../apps/api-gateway/src/transfer/transfer.controller.ts#L110) |
| GET | `/v1/transfers/request-expiry-policy/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:120](../../apps/api-gateway/src/transfer/transfer.controller.ts#L120) |
| POST | `/v1/transfers/pricing/internal-transfer/ledger-binding` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.pricingManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:128](../../apps/api-gateway/src/transfer/transfer.controller.ts#L128) |
| POST | `/v1/transfers/mansa/quote` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:137](../../apps/api-gateway/src/transfer/transfer.controller.ts#L137) |
| POST | `/v1/transfers/mansa` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:143](../../apps/api-gateway/src/transfer/transfer.controller.ts#L143) |
| POST | `/v1/transfers/mansa/reconcile` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:149](../../apps/api-gateway/src/transfer/transfer.controller.ts#L149) |
| POST | `/v1/transfers/mansa/:transferId/reconfirm` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:155](../../apps/api-gateway/src/transfer/transfer.controller.ts#L155) |
| POST | `/v1/transfers/:transferId/cancel` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:165](../../apps/api-gateway/src/transfer/transfer.controller.ts#L165) |
| POST | `/v1/transfers/:transferId/review` | RequireMfa(); RequirePermissions(TRANSFER_PERMISSIONS.reviewManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:174](../../apps/api-gateway/src/transfer/transfer.controller.ts#L174) |
| POST | `/v1/transfers/scheduled` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:184](../../apps/api-gateway/src/transfer/transfer.controller.ts#L184) |
| GET | `/v1/transfers/scheduled/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:190](../../apps/api-gateway/src/transfer/transfer.controller.ts#L190) |
| GET | `/v1/transfers/scheduled/:publicReference/runs` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:195](../../apps/api-gateway/src/transfer/transfer.controller.ts#L195) |
| POST | `/v1/transfers/scheduled/:publicReference/pause` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:205](../../apps/api-gateway/src/transfer/transfer.controller.ts#L205) |
| POST | `/v1/transfers/scheduled/:publicReference/resume` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:217](../../apps/api-gateway/src/transfer/transfer.controller.ts#L217) |
| POST | `/v1/transfers/scheduled/:publicReference/cancel` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:229](../../apps/api-gateway/src/transfer/transfer.controller.ts#L229) |
| POST | `/v1/transfers/beneficiaries` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:241](../../apps/api-gateway/src/transfer/transfer.controller.ts#L241) |
| GET | `/v1/transfers/beneficiaries/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:249](../../apps/api-gateway/src/transfer/transfer.controller.ts#L249) |
| PATCH | `/v1/transfers/beneficiaries/:beneficiaryId` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:254](../../apps/api-gateway/src/transfer/transfer.controller.ts#L254) |
| POST | `/v1/transfers/beneficiaries/:beneficiaryId/reports` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:263](../../apps/api-gateway/src/transfer/transfer.controller.ts#L263) |
| GET | `/v1/transfers/beneficiary-reports` | RequirePermissions(TRANSFER_PERMISSIONS.reportRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:272](../../apps/api-gateway/src/transfer/transfer.controller.ts#L272) |
| PATCH | `/v1/transfers/beneficiary-reports/:reportId` | RequirePermissions(TRANSFER_PERMISSIONS.reportManage) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:277](../../apps/api-gateway/src/transfer/transfer.controller.ts#L277) |
| POST | `/v1/transfers/expense-shares` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:286](../../apps/api-gateway/src/transfer/transfer.controller.ts#L286) |
| POST | `/v1/transfers/expense-shares/reconcile` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:291](../../apps/api-gateway/src/transfer/transfer.controller.ts#L291) |
| POST | `/v1/transfers/expense-groups` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:302](../../apps/api-gateway/src/transfer/transfer.controller.ts#L302) |
| GET | `/v1/transfers/expense-groups/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:307](../../apps/api-gateway/src/transfer/transfer.controller.ts#L307) |
| GET | `/v1/transfers/expense-shares/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:312](../../apps/api-gateway/src/transfer/transfer.controller.ts#L312) |
| GET | `/v1/transfers/expense-shares/me/activity` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:317](../../apps/api-gateway/src/transfer/transfer.controller.ts#L317) |
| GET | `/v1/transfers/expense-shares/me/source/:transactionId` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:326](../../apps/api-gateway/src/transfer/transfer.controller.ts#L326) |
| GET | `/v1/transfers/expense-shares/me/reference/:publicReference` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:335](../../apps/api-gateway/src/transfer/transfer.controller.ts#L335) |
| POST | `/v1/transfers/expense-shares/:publicReference/cancel` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:344](../../apps/api-gateway/src/transfer/transfer.controller.ts#L344) |
| POST | `/v1/transfers/expense-shares/:publicReference/close` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:349](../../apps/api-gateway/src/transfer/transfer.controller.ts#L349) |
| POST | `/v1/transfers/expense-shares/:publicReference/send/:participantId` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:354](../../apps/api-gateway/src/transfer/transfer.controller.ts#L354) |
| POST | `/v1/transfers/expense-shares/:publicReference/remind/:participantId` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:367](../../apps/api-gateway/src/transfer/transfer.controller.ts#L367) |
| POST | `/v1/transfers/payment-requests` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:380](../../apps/api-gateway/src/transfer/transfer.controller.ts#L380) |
| POST | `/v1/transfers/payment-requests/reconcile` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:389](../../apps/api-gateway/src/transfer/transfer.controller.ts#L389) |
| POST | `/v1/transfers/payment-requests/:publicReference/quote` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:398](../../apps/api-gateway/src/transfer/transfer.controller.ts#L398) |
| GET | `/v1/transfers/payment-requests/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:411](../../apps/api-gateway/src/transfer/transfer.controller.ts#L411) |
| GET | `/v1/transfers/payment-requests/shared/:publicReference` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:420](../../apps/api-gateway/src/transfer/transfer.controller.ts#L420) |
| GET | `/v1/transfers/payment-requests/:publicReference/terminal` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:429](../../apps/api-gateway/src/transfer/transfer.controller.ts#L429) |
| POST | `/v1/transfers/payment-requests/:publicReference/accept/reconcile` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:443](../../apps/api-gateway/src/transfer/transfer.controller.ts#L443) |
| POST | `/v1/transfers/payment-requests/:publicReference/accept` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:459](../../apps/api-gateway/src/transfer/transfer.controller.ts#L459) |
| POST | `/v1/transfers/payment-requests/:publicReference/decline` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:473](../../apps/api-gateway/src/transfer/transfer.controller.ts#L473) |
| POST | `/v1/transfers/payment-requests/:publicReference/cancel` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:485](../../apps/api-gateway/src/transfer/transfer.controller.ts#L485) |
| GET | `/v1/transfers/me` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:497](../../apps/api-gateway/src/transfer/transfer.controller.ts#L497) |
| GET | `/v1/transfers/me/receipts` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:503](../../apps/api-gateway/src/transfer/transfer.controller.ts#L503) |
| GET | `/v1/transfers/me/receipts/:receiptId` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:509](../../apps/api-gateway/src/transfer/transfer.controller.ts#L509) |
| GET | `/v1/transfers/receipts/verify/:verificationCode` | Public() | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:519](../../apps/api-gateway/src/transfer/transfer.controller.ts#L519) |
| GET | `/v1/transfers/me/receipts/:receiptId/pdf` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:525](../../apps/api-gateway/src/transfer/transfer.controller.ts#L525) |
| GET | `/v1/transfers/me/:transferId` | RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:541](../../apps/api-gateway/src/transfer/transfer.controller.ts#L541) |
| GET | `/v1/transfers/:transferId/admin` | RequirePermissions(TRANSFER_PERMISSIONS.read, TRANSFER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:550](../../apps/api-gateway/src/transfer/transfer.controller.ts#L550) |
| GET | `/v1/transfers/audit` | RequirePermissions(TRANSFER_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:556](../../apps/api-gateway/src/transfer/transfer.controller.ts#L556) |
| GET | `/v1/transfers` | RequirePermissions(TRANSFER_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/transfer/transfer.controller.ts:562](../../apps/api-gateway/src/transfer/transfer.controller.ts#L562) |
| POST | `/v1/wallets/me` | RequireSelfPermissions(WALLET_PERMISSIONS.selfCreate) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:29](../../apps/api-gateway/src/wallet/wallet.controller.ts#L29) |
| GET | `/v1/wallets/me` | RequireSelfPermissions(WALLET_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:36](../../apps/api-gateway/src/wallet/wallet.controller.ts#L36) |
| GET | `/v1/wallets/me/:walletId` | RequireSelfPermissions(WALLET_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:43](../../apps/api-gateway/src/wallet/wallet.controller.ts#L43) |
| GET | `/v1/wallets/me/:walletId/balance` | RequireSelfPermissions(WALLET_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:53](../../apps/api-gateway/src/wallet/wallet.controller.ts#L53) |
| GET | `/v1/wallets/me/:walletId/history` | RequireSelfPermissions(WALLET_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:63](../../apps/api-gateway/src/wallet/wallet.controller.ts#L63) |
| GET | `/v1/wallets/me/:walletId/history/annotations` | RequireSelfPermissions(WALLET_PERMISSIONS.selfRead) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:73](../../apps/api-gateway/src/wallet/wallet.controller.ts#L73) |
| GET | `/v1/wallets` | RequirePermissions(WALLET_PERMISSIONS.read) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:84](../../apps/api-gateway/src/wallet/wallet.controller.ts#L84) |
| PATCH | `/v1/wallets/:walletId/status` | RequirePermissions(WALLET_PERMISSIONS.statusManage) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:91](../../apps/api-gateway/src/wallet/wallet.controller.ts#L91) |
| GET | `/v1/wallets/audit` | RequirePermissions(WALLET_PERMISSIONS.auditRead) | À tracer dans le service | [apps/api-gateway/src/wallet/wallet.controller.ts:102](../../apps/api-gateway/src/wallet/wallet.controller.ts#L102) |
