"""
WBS 3.4 — Bộ kiểm thử biến đổi dữ liệu (Data Transform Tests) cho Data Platform.

Chạy:
  cd data-platform
  python tests/test_transform.py
hoặc:
  python -m unittest discover -s tests
"""
import sys
import os
import unittest

# Đảm bảo đường dẫn data-platform và pipeline đều có trong sys.path khi chạy test
DATA_PLATFORM_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PIPELINE_DIR = os.path.join(DATA_PLATFORM_DIR, "pipeline")
for p in (DATA_PLATFORM_DIR, PIPELINE_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

try:
    from pipeline.transform import (  # type: ignore[import-not-found]
        transform_daily_revenue,
        transform_resource_utilization,
        transform_product_sales,
        generate_dim_dates,
    )
except ImportError:
    from transform import (  # type: ignore[import-not-found]
        transform_daily_revenue,
        transform_resource_utilization,
        transform_product_sales,
        generate_dim_dates,
    )

import pandas as pd
from datetime import datetime, timezone
from zoneinfo import ZoneInfo


def make_orders(**overrides):
    defaults = {
        "order_id":        ["ord-001"],
        "tenant_id":       ["tenant-A"],
        "branch_id":       ["branch-01"],
        "status":          ["COMPLETED"],
        "subtotal":        [170000.0],
        "time_charge":     [0.0],
        "tax_amount":      [0.0],
        "discount_amount": [0.0],
        "total_amount":    [170000.0],
        "created_at":      [datetime(2026, 11, 13, 10, 0, 0, tzinfo=timezone.utc)],
        "updated_at":      [datetime(2026, 11, 13, 10, 5, 0, tzinfo=timezone.utc)],
    }
    defaults.update(overrides)
    return pd.DataFrame(defaults)


def make_items(**overrides):
    defaults = {
        "order_item_id":      ["item-001"],
        "order_id":           ["ord-001"],
        "catalog_item_id":    ["prod-pho"],
        "item_code_snapshot": ["PH01"],
        "item_name_snapshot": ["Phở bò đặc biệt"],
        "unit_price_snapshot":[85000.0],
        "quantity":           [2],
        "total_price":        [170000.0],
        "created_at":         [datetime(2026, 11, 13, 10, 0, 0, tzinfo=timezone.utc)],
    }
    defaults.update(overrides)
    return pd.DataFrame(defaults)


def make_sessions(**overrides):
    defaults = {
        "session_id":        ["ses-001"],
        "tenant_id":         ["tenant-A"],
        "branch_id":         ["branch-01"],
        "resource_id":       ["res-bida-01"],
        "order_id":          ["ord-001"],
        "pricing_policy_id": ["pol-001"],
        "start_time":        [datetime(2026, 11, 13, 14, 0, 0, tzinfo=timezone.utc)],
        "end_time":          [datetime(2026, 11, 13, 15, 15, 0, tzinfo=timezone.utc)],
        "duration_minutes":  [75],
        "time_charge":       [75000.0],
        "status":            ["COMPLETED"],
        "created_at":        [datetime(2026, 11, 13, 14, 0, 0, tzinfo=timezone.utc)],
        "updated_at":        [datetime(2026, 11, 13, 15, 15, 0, tzinfo=timezone.utc)],
    }
    defaults.update(overrides)
    return pd.DataFrame(defaults)


class TestDailyRevenue(unittest.TestCase):

    def test_basic_fnb_order_grain(self):
        result = transform_daily_revenue(make_orders())
        self.assertEqual(len(result), 1)
        row = result.iloc[0]
        self.assertEqual(row["date_key"], 20261113)
        self.assertEqual(row["total_revenue"], 170000.0)
        self.assertEqual(row["product_revenue"], 170000.0)
        self.assertEqual(row["time_service_revenue"], 0.0)
        self.assertEqual(row["completed_orders_count"], 1)
        self.assertEqual(row["cancelled_orders_count"], 0)

    def test_cancelled_order_excluded_from_revenue(self):
        orders = pd.concat([
            make_orders(order_id=["ord-001"], status=["COMPLETED"], total_amount=[170000.0]),
            make_orders(order_id=["ord-002"], status=["CANCELLED"], total_amount=[85000.0]),
        ], ignore_index=True)
        result = transform_daily_revenue(orders)
        row = result.iloc[0]
        self.assertEqual(row["total_revenue"], 170000.0)
        self.assertEqual(row["completed_orders_count"], 1)
        self.assertEqual(row["cancelled_orders_count"], 1)

    def test_multiple_branches_separate_grain(self):
        orders = pd.concat([
            make_orders(order_id=["ord-001"], branch_id=["branch-01"]),
            make_orders(order_id=["ord-002"], branch_id=["branch-02"]),
        ], ignore_index=True)
        result = transform_daily_revenue(orders)
        self.assertEqual(len(result), 2)

    def test_multiple_dates_separate_grain(self):
        orders = pd.concat([
            make_orders(order_id=["ord-001"],
                        created_at=[datetime(2026, 11, 13, 10, 0, 0, tzinfo=timezone.utc)]),
            make_orders(order_id=["ord-002"],
                        created_at=[datetime(2026, 11, 14, 10, 0, 0, tzinfo=timezone.utc)]),
        ], ignore_index=True)
        result = transform_daily_revenue(orders)
        self.assertEqual(len(result), 2)
        date_keys = set(result["date_key"].tolist())
        self.assertIn(20261113, date_keys)
        self.assertIn(20261114, date_keys)

    def test_average_order_value(self):
        orders = pd.concat([
            make_orders(order_id=["ord-001"], status=["COMPLETED"], total_amount=[170000.0]),
            make_orders(order_id=["ord-002"], status=["COMPLETED"], total_amount=[230000.0]),
        ], ignore_index=True)
        result = transform_daily_revenue(orders)
        row = result.iloc[0]
        self.assertEqual(row["completed_orders_count"], 2)
        self.assertAlmostEqual(row["average_order_value"], 200000.0)

    def test_negative_revenue_clamped_to_zero(self):
        orders = make_orders(status=["COMPLETED"], total_amount=[-5000.0])
        result = transform_daily_revenue(orders)
        self.assertEqual(result.iloc[0]["total_revenue"], 0.0)

    def test_empty_orders_returns_empty(self):
        result = transform_daily_revenue(pd.DataFrame())
        self.assertTrue(result.empty)

    def test_time_charge_tach_biet_product_revenue(self):
        orders = make_orders(
            status=["COMPLETED"],
            subtotal=[120000.0], time_charge=[60000.0], total_amount=[180000.0],
        )
        result = transform_daily_revenue(orders)
        row = result.iloc[0]
        self.assertEqual(row["product_revenue"], 120000.0)
        self.assertEqual(row["time_service_revenue"], 60000.0)
        self.assertEqual(row["total_revenue"], 180000.0)

    def test_cross_midnight_uses_created_at_date(self):
        orders = make_orders(
            created_at=[datetime(2026, 11, 12, 16, 30, 0, tzinfo=timezone.utc)],
            total_amount=[100000.0],
        )
        result = transform_daily_revenue(orders)
        self.assertEqual(result.iloc[0]["date_key"], 20261112)

    def test_tax_and_discount_unification(self):
        # Đơn hàng có subtotal=100.000, time_charge=50.000, tax=15.000, discount=10.000 -> total=155.000
        orders = make_orders(
            subtotal=[100000.0],
            time_charge=[50000.0],
            tax_amount=[15000.0],
            discount_amount=[10000.0],
            total_amount=[155000.0],
            status=["COMPLETED"]
        )
        result = transform_daily_revenue(orders)
        self.assertEqual(len(result), 1)
        row = result.iloc[0]
        self.assertEqual(row["product_revenue"], 100000.0)
        self.assertEqual(row["time_service_revenue"], 50000.0)
        self.assertEqual(row["total_revenue"], 155000.0)
        self.assertEqual(row["average_order_value"], 155000.0)

    def test_open_and_pending_orders_excluded(self):
        # Chỉ COMPLETED và CANCELLED được xử lý; OPEN/PENDING_PAYMENT không được tính
        orders = pd.concat([
            make_orders(order_id=["ord-001"], status=["OPEN"], total_amount=[50000.0]),
            make_orders(order_id=["ord-002"], status=["PENDING_PAYMENT"], total_amount=[80000.0]),
        ], ignore_index=True)
        result = transform_daily_revenue(orders)
        self.assertTrue(result.empty)

    def test_vietnam_timezone_date_key_conversion(self):
        # 17:30 UTC ngày 13/11 = 00:30 ngày 14/11 giờ VN -> date_key phải là 20261114
        order_late = make_orders(
            order_id=["ord-late"],
            created_at=[datetime(2026, 11, 13, 17, 30, 0, tzinfo=timezone.utc)],
            total_amount=[120000.0]
        )
        result_late = transform_daily_revenue(order_late)
        self.assertEqual(result_late.iloc[0]["date_key"], 20261114)

        # 16:30 UTC ngày 13/11 = 23:30 ngày 13/11 giờ VN -> date_key phải là 20261113
        order_early = make_orders(
            order_id=["ord-early"],
            created_at=[datetime(2026, 11, 13, 16, 30, 0, tzinfo=timezone.utc)],
            total_amount=[120000.0]
        )
        result_early = transform_daily_revenue(order_early)
        self.assertEqual(result_early.iloc[0]["date_key"], 20261113)


class TestProductSales(unittest.TestCase):

    def test_basic_product_sales_grain(self):
        result = transform_product_sales(make_items(), make_orders())
        self.assertEqual(len(result), 1)
        row = result.iloc[0]
        self.assertEqual(row["catalog_item_id"], "prod-pho")
        self.assertEqual(row["quantity_sold"], 2)
        self.assertEqual(row["total_sales_amount"], 170000.0)

    def test_same_product_aggregated(self):
        items = pd.concat([
            make_items(order_item_id=["item-001"], order_id=["ord-001"],
                       quantity=[2], total_price=[170000.0]),
            make_items(order_item_id=["item-002"], order_id=["ord-002"],
                       quantity=[1], total_price=[85000.0]),
        ], ignore_index=True)
        orders = pd.concat([
            make_orders(order_id=["ord-001"], status=["COMPLETED"]),
            make_orders(order_id=["ord-002"], status=["COMPLETED"]),
        ], ignore_index=True)
        result = transform_product_sales(items, orders)
        self.assertEqual(len(result), 1)
        row = result.iloc[0]
        self.assertEqual(row["quantity_sold"], 3)
        self.assertEqual(row["total_sales_amount"], 255000.0)

    def test_cancelled_order_items_excluded(self):
        items = pd.concat([
            make_items(order_item_id=["item-001"], order_id=["ord-001"],
                       quantity=[2], total_price=[170000.0]),
            make_items(order_item_id=["item-002"], order_id=["ord-002"],
                       quantity=[5], total_price=[425000.0]),
        ], ignore_index=True)
        orders = pd.concat([
            make_orders(order_id=["ord-001"], status=["COMPLETED"]),
            make_orders(order_id=["ord-002"], status=["CANCELLED"]),
        ], ignore_index=True)
        result = transform_product_sales(items, orders)
        self.assertEqual(len(result), 1)
        self.assertEqual(result.iloc[0]["quantity_sold"], 2)

    def test_different_products_separate_grain(self):
        items = pd.concat([
            make_items(order_item_id=["item-001"], catalog_item_id=["prod-pho"],
                       total_price=[85000.0], quantity=[1]),
            make_items(order_item_id=["item-002"], catalog_item_id=["prod-cafe"],
                       total_price=[30000.0], quantity=[1]),
        ], ignore_index=True)
        result = transform_product_sales(items, make_orders())
        self.assertEqual(len(result), 2)

    def test_empty_inputs_return_empty(self):
        self.assertTrue(transform_product_sales(pd.DataFrame(), make_orders()).empty)
        self.assertTrue(transform_product_sales(make_items(), pd.DataFrame()).empty)


class TestResourceUtilization(unittest.TestCase):

    def test_basic_entertainment_ac02_grain(self):
        # AC-02: Chơi 1 giờ 15 phút = 75 phút = 1.25 giờ trên bàn Bida 01
        sessions = make_sessions()
        result = transform_resource_utilization(sessions, available_hours_per_day=16.0)
        self.assertEqual(len(result), 1)
        row = result.iloc[0]
        self.assertEqual(row["date_key"], 20261113)
        self.assertEqual(row["resource_id"], "res-bida-01")
        self.assertEqual(row["total_occupied_hours"], 1.25)
        self.assertEqual(row["total_available_hours"], 16.0)
        # 1.25 / 16.0 * 100 = 7.8125 -> 7.81%
        self.assertAlmostEqual(row["occupancy_rate_percentage"], 7.81, places=2)
        self.assertEqual(row["session_count"], 1)

    def test_cancelled_sessions_excluded(self):
        # Phiên CANCELLED không được tính vào occupied hours
        sessions = pd.concat([
            make_sessions(session_id=["ses-001"], status=["COMPLETED"], duration_minutes=[75]),
            make_sessions(session_id=["ses-002"], status=["CANCELLED"], duration_minutes=[30]),
        ], ignore_index=True)
        result = transform_resource_utilization(sessions, available_hours_per_day=16.0)
        self.assertEqual(len(result), 1)
        self.assertEqual(result.iloc[0]["total_occupied_hours"], 1.25)
        self.assertEqual(result.iloc[0]["session_count"], 1)

    def test_cross_midnight_session_split(self):
        # Phiên qua ngày theo giờ Việt Nam: từ 22:30 ngày 13 đến 01:30 ngày 14 (tổng 180 phút = 3 giờ)
        # Tách thành: ngày 13 = 90 phút (1.5h), ngày 14 = 90 phút (1.5h)
        sessions = make_sessions(
            session_id=["ses-midnight"],
            start_time=[datetime(2026, 11, 13, 22, 30, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))],
            end_time=[datetime(2026, 11, 14, 1, 30, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))],
            duration_minutes=[180]
        )
        result = transform_resource_utilization(sessions, available_hours_per_day=16.0)
        self.assertEqual(len(result), 2)
        row13 = result[result["date_key"] == 20261113].iloc[0]
        row14 = result[result["date_key"] == 20261114].iloc[0]
        self.assertEqual(row13["total_occupied_hours"], 1.5)
        self.assertEqual(row14["total_occupied_hours"], 1.5)
        self.assertEqual(row13["session_count"], 1)
        self.assertEqual(row14["session_count"], 1)

    def test_vietnam_timezone_cross_midnight_from_utc(self):
        # Timestamps từ DB Postgres lưu UTC: 15:30 UTC (= 22:30 VN) đến 18:30 UTC (= 01:30 VN hôm sau)
        # Tại UTC vẫn là ngày 13, nhưng khi chuyển múi giờ Asia/Ho_Chi_Minh phải tách đúng 2 ngày
        sessions = make_sessions(
            session_id=["ses-utc-db"],
            start_time=[datetime(2026, 11, 13, 15, 30, 0, tzinfo=timezone.utc)],
            end_time=[datetime(2026, 11, 13, 18, 30, 0, tzinfo=timezone.utc)],
            duration_minutes=[180]
        )
        result = transform_resource_utilization(sessions, available_hours_per_day=16.0)
        self.assertEqual(len(result), 2)
        row13 = result[result["date_key"] == 20261113].iloc[0]
        row14 = result[result["date_key"] == 20261114].iloc[0]
        self.assertEqual(row13["total_occupied_hours"], 1.5)
        self.assertEqual(row14["total_occupied_hours"], 1.5)
        self.assertEqual(row13["session_count"], 1)
        self.assertEqual(row14["session_count"], 1)

    def test_occupancy_rate_clamped_at_100(self):
        # Nếu tổng số giờ sử dụng vượt quá available_hours trong cùng ngày, tỷ lệ lấp đầy tối đa 100%
        # Chơi 18 giờ (1080 phút) từ 05:00 đến 23:00 cùng ngày trong giờ địa phương
        sessions = make_sessions(
            duration_minutes=[1080],
            start_time=[datetime(2026, 11, 13, 5, 0, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))],
            end_time=[datetime(2026, 11, 13, 23, 0, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))],
        )
        result = transform_resource_utilization(sessions, available_hours_per_day=16.0)
        self.assertEqual(len(result), 1)
        self.assertEqual(result.iloc[0]["total_occupied_hours"], 18.0)
        self.assertEqual(result.iloc[0]["occupancy_rate_percentage"], 100.0)

    def test_no_duplicate_sessions_in_occupancy(self):
        # Cùng 1 session với 2 bản ghi hoặc 2 lát cắt trong cùng 1 ngày không được nhân đôi session_count
        sessions = pd.concat([
            make_sessions(session_id=["ses-same"], duration_minutes=[30],
                          start_time=[datetime(2026, 11, 13, 8, 0, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))],
                          end_time=[datetime(2026, 11, 13, 8, 30, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))]),
            make_sessions(session_id=["ses-same"], duration_minutes=[45],
                          start_time=[datetime(2026, 11, 13, 9, 0, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))],
                          end_time=[datetime(2026, 11, 13, 9, 45, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))]),
        ], ignore_index=True)
        result = transform_resource_utilization(sessions)
        self.assertEqual(len(result), 1)
        self.assertEqual(result.iloc[0]["session_count"], 1)
        self.assertEqual(result.iloc[0]["total_occupied_hours"], 1.25)

    def test_multiple_resources_separate_grain(self):
        # Hai bàn khác nhau trong cùng một ngày tạo ra 2 bản ghi riêng
        sessions = pd.concat([
            make_sessions(session_id=["ses-001"], resource_id=["res-bida-01"]),
            make_sessions(session_id=["ses-002"], resource_id=["res-bida-02"]),
        ], ignore_index=True)
        result = transform_resource_utilization(sessions)
        self.assertEqual(len(result), 2)

    def test_empty_sessions_returns_empty(self):
        self.assertTrue(transform_resource_utilization(pd.DataFrame()).empty)


class TestGenerateDimDates(unittest.TestCase):

    def test_friday_not_weekend(self):
        result = generate_dim_dates(
            start_date=datetime(2026, 11, 13).date(),
            end_date=datetime(2026, 11, 13).date()
        )
        row = result.iloc[0]
        self.assertEqual(row["date_key"], 20261113)
        self.assertEqual(row["month"], 11)
        self.assertEqual(row["year"], 2026)
        self.assertEqual(row["quarter"], 4)
        self.assertFalse(row["is_weekend"])

    def test_saturday_is_weekend(self):
        result = generate_dim_dates(
            start_date=datetime(2026, 11, 15).date(),
            end_date=datetime(2026, 11, 15).date()
        )
        self.assertTrue(result.iloc[0]["is_weekend"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
