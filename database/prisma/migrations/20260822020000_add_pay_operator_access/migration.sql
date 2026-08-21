CREATE TYPE "OrganizationMemberStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');
CREATE TYPE "PayOperatorRole" AS ENUM ('OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER', 'TECHNICIAN');
CREATE TYPE "OrganizationMemberScopeType" AS ENUM ('ORGANIZATION', 'STORES');
CREATE TYPE "OperatorSessionStatus" AS ENUM ('ACTIVE', 'CLOSED', 'EXPIRED', 'REVOKED');

CREATE TABLE "pay_organization_members" (
  "id" UUID NOT NULL, "organization_id" UUID NOT NULL, "user_id" UUID NOT NULL,
  "role" "PayOperatorRole" NOT NULL, "scope_type" "OrganizationMemberScopeType" NOT NULL,
  "status" "OrganizationMemberStatus" NOT NULL DEFAULT 'ACTIVE', "environment" VARCHAR(30) NOT NULL,
  "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expires_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6), "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_organization_members_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pay_organization_member_store_scopes" (
  "member_id" UUID NOT NULL, "organization_id" UUID NOT NULL, "store_id" UUID NOT NULL,
  "environment" VARCHAR(30) NOT NULL, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pay_organization_member_store_scopes_pkey" PRIMARY KEY ("member_id", "store_id")
);
CREATE TABLE "pay_operator_sessions" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "organization_id" UUID NOT NULL,
  "member_id" UUID NOT NULL, "register_id" UUID NOT NULL, "store_id" UUID NOT NULL,
  "terminal_binding_id" UUID, "status" "OperatorSessionStatus" NOT NULL DEFAULT 'ACTIVE',
  "environment" VARCHAR(30) NOT NULL, "opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6) NOT NULL, "closed_at" TIMESTAMPTZ(6), "revoked_at" TIMESTAMPTZ(6),
  "version" INTEGER NOT NULL DEFAULT 1, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "pay_operator_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pay_registers_session_scope_key" ON "pay_registers"("id", "organization_id", "environment", "store_id");
CREATE UNIQUE INDEX "pay_terminal_bindings_session_scope_key" ON "pay_terminal_bindings"("id", "organization_id", "environment", "register_id");
CREATE UNIQUE INDEX "pay_organization_members_organization_id_environment_user_i_key" ON "pay_organization_members"("organization_id", "environment", "user_id");
CREATE UNIQUE INDEX "pay_organization_members_id_organization_id_environment_key" ON "pay_organization_members"("id", "organization_id", "environment");
CREATE INDEX "pay_organization_members_user_id_status_expires_at_idx" ON "pay_organization_members"("user_id", "status", "expires_at");
CREATE INDEX "pay_organization_members_organization_id_role_status_idx" ON "pay_organization_members"("organization_id", "role", "status");
CREATE INDEX "pay_organization_member_store_scopes_organization_id_enviro_idx" ON "pay_organization_member_store_scopes"("organization_id", "environment", "store_id");
CREATE UNIQUE INDEX "pay_operator_sessions_public_reference_key" ON "pay_operator_sessions"("public_reference");
CREATE INDEX "pay_operator_sessions_member_id_status_expires_at_idx" ON "pay_operator_sessions"("member_id", "status", "expires_at");
CREATE INDEX "pay_operator_sessions_register_id_status_expires_at_idx" ON "pay_operator_sessions"("register_id", "status", "expires_at");

ALTER TABLE "pay_organization_members" ADD CONSTRAINT "pay_organization_members_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_organization_members" ADD CONSTRAINT "pay_organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_organization_member_store_scopes" ADD CONSTRAINT "pay_organization_member_store_scopes_member_id_organizatio_fkey" FOREIGN KEY ("member_id", "organization_id", "environment") REFERENCES "pay_organization_members"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_organization_member_store_scopes" ADD CONSTRAINT "pay_organization_member_store_scopes_store_id_organization_fkey" FOREIGN KEY ("store_id", "organization_id", "environment") REFERENCES "pay_stores"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_operator_sessions" ADD CONSTRAINT "pay_operator_sessions_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_operator_sessions" ADD CONSTRAINT "pay_operator_sessions_member_id_organization_id_environmen_fkey" FOREIGN KEY ("member_id", "organization_id", "environment") REFERENCES "pay_organization_members"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_operator_sessions" ADD CONSTRAINT "pay_operator_sessions_register_id_organization_id_environm_fkey" FOREIGN KEY ("register_id", "organization_id", "environment", "store_id") REFERENCES "pay_registers"("id", "organization_id", "environment", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_operator_sessions" ADD CONSTRAINT "pay_operator_sessions_store_id_organization_id_environment_fkey" FOREIGN KEY ("store_id", "organization_id", "environment") REFERENCES "pay_stores"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_operator_sessions" ADD CONSTRAINT "pay_operator_sessions_terminal_binding_id_organization_id__fkey" FOREIGN KEY ("terminal_binding_id", "organization_id", "environment", "register_id") REFERENCES "pay_terminal_bindings"("id", "organization_id", "environment", "register_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
INSERT INTO "pay_organization_members" ("id", "organization_id", "user_id", "role", "scope_type", "status", "environment", "updated_at")
SELECT gen_random_uuid(), organization."id", merchant."owner_user_id", 'OWNER', 'ORGANIZATION', 'ACTIVE', organization."environment", CURRENT_TIMESTAMP
FROM "pay_organizations" organization JOIN "merchant_profiles" merchant ON merchant."id" = organization."merchant_profile_id";

INSERT INTO "pay_foundation_audit" ("id", "organization_id", "environment", "actor_user_id", "action", "target_type", "target_id", "new_value")
SELECT gen_random_uuid(), member."organization_id", member."environment", NULL, 'pay.organization.member.backfill', 'OrganizationMember', member."id", jsonb_build_object('role', 'OWNER', 'scopeType', 'ORGANIZATION', 'ownerUserId', member."user_id", 'source', 'migration')
FROM "pay_organization_members" member;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000980', 'pay.organization.read', 'Consulter son organisation MANSA Pay', false),
  ('00000000-0000-4000-8000-000000000981', 'pay.terminal.bind', 'Gérer les affectations de terminaux MANSA Pay', true),
  ('00000000-0000-4000-8000-000000000982', 'pay.operator.session', 'Gérer sa session opérateur MANSA Pay', true);

ALTER TABLE "pay_organization_members" ADD CONSTRAINT "pay_organization_members_lifecycle_valid" CHECK (
  "version" > 0 AND ("expires_at" IS NULL OR "expires_at" > "valid_from")
  AND ("revoked_at" IS NULL OR "revoked_at" >= "valid_from")
  AND (("status" = 'REVOKED') = ("revoked_at" IS NOT NULL))
);
ALTER TABLE "pay_operator_sessions" ADD CONSTRAINT "pay_operator_sessions_lifecycle_valid" CHECK (
  "version" > 0 AND "expires_at" > "opened_at"
  AND (("status" = 'CLOSED') = ("closed_at" IS NOT NULL))
  AND (("status" = 'REVOKED') = ("revoked_at" IS NOT NULL))
);
CREATE UNIQUE INDEX "pay_operator_sessions_active_member_key" ON "pay_operator_sessions"("member_id") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "pay_operator_sessions_active_register_key" ON "pay_operator_sessions"("register_id") WHERE "status" = 'ACTIVE';
CREATE FUNCTION validate_pay_member_scope() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE scoped_member UUID; scope_kind "OrganizationMemberScopeType";
BEGIN
  IF TG_TABLE_NAME = 'pay_organization_members' THEN
    scoped_member := COALESCE(NEW."id", OLD."id");
  ELSE
    scoped_member := COALESCE(NEW."member_id", OLD."member_id");
  END IF;
  SELECT "scope_type" INTO scope_kind FROM "pay_organization_members" WHERE "id" = scoped_member;
  IF scope_kind = 'STORES' AND NOT EXISTS (SELECT 1 FROM "pay_organization_member_store_scopes" WHERE "member_id" = scoped_member) THEN
    RAISE EXCEPTION 'store-scoped MANSA Pay member requires at least one store';
  END IF;
  IF scope_kind = 'ORGANIZATION' AND EXISTS (SELECT 1 FROM "pay_organization_member_store_scopes" WHERE "member_id" = scoped_member) THEN
    RAISE EXCEPTION 'organization-scoped MANSA Pay member cannot have store scopes';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE CONSTRAINT TRIGGER pay_member_scope_valid AFTER INSERT OR UPDATE ON "pay_organization_members" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_pay_member_scope();
CREATE CONSTRAINT TRIGGER pay_member_store_scope_valid AFTER INSERT OR UPDATE OR DELETE ON "pay_organization_member_store_scopes" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_pay_member_scope();
CREATE FUNCTION validate_pay_operator_session_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."status" = 'ACTIVE' AND NOT EXISTS (
    SELECT 1 FROM "pay_organization_members" member
    WHERE member."id" = NEW."member_id" AND member."organization_id" = NEW."organization_id"
      AND member."environment" = NEW."environment" AND member."status" = 'ACTIVE'
      AND member."valid_from" <= CURRENT_TIMESTAMP AND (member."expires_at" IS NULL OR member."expires_at" > CURRENT_TIMESTAMP)
      AND member."revoked_at" IS NULL AND (
        member."scope_type" = 'ORGANIZATION' OR EXISTS (
          SELECT 1 FROM "pay_organization_member_store_scopes" scope WHERE scope."member_id" = member."id" AND scope."store_id" = NEW."store_id"
        )
      )
  ) THEN RAISE EXCEPTION 'operator session is outside member authority'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pay_operator_session_scope_valid BEFORE INSERT OR UPDATE ON "pay_operator_sessions" FOR EACH ROW EXECUTE FUNCTION validate_pay_operator_session_scope();
-- PrismaUnsupportedEnd
