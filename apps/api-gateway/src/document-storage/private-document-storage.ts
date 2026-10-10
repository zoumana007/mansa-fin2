import { ServiceUnavailableException } from "@nestjs/common";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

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
}
