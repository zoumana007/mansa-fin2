import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { FinancialDocumentService } from "../src/financial-document/financial-document.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import { FinancialDocumentController } from "../src/financial-document/financial-document.controller.js";
import { AUTHENTICATED_ONLY_KEY } from "../src/security/access.decorators.js";
import type { AuthenticatedRequest } from "../src/security/authenticated-request.js";

const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const rows = Array.from({ length: 137 }, (_, n) => ({
  id: id(n),
  createdAt: new Date("2026-10-01Z"),
  userId: "owner",
}));

void test("keyset pagination traverses more than 100 equal-date documents without gaps or duplicates", async () => {
  const service = new FinancialDocumentService({
    financialDocument: {
      findFirst: ({ where }: { where: { id: string; userId: string } }) =>
        Promise.resolve(rows.find((r) => r.id === where.id && r.userId === where.userId) ?? null),
      findMany: (query: {
        where: { userId: string };
        cursor?: { id: string };
        skip?: number;
        take: number;
        orderBy: unknown;
        select: unknown;
      }) => {
        assert.equal(query.take, 51);
        assert.deepEqual(query.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
        assert.ok(!JSON.stringify(query.select).includes("sourceSnapshot"));
        assert.equal(query.skip, query.cursor === undefined ? undefined : 1);
        const ordered = rows
          .filter((r) => r.userId === query.where.userId)
          .sort((a, b) => b.id.localeCompare(a.id));
        const start =
          query.cursor === undefined ? 0 : ordered.findIndex((r) => r.id === query.cursor?.id) + 1;
        return Promise.resolve(ordered.slice(start, start + query.take));
      },
    },
  } as unknown as PrismaService);
  const seen: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 3; page++) {
    const result = await service.listSelfPage("owner", cursor);
    seen.push(...result.documents.map((r) => r.id));
    assert.equal(result.documents.length, page < 2 ? 50 : 37);
    cursor = result.nextCursor ?? undefined;
  }
  assert.equal(cursor, undefined);
  assert.equal(new Set(seen).size, 137);
  assert.deepEqual(seen, rows.map((r) => r.id).reverse());
  assert.deepEqual(await service.listSelfPage("other"), { documents: [], nextCursor: null });
  await assert.rejects(service.listSelfPage("other", id(80)), /cursor unavailable/);
});

void test("invalid, missing and foreign cursors cannot start a page read", async () => {
  let lookups = 0,
    lists = 0;
  const service = new FinancialDocumentService({
    financialDocument: {
      findFirst: ({ where }: { where: { userId: string } }) => {
        lookups++;
        assert.equal(where.userId, "owner");
        return Promise.resolve(null);
      },
      findMany: () => {
        lists++;
        return Promise.resolve([]);
      },
    },
  } as unknown as PrismaService);
  for (const cursor of ["", "../private", "x".repeat(10000), [id(1)], null])
    await assert.rejects(
      service.listSelfPage("owner", cursor as string),
      /Invalid document cursor/,
    );
  assert.equal(lookups, 0);
  await assert.rejects(service.listSelfPage("owner", id(1)), /cursor unavailable/);
  assert.equal(lists, 0);
});

void test("page route remains authenticated, private and derives ownership only from the session", async () => {
  assert.equal(Reflect.getMetadata(AUTHENTICATED_ONLY_KEY, FinancialDocumentController), true);
  const method: unknown = Object.getOwnPropertyDescriptor(
    FinancialDocumentController.prototype,
    "listSelfPage",
  )?.value;
  assert.equal(typeof method, "function");
  if (typeof method !== "function") throw Error("Page controller method missing");
  assert.equal(Reflect.getMetadata("path", method), "me/page");
  assert.deepEqual(Reflect.getMetadata("__headers__", method), [
    { name: "Cache-Control", value: "private, no-store" },
  ]);
  const controller = new FinancialDocumentController({
    listSelfPage: (owner: string, cursor?: string) => {
      assert.equal(owner, "authenticated-owner");
      assert.equal(cursor, id(1));
      return Promise.resolve({ documents: [], nextCursor: null });
    },
  } as unknown as FinancialDocumentService);
  await controller.listSelfPage(
    { authentication: { userId: "authenticated-owner" } } as AuthenticatedRequest,
    id(1),
  );
});
