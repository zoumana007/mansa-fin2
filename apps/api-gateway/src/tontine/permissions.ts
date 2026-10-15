export const TONTINE_PERMISSIONS = {
  cancellationExecute: "tontine.cancellation.execute",
  archiveExecute: "tontine.archive.execute",
  completionConfigure: "tontine.completion.configure",
  completionExecute: "tontine.completion.execute",
  disputeResolve: "tontine.admin.resolve_dispute",
  complianceReview: "tontine.compliance.review",
  fraudReview: "tontine.fraud.review",
  refundExecute: "tontine.refund.execute",
  refundAutomaticExecute: "tontine.refund.automatic.execute",
  deferredRoundApply: "tontine.round.replan.apply",
  reducedPayoutExecute: "tontine.payout.reduced.execute",
} as const;
