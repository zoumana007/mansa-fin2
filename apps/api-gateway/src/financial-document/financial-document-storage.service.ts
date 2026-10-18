import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../config/environment.js";
import { PrivateDocumentStorage } from "../document-storage/private-document-storage.js";

@Injectable()
export class FinancialDocumentStorageService extends PrivateDocumentStorage {
  constructor(config: ConfigService<Environment, true>) {
    super({
      endpoint: config.get("FINANCIAL_DOCUMENT_STORAGE_ENDPOINT", { infer: true }),
      bucket: config.get("FINANCIAL_DOCUMENT_STORAGE_BUCKET", { infer: true }),
      accessKeyId: config.get("FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY", { infer: true }),
      secretAccessKey: config.get("FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY", { infer: true }),
    });
  }
}
