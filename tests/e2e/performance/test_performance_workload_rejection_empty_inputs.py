import unittest
from io import StringIO

from performance.path_performance_snapshot_io import PathPerformanceSnapshotIO
from performance.performance_adapters import PerformanceAdapters
from performance.performance_report import PerformanceReport
from tests.e2e.performance.in_memory_performance_snapshot_io import InMemoryPerformanceSnapshotIO


class PerformanceWorkloadRejectionTest(unittest.TestCase):
    """Responsibilities: _empty snapshot collection_, _missing snapshot handling_."""

    def test_rejects_empty_collection_at_public_boundary(self) -> None:
        """Responsibilities: _empty snapshot collection rejection_."""
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport([], InMemoryPerformanceSnapshotIO({}), adapters)
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("no performance snapshots found", errors.getvalue())

    def test_rejects_missing_requested_snapshot_without_writing_report(self) -> None:
        """Responsibilities: _missing requested snapshot rejection_."""
        adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
        report = PerformanceReport(
            ["/virtual/missing.performance.md"], InMemoryPerformanceSnapshotIO({}), adapters
        )
        output = StringIO()
        errors = StringIO()

        status = report.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (1, ""))
        self.assertIn("no performance snapshots found", errors.getvalue())
