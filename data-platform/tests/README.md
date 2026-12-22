# Data platform tests

This directory contains Python tests for the data pipeline:

- `test_transform.py`: transformation of revenue, resource utilization, and product sales data.
- `test_extract_and_quality.py`: incremental extraction, cutoff/replay handling, and data-quality checks.
- `test_load_and_idempotency.py`: loading, idempotency, batch transactions, and checkpoint behavior.
- `test_etl_automation.py`: scheduling and coordination behavior.
- `test_uat_pipeline_regression.py`: pipeline regression scenarios.

From `data-platform`, install the locked Linux dependencies with Python 3.11 and run the suite:

```bash
python -m pip install --only-binary :all: --require-hashes -r pipeline/requirements.lock
python -m unittest discover -s tests -v
```

These tests include fixtures and mocks. They do not establish that a real ETL batch ran successfully or that results reconcile with operational transactions on PostgreSQL. Verify those scenarios separately against an isolated test database.
