export const AGENT_PERMISSIONS = {
  read: "agent.read",
  manage: "agent.manage",
  selfFloatRead: "agent.float.read",
  auditRead: "agent.audit.read",
  cashRegisterOpen: "agent.cash_register.open",
  cashRegisterClose: "agent.cash_register.close",
  cashRegisterDeclare: "agent.cash_register.declare",
  depositCreate: "agent.deposit.create",
  transactionRead: "agent.transaction.read",
  withdrawalAuthorize: "agent.withdrawal.authorize",
  withdrawalCreate: "agent.withdrawal.create",
  feeRuleRead: "agent.fee_rule.read",
  feeRuleManage: "agent.fee_rule.manage",
  feeQuote: "agent.fee.quote",
  receiptRead: "agent.receipt.read",
  limitRuleRead: "limits.policy.read",
  limitRuleManage: "limits.policy.create",
  limitRuleApprove: "limits.policy.approve",
} as const;

export const AGENT_ENTITLEMENTS = {
  access: "agent.access",
} as const;
