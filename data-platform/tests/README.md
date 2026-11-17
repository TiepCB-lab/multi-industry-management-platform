# Data Platform Test Suite

Thư mục chứa toàn bộ kiểm thử đơn vị và kiểm thử tích hợp của Data Platform.

## Cấu trúc thư mục

```
data-platform/tests/
├── __init__.py
├── test_transform.py            # WBS 5.2: Kiểm tra logic biến đổi doanh thu (fact_daily_revenue), hiệu suất khai thác tài nguyên (fact_resource_utilization) và mặt hàng (fact_product_sales_daily)
├── test_extract_and_quality.py  # WBS 5.4: Kiểm tra trích xuất tăng dần (watermark/cutoff/replay window) và cổng kiểm định chất lượng (Data Quality Gate)
├── test_load_and_idempotency.py    # WBS 6.1: Kiểm tra nạp lũy thừa (Idempotent Load), transaction batch, kịch bản AC-05 và checkpoint etl_batch_log
└── README.md
```

## Cách chạy kiểm thử

Chạy từ thư mục `data-platform`:

```bash
# Cách 1: Chạy trực tiếp từng file test
python tests/test_transform.py
python tests/test_extract_and_quality.py
python tests/test_load_and_idempotency.py

# Cách 2: Tự động phát hiện toàn bộ test bằng unittest
python -m unittest discover -s tests
```
