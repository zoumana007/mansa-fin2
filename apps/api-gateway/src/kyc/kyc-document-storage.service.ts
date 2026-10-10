import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrivateDocumentStorage } from "../document-storage/private-document-storage.js";
import type { Environment } from "../config/environment.js";

@Injectable()
export class KycDocumentStorageService extends PrivateDocumentStorage {
  constructor(config: ConfigService<Environment, true>) {
    const endpoint = config.get("KYC_STORAGE_ENDPOINT", { infer: true });
    const bucket = config.get("KYC_STORAGE_BUCKET", { infer: true });
    const accessKeyId = config.get("KYC_STORAGE_ACCESS_KEY", { infer: true });
    const secretAccessKey = config.get("KYC_STORAGE_SECRET_KEY", { infer: true });
    super({ endpoint, bucket, accessKeyId, secretAccessKey });
  }
}
