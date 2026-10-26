import type { ClientSavingsVault } from "../api/savings";

/** Missing server role fails closed; it is never inferred from a local wallet or a UUID. */
export function savingsVaultAccess(vault: ClientSavingsVault) {
  const owner = vault.accessRole === "OWNER";
  const contributor = vault.accessRole === "CONTRIBUTOR" && vault.visibility === "SHARED";
  return {
    owner,
    canFund: vault.status === "ACTIVE" && (owner || contributor),
    canWithdraw:
      vault.status === "ACTIVE" &&
      (owner || (contributor && vault.withdrawalPolicy === "OWNER_APPROVAL")),
    label: owner
      ? "Votre coffre"
      : contributor
        ? "Coffre partagé · Contributeur"
        : vault.accessRole === "VIEWER"
          ? "Coffre partagé · Lecture seule"
          : "Droits à actualiser",
  };
}
