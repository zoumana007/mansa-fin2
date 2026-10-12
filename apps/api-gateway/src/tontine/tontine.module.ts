import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationModule } from "../notification/notification.module.js";
import { LedgerModule } from "../ledger/ledger.module.js";
import { TontineController } from "./tontine.controller.js";
import { TontineRefundSettlementController } from "./tontine-refund-settlement.controller.js";
import { TontineRefundReceiptController } from "./tontine-refund-receipt.controller.js";
import { TontineRefundProcessor } from "./tontine-refund.processor.js";
import { TontineRoundReplanController } from "./tontine-round-replan.controller.js";
import { TontineRoundReplanService } from "./tontine-round-replan.service.js";
import { TontineDeferredRoundService } from "./tontine-deferred-round.service.js";
import { TontineDeferredRoundController } from "./tontine-deferred-round.controller.js";
import { TontineContributionProcessor } from "./tontine-contribution.processor.js";
import { TontineDecisionProcessor } from "./tontine-decision.processor.js";
import { TontineInvitationProcessor } from "./tontine-invitation.processor.js";
import { TontineService } from "./tontine.service.js";
import { TontinePayoutService } from "./tontine-payout.service.js";
import { TontineRefundService } from "./tontine-refund.service.js";
import { TontineRefundSettlementService } from "./tontine-refund-settlement.service.js";
import { TontineDocumentStorageService } from "./tontine-document-storage.service.js";
import { TontineIncidentDocumentService } from "./tontine-incident-document.service.js";

@Module({
  imports: [NotificationModule, LedgerModule],
  controllers: [TontineController, TontineRefundSettlementController, TontineRefundReceiptController, TontineRoundReplanController, TontineDeferredRoundController],
  providers: [PrismaService, TontineService, TontinePayoutService, TontineRefundService, TontineRefundSettlementService, TontineRefundProcessor, TontineRoundReplanService, TontineDeferredRoundService, TontineDocumentStorageService, TontineIncidentDocumentService, TontineContributionProcessor, TontineDecisionProcessor, TontineInvitationProcessor],
})
export class TontineModule {}
