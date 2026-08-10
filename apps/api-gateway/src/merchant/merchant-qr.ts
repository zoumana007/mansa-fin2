import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export interface MerchantQrPayload {
  version: 1;
  qrReference: string;
  merchantReference: string;
  transactionReference: string;
  amount: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
  expiresAt: string;
  nonce: string;
}

const isMerchantQrPayload = (value: unknown): value is MerchantQrPayload => {
  if (typeof value !== "object" || value === null) return false;
  const payload = value as Record<string, unknown>;
  return (
    payload.version === 1 &&
    typeof payload.qrReference === "string" &&
    typeof payload.merchantReference === "string" &&
    typeof payload.transactionReference === "string" &&
    typeof payload.amount === "string" &&
    typeof payload.currencyCode === "string" &&
    typeof payload.countryCode === "string" &&
    typeof payload.environment === "string" &&
    typeof payload.expiresAt === "string" &&
    typeof payload.nonce === "string"
  );
};

export function signMerchantQr(payload: MerchantQrPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(`mansa-merchant-qr:v1:${encoded}`)
    .digest("base64url");
  return `mqr_${encoded}.${signature}`;
}

export function verifyMerchantQr(token: string, secret: string): MerchantQrPayload | null {
  if (!token.startsWith("mqr_")) return null;
  const [encoded, signature] = token.slice(4).split(".");
  if (encoded === undefined || signature === undefined) return null;
  const expected = createHmac("sha256", secret).update(`mansa-merchant-qr:v1:${encoded}`).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return isMerchantQrPayload(value) ? value : null;
  } catch {
    return null;
  }
}

export const hashMerchantQrNonce = (nonce: string): string =>
  createHash("sha256").update(nonce).digest("hex");
