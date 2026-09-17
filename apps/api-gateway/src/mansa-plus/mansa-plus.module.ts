import { Module } from "@nestjs/common";

import { CapabilityModule } from "../capability/capability.module.js";
import { MansaPlusController } from "./mansa-plus.controller.js";
import { MansaPlusService } from "./mansa-plus.service.js";

@Module({
  imports: [CapabilityModule],
  controllers: [MansaPlusController],
  providers: [MansaPlusService],
})
export class MansaPlusModule {}
