export const MERCHANT_PERMISSIONS = {
  selfCreate: "merchant.self.create",
  selfRead: "merchant.self.read",
  identityRead: "merchant.identity.read",
  read: "merchant.read",
  manage: "merchant.manage",
  kybReview: "merchant.kyb.review",
  auditRead: "merchant.audit.read",
  qrCreate: "merchant.qr.create",
  qrResolve: "merchant.qr.resolve",
  qrRead: "merchant.qr.read",
  qrCancel: "merchant.qr.cancel",
} as const;
