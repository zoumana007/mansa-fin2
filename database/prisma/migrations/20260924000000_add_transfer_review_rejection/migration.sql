ALTER TYPE "TransferStatus" ADD VALUE IF NOT EXISTS 'REJECTED' AFTER 'PENDING_CONFIRMATION';
INSERT INTO "permissions"("id","code","description","critical") VALUES ('00000000-0000-4000-8000-000000000925','transfer.review.manage','Décider les transferts en revue conformité',true) ON CONFLICT ("code") DO NOTHING;
