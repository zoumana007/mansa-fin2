export interface SubscriptionCouponDiscount {
  discountType: "FIXED_AMOUNT" | "PERCENTAGE";
  discountValue: bigint;
}

/**
 * Computes a bounded discount in minor currency units. A coupon can never
 * create a negative invoice subtotal; tax is calculated afterwards on the
 * discounted amount using the plan's existing tax policy.
 */
export function calculateSubscriptionCouponDiscount(
  amount: bigint,
  coupon: SubscriptionCouponDiscount,
) {
  if (amount < 0n) throw new Error("Coupon base amount cannot be negative");
  if (coupon.discountValue < 0n) throw new Error("Coupon discount cannot be negative");
  const discount =
    coupon.discountType === "FIXED_AMOUNT"
      ? coupon.discountValue
      : (amount * coupon.discountValue) / 10_000n;
  if (coupon.discountType === "PERCENTAGE" && coupon.discountValue > 10_000n)
    throw new Error("Coupon percentage exceeds 100 percent");
  const appliedDiscount = discount > amount ? amount : discount;
  return { appliedDiscount, discountedAmount: amount - appliedDiscount };
}

export function couponCanApplyForCycle(input: {
  duration: "ONCE" | "REPEATING" | "FOREVER";
  durationCycles: number | null;
  appliedCycles: number;
  validFrom: Date | null;
  validUntil: Date | null;
  now: Date;
}) {
  if (input.validFrom !== null && input.validFrom > input.now) return false;
  if (input.validUntil !== null && input.validUntil < input.now) return false;
  if (input.duration === "ONCE") return input.appliedCycles === 0;
  if (input.duration === "FOREVER") return true;
  return input.durationCycles !== null && input.appliedCycles < input.durationCycles;
}
