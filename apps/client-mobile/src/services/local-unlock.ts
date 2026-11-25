interface LocalBiometrics {
  hasHardwareAsync(): Promise<boolean>;
  isEnrolledAsync(): Promise<boolean>;
  authenticateAsync(): Promise<{ success: boolean }>;
}

export function shouldLockClient(nextState: string) {
  // Native permission sheets and biometric prompts can temporarily report "inactive".
  return nextState === "background";
}

export async function checkLocalUnlock(biometrics: LocalBiometrics) {
  try {
    const [hardware, enrolled] = await Promise.all([
      biometrics.hasHardwareAsync(),
      biometrics.isEnrolledAsync(),
    ]);
    if (!hardware || !enrolled) return "unavailable" as const;
    return (await biometrics.authenticateAsync()).success ? "unlocked" : "denied";
  } catch {
    return "unavailable";
  }
}
