"""Aggregate and print diagnostic report findings."""

from __future__ import annotations

from collections import Counter
from pathlib import Path

from scripts.diagnostics_to_zero.protocols import (
    DiagnosticFindingContract,
    DiagnosticRuntimeAdapterProtocol,
)


class DiagnosticSummary:
    """Responsibilities: _issue count aggregation_, _snapshot comparison summary_."""

    _runtime_adapter: DiagnosticRuntimeAdapterProtocol

    def _print_top(self, label: str, counts: Counter[str], limit: int) -> None:
        """Responsibilities: _ranked group presentation_."""
        self._runtime_adapter.write_stdout(f"Top {label}:\n")
        ranked_counts = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
        top_counts = ranked_counts[:limit]
        for name, count in top_counts:
            self._runtime_adapter.write_stdout(f"  {count:>5}  {name}\n")
        if not counts:
            self._runtime_adapter.write_stdout("  (none)\n")

    def _missing_count(self, older: Counter[str], newer: Counter[str]) -> int:
        """Responsibilities: _snapshot delta counts_."""
        missing = 0
        for key, count in older.items():
            newer_count = newer.get(key, 0)
            missing += max(count - newer_count, 0)
        return missing

    def __init__(
        self,
        findings: list[DiagnosticFindingContract],
        runtime_adapter: DiagnosticRuntimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _issue collection state_."""
        self._findings: list[DiagnosticFindingContract] = findings
        self._runtime_adapter = runtime_adapter

    def rule_counts(self) -> Counter[str]:
        """Responsibilities: _rule totals_."""
        return Counter(finding.rule_id() for finding in self._findings)

    def file_counts(self) -> Counter[str]:
        """Responsibilities: _source path totals_."""
        return Counter(finding.file_path() for finding in self._findings)

    def print_summary(self, limit: int) -> None:
        """Responsibilities: _report summary display_."""
        self._runtime_adapter.write_stdout(f"Total findings: {len(self._findings)}\n")
        self._runtime_adapter.write_stdout(f"Affected files: {len(self.file_counts())}\n")
        self._print_top("rules", self.rule_counts(), limit)
        self._print_top("files", self.file_counts(), limit)

    def print_comparison(self, previous: list[DiagnosticFindingContract], path: Path) -> None:
        """Responsibilities: _snapshot delta presentation_."""
        previous_counts = Counter(finding.fingerprint() for finding in previous)
        current_counts = Counter(finding.fingerprint() for finding in self._findings)
        resolved_total = self._missing_count(previous_counts, current_counts)
        new_total = self._missing_count(current_counts, previous_counts)
        persistent_total = sum(min(count, current_counts.get(key, 0)) for key, count in previous_counts.items())
        self._runtime_adapter.write_stdout(f"Compared with: {path}\n")
        self._runtime_adapter.write_stdout(f"Resolved findings: {resolved_total}\n")
        self._runtime_adapter.write_stdout(f"Persistent findings: {persistent_total}\n")
        self._runtime_adapter.write_stdout(f"New findings: {new_total}\n")
        self._runtime_adapter.write_stdout(f"Net change: {new_total - resolved_total:+d}\n")
