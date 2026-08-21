import { PaymentRequestStatus } from "../generated/prisma/enums.js";

const transitions: Readonly<Record<PaymentRequestStatus, readonly PaymentRequestStatus[]>> = {
  [PaymentRequestStatus.CREATED]: [
    PaymentRequestStatus.ROUTING,
    PaymentRequestStatus.CANCELLED,
    PaymentRequestStatus.EXPIRED,
  ],
  [PaymentRequestStatus.ROUTING]: [
    PaymentRequestStatus.SENT_TO_TERMINAL,
    PaymentRequestStatus.CANCELLED,
    PaymentRequestStatus.EXPIRED,
    PaymentRequestStatus.UNKNOWN,
  ],
  [PaymentRequestStatus.SENT_TO_TERMINAL]: [
    PaymentRequestStatus.WAITING_FOR_CUSTOMER,
    PaymentRequestStatus.AUTHORIZING,
    PaymentRequestStatus.CANCELLED,
    PaymentRequestStatus.EXPIRED,
    PaymentRequestStatus.UNKNOWN,
  ],
  [PaymentRequestStatus.WAITING_FOR_CUSTOMER]: [
    PaymentRequestStatus.AUTHORIZING,
    PaymentRequestStatus.CANCELLED,
    PaymentRequestStatus.EXPIRED,
    PaymentRequestStatus.UNKNOWN,
  ],
  [PaymentRequestStatus.AUTHORIZING]: [
    PaymentRequestStatus.PENDING,
    PaymentRequestStatus.SUCCEEDED,
    PaymentRequestStatus.DECLINED,
    PaymentRequestStatus.UNKNOWN,
  ],
  [PaymentRequestStatus.PENDING]: [
    PaymentRequestStatus.SUCCEEDED,
    PaymentRequestStatus.DECLINED,
    PaymentRequestStatus.REVERSED,
    PaymentRequestStatus.UNKNOWN,
  ],
  [PaymentRequestStatus.SUCCEEDED]: [
    PaymentRequestStatus.REVERSED,
    PaymentRequestStatus.REFUNDED,
    PaymentRequestStatus.PARTIALLY_REFUNDED,
  ],
  [PaymentRequestStatus.PARTIALLY_REFUNDED]: [PaymentRequestStatus.REFUNDED],
  [PaymentRequestStatus.UNKNOWN]: [
    PaymentRequestStatus.PENDING,
    PaymentRequestStatus.SUCCEEDED,
    PaymentRequestStatus.DECLINED,
    PaymentRequestStatus.REVERSED,
  ],
  [PaymentRequestStatus.DECLINED]: [],
  [PaymentRequestStatus.CANCELLED]: [],
  [PaymentRequestStatus.EXPIRED]: [],
  [PaymentRequestStatus.REVERSED]: [],
  [PaymentRequestStatus.REFUNDED]: [],
};

export function canTransitionPaymentRequest(
  from: PaymentRequestStatus,
  to: PaymentRequestStatus,
): boolean {
  return transitions[from].includes(to);
}
