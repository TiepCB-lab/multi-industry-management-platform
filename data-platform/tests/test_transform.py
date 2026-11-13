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
        transform_product_sales,
        generate_dim_dates,
    )
except ImportError:
    from transform import (  # type: ignore[import-not-found]
        transform_daily_revenue,
        transform_product_sales,
        generate_dim_dates,
    )

import pandas as pd
from datetime import datetime, timezone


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
