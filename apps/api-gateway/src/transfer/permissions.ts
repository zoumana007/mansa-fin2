export const TRANSFER_PERMISSIONS = {
  selfCreate: "transfer.self.create",
  selfRead: "transfer.self.read",
  read: "transfer.read",
  auditRead: "transfer.audit.read",
  reviewManage: "transfer.review.manage",
  reportRead: "transfer.beneficiary-report.read",
  reportManage: "transfer.beneficiary-report.manage",
  pricingManage: "transfer.pricing.manage",
  requestExpiryManage: "transfer.request-expiry.manage",
  scheduledRetryManage: "transfer.scheduled-retry.manage",
  scheduledReconciliationManage: "transfer.scheduled-reconciliation.manage",
} as const;
