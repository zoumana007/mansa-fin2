import { Controller, Get, Header, Param, ParseUUIDPipe } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import { LEDGER_PERMISSIONS } from "../ledger/permissions.js";
import { SavingsReconciliationService } from "./savings-reconciliation.service.js";

@ApiTags("savings-internal")
@Controller("v1/admin/savings/reconciliation")
@RequireMfa()
@RequirePermissions(LEDGER_PERMISSIONS.auditRead)
export class SavingsReconciliationController {
  constructor(private readonly reconciliation: SavingsReconciliationService) {}

  @Get("withdrawals/:requestId")
  @Header("Cache-Control", "private, no-store")
  withdrawal(@Param("requestId", new ParseUUIDPipe()) id: string) {
    return this.reconciliation.withdrawal(id);
  }

  @Get("rule-runs/:runId")
  @Header("Cache-Control", "private, no-store")
  ruleRun(@Param("runId", new ParseUUIDPipe()) id: string) {
    return this.reconciliation.ruleRun(id);
  }
}
