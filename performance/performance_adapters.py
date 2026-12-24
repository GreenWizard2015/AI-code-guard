"""Standard adapters for performance reporting."""

from __future__ import annotations

import re
import statistics

from performance.path_performance_snapshot_io import PathPerformanceSnapshotIO as PerformancePathIdentityAdapter
from performance.protocols import (
    PerformanceAdaptersContract,
    PerformancePathIdentityAdapterProtocol,
    PerformanceRegexMatchResultContract,
    PerformanceSnapshotRegexAdapterProtocol,
    PerformanceStatisticsAdapterProtocol,
)
from performance.types import PerformanceRegexMatchResult


class PerformanceAdapters(
    PerformanceAdaptersContract,
    PerformanceStatisticsAdapterProtocol,
    PerformanceSnapshotRegexAdapterProtocol,
):
    """Responsibilities: _adapter dependency ownership_, _adapter bundle access_."""

    def __init__(
        self,
        path_identity: PerformancePathIdentityAdapterProtocol,
    ) -> None:
        """Responsibilities: _performance adapter dependency initialization_."""
        self._path_identity: PerformancePathIdentityAdapterProtocol = path_identity

    def statistics(self) -> PerformanceStatisticsAdapterProtocol:
        """Responsibilities: _statistics adapter access_."""
        return self

    def snapshot_regex(self) -> PerformanceSnapshotRegexAdapterProtocol:
        """Responsibilities: _regex adapter access_."""
        return self

    def path_identity(self) -> PerformancePathIdentityAdapterProtocol:
        """Responsibilities: _path identity access_."""
        return self._path_identity

    def match(self, pattern: str, text: str) -> PerformanceRegexMatchResultContract:
        """Responsibilities: _snapshot line matching_."""
        match = re.match(pattern, text)
        if match is None:
            return PerformanceRegexMatchResult(matched=False, groups=[])
        return PerformanceRegexMatchResult(matched=True, groups=list(match.groups(default="")))

    def mean(self, values: list[float]) -> float:
        """Responsibilities: _arithmetic mean calculation_."""
        return statistics.mean(values)

    def population_standard_deviation(self, values: list[float]) -> float:
        """Responsibilities: _population standard deviation calculation_."""
        return statistics.pstdev(values)


__all__ = [
    "PerformanceAdapters",
    "PerformancePathIdentityAdapter",
]
