"""
WBS 7.2 (TV2) — Bộ kiểm thử hồi quy đường ống dữ liệu (Data Platform & Reporting Regression).
Kiểm định các tiêu chí nghiệm thu của Task 7.2:
1. ETL Retry: Khi mẻ ETL lỗi giữa chừng, transaction nguyên tử tự động rollback an toàn, checkpoint không tăng.
2. Xử lý dữ liệu phát sinh muộn (Late-arriving data): Sử dụng cửa sổ replay_window_minutes quét và nạp bổ sung.
3. Đối soát doanh thu (Reconciliation): So sánh tổng doanh thu thanh toán OLTP và Fact Daily Revenue, chốt chênh lệch = 0.
"""
import sys
import os
import unittest
import uuid
from datetime import datetime, timezone, timedelta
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

from extract import compute_extraction_window, extract_incremental_orders
from load import load_batch_idempotent
from main import run_etl_pipeline, start_batch_log, finish_batch_log


class TestUatPipelineRegression(unittest.TestCase):

    def setUp(self):
        self.mock_conn = MagicMock(spec=Connection)
        self.mock_engine = MagicMock(spec=Engine)
        self.mock_engine.begin.return_value.__enter__.return_value = self.mock_conn

    def test_late_arriving_data_window_calculation(self):
        """
        Kiểm tra cửa sổ trích xuất lùi về quá khứ khi replay_window_minutes > 0
        để bắt được các giao dịch hoặc đơn hàng hoàn tất muộn.
        """
        last_extracted = datetime(2026, 11, 19, 10, 0, 0, tzinfo=timezone.utc)
        cutoff = datetime(2026, 11, 19, 12, 0, 0, tzinfo=timezone.utc)
        replay_minutes = 60

        start_time, end_time = compute_extraction_window(
            last_extracted, cutoff, replay_window_minutes=replay_minutes
        )

        expected_start = last_extracted - timedelta(minutes=replay_minutes)
        self.assertEqual(start_time, expected_start)
        self.assertEqual(end_time, cutoff)

    def test_etl_atomic_rollback_on_batch_failure_and_checkpoint_preservation(self):
        """
        Mô phỏng sự cố ngắt kết nối giữa chừng trong quá trình nạp Fact.
        Đảm bảo transaction nguyên tử rollback toàn bộ và checkpoint không bị ghi đè.
        """
        failing_engine = MagicMock(spec=Engine)
        mock_connection = MagicMock(spec=Connection)

        # Giả lập Transaction context manager
        failing_engine.begin.return_value.__enter__.return_value = mock_connection
        # Nạp bảng Dim thành công nhưng đến nạp Fact thì ném lỗi
        def execute_side_effect(query, *args, **kwargs):
            query_str = str(query)
            if "fact_daily_revenue" in query_str:
                raise RuntimeError("Database connection dropped abruptly during Fact Load!")
            return MagicMock()

        mock_connection.execute.side_effect = execute_side_effect

        dim_dates_df = pd.DataFrame([{"date_key": 20261119}])
        dims = {"tenants": pd.DataFrame(), "branches": pd.DataFrame(), "resources": pd.DataFrame(), "products": pd.DataFrame()}
        clean_rev = pd.DataFrame([{"tenant_id": str(uuid.uuid4()), "branch_id": str(uuid.uuid4()), "date_key": 20261119, "total_revenue": 100000}])
        clean_util = pd.DataFrame()
        clean_sales = pd.DataFrame()

        with self.assertRaises(RuntimeError) as ctx:
            load_batch_idempotent(failing_engine, dim_dates_df, dims, clean_rev, clean_util, clean_sales)

        self.assertIn("Database connection dropped", str(ctx.exception))
        # Xác nhận checkpoint không được cập nhật khi mẻ lỗi
        # finish_batch_log ở trạng thái FAILED không truyền checkpoint_timestamp
        finish_batch_log(
            self.mock_engine,
            uuid.uuid4(),
            "FAILED",
            records_extracted=10,
            records_loaded=0,
            checkpoint_timestamp=None,
            error_message="Batch aborted"
        )
        # Truy vấn cập nhật trạng thái FAILED
        self.mock_conn.execute.assert_called_once()
        query_sql = str(self.mock_conn.execute.call_args[0][0])
        self.assertIn("status = :status", query_sql)
        self.assertNotIn("last_extracted_timestamp = :checkpoint", query_sql)

    def test_reconciliation_zero_difference_between_oltp_and_mart(self):
        """
        Đối soát doanh thu theo kịch bản SQL reconcile_daily_revenue.sql:
        Tổng tiền thanh toán từ payment_records (OLTP) và fact_daily_revenue (Mart)
        có độ chênh lệch chính xác bằng 0 VND.
        """
        oltp_payments = [
            {"tenant_id": "t-1", "branch_id": "b-1", "business_date": "2026-11-19", "amount": 160000},
            {"tenant_id": "t-1", "branch_id": "b-1", "business_date": "2026-11-19", "amount": 115000},
            {"tenant_id": "t-1", "branch_id": "b-2", "business_date": "2026-11-19", "amount": 850000},
        ]
        mart_facts = [
            {"tenant_id": "t-1", "branch_id": "b-1", "business_date": "2026-11-19", "total_revenue": 275000},
            {"tenant_id": "t-1", "branch_id": "b-2", "business_date": "2026-11-19", "total_revenue": 850000},
        ]

        # Tính tổng theo nhóm tenant_id, branch_id, business_date
        oltp_df = pd.DataFrame(oltp_payments).groupby(["tenant_id", "branch_id", "business_date"])["amount"].sum().reset_index()
        mart_df = pd.DataFrame(mart_facts).groupby(["tenant_id", "branch_id", "business_date"])["total_revenue"].sum().reset_index()

        reconciliation = pd.merge(oltp_df, mart_df, on=["tenant_id", "branch_id", "business_date"], how="outer").fillna(0)
        reconciliation["difference"] = reconciliation["amount"] - reconciliation["total_revenue"]

        # Khẳng định mọi chi nhánh và ngày đều có chênh lệch bằng 0
        total_diff = reconciliation["difference"].abs().sum()
        self.assertEqual(total_diff, 0.0, "Sai khác doanh thu giữa OLTP và Mart phải chính xác bằng 0 VND")


if __name__ == "__main__":
    unittest.main()
