import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Environment } from "../config/environment.js";

@Injectable()
export class KycDocumentStorageService {
  private readonly client: S3Client | null;
  private readonly bucket: string | null;
  constructor(config: ConfigService<Environment, true>) {
    const endpoint = config.get("KYC_STORAGE_ENDPOINT", { infer: true });
    const bucket = config.get("KYC_STORAGE_BUCKET", { infer: true });
    const accessKeyId = config.get("KYC_STORAGE_ACCESS_KEY", { infer: true });
    const secretAccessKey = config.get("KYC_STORAGE_SECRET_KEY", { infer: true });
    this.bucket = bucket ?? null;
    this.client = endpoint && bucket && accessKeyId && secretAccessKey
      ? new S3Client({
          endpoint,
          forcePathStyle: true,
          region: "us-east-1",
          credentials: { accessKeyId, secretAccessKey },
        })
      : null;
  }
  async createUploadUrl(storageKey: string, contentType: string, contentHash: string) {
    if (this.client === null || this.bucket === null)
      throw new ServiceUnavailableException("KYC document storage is not configured");
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        ContentType: contentType,
        ChecksumSHA256: sha256HexToBase64(contentHash),
        ServerSideEncryption: "AES256",
      }),
      { expiresIn: 300 },
    );
  }

  async getObjectMetadata(storageKey: string) {
    if (this.client === null || this.bucket === null)
      throw new ServiceUnavailableException("KYC document storage is not configured");
    const object = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: storageKey, ChecksumMode: "ENABLED" }),
    );
    return {
      contentType: object.ContentType ?? null,
      byteSize: object.ContentLength ?? null,
      checksumSha256: object.ChecksumSHA256 ?? null,
    };
  }
}

function sha256HexToBase64(value: string) {
  return Buffer.from(value, "hex").toString("base64");
}
