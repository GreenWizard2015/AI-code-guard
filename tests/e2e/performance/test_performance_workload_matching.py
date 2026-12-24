import unittest
from pathlib import Path

from performance.path_performance_snapshot_io import PathPerformanceSnapshotIO
from performance.performance_adapters import PerformanceAdapters
from performance.performance_report import PerformanceReport
from performance.performance_snapshot_files import PerformanceSnapshotFiles
from tests.e2e.performance.in_memory_performance_snapshot_io import (
    InMemoryPerformanceSnapshotIO,
)


class PerformanceWorkloadMatchingTest(unittest.TestCase):
    """Responsibilities: _workload snapshot preparation_, _workload compatibility checks_."""

    """Responsibilities: _matching workload aggregation verification_."""

    def test_accepts_matching_workloads(self) -> None:
        """Responsibilities: _matching workload aggregation_."""
        cold_path = Path("/virtual/cold_first.performance.md")
        warm_path = Path("/virtual/warm_second.performance.md")
        snapshot_metadata = "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n"
        cold_text = f"{snapshot_metadata}| startup | 10 sec |\n"
        warm_text = f"{snapshot_metadata}| startup | 2 sec |\n"
        snapshot_values = {cold_path: cold_text, warm_path: warm_text}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report_source = PerformanceReport(
            [str(path) for path in snapshot_values],
            InMemoryPerformanceSnapshotIO(snapshot_values),
            adapters,
        )
        report = report_source.markdown()

        self.assertIn("| startup | 2.0 sec +- 0.0 | 10.0 sec +- 0.0 |", report)

    def test_accepts_same_root_and_file_counts_for_both_languages(self) -> None:
        """Responsibilities: _workload metadata compatibility result_."""
        cold_path = Path("/virtual/cold_first.performance.md")
        warm_path = Path("/virtual/warm_second.performance.md")
        snapshot_metadata = "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n"
        cold_text = f"{snapshot_metadata}| startup | 10 sec |\n"
        warm_text = f"{snapshot_metadata}| startup | 2 sec |\n"
        snapshot_values = {cold_path: cold_text, warm_path: warm_text}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(
            list(snapshot_values),
            InMemoryPerformanceSnapshotIO(snapshot_values),
            adapters,
        )
        compatible = source.snapshot_collection().workloads_compatible()

        self.assertTrue(compatible)

    def test_classifies_recognized_cold_and_warm_prefixes(self) -> None:
        """Responsibilities: _recognized snapshot mode classification_."""
        cold_path = Path("/virtual/cold_run.performance.md")
        warm_path = Path("/virtual/warm_run.performance.md")
        snapshot_metadata = "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n"
        cold_text = f"{snapshot_metadata}| startup | 10 sec |\n"
        warm_text = f"{snapshot_metadata}| startup | 2 sec |\n"
        snapshot_values = {cold_path: cold_text, warm_path: warm_text}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(
            list(snapshot_values),
            InMemoryPerformanceSnapshotIO(snapshot_values),
            adapters,
        )
        collection = source.collection()

        self.assertEqual(
            {"cold": collection.values("cold", "startup"), "warm": collection.values("warm", "startup")},
            {"cold": [10.0], "warm": [2.0]},
        )

    def test_admits_overlapping_file_inputs_only_once(self) -> None:
        """Responsibilities: _overlapping snapshot admission_."""
        path = Path("/virtual/runs/cold_run.performance.md")
        alias = Path("/virtual/runs/../runs/cold_run.performance.md")
        content = "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
        snapshots = {
            path: content,
            alias: content,
        }
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles([alias, path, path], InMemoryPerformanceSnapshotIO(snapshots), adapters)

        collection = source.collection()

        self.assertEqual(collection.values("cold", "startup"), [10.0])
