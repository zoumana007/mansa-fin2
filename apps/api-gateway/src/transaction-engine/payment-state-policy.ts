import { PaymentStatus } from "../generated/prisma/enums.js";

const paymentTransitions: Readonly<Record<PaymentStatus, readonly PaymentStatus[]>> = {
  [PaymentStatus.INITIATED]: [PaymentStatus.PROCESSING],
  [PaymentStatus.PROCESSING]: [PaymentStatus.COMPLETED, PaymentStatus.FAILED],
  [PaymentStatus.COMPLETED]: [PaymentStatus.REVERSED],
  [PaymentStatus.FAILED]: [],
  [PaymentStatus.CANCELLED]: [],
  [PaymentStatus.REVERSED]: [],
  // Resolution only records an authoritative provider/reconciliation outcome;
  // it must never initiate a second financial attempt.
  [PaymentStatus.UNKNOWN]: [PaymentStatus.COMPLETED, PaymentStatus.FAILED, PaymentStatus.REVERSED],
};

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return paymentTransitions[from].includes(to);
}
