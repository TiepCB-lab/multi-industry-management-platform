"""
WBS 6.1 (TV2) — Bộ kiểm thử nạp dữ liệu lũy thừa (Idempotent Load) và điều phối ETL.
Kiểm định các tiêu chí nghiệm thu:
1. UPSERT theo đúng grain: fact_daily_revenue, fact_resource_utilization, fact_product_sales_daily.
2. Quản lý transaction batch nguyên tử, etl_batch_log và checkpoint chỉ cập nhật khi thành công.
3. Kịch bản AC-05: Chạy lại cùng mẻ ETL không làm nhân đôi số liệu, rollback khi lỗi giữa mẻ.
4. Mã thoát chuẩn (exit code) và khả năng retry an toàn.
"""
import sys
import os
import unittest
import uuid
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
import pandas as pd
try:
    from sqlalchemy.engine import Engine, Connection  # type: ignore
except ImportError:
    class Connection:  # type: ignore
        pass
    class Engine:  # type: ignore
        pass

DATA_PLATFORM_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PIPELINE_DIR = os.path.join(DATA_PLATFORM_DIR, "pipeline")
for p in (DATA_PLATFORM_DIR, PIPELINE_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from load import (
    load_dim_dates,
    load_dimensions,
    load_fact_daily_revenue,
    load_fact_resource_utilization,
    load_fact_product_sales,
    load_batch_idempotent,
)
from main import (
    get_last_successful_timestamp,
    start_batch_log,
    finish_batch_log,
    run_etl_pipeline,
)


class TestLoadFunctionsGrainAndIdempotency(unittest.TestCase):

    def setUp(self):
        self.mock_conn = MagicMock(spec=Connection)
        self.mock_engine = MagicMock(spec=Engine)
        self.mock_engine.begin.return_value.__enter__.return_value = self.mock_conn

    def test_load_dim_dates_empty_returns_zero(self):
        result = load_dim_dates(self.mock_engine, pd.DataFrame())
        self.assertEqual(result, 0)
        self.mock_conn.execute.assert_not_called()

    def test_load_dim_dates_executes_on_conflict_do_nothing(self):
        df = pd.DataFrame([
            {"date_key": 20261115, "full_date": "2026-11-15", "day_of_week": 7, "day_name": "Sunday", "month": 11, "quarter": 4, "year": 2026, "is_weekend": True}
        ])
        result = load_dim_dates(self.mock_conn, df)
        self.assertEqual(result, 1)
        self.mock_conn.execute.assert_called_once()
        query_sql = str(self.mock_conn.execute.call_args[0][0])
        self.assertIn("ON CONFLICT (date_key) DO NOTHING", query_sql)

    def test_load_dimensions_empty_does_nothing(self):
        load_dimensions(self.mock_conn, {})
        self.mock_conn.execute.assert_not_called()

    def test_load_dimensions_upserts_all_dimensions(self):
        dims = {
            "tenants": pd.DataFrame([{"tenant_id": "t1", "tenant_name": "Tenant 1"}]),
            "branches": pd.DataFrame([{"branch_id": "b1", "tenant_id": "t1", "branch_name": "Branch 1", "city": "HCM", "is_active": True}]),
            "resources": pd.DataFrame([{"resource_id": "r1", "tenant_id": "t1", "branch_id": "b1", "resource_name": "Table 1", "resource_type": "TABLE_BILLIARDS", "capacity": 4}]),
            "catalog": pd.DataFrame([{"catalog_item_id": "c1", "tenant_id": "t1", "item_code": "SP01", "item_name": "Nuoc suoi", "unit": "chai"}]),
        }
        load_dimensions(self.mock_conn, dims)
        self.assertEqual(self.mock_conn.execute.call_count, 4)

    def test_load_fact_daily_revenue_grain_and_upsert(self):
        rev_df = pd.DataFrame([
            {
                "date_key": 20261115,
                "tenant_id": "tenant-01",
                "branch_id": "branch-01",
                "total_revenue": 500000.0,
                "product_revenue": 200000.0,
                "time_service_revenue": 300000.0,
                "completed_orders_count": 5,
                "cancelled_orders_count": 0,
                "average_order_value": 100000.0,
                "updated_at": datetime.now(timezone.utc)
            }
        ])
        loaded = load_fact_daily_revenue(self.mock_conn, rev_df)
        self.assertEqual(loaded, 1)
        query_sql = str(self.mock_conn.execute.call_args[0][0])
        self.assertIn("ON CONFLICT (tenant_id, branch_id, date_key) DO UPDATE SET", query_sql)
        self.assertIn("total_revenue = EXCLUDED.total_revenue", query_sql)

    def test_load_fact_resource_utilization_grain_and_upsert(self):
        util_df = pd.DataFrame([
            {
                "date_key": 20261115,
                "tenant_id": "tenant-01",
                "branch_id": "branch-01",
                "resource_id": "res-bida-01",
                "total_available_hours": 16.0,
                "total_occupied_hours": 8.0,
                "occupancy_rate_percentage": 50.0,
                "session_count": 4,
                "updated_at": datetime.now(timezone.utc)
            }
        ])
        loaded = load_fact_resource_utilization(self.mock_conn, util_df)
        self.assertEqual(loaded, 1)
        query_sql = str(self.mock_conn.execute.call_args[0][0])
        self.assertIn("ON CONFLICT (resource_id, date_key) DO UPDATE SET", query_sql)
        self.assertIn("occupancy_rate_percentage = EXCLUDED.occupancy_rate_percentage", query_sql)

    def test_load_fact_product_sales_grain_and_upsert(self):
        sales_df = pd.DataFrame([
            {
                "date_key": 20261115,
                "tenant_id": "tenant-01",
                "branch_id": "branch-01",
                "catalog_item_id": "item-sting-01",
                "quantity_sold": 10,
                "total_sales_amount": 150000.0,
                "updated_at": datetime.now(timezone.utc)
            }
        ])
        loaded = load_fact_product_sales(self.mock_conn, sales_df)
        self.assertEqual(loaded, 1)
        query_sql = str(self.mock_conn.execute.call_args[0][0])
        self.assertIn("ON CONFLICT (branch_id, catalog_item_id, date_key) DO UPDATE SET", query_sql)
        self.assertIn("quantity_sold = EXCLUDED.quantity_sold", query_sql)


class TestLoadBatchAtomicityAndAC05(unittest.TestCase):

    def setUp(self):
        self.mock_conn = MagicMock(spec=Connection)
        self.mock_engine = MagicMock(spec=Engine)
        self.mock_engine.begin.return_value.__enter__.return_value = self.mock_conn

    def test_ac05_load_batch_idempotent_runs_in_single_transaction(self):
        """
        AC-05: Toàn bộ mẻ nạp được thực hiện trong một Transaction nguyên tử duy nhất.
        """
        dim_dates_df = pd.DataFrame([{"date_key": 20261115, "full_date": "2026-11-15", "day_of_week": 7, "day_name": "Sunday", "month": 11, "quarter": 4, "year": 2026, "is_weekend": True}])
        dims = {"tenants": pd.DataFrame([{"tenant_id": "t1", "tenant_name": "Tenant 1"}])}
        rev_df = pd.DataFrame([{"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "total_revenue": 100000.0, "product_revenue": 0.0, "time_service_revenue": 100000.0, "completed_orders_count": 1, "cancelled_orders_count": 0, "average_order_value": 100000.0, "updated_at": datetime.now(timezone.utc)}])
        util_df = pd.DataFrame([{"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "resource_id": "r1", "total_available_hours": 16.0, "total_occupied_hours": 2.0, "occupancy_rate_percentage": 12.5, "session_count": 1, "updated_at": datetime.now(timezone.utc)}])
        sales_df = pd.DataFrame([{"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "catalog_item_id": "c1", "quantity_sold": 2, "total_sales_amount": 30000.0, "updated_at": datetime.now(timezone.utc)}])

        # Chạy lần 1
        c_rev1, c_util1, c_sales1 = load_batch_idempotent(
            self.mock_engine, dim_dates_df, dims, rev_df, util_df, sales_df
        )
        self.assertEqual(c_rev1, 1)
        self.assertEqual(c_util1, 1)
        self.assertEqual(c_sales1, 1)

        # Chạy lần 2 với cùng batch (mô phỏng chạy lặp lại)
        c_rev2, c_util2, c_sales2 = load_batch_idempotent(
            self.mock_engine, dim_dates_df, dims, rev_df, util_df, sales_df
        )
        self.assertEqual(c_rev2, 1)
        self.assertEqual(c_util2, 1)
        self.assertEqual(c_sales2, 1)

        # Kiểm tra transaction begin được gọi đúng 2 lần (mỗi mẻ 1 transaction trọn vẹn)
        self.assertEqual(self.mock_engine.begin.call_count, 2)

    def test_load_batch_idempotent_rolls_back_on_failure_mid_batch(self):
        """
        Kiểm thử khi nạp bảng Fact thứ 3 bị lỗi, toàn bộ transaction bị rollback và không có dữ liệu dở dang.
        """
        dim_dates_df = pd.DataFrame([{"date_key": 20261115, "full_date": "2026-11-15", "day_of_week": 7, "day_name": "Sunday", "month": 11, "quarter": 4, "year": 2026, "is_weekend": True}])
        dims = {}
        rev_df = pd.DataFrame([{"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "total_revenue": 100000.0, "product_revenue": 0.0, "time_service_revenue": 100000.0, "completed_orders_count": 1, "cancelled_orders_count": 0, "average_order_value": 100000.0, "updated_at": datetime.now(timezone.utc)}])
        util_df = pd.DataFrame([{"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "resource_id": "r1", "total_available_hours": 16.0, "total_occupied_hours": 2.0, "occupancy_rate_percentage": 12.5, "session_count": 1, "updated_at": datetime.now(timezone.utc)}])
        sales_df = pd.DataFrame([{"date_key": 20261115, "tenant_id": "t1", "branch_id": "b1", "catalog_item_id": "c1", "quantity_sold": 2, "total_sales_amount": 30000.0, "updated_at": datetime.now(timezone.utc)}])

        # Giả lập lỗi ở bước nạp thứ 3
        call_count = [0]
        def side_effect_execute(*args, **kwargs):
            call_count[0] += 1
            if call_count[0] >= 3:
                raise RuntimeError("Database disk full or constraint error!")

        self.mock_conn.execute.side_effect = side_effect_execute

        with self.assertRaises(RuntimeError):
            load_batch_idempotent(self.mock_engine, dim_dates_df, dims, rev_df, util_df, sales_df)

        # Xác nhận context manager __exit__ được gọi với ngoại lệ (kích hoạt rollback)
        exit_call = self.mock_engine.begin.return_value.__exit__
        self.assertTrue(exit_call.called)
        self.assertIsNotNone(exit_call.call_args[0][0])


class TestEtlBatchLogAndCheckpoint(unittest.TestCase):

    def setUp(self):
        self.mock_conn = MagicMock(spec=Connection)
        self.mock_engine = MagicMock(spec=Engine)
        self.mock_engine.begin.return_value.__enter__.return_value = self.mock_conn

    def test_start_batch_log_initializes_running_with_null_checkpoint(self):
        batch_id = start_batch_log(self.mock_engine)
        self.assertIsInstance(batch_id, uuid.UUID)

        self.mock_conn.execute.assert_called_once()
        query_sql = str(self.mock_conn.execute.call_args[0][0])
        params = self.mock_conn.execute.call_args[0][1]

        self.assertIn("'RUNNING'", query_sql)
        self.assertIn("NULL", query_sql)
        self.assertEqual(params["batch_id"], batch_id)

    def test_finish_batch_log_success_updates_checkpoint(self):
        batch_id = uuid.uuid4()
        checkpoint = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)
        finish_batch_log(
            self.mock_engine, batch_id, "SUCCESS",
            records_extracted=100, records_loaded=98,
            checkpoint_timestamp=checkpoint, error_message=None
        )

        query_sql = str(self.mock_conn.execute.call_args[0][0])
        params = self.mock_conn.execute.call_args[0][1]

        self.assertIn("status = 'SUCCESS'", query_sql)
        self.assertIn("last_extracted_timestamp = :checkpoint", query_sql)
        self.assertEqual(params["checkpoint"], checkpoint)
        self.assertEqual(params["extracted"], 100)
        self.assertEqual(params["loaded"], 98)

    def test_finish_batch_log_failed_does_not_update_checkpoint(self):
        batch_id = uuid.uuid4()
        finish_batch_log(
            self.mock_engine, batch_id, "FAILED",
            records_extracted=50, records_loaded=0,
            checkpoint_timestamp=None, error_message="Network dropped"
        )

        query_sql = str(self.mock_conn.execute.call_args[0][0])
        params = self.mock_conn.execute.call_args[0][1]

        self.assertIn("status = :status", query_sql)
        self.assertNotIn("last_extracted_timestamp = :checkpoint", query_sql)
        self.assertEqual(params["status"], "FAILED")
        self.assertEqual(params["err"], "Network dropped")

    def test_get_last_successful_timestamp_reads_only_success_status(self):
        mock_connect = MagicMock(spec=Connection)
        self.mock_engine.connect.return_value.__enter__.return_value = mock_connect
        expected_ts = datetime(2026, 11, 14, 18, 0, 0, tzinfo=timezone.utc)
        mock_connect.execute.return_value.fetchone.return_value = (expected_ts,)

        ts = get_last_successful_timestamp(self.mock_engine)
        self.assertEqual(ts, expected_ts)

        query_sql = str(mock_connect.execute.call_args[0][0])
        self.assertIn("WHERE status = 'SUCCESS'", query_sql)


class TestPipelineOrchestrationAndExitCodes(unittest.TestCase):

    @patch("main.get_database_engine")
    @patch("main.get_last_successful_timestamp")
    @patch("main.start_batch_log")
    @patch("main.finish_batch_log")
    @patch("main.extract_dimension_sources")
    @patch("main.extract_affected_revenue_groups", return_value=[])
    @patch("main.extract_revenue_source_for_groups", return_value=(pd.DataFrame(), pd.DataFrame()))
    @patch("main.extract_paid_order_items_for_groups", return_value=pd.DataFrame())
    @patch("main.extract_affected_sessions_full_days", return_value=(pd.DataFrame(), set()))
    @patch("main.load_batch_idempotent")
    @patch("main.run_data_quality_gate", return_value=(pd.DataFrame(), pd.DataFrame(), pd.DataFrame(), ["invalid fact"]))
    def test_quality_violation_fails_batch_without_loading_or_checkpoint(
        self, mock_quality, mock_load, mock_sessions, mock_items, mock_revenue, mock_groups,
        mock_dims, mock_finish, mock_start, mock_last, mock_engine
    ):
        mock_last.return_value = datetime(2026, 11, 15, tzinfo=timezone.utc)
        mock_start.return_value = uuid.uuid4()
        mock_dims.return_value = {}
        self.assertEqual(run_etl_pipeline(current_cutoff=datetime(2026, 11, 16, tzinfo=timezone.utc)), 1)
        mock_load.assert_not_called()
        self.assertEqual(mock_finish.call_args.args[2], "FAILED")
        self.assertIsNone(mock_finish.call_args.kwargs.get("checkpoint_timestamp"))

    @patch("main.get_database_engine")
    @patch("main.get_last_successful_timestamp")
    @patch("main.start_batch_log")
    @patch("main.finish_batch_log")
    @patch("main.extract_dimension_sources")
    @patch("main.extract_affected_revenue_groups")
    @patch("main.extract_revenue_source_for_groups")
    @patch("main.extract_paid_order_items_for_groups")
    @patch("main.extract_affected_sessions_full_days")
    @patch("main.load_batch_idempotent")
    def test_run_etl_pipeline_success_returns_zero(
        self,
        mock_load,
        mock_extract_sessions,
        mock_extract_items,
        mock_extract_rev_sources,
        mock_affected_groups,
        mock_dims,
        mock_finish,
        mock_start,
        mock_last_ts,
        mock_engine
    ):
        mock_last_ts.return_value = datetime(2026, 11, 15, 0, 0, 0, tzinfo=timezone.utc)
        mock_start.return_value = uuid.uuid4()
        mock_dims.return_value = {}
        mock_affected_groups.return_value = []
        mock_extract_rev_sources.return_value = (pd.DataFrame(), pd.DataFrame())
        mock_extract_items.return_value = pd.DataFrame()
        mock_extract_sessions.return_value = (pd.DataFrame(), set())
        mock_load.return_value = (0, 0, 0)

        cutoff = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)
        exit_code = run_etl_pipeline(current_cutoff=cutoff, replay_window_minutes=15)

        self.assertEqual(exit_code, 0)
        source_conn = mock_engine.return_value.connect.return_value.__enter__.return_value
        source_conn.execution_options.assert_called_once_with(isolation_level="REPEATABLE READ")
        with mock_dims.call_args.args[0].connect() as extracted_conn:
            self.assertIs(extracted_conn, source_conn)
        self.assertIs(mock_affected_groups.call_args.args[0], mock_dims.call_args.args[0])
        self.assertIs(mock_extract_rev_sources.call_args.args[0], mock_dims.call_args.args[0])
        self.assertIs(mock_extract_items.call_args.args[0], mock_dims.call_args.args[0])
        self.assertIs(mock_extract_sessions.call_args.args[0], mock_dims.call_args.args[0])
        mock_finish.assert_called_once()
        self.assertEqual(mock_finish.call_args[0][2], "SUCCESS")

    @patch("main.get_database_engine")
    @patch("main.get_last_successful_timestamp")
    @patch("main.start_batch_log")
    @patch("main.finish_batch_log")
    @patch("main.extract_dimension_sources")
    def test_run_etl_pipeline_failure_returns_one_and_logs_failed(
        self,
        mock_dims,
        mock_finish,
        mock_start,
        mock_last_ts,
        mock_engine
    ):
        mock_last_ts.return_value = datetime(2026, 11, 15, 0, 0, 0, tzinfo=timezone.utc)
        mock_start.return_value = uuid.uuid4()
        # Giả lập lỗi ở bước extract
        mock_dims.side_effect = RuntimeError("Connection dropped abruptly!")

        cutoff = datetime(2026, 11, 15, 12, 0, 0, tzinfo=timezone.utc)
        exit_code = run_etl_pipeline(current_cutoff=cutoff)

        self.assertEqual(exit_code, 1)
        mock_finish.assert_called_once()
        self.assertEqual(mock_finish.call_args[0][2], "FAILED")
        self.assertIn("Connection dropped abruptly!", str(mock_finish.call_args[1].get("error_message") or mock_finish.call_args[0][5]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
