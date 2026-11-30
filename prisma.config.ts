import "dotenv/config";

import { defineConfig } from "prisma/config";

const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL?.trim();

export default defineConfig({
  schema: "database/prisma/schema.prisma",
  migrations: {
    path: "database/prisma/migrations",
  },
  datasource: {
    // Validation and client generation do not connect to PostgreSQL. Database commands fail safely
    // until the environment provides a connection URL.
    url: process.env.DATABASE_URL ?? "",
    // Used only by Prisma commands that replay the migration history. This must always point to
    // an isolated database; Prisma resets it before use.
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});
