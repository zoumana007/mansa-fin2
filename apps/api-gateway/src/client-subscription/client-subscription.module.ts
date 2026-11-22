import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { ClientSubscriptionController } from "./client-subscription.controller.js";
import { ClientSubscriptionService } from "./client-subscription.service.js";

@Module({
  controllers: [ClientSubscriptionController],
  providers: [ClientSubscriptionService, PrismaService],
})
export class ClientSubscriptionModule {}
