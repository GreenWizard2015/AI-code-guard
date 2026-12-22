"""Performance report domain model."""

from __future__ import annotations

from typing import TextIO

from performance.constants import (
    NO_PERFORMANCE_SNAPSHOTS_MESSAGE,
    PERFORMANCE_SUMMARY_TITLE,
    PYTHON_FILES_KEY,
    PYTHON_LABEL,
    STAGE_LABEL,
    TOTAL_FILES_LABEL,
    TYPESCRIPT_FILES_KEY,
    TYPESCRIPT_LABEL,
    WITH_CACHE_LABEL,
    WITHOUT_CACHE_LABEL,
)
from performance.performance_snapshot_files import PerformanceSnapshotFiles
from performance.protocols import (
    PerformanceAdaptersContract,
    PerformanceSnapshotIOContract,
    PerformanceSnapshotsContract,
)


class PerformanceReport:
    """Responsibilities: _snapshot discovery_, _report aggregation_, _markdown rendering_, _report result delivery_."""

    def _header(self, file_counts: dict[str, int]) -> list[str]:
        """Responsibilities: _performance summary header rendering_."""
        typescript_count = file_counts.get(TYPESCRIPT_FILES_KEY, 0)
        python_count = file_counts.get(PYTHON_FILES_KEY, 0)
        language_file_counts = [(TYPESCRIPT_LABEL, typescript_count), (PYTHON_LABEL, python_count)]
        language_rows: list[str] = []
        for label, count in language_file_counts:
            language_rows.append(f"- {label} files: {count}")
        return [
            PERFORMANCE_SUMMARY_TITLE,
            "",
            *language_rows,
            f"- {TOTAL_FILES_LABEL}: {typescript_count + python_count}",
            "",
            f"| {STAGE_LABEL} | {WITH_CACHE_LABEL} | {WITHOUT_CACHE_LABEL} |",
            "| --- | ---: | ---: |",
        ]

    def _rows(self, snapshots: PerformanceSnapshotsContract) -> list[str]:
        """Responsibilities: _performance summary rows rendering_."""
        rows: list[str] = []
        for stage in sorted(snapshots.stage_names()):
            warm_values = snapshots.values("warm", stage)
            cold_values = snapshots.values("cold", stage)
            rows.append(self._row(stage, warm_values, cold_values))
        return rows

    def _row(self, stage: str, warm_values: list[float], cold_values: list[float]) -> str:
        """Responsibilities: _performance stage row rendering_."""
        warm_value = "—"
        if warm_values:
            warm_value = self._timing_spread(warm_values)
        cold_value = "—"
        if cold_values:
            cold_value = self._timing_spread(cold_values)
        return f"| {stage} | {warm_value} | {cold_value} |"

    def _timing_spread(self, values: list[float]) -> str:
        """Responsibilities: _timing spread formatting_."""
        average = self._adapters.statistics().mean(values)
        deviation = 0.0
        if len(values) > 1:
            deviation = self._adapters.statistics().population_standard_deviation(values)
        return f"{average:.1f} sec +- {deviation:.1f}"

    def __init__(
        self,
        inputs: list[str],
        file_io: PerformanceSnapshotIOContract,
        adapters: PerformanceAdaptersContract,
    ) -> None:
        """Responsibilities: _performance report input initialization_."""
        self._inputs: list[str] = list(inputs)
        self._file_io: PerformanceSnapshotIOContract = file_io
        self._adapters: PerformanceAdaptersContract = adapters

    def markdown(self) -> str:
        """Responsibilities: _performance summary markdown rendering_."""
        source = PerformanceSnapshotFiles(
            self._file_io.snapshot_paths(list(self._inputs)),
            self._file_io,
            self._adapters,
        )
        if not source.source_available():
            raise ValueError(NO_PERFORMANCE_SNAPSHOTS_MESSAGE)
        snapshots = source.collection()
        rows = self._header(snapshots.file_counts())
        rows.extend(self._rows(snapshots))
        return "\n".join(rows) + "\n"

    def write_report(self, output: TextIO, errors: TextIO) -> int:
        """Responsibilities: _performance report output_."""
        try:
            markdown = self.markdown()
        except ValueError as error:
            errors.write(f"{error}\n")
            return 1
        output.write(markdown)
        return 0
