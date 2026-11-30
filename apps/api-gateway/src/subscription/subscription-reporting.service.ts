import { Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

/** Read-only operational reporting. It never derives or writes accounting data. */
@Injectable()
export class SubscriptionReportingService {
  constructor(private readonly prisma: PrismaService) {}

  async summary() {
    const [subscriptionsByStatus, invoicesByStatus, plans] = await Promise.all([
      this.prisma.subscription.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.subscriptionInvoice.groupBy({
        by: ["status", "currencyCode"],
        _count: { _all: true },
        _sum: { totalAmount: true, taxAmount: true },
      }),
      this.prisma.subscriptionPlan.count(),
    ]);
    return { plans, subscriptionsByStatus, invoicesByStatus };
  }
}
