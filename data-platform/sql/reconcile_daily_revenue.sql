-- Run only against a controlled snapshot whose fact data represents the same cutoff.
-- psql -v start_date=2026-11-15 -v end_date=2026-11-15 -v cutoff=2026-11-16T00:00:00+07 -f reconcile_daily_revenue.sql
WITH source AS (
    SELECT p.tenant_id, o.branch_id,
           (p.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS business_date,
           SUM(p.amount_paid) AS source_total
    FROM public.payment_records p
    JOIN public.orders o ON o.id = p.order_id AND o.tenant_id = p.tenant_id
    WHERE p.payment_status = 'SUCCESS'
      AND p.recorded_at < :'cutoff'::timestamptz
      AND (p.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN :'start_date'::date AND :'end_date'::date
    GROUP BY p.tenant_id, o.branch_id, (p.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
), mart AS (
    SELECT f.tenant_id, f.branch_id, d.full_date AS business_date, SUM(f.total_revenue) AS mart_total
    FROM analytics.fact_daily_revenue f
    JOIN analytics.dim_date d ON d.date_key = f.date_key
    WHERE d.full_date BETWEEN :'start_date'::date AND :'end_date'::date
    GROUP BY f.tenant_id, f.branch_id, d.full_date
)
SELECT COALESCE(s.tenant_id, m.tenant_id) AS tenant_id,
       COALESCE(s.branch_id, m.branch_id) AS branch_id,
       COALESCE(s.business_date, m.business_date) AS business_date,
       COALESCE(s.source_total, 0) AS source_total,
       COALESCE(m.mart_total, 0) AS mart_total,
       COALESCE(s.source_total, 0) - COALESCE(m.mart_total, 0) AS difference
FROM source s
FULL OUTER JOIN mart m USING (tenant_id, branch_id, business_date)
ORDER BY tenant_id, branch_id, business_date;
