from __future__ import annotations

from time import perf_counter

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.constants import PYTHON_MILLISECONDS_PER_SECOND


class PythonPerfCounterAdapter(PythonTimeAdapterProtocol):
    """Responsibilities: _monotonic clock access_, _elapsed time conversion_."""

    def __init__(self) -> None:
        """Responsibilities: _clock epoch initialization_."""
        self._clock_epoch: float = perf_counter()

    def perf_counter(self) -> float:
        """Responsibilities: _monotonic counter reading_."""
        return perf_counter() - self._clock_epoch

    def elapsed_seconds(self, started_at: float) -> float:
        """Responsibilities: _elapsed monotonic time_."""
        return self.perf_counter() - started_at

    def milliseconds(self, seconds: float) -> float:
        """Responsibilities: _seconds to milliseconds conversion_."""
        return seconds * PYTHON_MILLISECONDS_PER_SECOND

    def elapsed_milliseconds(self, started_at: float) -> float:
        """Responsibilities: _elapsed time in milliseconds_."""
        return self.milliseconds(self.elapsed_seconds(started_at))
