import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";

import { AgentModule } from "./agent/agent.module.js";
import { AddressModeModule } from "./address-mode/address-mode.module.js";
import { BudgetModule } from "./budget/budget.module.js";
import { CapabilityModule } from "./capability/capability.module.js";
import { CardsModule } from "./cards/cards.module.js";
import { validateEnvironment } from "./config/environment.js";
import { PrismaService } from "./database/prisma.service.js";
import { HealthController } from "./health/health.controller.js";
import { BigIntJsonInterceptor } from "./http/bigint-json.interceptor.js";
import { IdentityModule } from "./identity/identity.module.js";
import { JiniModule } from "./jini/jini.module.js";
import { LedgerModule } from "./ledger/ledger.module.js";
import { LoyaltyModule } from "./loyalty/loyalty.module.js";
import { KycModule } from "./kyc/kyc.module.js";
import { MansaPlusModule } from "./mansa-plus/mansa-plus.module.js";
import { MerchantModule } from "./merchant/merchant.module.js";
import { PaymentModule } from "./payment/payment.module.js";
import { PaymentConversationModule } from "./payment-conversation/payment-conversation.module.js";
import { PayModule } from "./pay/pay.module.js";
import { NotificationModule } from "./notification/notification.module.js";
import { ProfileModule } from "./profile/profile.module.js";
import { PrivacyModule } from "./privacy/privacy.module.js";
import { ProjectModule } from "./project/project.module.js";
import { RbacModule } from "./rbac/rbac.module.js";
import { AccessTokenGuard } from "./security/access-token.guard.js";
import { PermissionsGuard } from "./security/permissions.guard.js";
import { MfaGuard } from "./security/mfa.guard.js";
import { WalletModule } from "./wallet/wallet.module.js";
import { TransferModule } from "./transfer/transfer.module.js";
import { TransactionCategoryModule } from "./transaction-category/transaction-category.module.js";
import { TransactionNoteModule } from "./transaction-note/transaction-note.module.js";
import { TransactionTagModule } from "./transaction-tag/transaction-tag.module.js";
import { TontineModule } from "./tontine/tontine.module.js";
import { SupportModule } from "./support/support.module.js";
import { SubscriptionModule } from "./subscription/subscription.module.js";
import { SavingsModule } from "./savings/savings.module.js";
import { ServicesModule } from "./services/services.module.js";
import { FinancialDocumentModule } from "./financial-document/financial-document.module.js";
import { ClientSubscriptionModule } from "./client-subscription/client-subscription.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    ScheduleModule.forRoot(),
    AgentModule,
    AddressModeModule,
    BudgetModule,
    CapabilityModule,
    CardsModule,
    ClientSubscriptionModule,
    FinancialDocumentModule,
    IdentityModule,
    JiniModule,
    KycModule,
    LedgerModule,
    LoyaltyModule,
    MansaPlusModule,
    MerchantModule,
    NotificationModule,
    PaymentModule,
    PaymentConversationModule,
    PayModule,
    ProfileModule,
    PrivacyModule,
    ProjectModule,
    RbacModule,
    SupportModule,
    SubscriptionModule,
    SavingsModule,
    ServicesModule,
    TransferModule,
    TransactionCategoryModule,
    TransactionNoteModule,
    TransactionTagModule,
    TontineModule,
    WalletModule,
  ],
  controllers: [HealthController],
  providers: [
    PrismaService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: MfaGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: BigIntJsonInterceptor },
  ],
})
export class AppModule {}
