CREATE TABLE "consumed_session_refresh_tokens" (
  "session_id" UUID NOT NULL,
  "token_hash" CHAR(64) NOT NULL,
  CONSTRAINT "consumed_session_refresh_tokens_pkey" PRIMARY KEY ("session_id", "token_hash"),
  CONSTRAINT "consumed_session_refresh_tokens_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "user_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
