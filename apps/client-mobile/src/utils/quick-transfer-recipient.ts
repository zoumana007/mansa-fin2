export function quickTransferRecipient(input: string) {
  const trimmed = input.trim();
  if (!trimmed.startsWith("@") && /^\+?[\d\s().-]+$/.test(trimmed)) {
    const phone = trimmed.replace(/[\s().-]/g, "");
    if (/^\+?\d{7,15}$/.test(phone)) return { kind: "phone", value: phone } as const;
    return null;
  }
  const handle = trimmed.replace(/^@/, "").toLowerCase();
  return /^[a-z0-9_.-]{3,30}$/.test(handle) ? ({ kind: "handle", value: handle } as const) : null;
}
