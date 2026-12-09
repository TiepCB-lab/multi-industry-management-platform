"""
Kiểm thử đơn vị cho cơ chế tự động hóa ETL:
1. Chờ schema analytics sẵn sàng sau khi Flyway hoàn tất migration.
2. Khóa PostgreSQL advisory lock chống chạy đồng thời hai mẻ ETL.
3. Vòng lặp scheduler định kỳ, phục hồi sau lỗi tạm thời và dừng êm qua stop_event.
4. Cấu hình qua CLI và biến môi trường, giữ nguyên chế độ chạy 1 lần mặc định.
"""
import os
import sys
import threading
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

DATA_PLATFORM_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PIPELINE_DIR = os.path.join(DATA_PLATFORM_DIR, "pipeline")
for p in (DATA_PLATFORM_DIR, PIPELINE_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import main as etl_main


class TestSchemaReadinessWait(unittest.TestCase):

    def test_is_analytics_schema_ready_returns_true_when_table_exists(self):
        engine = MagicMock()
        conn = engine.connect.return_value.__enter__.return_value
        conn.execute.return_value.scalar.return_value = "analytics.etl_batch_log"

        self.assertTrue(etl_main.is_analytics_schema_ready(engine))
        query_sql = str(conn.execute.call_args[0][0])
        self.assertIn("to_regclass('analytics.etl_batch_log')", query_sql)

    def test_is_analytics_schema_ready_returns_false_when_missing_or_error(self):
        engine = MagicMock()
        conn = engine.connect.return_value.__enter__.return_value
        conn.execute.return_value.scalar.return_value = None
        self.assertFalse(etl_main.is_analytics_schema_ready(engine))

        conn.execute.side_effect = RuntimeError("connection refused")
        self.assertFalse(etl_main.is_analytics_schema_ready(engine))

    def test_wait_for_analytics_schema_retries_until_ready(self):
        engine = MagicMock()
        stop_event = threading.Event()
        with patch.object(etl_main, "is_analytics_schema_ready", side_effect=[False, False, True]) as mock_ready:
            ready = etl_main.wait_for_analytics_schema(
                engine,
                timeout_seconds=5,
                poll_seconds=0.01,
                stop_event=stop_event,
            )

        self.assertTrue(ready)
        self.assertEqual(mock_ready.call_count, 3)

    def test_wait_for_analytics_schema_stops_early_when_stop_event_set(self):
        engine = MagicMock()
        stop_event = threading.Event()
        stop_event.set()
        with patch.object(etl_main, "is_analytics_schema_ready", return_value=False) as mock_ready:
            ready = etl_main.wait_for_analytics_schema(
                engine,
                timeout_seconds=10,
                poll_seconds=1.0,
                stop_event=stop_event,
            )

        self.assertFalse(ready)
        self.assertEqual(mock_ready.call_count, 0)


class TestAdvisoryLockAndConcurrency(unittest.TestCase):

    def test_etl_execution_lock_acquires_and_unlocks_even_on_exception(self):
        engine = MagicMock()
        conn = engine.connect.return_value.__enter__.return_value
        conn.execute.return_value.scalar.return_value = True

        with self.assertRaises(RuntimeError):
            with etl_main.etl_execution_lock(engine) as acquired:
                self.assertTrue(acquired)
                raise RuntimeError("boom inside locked batch")

        executed_sql = [str(call[0][0]) for call in conn.execute.call_args_list]
        self.assertEqual(len(executed_sql), 2)
        self.assertIn("pg_try_advisory_lock", executed_sql[0])
        self.assertIn("pg_advisory_unlock", executed_sql[1])

    def test_etl_execution_lock_does_not_unlock_when_not_acquired(self):
        engine = MagicMock()
        conn = engine.connect.return_value.__enter__.return_value
        conn.execute.return_value.scalar.return_value = False

        with etl_main.etl_execution_lock(engine) as acquired:
            self.assertFalse(acquired)

        self.assertEqual(conn.execute.call_count, 1)
        self.assertIn("pg_try_advisory_lock", str(conn.execute.call_args[0][0]))

    @patch("main.get_database_engine")
    @patch("main.start_batch_log")
    @patch("main.etl_execution_lock")
    def test_run_etl_pipeline_skips_cleanly_when_lock_busy(
        self, mock_lock, mock_start, mock_engine
    ):
        mock_lock.return_value.__enter__.return_value = False

        code = etl_main.run_etl_pipeline(
            current_cutoff=datetime(2026, 12, 9, 9, 0, tzinfo=timezone.utc)
        )

        self.assertEqual(code, 0)
        mock_start.assert_not_called()

    @patch("main.get_database_engine")
    @patch("main.wait_for_analytics_schema", return_value=False)
    @patch("main.start_batch_log")
    def test_run_etl_pipeline_returns_one_when_schema_wait_times_out(
        self, mock_start, mock_wait, mock_engine
    ):
        code = etl_main.run_etl_pipeline(
            current_cutoff=datetime(2026, 12, 9, 9, 0, tzinfo=timezone.utc),
            schema_wait_seconds=5,
        )

        self.assertEqual(code, 1)
        mock_wait.assert_called_once()
        mock_start.assert_not_called()


class TestSchedulerAndRuntimeConfig(unittest.TestCase):

    def test_parse_runtime_config_defaults_to_oneshot(self):
        cfg = etl_main.parse_runtime_config(argv=[], environ={})
        self.assertEqual(cfg.interval_seconds, 0)
        self.assertEqual(cfg.replay_window, 0)
        self.assertEqual(cfg.schema_wait_seconds, 0)

    def test_parse_runtime_config_reads_env_and_allows_cli_override(self):
        env = {
            "ETL_INTERVAL_SECONDS": "60",
            "ETL_REPLAY_WINDOW_MINUTES": "5",
            "ETL_SCHEMA_WAIT_SECONDS": "120",
        }
        cfg_env = etl_main.parse_runtime_config(argv=[], environ=env)
        self.assertEqual(cfg_env.interval_seconds, 60)
        self.assertEqual(cfg_env.replay_window, 5)
        self.assertEqual(cfg_env.schema_wait_seconds, 120)

        cfg_cli = etl_main.parse_runtime_config(
            argv=["--interval-seconds", "0", "--replay-window", "15"],
            environ=env,
        )
        self.assertEqual(cfg_cli.interval_seconds, 0)
        self.assertEqual(cfg_cli.replay_window, 15)
        self.assertEqual(cfg_cli.schema_wait_seconds, 120)

    def test_scheduler_oneshot_mode_returns_runner_exit_code(self):
        calls = []

        def fake_runner(**kwargs):
            calls.append(kwargs)
            return 1

        code = etl_main.run_etl_scheduler(
            interval_seconds=0,
            replay_window_minutes=5,
            schema_wait_seconds=30,
            runner=fake_runner,
        )
        self.assertEqual(code, 1)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0]["replay_window_minutes"], 5)
        self.assertEqual(calls[0]["schema_wait_seconds"], 30)

    def test_scheduler_loops_recovers_from_failure_and_stops_on_event(self):
        stop_event = threading.Event()
        attempts = []

        def fake_runner(**kwargs):
            attempts.append(kwargs)
            if len(attempts) == 1:
                return 1
            if len(attempts) == 2:
                raise RuntimeError("transient db error")
            stop_event.set()
            return 0

        code = etl_main.run_etl_scheduler(
            interval_seconds=0.01,
            replay_window_minutes=5,
            schema_wait_seconds=10,
            stop_event=stop_event,
            runner=fake_runner,
        )

        self.assertEqual(code, 0)
        self.assertEqual(len(attempts), 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
