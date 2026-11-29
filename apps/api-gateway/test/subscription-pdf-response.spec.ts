import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { StreamableFile } from "@nestjs/common";
import { SubscriptionController } from "../src/subscription/subscription.controller.js";
import { serializeBigInts } from "../src/http/bigint-json.interceptor.js";

void test("invoice endpoint returns an unchanged binary stream through the JSON interceptor", async () => {
  const bytes = Buffer.from("%PDF-1.7\n%%EOF");
  const controller = new SubscriptionController(
    {} as never,
    {
      renderForSubscriber: (user: string, reference: string) => {
        assert.equal(user, "authenticated-user");
        assert.equal(reference, "invoice-1");
        return Promise.resolve(bytes);
      },
    } as never,
  );
  const response = await controller.getInvoicePdf("invoice-1", {
    authentication: { userId: "authenticated-user" },
  } as never);
  assert.ok(response instanceof StreamableFile);
  assert.equal(serializeBigInts(response), response);
  assert.equal(response.getHeaders().type, "application/pdf");
  assert.equal(response.getHeaders().length, bytes.length);
  const chunks: Buffer[] = [];
  for await (const chunk of response.getStream()) chunks.push(Buffer.from(chunk as Uint8Array));
  assert.deepEqual(Buffer.concat(chunks), bytes);
});
