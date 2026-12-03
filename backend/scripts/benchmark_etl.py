"""Deterministic ETL benchmark: pandas baseline vs DuckDB/polars staging path.

Run from the backend directory:

    python scripts/benchmark_etl.py

The generated CSV lives only in a temporary directory and is never committed.
Results are synthetic-data-specific and are not a production guarantee.
"""

import os
import random
import statistics
import sys
import tempfile
import time
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

ROWS = 100_000
COLUMNS = [
    "customer_id",
    "order_id",
    "order_date",
    "total_amount",
    "sku",
    "quantity",
    "unit_price",
]
REPEATS = 3
SEED = 42


def _generate_rows() -> list[list[str]]:
    generator = random.Random(SEED)
    base = date(2024, 1, 1)
    rows: list[list[str]] = []
    for index in range(ROWS):
        order_date = base + timedelta(days=index % 365)
        rows.append(
            [
                f"C{index % 5000}",
                f"O{index}",
                order_date.isoformat(),
                f"{generator.uniform(5.0, 500.0):.2f}",
                f"SKU{index % 1000}",
                str(generator.randint(1, 10)),
                f"{generator.uniform(1.0, 90.0):.2f}",
            ]
        )
    return rows


def _write_csv(path: Path, rows: list[list[str]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as handle:
        handle.write(",".join(COLUMNS) + "\n")
        for row in rows:
            handle.write(",".join(row) + "\n")


def _pandas_path(csv_path: Path) -> None:
    import pandas as pd

    from app.modules.data_ingestion.data_profiling.column_profiling.profiling import (
        profile_frame,
    )

    frame = pd.read_csv(csv_path)
    profile_frame(frame)


def _staging_path(import_id: str, csv_path: Path) -> None:
    from app.etl.extract import extract_to_staging
    from app.etl.transform import profile_extraction

    extraction = extract_to_staging(import_id, str(csv_path))
    profile_extraction(import_id, extraction)


def _measure(action) -> list[float]:
    timings: list[float] = []
    for _ in range(REPEATS):
        started = time.perf_counter()
        action()
        timings.append(time.perf_counter() - started)
    return timings


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="nextlytics-benchmark-") as workspace:
        workspace_path = Path(workspace)
        os.environ["STORAGE_ROOT"] = str(workspace_path / "storage")
        csv_path = workspace_path / "benchmark.csv"

        rows = _generate_rows()
        _write_csv(csv_path, rows)

        pandas_timings = _measure(lambda: _pandas_path(csv_path))
        staging_timings = _measure(
            lambda: _staging_path(
                f"benchmark-{time.perf_counter_ns()}",
                csv_path,
            )
        )

        pandas_median = statistics.median(pandas_timings)
        staging_median = statistics.median(staging_timings)
        ratio = staging_median / pandas_median if pandas_median else float("inf")

        print(f"Benchmark: {ROWS:,} rows x {len(COLUMNS)} columns (seed={SEED})")
        print(f"pandas raw timings (s):  {[round(value, 4) for value in pandas_timings]}")
        print(f"staging raw timings (s): {[round(value, 4) for value in staging_timings]}")
        print(f"pandas median (s):  {pandas_median:.4f}")
        print(f"staging median (s): {staging_median:.4f}")
        print(f"ratio staging/pandas: {ratio:.3f}")
        print("Results are synthetic-data-specific.")


if __name__ == "__main__":
    main()
