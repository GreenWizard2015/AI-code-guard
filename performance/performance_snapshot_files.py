"""Performance snapshot file source."""

from __future__ import annotations

from pathlib import Path

from performance.constants import (
    COLD_MODE,
    PROJECT_ROOT_KEY,
    PROJECT_ROOT_LABEL,
    PYTHON_FILES_KEY,
    PYTHON_LABEL,
    STAGE_KEY_PREFIX,
    TYPESCRIPT_FILES_KEY,
    TYPESCRIPT_LABEL,
    WARM_MODE,
)
from performance.performance_snapshot import PerformanceSnapshot
from performance.performance_snapshots import PerformanceSnapshots
from performance.protocols import (
    PerformanceAdaptersContract,
    PerformanceSnapshotContract,
    PerformanceSnapshotIOContract,
    PerformanceSnapshotsContract,
)


class PerformanceSnapshotFiles:
    """Responsibilities: _performance snapshot file source_, _snapshot collection creation_."""

    def _snapshot(self, path: Path) -> PerformanceSnapshotContract:
        """Responsibilities: _single snapshot parsing_."""
        values: dict[str, str] = {}
        for line in self._file_io.snapshot_text(path).splitlines():
            self._append_file_value(values, line)
            self._append_stage_value(values, line)
        name_parts = path.name.split("_", 1)
        mode = name_parts[0]
        if len(name_parts) != 2 or mode not in {COLD_MODE, WARM_MODE}:
            raise ValueError(f"Invalid performance snapshot mode prefix in {path}.")
        return PerformanceSnapshot(values, mode, str(path))

    def _append_file_value(self, values: dict[str, str], line: str) -> None:
        """Responsibilities: _snapshot file-count parsing_."""
        match = self._adapters.snapshot_regex().match(
            rf"^- ({TYPESCRIPT_LABEL}|{PYTHON_LABEL}) files: (\d+)$",
            line,
        )
        if match.matched:
            if match.groups[0] == PYTHON_LABEL:
                values[PYTHON_FILES_KEY] = match.groups[1]
            else:
                values[TYPESCRIPT_FILES_KEY] = match.groups[1]
        root_match = self._adapters.snapshot_regex().match(
            rf"^- {PROJECT_ROOT_LABEL}: `(.+)`$",
            line,
        )
        if root_match.matched:
            values[PROJECT_ROOT_KEY] = root_match.groups[0]

    def _append_stage_value(self, values: dict[str, str], line: str) -> None:
        """Responsibilities: _snapshot stage parsing_."""
        match = self._adapters.snapshot_regex().match(
            r"^\| (.+) \| ([0-9]+(?:\.[0-9]+)?) sec \|$",
            line,
        )
        if match.matched:
            values[f"{STAGE_KEY_PREFIX}{match.groups[0]}"] = match.groups[1]

    def __init__(
        self,
        paths: list[Path],
        file_io: PerformanceSnapshotIOContract,
        adapters: PerformanceAdaptersContract,
    ) -> None:
        """Responsibilities: _performance snapshot file-source initialization_."""
        self._paths: list[Path] = list(paths)
        self._file_io: PerformanceSnapshotIOContract = file_io
        self._adapters: PerformanceAdaptersContract = adapters

    def snapshot_collection(self) -> PerformanceSnapshotsContract:
        """Responsibilities: _snapshot collection creation_."""
        snapshots: list[PerformanceSnapshotContract] = []
        identities: set[str] = set()
        for path in self._paths:
            identity = self._adapters.path_identity().identity(path)
            if identity in identities:
                continue
            identities.add(identity)
            snapshots.append(self._snapshot(path))
        return PerformanceSnapshots(snapshots)

    def collection(self) -> PerformanceSnapshotsContract:
        """Responsibilities: _snapshot collection result_."""
        return self.snapshot_collection().validated()

    def source_available(self) -> bool:
        """Responsibilities: _performance snapshot source availability_."""
        return len(self._paths) > 0
