export function paymentReceiptFixture() {
  return {
    kind: "PAYMENT" as const,
    value: {
      id: "11111111-1111-4111-8111-111111111111",
      reference: "rec_demo_payment",
      paymentReference: "pay_demo_001",
      paymentType: "QR",
      paymentStatus: "COMPLETED",
      merchant: { reference: "merchant_demo", tradeName: "Commerce de démonstration" },
      payerMasked: "A. C.",
      amount: "12500",
      feeAmount: "100",
      totalAmount: "12600",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
      status: "ISSUED",
      issuedAt: new Date("2026-10-21T14:08:00.000Z"),
      verificationPayload: `mansa://payment-receipts/verify/${"a".repeat(43)}`,
      supportReference: "rec_demo_payment",
    },
  };
}
export function transferReceiptFixture() {
  return {
    kind: "TRANSFER" as const,
    value: {
      id: "22222222-2222-4222-8222-222222222222",
      reference: "rec_demo_transfer",
      transferReference: "tra_demo_001",
      transferStatus: "COMPLETED",
      completedAt: new Date("2026-10-21T14:07:59.000Z"),
      message: "Participation aux dépenses",
      senderMasked: "A. C.",
      recipientMasked: "M. D.",
      recipientHandle: "mansa.demo",
      amount: "20000",
      feeAmount: "100",
      taxAmount: "50",
      totalAmount: "20150",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
      status: "ISSUED",
      issuedAt: new Date("2026-10-21T14:08:00.000Z"),
      verificationPayload: `mansa://transfer-receipts/verify/${"b".repeat(43)}`,
      supportReference: "rec_demo_transfer",
    },
  };
}
