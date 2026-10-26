export interface AdminAccessContext {
  authenticated: boolean;
  mfaVerified: boolean;
  permissions: ReadonlySet<string>;
}

export function canAccessAdmin(context: AdminAccessContext): boolean {
  return context.authenticated && context.mfaVerified;
}

export function visibleAdminSections(context: AdminAccessContext): string[] {
  if (!canAccessAdmin(context)) return [];
  const sections = [
    ["Tableau de bord", "admin.dashboard.read"],
    ["Utilisateurs", "admin.users.read"],
    ["KYC", "kyc.read"],
    ["Incidents Tontine", "tontine.compliance.review"],
    ["Litiges Tontine", "tontine.admin.resolve_dispute"],
    ["Clôture Tontine", "tontine.completion.execute"],
    ["Annulation Tontine", "tontine.cancellation.execute"],
    ["Archivage Tontine", "tontine.archive.execute"],
    ["Support", "support.operator.read"],
    ["Rôles", "rbac.role.read"],
    ["Paiements", "payment.read"],
    ["Ledger", "ledger.account.read"],
    ["Réconciliation épargne", "ledger.audit.read"],
    ["Audit", "access.audit.read"],
    ["Tarification P2P", "transfer.pricing.manage"],
    ["Transferts", "transfer.audit.read"],
    ["Capacités Client", "capability.definition.read"],
    ["Modes d’adresse et cartes", "address_mode.read"],
    ["Mansa+ Content Studio", "mansa_plus.snapshot.read"],
    ["Gouvernance fidélité", "loyalty.program.read"],
    ["Émetteurs légaux", "subscription.legal_entity.read"],
    ["Avoirs d’abonnement", "subscription.credit_note.read"],
  ] as const;
  const visible: string[] = sections
    .filter(([, permission]) => context.permissions.has(permission))
    .map(([label]) => label);
  if (
    ["tontine.compliance.review", "tontine.fraud.review", "tontine.payout.reduced.execute"].some(
      (permission) => context.permissions.has(permission),
    )
  )
    visible.push("Versements réduits Tontine");
  return visible;
}
