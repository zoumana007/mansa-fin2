ALTER TABLE "client_budgets"
  ADD COLUMN "alert_thresholds" INTEGER[] NOT NULL DEFAULT ARRAY[50,75,90,100]::INTEGER[],
  ADD COLUMN "alert_on_exceeded" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "alert_revision" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "client_budgets_alert_revision_check" CHECK ("alert_revision" >= 0),
  ADD CONSTRAINT "client_budgets_alert_thresholds_check" CHECK (
    cardinality("alert_thresholds") <= 100
    AND array_position("alert_thresholds", NULL) IS NULL
    AND 0 < ALL("alert_thresholds") AND 100 >= ALL("alert_thresholds")
    AND (cardinality("alert_thresholds") = 0 OR
      (array_ndims("alert_thresholds") = 1 AND array_lower("alert_thresholds", 1) = 1))
  );
