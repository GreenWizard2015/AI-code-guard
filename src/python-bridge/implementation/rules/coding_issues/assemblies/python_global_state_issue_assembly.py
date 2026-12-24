from __future__ import annotations

import ast
from collections.abc import Iterator
from contextlib import contextmanager

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.rules.call_analysis.testing.python_async_module_name_state import PythonAsyncModuleNameState
from implementation.rules.call_analysis.testing.python_unasserted_async_completion import (
    PythonUnassertedAsyncCompletion,
)
from implementation.rules.coding_issues.assemblies.python_duplicate_error_translation import (
    PythonDuplicateErrorTranslation,
)
from implementation.rules.constants import PYTHON_MODULE_TREE_REQUIRED_MESSAGE
from implementation.rules.control_flow.python_retry_without_ownership import PythonRetryWithoutOwnership
from implementation.rules.control_flow.python_temporal_coupling import PythonTemporalCoupling
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonModuleIssueRuleContract,
)
from implementation.types import JsonObject


class PythonGlobalStateIssueAssembly:
    """Responsibilities: _state rule analysis_, _state timing_."""

    _context: PythonCodingIssueComponentContextContract
    _performance_counter: PythonTimeAdapterProtocol
    _timings: dict[str, float]

    @contextmanager
    def _measure(self, name: str) -> Iterator[None]:
        """Responsibilities: _state rule stage timing_."""
        started = self._performance_counter.perf_counter()
        try:
            yield
        finally:
            self._timings.update({name: self._performance_counter.elapsed_milliseconds(started)})

    def _module_tree(self) -> ast.Module:
        """Responsibilities: _module syntax access_."""
        tree = self._context.source().tree
        match tree:
            case ast.Module():
                return tree
            case _:
                raise TypeError(PYTHON_MODULE_TREE_REQUIRED_MESSAGE)

    def _state_analyzers(self) -> dict[str, PythonModuleIssueRuleContract]:
        """Responsibilities: _module state rule assembly_."""
        index = self._context.source().node_index
        ast_adapters = self._context.ast_adapters()
        return {
            "temporal-coupling": PythonTemporalCoupling(index),
            "duplicate-error-translation": PythonDuplicateErrorTranslation(
                index,
                ast_adapters.source,
                ast_adapters.traversal,
            ),
            "unasserted-async-completion": PythonUnassertedAsyncCompletion(
                index,
                PythonAsyncModuleNameState(index.ast_module_adapter()),
            ),
            "retry-without-ownership": PythonRetryWithoutOwnership(index),
        }

    def __init__(self, context: PythonCodingIssueComponentContextContract) -> None:
        """Responsibilities: _state analysis dependencies_."""
        self._context = context
        self._performance_counter = context.performance_counter()
        self._timings = {}

    def state_issues(self) -> list[JsonObject]:
        """Responsibilities: _state rule diagnostics_."""
        tree = self._module_tree()
        issues: list[JsonObject] = []
        for name, rule in self._state_analyzers().items():
            with self._measure(f"rule.{name}"):
                issues.extend(rule.issues(tree))
        return issues

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _state timing access_."""
        return dict(self._timings.items())
