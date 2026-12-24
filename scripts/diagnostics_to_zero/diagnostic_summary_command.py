"""Run the diagnostic report summary command."""

from __future__ import annotations

import argparse
from pathlib import Path

from scripts.diagnostics_to_zero.diagnostic_report import (
    DiagnosticReport,
)
from scripts.diagnostics_to_zero.diagnostic_summary import (
    DiagnosticSummary,
)
from scripts.diagnostics_to_zero.protocols import (
    DiagnosticReportContract,
    DiagnosticRuntimeAdapterProtocol,
    DiagnosticSummaryCommandContract,
    DiagnosticSummaryContract,
)


class DiagnosticSummaryCommand:
    """Responsibilities: _report option validation_, _report summary generation_."""

    def __init__(
        self,
        current_report: DiagnosticReportContract,
        previous_report: DiagnosticReportContract,
        runtime_adapter: DiagnosticRuntimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _report collaborator initialization_."""
        self._current_report: DiagnosticReportContract = current_report
        self._previous_report: DiagnosticReportContract = previous_report
        self._runtime_adapter: DiagnosticRuntimeAdapterProtocol = runtime_adapter

    def current_summary(self, report_path: Path, limit: int) -> DiagnosticSummaryContract:
        """Responsibilities: _current report summary_."""
        findings = self._current_report.findings()
        snapshot = self._current_report.snapshot_id()
        self._runtime_adapter.write_stdout(f"Current report: {report_path}\n")
        self._runtime_adapter.write_stdout(f"Snapshot ID: {snapshot}\n")
        summary = DiagnosticSummary(findings, self._runtime_adapter)
        summary.print_summary(limit)
        return summary

    def run(self, options: argparse.Namespace) -> int:
        """Responsibilities: _report command execution_."""
        try:
            current_summary = self.current_summary(options.report, options.top)
            if options.compare is not None:
                previous_findings = self._previous_report.findings()
                current_summary.print_comparison(previous_findings, options.compare)
        except ValueError as error:
            self._runtime_adapter.write_stderr(f"error: {error}\n")
            return 2
        return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Summarize diagnostic JSON findings.")
    parser.add_argument("report", type=Path, help="current diagnostic report JSON")
    parser.add_argument("--compare", type=Path, help="previous diagnostic report JSON")
    parser.add_argument("--top", type=int, default=10, help="number of groups to show (default: 10)")
    options = parser.parse_args()
    if options.top < 1:
        parser.error("--top must be at least 1")
    from scripts.diagnostics_to_zero.diagnostic_runtime_adapter import DiagnosticRuntimeAdapter

    runtime_adapter = DiagnosticRuntimeAdapter()
    current_report = DiagnosticReport(options.report, runtime_adapter)
    previous_report = DiagnosticReport(options.compare or options.report, runtime_adapter)
    command: DiagnosticSummaryCommandContract = DiagnosticSummaryCommand(
        current_report,
        previous_report,
        runtime_adapter,
    )
    raise SystemExit(command.run(options))
