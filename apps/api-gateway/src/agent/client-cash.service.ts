import { Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { AgentService } from "./agent.service.js";
import type { ClientCashFeeQuoteDto } from "./dto/client-cash.dto.js";

@Injectable()
export class ClientCashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly agents: AgentService,
  ) {}

  private async resolveOwnedWallet(userId: string, walletId: string) {
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerType: "USER", ownerUserId: userId, status: "ACTIVE" },
      select: {
        id: true,
        countryCode: true,
        currencyCode: true,
        environment: true,
        status: true,
      },
    });
    if (wallet === null) throw new NotFoundException("Client wallet not found");
    return wallet;
  }

  async listVisibleAgents(userId: string, walletId: string) {
    const wallet = await this.resolveOwnedWallet(userId, walletId);
    const agents = await this.prisma.cashAgent.findMany({
      where: {
        status: "ACTIVE",
        countryCode: wallet.countryCode,
        environment: wallet.environment,
      },
      select: {
        publicReference: true,
        type: true,
        status: true,
        countryCode: true,
        activatedAt: true,
      },
      orderBy: [{ activatedAt: "desc" }],
      take: 100,
    });

    return {
      wallet: {
        id: wallet.id,
        countryCode: wallet.countryCode,
        currencyCode: wallet.currencyCode,
        environment: wallet.environment,
      },
      agents: agents.map((agent) => ({
        publicReference: agent.publicReference,
        type: agent.type,
        status: agent.status,
        countryCode: agent.countryCode,
        activatedAt: agent.activatedAt,
        displayName: null,
        address: null,
        city: null,
        coordinates: null,
      })),
      locationDataAvailable: false,
    };
  }

  async quoteFee(userId: string, input: ClientCashFeeQuoteDto) {
    const wallet = await this.resolveOwnedWallet(userId, input.walletId);
    const quote = await this.agents.quoteFee({
      operationType: input.operationType,
      amount: input.amount,
      countryCode: wallet.countryCode,
      currencyCode: wallet.currencyCode,
      environment: wallet.environment,
    });

    return {
      operationType: quote.operationType,
      currencyCode: quote.currencyCode,
      amount: quote.amount,
      feeAmount: quote.feeAmount,
      totalCustomerDebit: quote.totalCustomerDebit,
      ruleVersion: quote.ruleVersion,
      effectiveFrom: quote.effectiveFrom,
      effectiveTo: quote.effectiveTo,
    };
  }
}
