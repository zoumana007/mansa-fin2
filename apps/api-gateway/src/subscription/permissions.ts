export const SUBSCRIPTION_PERMISSIONS = {
  planCreate: "subscription.plan.create",
  planPublish: "subscription.plan.publish",
  planRead: "subscription.plan.read",
  planVersion: "subscription.plan.version",
  invoiceIssue: "subscription.invoice.issue",
  creditNoteCreate: "subscription.credit_note.create",
  creditNoteRead: "subscription.credit_note.read",
  legalEntityRead: "subscription.legal_entity.read",
  legalEntityWrite: "subscription.legal_entity.write",
  reportRead: "subscription.report.read",
} as const;
