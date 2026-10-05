ALTER TABLE "tontine_members"
  ADD COLUMN "terms_version_accepted" VARCHAR(100),
  ADD COLUMN "terms_accepted_at" TIMESTAMPTZ(6);
