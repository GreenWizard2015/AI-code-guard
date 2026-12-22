import unittest
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory

from performance.path_performance_snapshot_io import PathPerformanceSnapshotIO
from performance.performance_adapters import PerformanceAdapters
from performance.performance_report import PerformanceReport


class PerformanceReportModesTest(unittest.TestCase):
    """Responsibilities: _performance snapshot preparation_, _report mode aggregation checks_."""

    """Responsibilities: _performance mode aggregation verification_."""

    def test_aggregates_cold_and_warm_stage_medians_separately(self) -> None:
        """Responsibilities: _cold/warm stage aggregation_."""
        snapshot_metadata = "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n"
        with TemporaryDirectory() as temporary_directory:
            paths: list[Path] = []
            for name, startup, mode in [
                ("cold_first.performance.md", 10, "cold-only"),
                ("cold_second.performance.md", 14, "cold-only"),
                ("warm_first.performance.md", 2, "warm-only"),
                ("warm_second.performance.md", 4, "warm-only"),
            ]:
                path = Path(temporary_directory) / name
                content = f"{snapshot_metadata}\n| startup | {startup} sec |\n| {mode} | {startup} sec |\n"
                path.write_text(content, encoding="utf-8")
                paths.append(path)
            adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
            report_source = PerformanceReport(
                [str(path) for path in paths], PathPerformanceSnapshotIO(), adapters
            )
            report = report_source.markdown()

        self.assertEqual(
            "| startup | 3.0 sec +- 1.0 | 12.0 sec +- 2.0 |" in report,
            True,
        )

    def test_marks_missing_cold_or_warm_stage_values(self) -> None:
        """Responsibilities: _missing mode data result_."""
        snapshot_metadata = "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n"
        with TemporaryDirectory() as temporary_directory:
            paths: list[Path] = []
            for name, startup, mode in [
                ("cold_first.performance.md", 10, "cold-only"),
                ("cold_second.performance.md", 14, "cold-only"),
                ("warm_first.performance.md", 2, "warm-only"),
                ("warm_second.performance.md", 4, "warm-only"),
            ]:
                path = Path(temporary_directory) / name
                content = f"{snapshot_metadata}\n| startup | {startup} sec |\n| {mode} | {startup} sec |\n"
                path.write_text(content, encoding="utf-8")
                paths.append(path)
            adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
            report_source = PerformanceReport(
                [str(path) for path in paths], PathPerformanceSnapshotIO(), adapters
            )
            report = report_source.markdown()

        self.assertEqual(
            {
                "cold_only": "| cold-only | — | 12.0 sec +- 2.0 |" in report,
                "warm_only": "| warm-only | 3.0 sec +- 1.0 | — |" in report,
            },
            {"cold_only": True, "warm_only": True},
        )

    def test_execution_writes_the_existing_successful_report(self) -> None:
        """Responsibilities: _successful report output delivery_."""
        output = StringIO()
        errors = StringIO()
        with TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "warm_successful.performance.md"
            path.write_text(
                "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n\n| startup | 10 sec |\n",
                encoding="utf-8",
            )
            adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
            report_source = PerformanceReport([str(path)], PathPerformanceSnapshotIO(), adapters)
            expected_report = report_source.markdown()
            status = report_source.write_report(output, errors)

        self.assertEqual((status, output.getvalue()), (0, expected_report))

    def test_execution_keeps_errors_empty_for_a_successful_report(self) -> None:
        """Responsibilities: _successful report error handling_."""
        output = StringIO()
        errors = StringIO()
        with TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / "warm_successful.performance.md"
            path.write_text(
                "- Project root: `/project`\n- TypeScript files: 10\n- Python files: 2\n\n| startup | 10 sec |\n",
                encoding="utf-8",
            )
            adapters = PerformanceAdapters(PathPerformanceSnapshotIO())
            report_source = PerformanceReport([str(path)], PathPerformanceSnapshotIO(), adapters)

            status = report_source.write_report(output, errors)

        self.assertEqual(status, 0)
        self.assertEqual(errors.getvalue(), "")
