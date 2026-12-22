import unittest
from io import StringIO
from pathlib import Path

from performance.path_performance_snapshot_io import PathPerformanceSnapshotIO
from performance.performance_adapters import PerformanceAdapters
from performance.performance_report import PerformanceReport
from performance.performance_snapshot_files import PerformanceSnapshotFiles
from tests.e2e.performance.in_memory_performance_snapshot_io import (
    InMemoryPerformanceSnapshotIO,
)


class PerformanceWorkloadRejectionTest(unittest.TestCase):
    """Responsibilities: _project root compatibility_, _language file-count compatibility_."""

    def test_identifies_different_project_roots(self) -> None:
        """Responsibilities: _project root compatibility_."""
        snapshots = {
            Path("/virtual/cold_first.performance.md"): (
                "- Project root: `/first`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
            Path("/virtual/warm_second.performance.md"): (
                "- Project root: `/second`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
        }
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(
            list(snapshots), InMemoryPerformanceSnapshotIO(snapshots), adapters
        )
        compatible = source.snapshot_collection().workloads_compatible()

        self.assertFalse(compatible)

    def test_report_rejects_mismatched_workload_identities(self) -> None:
        """Responsibilities: _incompatible workload report result_."""
        snapshots = {
            Path("/virtual/cold_first.performance.md"): (
                "- Project root: `/first`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
            Path("/virtual/warm_second.performance.md"): (
                "- Project root: `/second`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
        }
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport(
            [str(path) for path in snapshots], InMemoryPerformanceSnapshotIO(snapshots), adapters
        )
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("different project roots or file counts", errors.getvalue())

    def test_identifies_different_typescript_file_counts(self) -> None:
        """Responsibilities: _TypeScript workload compatibility_."""
        snapshots = {
            Path("/virtual/cold_first.performance.md"): (
                "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
            Path("/virtual/warm_second.performance.md"): (
                "- Project root: `/project`\n- TypeScript files: 11\n- Python files: 2\n| startup | 10 sec |\n"
            ),
        }
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(list(snapshots), InMemoryPerformanceSnapshotIO(snapshots), adapters)
        compatible = source.snapshot_collection().workloads_compatible()

        self.assertFalse(compatible)

    def test_identifies_different_python_file_counts(self) -> None:
        """Responsibilities: _Python workload compatibility_."""
        snapshots = {
            Path("/virtual/cold_first.performance.md"): (
                "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
            Path("/virtual/warm_second.performance.md"): (
                "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 3\n| startup | 10 sec |\n"
            ),
        }
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(list(snapshots), InMemoryPerformanceSnapshotIO(snapshots), adapters)
        compatible = source.snapshot_collection().workloads_compatible()

        self.assertFalse(compatible)

    def test_rejects_equally_incomplete_workload_metadata(self) -> None:
        """Responsibilities: _equal incomplete workload rejection_."""
        path_one = Path("/virtual/cold_missing.performance.md")
        path_two = Path("/virtual/warm_missing.performance.md")
        incomplete = "| startup | 10 sec |\n"
        snapshots = {path_one: incomplete, path_two: incomplete}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(list(snapshots), InMemoryPerformanceSnapshotIO(snapshots), adapters)

        self.assertFalse(source.snapshot_collection().workloads_compatible())

    def test_rejects_a_single_incomplete_workload(self) -> None:
        """Responsibilities: _single incomplete workload rejection_."""
        path = Path("/virtual/cold_missing.performance.md")
        snapshots = {path: "| startup | 10 sec |\n"}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles([path], InMemoryPerformanceSnapshotIO(snapshots), adapters)

        self.assertFalse(source.snapshot_collection().workloads_compatible())

    def test_rejects_a_single_incomplete_workload_at_collection_boundary(self) -> None:
        """Responsibilities: _public collection workload validation_."""
        path = Path("/virtual/cold_missing.performance.md")
        snapshots = {path: "| startup | 10 sec |\n"}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport([str(path)], InMemoryPerformanceSnapshotIO(snapshots), adapters)
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("Incomplete performance workload identity", errors.getvalue())

    def test_rejects_incomplete_first_snapshot_before_complete_snapshot(self) -> None:
        """Responsibilities: _first workload identity admission_."""
        incomplete = Path("/virtual/cold_missing.performance.md")
        complete = Path("/virtual/warm_complete.performance.md")
        snapshots = {
            incomplete: "| startup | 10 sec |\n",
            complete: ("- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n| startup | 2 sec |\n"),
        }
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport(
            [str(incomplete), str(complete)], InMemoryPerformanceSnapshotIO(snapshots), adapters
        )
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("Incomplete performance workload identity", errors.getvalue())

    def test_rejects_one_incomplete_workload_metadata(self) -> None:
        """Responsibilities: _incomplete workload metadata rejection_."""
        snapshots = {
            Path("/virtual/cold_complete.performance.md"): (
                "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n| startup | 10 sec |\n"
            ),
        }
        snapshots.update({Path("/virtual/warm_missing.performance.md"): "| startup | 10 sec |\n"})
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        source = PerformanceSnapshotFiles(
            list(snapshots), InMemoryPerformanceSnapshotIO(snapshots), adapters
        )

        self.assertFalse(source.snapshot_collection().workloads_compatible())

    def test_rejects_unknown_mode_prefix(self) -> None:
        """Responsibilities: _unknown snapshot mode rejection_."""
        path = Path("/virtual/unknown_run.performance.md")
        snapshots = {path: "- Project root: `/project`\n- TypeScript files: 1\n- Python files: 1\n"}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport([str(path)], InMemoryPerformanceSnapshotIO(snapshots), adapters)
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("Invalid performance snapshot mode prefix", errors.getvalue())

    def test_rejects_missing_mode_prefix(self) -> None:
        """Responsibilities: _missing snapshot mode rejection_."""
        path = Path("/virtual/performance.md")
        snapshots = {path: "- Project root: `/project`\n- TypeScript files: 1\n- Python files: 1\n"}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport([str(path)], InMemoryPerformanceSnapshotIO(snapshots), adapters)
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("Invalid performance snapshot mode prefix", errors.getvalue())

    def test_rejects_empty_mode_prefix(self) -> None:
        """Responsibilities: _empty snapshot mode rejection_."""
        path = Path("/virtual/_run.performance.md")
        snapshots = {path: "- Project root: `/project`\n- TypeScript files: 1\n- Python files: 1\n"}
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport([str(path)], InMemoryPerformanceSnapshotIO(snapshots), adapters)
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("Invalid performance snapshot mode prefix", errors.getvalue())
