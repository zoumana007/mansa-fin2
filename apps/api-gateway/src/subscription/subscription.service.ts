import { Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

/**
 * Read model for the client subscription surface.  Mutation and billing stay
 * deliberately absent until plan governance and payment mandates are wired.
 */
@Injectable()
export class SubscriptionService {
  constructor(private readonly prisma: PrismaService) {}

  listForSubscriber(userId: string) {
    return this.prisma.subscription.findMany({
      where: { subscriberUserId: userId },
      include: {
        planVersion: { include: { plan: { select: { publicReference: true, name: true } } } },
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { publicReference: true, status: true, totalAmount: true, currencyCode: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getForSubscriber(userId: string, publicReference: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { subscriberUserId: userId, publicReference },
      include: {
        planVersion: { include: { plan: { select: { publicReference: true, name: true } } } },
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            publicReference: true,
            status: true,
            subtotalAmount: true,
            taxAmount: true,
            totalAmount: true,
            currencyCode: true,
            issuedAt: true,
            dueAt: true,
            periodStart: true,
            periodEnd: true,
          },
        },
      },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    return subscription;
  }
}
