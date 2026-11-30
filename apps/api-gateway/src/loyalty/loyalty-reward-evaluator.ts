export interface RewardEvaluationContext {
  amount: bigint;
  countryCode: string;
  currency: string;
  occurredAt: Date;
  paymentType: string;
  channel: string;
  isRefunded: boolean;
}

export interface RewardConditions {
  channels?: string[];
  countries?: string[];
  currencies?: string[];
  excludeRefunded?: boolean;
  maximumAmount?: string;
  minimumAmount?: string;
  paymentTypes?: string[];
}

export interface RewardFormula {
  kind: "FIXED_POINTS" | "POINTS_PER_AMOUNT";
  /** positive whole points for a fixed reward */
  points?: string;
  /** positive whole points earned per divisor monetary minor units */
  pointsPerDivisor?: string;
  /** positive whole monetary minor units */
  divisor?: string;
}

export interface RewardEvaluation {
  eligible: boolean;
  reason: string | null;
  points: bigint;
}

function parsePositiveInteger(value: string | undefined, label: string) {
  if (value === undefined || !/^[1-9][0-9]*$/.test(value))
    throw new Error(`${label} must be a positive whole-number string`);
  return BigInt(value);
}

function includes(values: string[] | undefined, value: string) {
  return values === undefined || values.includes(value);
}

/**
 * Deterministic, side-effect-free rule evaluation. The caller owns persistence,
 * idempotency and policy checks. Amounts are bigint minor units to preserve money
 * precision; only the result is a non-monetary number of points.
 */
export function evaluateRewardRule(
  context: RewardEvaluationContext,
  conditions: RewardConditions,
  formula: RewardFormula,
  maximumPoints?: bigint | null,
): RewardEvaluation {
  if (context.amount <= 0n) return { eligible: false, reason: "non_positive_amount", points: 0n };
  if (conditions.excludeRefunded === true && context.isRefunded)
    return { eligible: false, reason: "refunded", points: 0n };
  if (!includes(conditions.countries, context.countryCode))
    return { eligible: false, reason: "country", points: 0n };
  if (!includes(conditions.currencies, context.currency))
    return { eligible: false, reason: "currency", points: 0n };
  if (!includes(conditions.channels, context.channel))
    return { eligible: false, reason: "channel", points: 0n };
  if (!includes(conditions.paymentTypes, context.paymentType))
    return { eligible: false, reason: "payment_type", points: 0n };

  const minimum =
    conditions.minimumAmount === undefined
      ? null
      : parsePositiveInteger(conditions.minimumAmount, "minimumAmount");
  const maximum =
    conditions.maximumAmount === undefined
      ? null
      : parsePositiveInteger(conditions.maximumAmount, "maximumAmount");
  if (minimum !== null && context.amount < minimum)
    return { eligible: false, reason: "minimum_amount", points: 0n };
  if (maximum !== null && context.amount > maximum)
    return { eligible: false, reason: "maximum_amount", points: 0n };

  let points: bigint;
  if (formula.kind === "FIXED_POINTS") {
    points = parsePositiveInteger(formula.points, "points");
  } else {
    const divisor = parsePositiveInteger(formula.divisor, "divisor");
    points =
      (context.amount / divisor) *
      parsePositiveInteger(formula.pointsPerDivisor, "pointsPerDivisor");
  }
  if (maximumPoints !== null && maximumPoints !== undefined && maximumPoints < 0n)
    throw new Error("maximumPoints cannot be negative");
  if (maximumPoints !== null && maximumPoints !== undefined && points > maximumPoints)
    points = maximumPoints;
  return { eligible: points > 0n, reason: points > 0n ? null : "below_divisor", points };
}
