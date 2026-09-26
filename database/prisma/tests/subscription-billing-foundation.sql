-- Acceptance probes for P1-SUB-01. Runtime billing tests come with P1-SUB-03.
SELECT to_regclass('public.subscription_plans') IS NOT NULL AS subscription_plans_exists;
SELECT to_regclass('public.subscription_plan_versions') IS NOT NULL AS subscription_plan_versions_exists;
SELECT to_regclass('public.subscriptions') IS NOT NULL AS subscriptions_exists;
SELECT to_regclass('public.subscription_invoices') IS NOT NULL AS subscription_invoices_exists;
