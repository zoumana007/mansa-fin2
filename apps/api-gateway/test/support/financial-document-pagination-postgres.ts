import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import { FinancialDocumentService } from "../../src/financial-document/financial-document.service.js";
import type { PrismaService } from "../../src/database/prisma.service.js";

const url = process.env.DOCUMENT_PAGINATION_TEST_URL;
if (!url) throw Error("Isolated test URL required");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  // Minimal isolated table: exercise actual Prisma ordering/cursors, not unrelated relations.
  const service = new FinancialDocumentService({
    financialDocument: {
      findFirst: (args: { where: { id: string; userId: string } }) =>
        prisma.financialDocument.findFirst({ where: args.where, select: { id: true } }),
      findMany: (args: Parameters<typeof prisma.financialDocument.findMany>[0]) =>
        prisma.financialDocument.findMany({ ...args, select: { id: true, createdAt: true } }),
    },
  } as unknown as PrismaService);
  const owner = "22222222-2222-4222-8222-222222222222";
  const expected = await prisma.financialDocument.findMany({
    where: { userId: owner },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  const seen: string[] = [];
  let cursor: string | undefined;
  for (let count = 0; count < 4; count++) {
    const page = await service.listSelfPage(owner, cursor);
    seen.push(...page.documents.map((d) => d.id));
    if (page.nextCursor === null) break;
    cursor = page.nextCursor;
  }
  assert.deepEqual(
    seen,
    expected.map((d) => d.id),
  );
  assert.equal(new Set(seen).size, 137);
  await assert.rejects(service.listSelfPage(owner, "99999999-9999-4999-8999-999999999999"));
} finally {
  await prisma.$disconnect();
}
