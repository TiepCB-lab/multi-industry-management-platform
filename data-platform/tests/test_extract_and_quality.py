"""
WBS 5.4 (TV2) — Bộ kiểm thử trích xuất tăng dần và cổng chất lượng dữ liệu (Data Quality Gate).
Bao phủ:
- Biên watermark và cutoff (start_time <= updated_at < current_cutoff).
- Cửa sổ chạy lại (replay window) cho dữ liệu cập nhật muộn.
- Bắt lỗi kết nối CSDL và xử lý ngoại lệ.
- Kiểm định chất lượng (Data Quality Gate): chặn khóa sai, số âm, ngày sai, thiếu dimension.

Chạy:
  cd data-platform
  python tests/test_extract_and_quality.py
hoặc:
  python -m unittest discover -s tests
"""
import sys
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
import pandas as pd
try:
    from sqlalchemy.exc import OperationalError  # type: ignore
except ImportError:
    class OperationalError(Exception):
        pass

DATA_PLATFORM_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PIPELINE_DIR = os.path.join(DATA_PLATFORM_DIR, "pipeline")
for p in (DATA_PLATFORM_DIR, PIPELINE_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from extract import (
    compute_extraction_window,
    extract_incremental_orders,
    extract_order_items,
    extract_incremental_sessions,
    extract_dimension_sources,
)
from quality_checks import (
    is_valid_date_key,
    validate_fact_daily_revenue,
    validate_fact_resource_utilization,
    validate_fact_product_sales,
    run_data_quality_gate,
)
from main import get_database_engine


class TestExtractionWindowAndWatermark(unittest.TestCase):

    def test_basic_window_computation(self):
        last_extracted = datetime(2026, 11, 15, 10, 0, 0, tzinfo=timezone.utc)
        cutoff = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)

        start, end = compute_extraction_window(last_extracted, cutoff, replay_window_minutes=0)
        self.assertEqual(start, last_extracted)
        self.assertEqual(end, cutoff)

    def test_replay_window_shifts_start_time_backwards(self):
        # Cửa sổ chạy lại 30 phút: start_time lùi lại 30 phút so với last_extracted
        last_extracted = datetime(2026, 11, 15, 10, 0, 0, tzinfo=timezone.utc)
        cutoff = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)

        start, end = compute_extraction_window(last_extracted, cutoff, replay_window_minutes=30)
        expected_start = datetime(2026, 11, 15, 9, 30, 0, tzinfo=timezone.utc)
        self.assertEqual(start, expected_start)
        self.assertEqual(end, cutoff)

    def test_naive_datetime_auto_localized_to_utc(self):
        # Nếu truyền naive datetime, tự động gán timezone UTC
        last_extracted = datetime(2026, 11, 15, 10, 0, 0)
        cutoff = datetime(2026, 11, 15, 12, 0, 0)

        start, end = compute_extraction_window(last_extracted, cutoff)
        self.assertIsNotNone(start.tzinfo)
        self.assertIsNotNone(end.tzinfo)
        self.assertEqual(start.tzinfo, timezone.utc)

    def test_start_clamped_when_exceeds_cutoff(self):
        # Nếu start_time > cutoff (cấu hình sai), clamp start_time về cutoff
        last_extracted = datetime(2026, 11, 15, 15, 0, 0, tzinfo=timezone.utc)
        cutoff = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)

        start, end = compute_extraction_window(last_extracted, cutoff)
        self.assertEqual(start, cutoff)


class TestExtractFunctionsWithMockDB(unittest.TestCase):

    def setUp(self):
        self.mock_engine = MagicMock()
        self.mock_conn = MagicMock()
        self.mock_engine.connect.return_value.__enter__.return_value = self.mock_conn

    @patch("extract.pd.read_sql_query")
    def test_extract_orders_passes_window_parameters(self, mock_read_sql):
        last_extracted = datetime(2026, 11, 15, 10, 0, 0, tzinfo=timezone.utc)
        cutoff = datetime(2026, 11, 15, 11, 0, 0, tzinfo=timezone.utc)

        mock_read_sql.return_value = pd.DataFrame([{"order_id": "ord-01"}])
        res = extract_incremental_orders(self.mock_engine, last_extracted, cutoff, replay_window_minutes=15)

        self.assertEqual(len(res), 1)
        mock_read_sql.assert_called_once()
        call_params = mock_read_sql.call_args[1]["params"]
        self.assertEqual(call_params["start_time"], datetime(2026, 11, 15, 9, 45, 0, tzinfo=timezone.utc))
        self.assertEqual(call_params["cutoff_time"], cutoff)

    @patch("extract.pd.read_sql_query")
    def test_extract_sessions_passes_window_parameters(self, mock_read_sql):
        last_extracted = datetime(2026, 11, 15, 10, 0, 0, tzinfo=timezone.utc)
        cutoff = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)

        mock_read_sql.return_value = pd.DataFrame([{"session_id": "ses-01"}])
        res = extract_incremental_sessions(self.mock_engine, last_extracted, cutoff)

        self.assertEqual(len(res), 1)
        mock_read_sql.assert_called_once()
        call_params = mock_read_sql.call_args[1]["params"]
        self.assertEqual(call_params["start_time"], last_extracted)
        self.assertEqual(call_params["cutoff_time"], cutoff)

    def test_extract_order_items_empty_ids_returns_empty_df(self):
        res = extract_order_items(self.mock_engine, [])
        self.assertTrue(res.empty)

    @patch("extract.pd.read_sql_query")
    def test_extract_dimension_sources_returns_dict(self, mock_read_sql):
        mock_read_sql.return_value = pd.DataFrame([{"id": "dim-1"}])
        res = extract_dimension_sources(self.mock_engine)
        self.assertIn("tenants", res)
        self.assertIn("branches", res)
        self.assertIn("resources", res)
        self.assertIn("catalog", res)
        tenants_sql = str(mock_read_sql.call_args_list[0][0][0])
        self.assertIn("WHERE NOT is_system", tenants_sql)
        # KI-01: public.branches không có cột city; không được select trực tiếp b.city
        branches_sql = str(mock_read_sql.call_args_list[1][0][0])
        self.assertIn("CAST(NULL AS VARCHAR(100)) AS city", branches_sql)

    @patch("extract.pd.read_sql_query")
    def test_database_connection_failure_raises_exception(self, mock_read_sql):
        # Giả lập CSDL bị ngắt kết nối
        mock_read_sql.side_effect = OperationalError("connection refused", {}, OSError("connection refused"))
        last_extracted = datetime(2026, 11, 15, 10, 0, 0, tzinfo=timezone.utc)

        with self.assertRaises(OperationalError):
            extract_incremental_orders(self.mock_engine, last_extracted)


class TestDateKeyValidation(unittest.TestCase):

    def test_valid_date_keys(self):
        self.assertTrue(is_valid_date_key(20261115))
        self.assertTrue(is_valid_date_key("20261115"))
        self.assertTrue(is_valid_date_key(20260101))
        self.assertTrue(is_valid_date_key(20261231))

    def test_invalid_date_keys(self):
        self.assertFalse(is_valid_date_key(None))
        self.assertFalse(is_valid_date_key("invalid"))
        self.assertFalse(is_valid_date_key(20261301))  # Tháng 13 sai
        self.assertFalse(is_valid_date_key(20260015))  # Tháng 0 sai
        self.assertFalse(is_valid_date_key(20261132))  # Ngày 32 sai
        self.assertFalse(is_valid_date_key(19900101))  # Ngoài ngưỡng năm 2000-2099


class TestDataQualityGateRevenue(unittest.TestCase):

    def setUp(self):
        self.dims = {
            "tenants": pd.DataFrame([{"tenant_id": "tenant-01", "tenant_name": "T1"}]),
            "branches": pd.DataFrame([{"branch_id": "branch-01", "branch_name": "B1"}]),
        }

    def test_clean_revenue_passes(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "total_revenue": 150000.0,
            "product_revenue": 100000.0,
            "time_service_revenue": 50000.0,
            "completed_orders_count": 2,
            "cancelled_orders_count": 0,
            "average_order_value": 75000.0
        }])
        clean, violations = validate_fact_daily_revenue(df, self.dims)
        self.assertEqual(len(clean), 1)
        self.assertEqual(len(violations), 0)

    def test_negative_revenue_quarantined(self):
        df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "tenant-01", "branch_id": "branch-01", "total_revenue": 100000.0},
            {"date_key": 20261115, "tenant_id": "tenant-01", "branch_id": "branch-01", "total_revenue": -50000.0},
        ])
        clean, violations = validate_fact_daily_revenue(df, self.dims)
        self.assertEqual(len(clean), 1)
        self.assertEqual(clean.iloc[0]["total_revenue"], 100000.0)
        self.assertTrue(any("total_revenue < 0" in v for v in violations))

    def test_invalid_date_key_quarantined(self):
        df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "tenant-01", "branch_id": "branch-01", "total_revenue": 100000.0},
            {"date_key": 20261301, "tenant_id": "tenant-01", "branch_id": "branch-01", "total_revenue": 50000.0},
        ])
        clean, violations = validate_fact_daily_revenue(df, self.dims)
        self.assertEqual(len(clean), 1)
        self.assertTrue(any("date_key không hợp lệ" in v for v in violations))

    def test_missing_tenant_or_branch_quarantined(self):
        df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "", "branch_id": "branch-01", "total_revenue": 100000.0},
            {"date_key": 20261115, "tenant_id": "tenant-01", "branch_id": None, "total_revenue": 50000.0},
        ])
        clean, violations = validate_fact_daily_revenue(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertGreaterEqual(len(violations), 2)

    def test_unknown_branch_not_in_dimension_quarantined(self):
        # Branch-999 không có trong dim_branch
        df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "tenant-01", "branch_id": "branch-999", "total_revenue": 100000.0},
        ])
        clean, violations = validate_fact_daily_revenue(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertTrue(any("dim_branch" in v for v in violations))


class TestDataQualityGateUtilization(unittest.TestCase):

    def setUp(self):
        self.dims = {
            "tenants": pd.DataFrame([{"tenant_id": "tenant-01"}]),
            "branches": pd.DataFrame([{"branch_id": "branch-01"}]),
            "resources": pd.DataFrame([{"resource_id": "res-01"}]),
        }

    def test_clean_utilization_passes(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "resource_id": "res-01",
            "total_available_hours": 16.0,
            "total_occupied_hours": 8.0,
            "occupancy_rate_percentage": 50.0,
            "session_count": 4
        }])
        clean, violations = validate_fact_resource_utilization(df, self.dims)
        self.assertEqual(len(clean), 1)
        self.assertEqual(len(violations), 0)

    def test_negative_occupied_hours_quarantined(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "resource_id": "res-01",
            "total_available_hours": 16.0,
            "total_occupied_hours": -2.0,
            "occupancy_rate_percentage": 0.0,
            "session_count": 1
        }])
        clean, violations = validate_fact_resource_utilization(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertTrue(any("total_occupied_hours < 0" in v for v in violations))

    def test_occupancy_rate_over_100_quarantined(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "resource_id": "res-01",
            "total_available_hours": 16.0,
            "total_occupied_hours": 20.0,
            "occupancy_rate_percentage": 125.0,  # > 100% sai chuẩn
            "session_count": 1
        }])
        clean, violations = validate_fact_resource_utilization(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertTrue(any("occupancy_rate_percentage ngoài [0, 100]" in v for v in violations))

    def test_unknown_resource_quarantined(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "resource_id": "res-ghost",  # Không tồn tại trong dim_resource
            "total_available_hours": 16.0,
            "total_occupied_hours": 4.0,
            "occupancy_rate_percentage": 25.0,
            "session_count": 1
        }])
        clean, violations = validate_fact_resource_utilization(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertTrue(any("dim_resource" in v for v in violations))


class TestDataQualityGateProductSales(unittest.TestCase):

    def setUp(self):
        self.dims = {
            "catalog": pd.DataFrame([{"catalog_item_id": "prod-cafe"}]),
            "branches": pd.DataFrame([{"branch_id": "branch-01"}]),
        }

    def test_clean_sales_passes(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "catalog_item_id": "prod-cafe",
            "quantity_sold": 10,
            "total_sales_amount": 250000.0
        }])
        clean, violations = validate_fact_product_sales(df, self.dims)
        self.assertEqual(len(clean), 1)
        self.assertEqual(len(violations), 0)

    def test_negative_quantity_or_sales_quarantined(self):
        df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "t1", "branch_id": "branch-01", "catalog_item_id": "prod-cafe", "quantity_sold": -5, "total_sales_amount": 100000.0},
            {"date_key": 20261115, "tenant_id": "t1", "branch_id": "branch-01", "catalog_item_id": "prod-cafe", "quantity_sold": 5, "total_sales_amount": -50000.0},
        ])
        clean, violations = validate_fact_product_sales(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertEqual(len(violations), 2)

    def test_unknown_catalog_item_quarantined(self):
        df = pd.DataFrame([{
            "date_key": 20261115,
            "tenant_id": "tenant-01",
            "branch_id": "branch-01",
            "catalog_item_id": "prod-alien",
            "quantity_sold": 1,
            "total_sales_amount": 10000.0
        }])
        clean, violations = validate_fact_product_sales(df, self.dims)
        self.assertEqual(len(clean), 0)
        self.assertTrue(any("dim_catalog_item" in v for v in violations))


class TestRunDataQualityGate(unittest.TestCase):

    def test_central_quality_gate_returns_clean_dfs_and_aggregated_violations(self):
        rev_df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "total_revenue": 100000.0},
            {"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "total_revenue": -1.0},
        ])
        util_df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "resource_id": "r1", "total_available_hours": 16.0, "total_occupied_hours": 5.0, "occupancy_rate_percentage": 31.25, "session_count": 1}
        ])
        sales_df = pd.DataFrame([
            {"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "catalog_item_id": "p1", "quantity_sold": 2, "total_sales_amount": 50000.0}
        ])

        clean_rev, clean_util, clean_sales, violations = run_data_quality_gate(
            rev_df, util_df, sales_df, dims=None
        )

        self.assertEqual(len(clean_rev), 1)
        self.assertEqual(len(clean_util), 1)
        self.assertEqual(len(clean_sales), 1)
        self.assertEqual(len(violations), 1)
        self.assertIn("total_revenue < 0", violations[0])


class TestGetDatabaseEngine(unittest.TestCase):

    @patch("main.create_engine")
    def test_get_database_engine_converts_postgresql_protocol(self, mock_create_engine):
        with patch.dict(os.environ, {"DATABASE_URL": "postgresql://usr:sec@remote:5432/db"}, clear=True):
            get_database_engine()
            mock_create_engine.assert_called_once_with(
                "postgresql+psycopg2://usr:sec@remote:5432/db", pool_pre_ping=True
            )

    @patch("main.create_engine")
    def test_get_database_engine_default_with_password(self, mock_create_engine):
        env = {
            "POSTGRES_USER": "testuser",
            "POSTGRES_PASSWORD": "secretpassword",
            "POSTGRES_HOST": "127.0.0.1",
            "POSTGRES_PORT": "5433",
            "POSTGRES_DB": "testdb"
        }
        with patch.dict(os.environ, env, clear=True):
            get_database_engine()
            mock_create_engine.assert_called_once_with(
                "postgresql+psycopg2://testuser:secretpassword@127.0.0.1:5433/testdb", pool_pre_ping=True
            )

    @patch("main.create_engine")
    def test_get_database_engine_without_password(self, mock_create_engine):
        with patch.dict(os.environ, {}, clear=True):
            get_database_engine()
            mock_create_engine.assert_called_once_with(
                "postgresql+psycopg2://postgres@localhost:5432/mimp_db", pool_pre_ping=True
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
