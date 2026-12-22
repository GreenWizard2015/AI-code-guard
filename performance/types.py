"""Performance reporting data types."""

from dataclasses import dataclass


@dataclass(frozen=True)
class PerformanceRegexMatchResult:
    """Responsibilities: _match details_, _group contents_."""

    matched: bool
    groups: list[str]
