import { ServiceUnavailableException } from "@nestjs/common";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";

/** Shared transport only: callers own authorization, namespace and lifecycle. */
export class PrivateDocumentStorage {
  private readonly client: S3Client | null;
  private readonly bucket: string | null;
  constructor(options: {
    endpoint?: string | undefined;
    bucket?: string | undefined;
    accessKeyId?: string | undefined;
    secretAccessKey?: string | undefined;
  }) {
    this.bucket = options.bucket ?? null;
    this.client =
      options.endpoint && options.bucket && options.accessKeyId && options.secretAccessKey
        ? new S3Client({
            endpoint: options.endpoint,
            forcePathStyle: true,
            region: "us-east-1",
            credentials: {
              accessKeyId: options.accessKeyId,
              secretAccessKey: options.secretAccessKey,
            },
          })
        : null;
  }
  async createUploadUrl(
    storageKey: string,
    contentType: string,
    contentHash: string,
    byteSize?: number,
  ) {
    if (this.client === null || this.bucket === null)
      throw new ServiceUnavailableException("Private document storage is not configured");
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        ContentType: contentType,
        ChecksumSHA256: Buffer.from(contentHash, "hex").toString("base64"),
        ServerSideEncryption: "AES256",
        ...(byteSize === undefined ? {} : { ContentLength: byteSize, IfNoneMatch: "*" }),
      }),
      { expiresIn: 300 },
    );
  }
  async getObjectMetadata(storageKey: string) {
    if (this.client === null || this.bucket === null)
      throw new ServiceUnavailableException("Private document storage is not configured");
    const object = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: storageKey, ChecksumMode: "ENABLED" }),
    );
    return {
      contentType: object.ContentType ?? null,
      byteSize: object.ContentLength ?? null,
      checksumSha256: object.ChecksumSHA256 ?? null,
      encryption: object.ServerSideEncryption ?? null,
    };
  }
  async readVerifiedObject(
    storageKey: string,
    expected: {
      contentType: string;
      contentHash: string;
      byteSize: number;
    },
  ) {
    if (this.client === null || this.bucket === null)
      throw new ServiceUnavailableException("Private document storage is not configured");
    const deadline = Date.now() + 30_000;
    try {
      const object = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          ChecksumMode: "ENABLED",
        }),
        { abortSignal: AbortSignal.timeout(30_000) },
      );
      if (!object.Body) throw new Error("Missing body");
      const body = object.Body as { destroy?: (error?: Error) => void };
      const timeout = setTimeout(
        () => body.destroy?.(new Error("Document read timed out")),
        Math.max(1, deadline - Date.now()),
      );
      try {
        if (
          object.ContentType !== expected.contentType ||
          object.ContentLength !== expected.byteSize ||
          object.ServerSideEncryption !== "AES256" ||
          object.ChecksumSHA256 !== Buffer.from(expected.contentHash, "hex").toString("base64")
        )
          throw new Error("Metadata mismatch");
        const chunks: Buffer[] = [];
        let size = 0;
        const hash = createHash("sha256");
        for await (const chunk of object.Body as AsyncIterable<Uint8Array>) {
          size += chunk.byteLength;
          if (size > expected.byteSize) throw new Error("Oversized body");
          hash.update(chunk);
          chunks.push(Buffer.from(chunk));
        }
        if (size !== expected.byteSize || hash.digest("hex") !== expected.contentHash)
          throw new Error("Content mismatch");
        return Buffer.concat(chunks, size);
      } finally {
        clearTimeout(timeout);
        body.destroy?.();
      }
    } catch {
      // Never propagate provider errors containing private bucket names or keys.
      throw new ServiceUnavailableException("Private document could not be verified");
    }
  }
}
