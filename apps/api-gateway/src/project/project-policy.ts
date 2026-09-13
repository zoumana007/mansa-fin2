export function canTransitionProject(
  from: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED",
  to: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED",
): boolean {
  if (from === to) return false;
  if (from === "DRAFT") return to === "ACTIVE" || to === "CANCELLED" || to === "ARCHIVED";
  if (from === "ACTIVE") return to === "PAUSED" || to === "COMPLETED" || to === "CANCELLED";
  if (from === "PAUSED") return to === "ACTIVE" || to === "CANCELLED" || to === "ARCHIVED";
  return to === "ARCHIVED";
}
