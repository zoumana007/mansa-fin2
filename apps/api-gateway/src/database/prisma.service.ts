import { Injectable } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client.js";
import type { Environment } from "../config/environment.js";
import { withUtcPostgresSessionUrl } from "./postgres-session.js";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Environment, true>) {
    const adapter = new PrismaPg({
      connectionString: withUtcPostgresSessionUrl(
        config.get("DATABASE_URL", { infer: true }),
        process.env.PGOPTIONS ?? "",
      ),
    });
    super({ adapter });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
