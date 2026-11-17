-- V5 created these tables before V7; CREATE TABLE IF NOT EXISTS cannot add V7 columns.
ALTER TABLE analytics.dim_date ADD COLUMN IF NOT EXISTS quarter INT;
UPDATE analytics.dim_date SET quarter = ((month - 1) / 3) + 1 WHERE quarter IS NULL;
ALTER TABLE analytics.dim_date ALTER COLUMN quarter SET NOT NULL;

ALTER TABLE analytics.fact_daily_revenue ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE analytics.fact_resource_utilization ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
