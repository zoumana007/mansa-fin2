import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";

/** Trusted internal producer. Network delivery/signing belongs to a connector. */
@Injectable()
export class SubscriptionWebhookOutboxService {
  constructor(private readonly prisma: PrismaService) {}

  async enqueue(input: {
    ownerType: string;
    ownerReference: string;
    eventType: string;
    subjectReference: string;
    idempotencyKey: string;
    payload: object;
    occurredAt?: Date;
  }) {
    return this.prisma.$transaction(async (database) => {
      const existing = await database.subscriptionWebhookEvent.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing !== null) return existing;
      const event = await database.subscriptionWebhookEvent.create({
        data: {
          publicReference: `subwe_${randomUUID().replaceAll("-", "")}`,
          eventType: input.eventType,
          subjectReference: input.subjectReference,
          idempotencyKey: input.idempotencyKey,
          payload: input.payload,
          occurredAt: input.occurredAt ?? new Date(),
        },
      });
      const endpoints = await database.subscriptionWebhookEndpoint.findMany({
        where: {
          ownerType: input.ownerType,
          ownerReference: input.ownerReference,
          status: "ACTIVE",
        },
        select: { id: true, eventTypes: true },
      });
      const matching = endpoints.filter(
        ({ eventTypes }) => Array.isArray(eventTypes) && eventTypes.includes(input.eventType),
      );
      if (matching.length > 0)
        await database.subscriptionWebhookDelivery.createMany({
          data: matching.map((endpoint) => ({ endpointId: endpoint.id, eventId: event.id })),
        });
      return event;
    });
  }
}
