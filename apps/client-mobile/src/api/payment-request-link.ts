const linkPrefix = "mansa://request/";
const referencePattern = /^cpr_[a-f0-9]{32}$/;

export interface SharedRequestEntry {
  id: number;
  reference: string;
}

export function parseIncomingPaymentRequestUrl(url: string) {
  return url.startsWith(linkPrefix) ? parsePaymentRequestLink(url) : null;
}

export function parsePaymentRequestLink(value: string) {
  const text = value.trim();
  const reference = text.startsWith(linkPrefix) ? text.slice(linkPrefix.length) : text;
  return referencePattern.test(reference) ? reference : null;
}

export function paymentRequestLink(reference: string) {
  return referencePattern.test(reference) ? `${linkPrefix}${reference}` : null;
}
