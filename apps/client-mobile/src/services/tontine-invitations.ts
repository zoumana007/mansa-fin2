export function tontineInvitationInput(handle: string, expiration: Date, now = Date.now()) {
  const recipientHandle = handle.trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_.-]{3,30}$/.test(recipientHandle))
    throw new Error("Renseignez un identifiant Mansa valide.");
  if (!Number.isFinite(expiration.getTime()) || expiration.getTime() <= now)
    throw new Error("Choisissez une expiration future.");
  return { recipientHandle, expiresAt: expiration.toISOString() };
}
