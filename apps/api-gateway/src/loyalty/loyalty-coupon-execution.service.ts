import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";

/** Internal-only coupon consumption. A client cannot mark a coupon redeemed. */
@Injectable()
export class LoyaltyCouponExecutionService {
  constructor(private readonly prisma: PrismaService) {}

  async redeemForCompletedPayment(couponCode: string, programId: string, paymentId: string) {
    return this.prisma.$transaction(
      async (database) => {
        const payment = await database.payment.findUnique({
          where: { id: paymentId },
          select: {
            id: true,
            initiatedByUserId: true,
            status: true,
            ledgerTransaction: { select: { status: true } },
          },
        });
        if (payment === null) throw new NotFoundException("Payment not found");
        if (payment.status !== "COMPLETED" || payment.ledgerTransaction?.status !== "POSTED")
          throw new ConflictException("Only a completed, posted payment can consume a coupon");
        const coupon = await database.loyaltyCoupon.findFirst({
          where: { code: couponCode.trim().toUpperCase(), programId },
          include: { campaign: true },
        });
        if (coupon === null) throw new NotFoundException("Coupon not found");
        if (coupon.holderUserId !== null && coupon.holderUserId !== payment.initiatedByUserId)
          throw new ConflictException("Coupon belongs to another user");
        const now = new Date();
        if (
          (coupon.campaign !== null && coupon.campaign.status !== "ACTIVE") ||
          (coupon.validFrom !== null && coupon.validFrom > now) ||
          (coupon.validUntil !== null && coupon.validUntil <= now)
        )
          throw new ConflictException("Coupon is unavailable");
        const existing = await database.loyaltyCouponRedemption.findUnique({
          where: { couponId_sourceReference: { couponId: coupon.id, sourceReference: payment.id } },
        });
        if (existing !== null)
          return { couponId: coupon.id, redemptionId: existing.id, replayed: true };
        const reserved = await database.$queryRaw<{ id: string }[]>(
          Prisma.sql`UPDATE "loyalty_coupons" SET "consumed_uses" = "consumed_uses" + 1, "status" = CASE WHEN "consumed_uses" + 1 = "maximum_uses" THEN 'REDEEMED'::"LoyaltyCouponStatus" ELSE "status" END, "updated_at" = CURRENT_TIMESTAMP WHERE "id" = ${coupon.id} AND "status" = 'ACTIVE'::"LoyaltyCouponStatus" AND "consumed_uses" < "maximum_uses" RETURNING "id"`,
        );
        if (reserved.length !== 1)
          throw new ConflictException("Coupon is exhausted or unavailable");
        const redemption = await database.loyaltyCouponRedemption.create({
          data: {
            couponId: coupon.id,
            sourceReference: payment.id,
            userId: payment.initiatedByUserId,
          },
        });
        await database.loyaltyAudit.create({
          data: {
            action: "loyalty.coupon.redeemed",
            programId,
            details: { couponId: coupon.id, paymentId },
          },
        });
        return { couponId: coupon.id, redemptionId: redemption.id, replayed: false };
      },
      { isolationLevel: "Serializable" },
    );
  }
}
