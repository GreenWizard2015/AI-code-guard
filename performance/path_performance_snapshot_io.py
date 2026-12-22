"""Operating-system snapshot discovery and reading."""

from __future__ import annotations

import os
from pathlib import Path

from performance.constants import PERFORMANCE_SNAPSHOT_SUFFIX, TEXT_ENCODING
from performance.protocols import (
    PerformancePathIdentityAdapterProtocol,
    PerformanceSnapshotIOContract,
)


class PathPerformanceSnapshotIO(PerformanceSnapshotIOContract, PerformancePathIdentityAdapterProtocol):
    """Responsibilities: _filesystem snapshot discovery_, _snapshot reading_, _path identity normalization_."""

    def snapshot_paths(self, inputs: list[str]) -> list[Path]:
        """Responsibilities: _snapshot path discovery_."""
        paths: list[Path] = []
        for value in inputs:
            path = Path(value)
            if path.is_dir():
                paths.extend(sorted(path.rglob(f"*{PERFORMANCE_SNAPSHOT_SUFFIX}")))
            if path.is_file():
                paths.append(path)
        return paths

    def snapshot_text(self, path: Path) -> str:
        """Responsibilities: _snapshot text reading_."""
        return path.read_text(encoding=TEXT_ENCODING)

    def identity(self, path: Path) -> str:
        """Responsibilities: _path identity normalization_."""
        return os.path.normcase(str(path.resolve(strict=False)))
