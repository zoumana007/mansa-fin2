import { normalizeMerchantQrPayload } from "./qr-payment";

export interface PendingQrPayment {
  command: {
    payerWalletId: string;
    qrPayload: string;
    idempotencyKey: string;
    description: string;
  };
  amount: string;
  currencyCode: string;
}

export function matchesPendingQr(stored: PendingQrPayment, expected: PendingQrPayment): boolean {
  return (
    stored.command.payerWalletId === expected.command.payerWalletId &&
    stored.command.idempotencyKey === expected.command.idempotencyKey &&
    stored.command.qrPayload === expected.command.qrPayload &&
    stored.command.description === expected.command.description &&
    stored.amount === expected.amount &&
    stored.currencyCode === expected.currencyCode
  );
}

export function parsePendingQr(raw: string | null, wallet: string): PendingQrPayment | null {
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    value.version !== 1 ||
    !("command" in value) ||
    typeof value.command !== "object" ||
    value.command === null ||
    !("amount" in value) ||
    typeof value.amount !== "string" ||
    !/^[1-9]\d{0,38}$/.test(value.amount) ||
    !("currencyCode" in value) ||
    typeof value.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(value.currencyCode)
  )
    throw new Error("Demande QR locale invalide.");
  const command = value.command;
  if (
    !("payerWalletId" in command) ||
    command.payerWalletId !== wallet ||
    !("qrPayload" in command) ||
    typeof command.qrPayload !== "string" ||
    normalizeMerchantQrPayload(command.qrPayload) !== command.qrPayload ||
    !("idempotencyKey" in command) ||
    typeof command.idempotencyKey !== "string" ||
    !/^client-qr-[a-z0-9-]{1,80}$/.test(command.idempotencyKey) ||
    !("description" in command) ||
    typeof command.description !== "string" ||
    command.description.length > 500
  )
    throw new Error("Demande QR locale invalide.");
  return {
    command: {
      payerWalletId: wallet,
      qrPayload: command.qrPayload,
      idempotencyKey: command.idempotencyKey,
      description: command.description,
    },
    amount: value.amount,
    currencyCode: value.currencyCode,
  };
}
