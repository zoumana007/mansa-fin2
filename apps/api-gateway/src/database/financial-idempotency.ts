import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import type { PrismaService } from "./prisma.service.js";
import { isProtectedLedgerBalanceViolation } from "./protected-ledger-balance.js";

export function requireIdempotencyKey(value: unknown): string {
  if (typeof value !== "string" || !/^[\x21-\x7e]{1,150}$/.test(value))
    throw new BadRequestException("A valid Idempotency-Key header is required");
  return value;
}

// Version 1 accepts only JSON values with safe integer numbers.
// Monetary amounts must be supplied as exact decimal strings.
export function financialRequestFingerprint(value: unknown): string {
  const ancestors = new Set<object>();
  const encode = (item: unknown): string => {
    if (item === null || typeof item === "string" || typeof item === "boolean")
      return JSON.stringify(item);
    if (typeof item === "number" && Number.isSafeInteger(item) && !Object.is(item, -0))
      return JSON.stringify(item);
    if (typeof item !== "object" || ancestors.has(item))
      throw new BadRequestException("Financial request must contain exact JSON values");
    if (!Array.isArray(item) && Object.getPrototypeOf(item) !== Object.prototype)
      throw new BadRequestException("Financial request must be a plain JSON value");
    ancestors.add(item);
    try {
      if (Array.isArray(item)) {
        if (Object.keys(item).length !== item.length)
          throw new BadRequestException("Sparse arrays are not supported");
        return "[" + item.map(encode).join(",") + "]";
      }
      const object = item as Record<string, unknown>;
      return (
        "{" +
        Object.keys(object)
          .sort()
          .map((key) => JSON.stringify(key) + ":" + encode(object[key]))
          .join(",") +
        "}"
      );
    } finally {
      ancestors.delete(item);
    }
  };
  return createHash("sha256")
    .update("financial-request-v1\n" + encode(value))
    .digest("hex");
}

export function assertSameFinancialRequest(storedHash: string, requestHash: string): void {
  if (storedHash !== requestHash)
    throw new ConflictException("Idempotency key was already used with another request");
}

export interface FinancialIdempotencyContext {
  userId: string;
  // Server-owned method + route template; path parameters and environment belong in request.
  route: string;
  key: unknown;
  request: unknown;
}

export interface FinancialIdempotencyResponse {
  status: number;
  body: Prisma.JsonValue;
}

/**
 * Authenticate/authorize before calling. The callback MUST use the supplied client
 * for every database mutation. No nested independent transaction or provider call.
 * A rolled-back failure leaves neither a reservation nor a response.
 */
export async function executeFinancialIdempotency(
  prisma: Pick<PrismaService, "$transaction">,
  context: FinancialIdempotencyContext,
  operation: (database: Prisma.TransactionClient) => Promise<FinancialIdempotencyResponse>,
  isolationLevel: "ReadCommitted" | "Serializable" = "ReadCommitted",
  allowCommittedConflict = false,
): Promise<FinancialIdempotencyResponse> {
  const key = requireIdempotencyKey(context.key);
  if (
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(context.userId) ||
    context.route.length > 240 ||
    !/^POST \/[^\s]+$/.test(context.route)
  )
    throw new BadRequestException("Invalid financial idempotency context");
  const keyHash = createHash("sha256").update(key).digest("hex");
  const requestHash = financialRequestFingerprint(context.request);
  return prisma
    .$transaction(
      async (database) => {
        // At READ COMMITTED, a competing insert waits for commit/rollback. The next
        // SELECT sees the committed response, not an earlier transaction snapshot.
        const inserted = await database.$executeRaw`
      INSERT INTO "financial_idempotency_records"
        ("id", "user_id", "route", "key_hash", "request_hash")
      VALUES (${randomUUID()}::uuid, ${context.userId}::uuid, ${context.route}, ${keyHash}, ${requestHash})
      ON CONFLICT ("user_id", "route", "key_hash") DO NOTHING
    `;
        const rows = await database.$queryRaw<
          {
            request_hash: string;
            state: string;
            response_status: number | null;
            response_body: Prisma.JsonValue;
          }[]
        >`
      SELECT "request_hash", "state", "response_status", "response_body"
      FROM "financial_idempotency_records"
      WHERE "user_id" = ${context.userId}::uuid AND "route" = ${context.route}
        AND "key_hash" = ${keyHash}
      FOR UPDATE
    `;
        const record = rows[0];
        if (!record) throw new ConflictException("Idempotency reservation is unavailable");
        assertSameFinancialRequest(record.request_hash, requestHash);
        if (inserted === 0) {
          if (record.state !== "COMPLETED" || record.response_status === null)
            throw new ConflictException("Financial operation is not ready for replay");
          return { status: record.response_status, body: record.response_body };
        }
        const response = await operation(database);
        if (
          !Number.isInteger(response.status) ||
          !(
            (response.status >= 200 && response.status <= 299) ||
            (allowCommittedConflict && response.status === 409)
          )
        )
          throw new BadRequestException("Financial response is not eligible for persistence");
        // Reject lossy or non-JSON values before committing the financial mutation.
        financialRequestFingerprint(response.body);
        const body = JSON.stringify(response.body);
        await database.$executeRaw`
      UPDATE "financial_idempotency_records"
      SET "state" = 'COMPLETED', "response_status" = ${response.status},
        "response_body" = ${body}::jsonb, "completed_at" = CURRENT_TIMESTAMP
      WHERE "user_id" = ${context.userId}::uuid AND "route" = ${context.route}
        AND "key_hash" = ${keyHash}
    `;
        return response;
      },
      { isolationLevel, maxWait: 30_000, timeout: 15_000 },
    )
    .catch((error: unknown) => {
      if (isProtectedLedgerBalanceViolation(error))
        throw new ConflictException("Insufficient available balance at transaction commit");
      throw error;
    });
}
