ALTER TABLE "pay_operating_contexts" ADD COLUMN "last_change_reason" VARCHAR(500);

-- PrismaUnsupportedStart
CREATE OR REPLACE FUNCTION audit_pay_operating_context_control() RETURNS trigger AS $$
DECLARE actor UUID;
BEGIN
  actor := COALESCE(NEW.retired_by_user_id, NEW.suspended_by_user_id, NEW.activated_by_user_id, NEW.approved_by_user_id, NEW.submitted_by_user_id, NEW.created_by_user_id);
  INSERT INTO "pay_foundation_audit" ("id","organization_id","environment","actor_user_id","action","target_type","target_id","previous_value","new_value","reason","created_at")
  VALUES (gen_random_uuid(),NEW.organization_id,NEW.environment,actor,'pay.operating_context.lifecycle','PayOperatingContext',NEW.id,CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('status',OLD.status,'policyVersion',OLD.policy_version) ELSE NULL END,jsonb_build_object('status',NEW.status,'policyVersion',NEW.policy_version),NEW.last_change_reason,CURRENT_TIMESTAMP);
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
-- PrismaUnsupportedEnd
