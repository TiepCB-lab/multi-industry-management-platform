# Data Platform Test Suite

Thư mục chứa toàn bộ kiểm thử đơn vị và kiểm thử tích hợp của Data Platform.

## Cấu trúc thư mục

```
data-platform/tests/
├── __init__.py
├── test_transform.py      # Kiểm tra logic biến đổi doanh thu (fact_daily_revenue), hiệu suất khai thác tài nguyên (fact_resource_utilization) và mặt hàng (fact_product_sales_daily)
└── README.md
```

## Cách chạy kiểm thử

Chạy từ thư mục `data-platform`:

```bash
# Cách 1: Chạy trực tiếp file test
python tests/test_transform.py

# Cách 2: Tự động phát hiện toàn bộ test bằng unittest
python -m unittest discover -s tests
```

