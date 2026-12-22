from __future__ import annotations

from collections import Counter

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.call_analysis.testing.protocols import (
    PythonAsyncModuleNameStateContract,
)
from implementation.rules.call_analysis.testing.python_async_module_name_state import (
    PythonAsyncModuleNameState,
)
from implementation.rules.call_analysis.testing.python_unasserted_async_completion import (
    PythonUnassertedAsyncCompletion,
)


class CountingAsyncCompletion(PythonUnassertedAsyncCompletion, PythonAsyncModuleNameState):
    """Responsibilities: _async name instrumentation_, _completion result comparison_."""

    _module_names: PythonAsyncModuleNameStateContract
    _names: set[str]
    _snapshots: Counter[str]

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        snapshots: Counter[str],
    ) -> None:
        """Responsibilities: _async analysis instrumentation initialization_."""
        super().__init__(node_index, self)
        self._snapshots = snapshots
        self._names = set()
        self._module_names = self

    def snapshot(self) -> set[str]:
        """Responsibilities: _async snapshot count tracking_."""
        self._snapshots.update(count=1)
        return super().snapshot()
