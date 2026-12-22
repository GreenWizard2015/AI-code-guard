from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.protocols import (
    PythonExceptionBroadnessContract,
    PythonExceptionMultiplicityContract,
)
from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonContainerValuesContract,
    PythonExceptionAliasStateContract,
    PythonReferenceAliasesContract,
)
from implementation.rules.constants import PYTHON_BROAD_EXCEPT_RULE
from implementation.rules.protocols import PythonExceptionRulesContract
from implementation.rules.python_syntax.exceptions.python_exception_alias_state import PythonExceptionAliasState
from implementation.rules.python_syntax.exceptions.python_exception_broadness import PythonExceptionBroadness
from implementation.rules.python_syntax.exceptions.python_exception_handler_analysis import (
    PythonExceptionHandlerAnalysis,
)
from implementation.rules.python_syntax.exceptions.python_exception_multiplicity import PythonExceptionMultiplicity
from implementation.rules.python_syntax.exceptions.types import PythonExceptionHandlerAnalysisOptions
from implementation.types import JsonObject


class PythonExceptionRules:
    """Responsibilities: _exception traversal_, _handler analysis coordination_."""

    _node_index: PythonAstNodeIndexContract
    _performance_counter: PythonTimeAdapterProtocol

    def __init__(
        self,
        containers: PythonContainerAliasesContract,
        reference_aliases: PythonReferenceAliasesContract,
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _exception rule dependency assembly_."""
        container_values = containers.container_values()
        self._node_index = containers.state().scope().node_index()
        self._performance_counter = performance_counter
        broadness = PythonExceptionBroadness(containers.container_keys(), container_values)
        multiplicity = PythonExceptionMultiplicity(
            container_values,
            reference_aliases,
            set(),
            self._node_index,
        )
        self._aliases: PythonExceptionAliasStateContract = PythonExceptionAliasState(
            containers,
            broadness,
            container_values,
            multiplicity,
        )
        self._broadness: PythonExceptionBroadnessContract = broadness
        self._multiplicity: PythonExceptionMultiplicityContract = multiplicity
        self._container_values: PythonContainerValuesContract = container_values
        self._timings: dict[str, float] = {}

    def aliases(self) -> PythonExceptionAliasStateContract:
        """Responsibilities: _exception alias contract_."""
        return self._aliases

    def rules(self) -> PythonExceptionRulesContract:
        """Responsibilities: _exception rule contract_."""
        return self

    def except_clause_issues(
        self,
        handler: ast.ExceptHandler,
        enclosing_statement: ast.AST,
    ) -> list[JsonObject]:
        """Responsibilities: _single exception handler diagnostics_."""
        analysis = PythonExceptionHandlerAnalysis(
            PythonExceptionHandlerAnalysisOptions(
                handler,
                enclosing_statement,
                self._aliases,
                self._broadness,
                self._multiplicity,
                self._container_values,
            ),
            self._node_index,
        )
        started = self._performance_counter.perf_counter()
        issues = analysis.issues()
        elapsed_ms = self._performance_counter.elapsed_milliseconds(started)
        name = f"rule.{PYTHON_BROAD_EXCEPT_RULE}"
        self._timings[name] = self._timings.get(name, 0.0) + elapsed_ms
        return issues

    def try_statement_issues(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _try statement exception diagnostics_."""
        self._aliases.select(node)
        self._aliases.observe(node)
        match node:
            case ast.Try(handlers=handlers) | ast.TryStar(handlers=handlers):
                pass
            case _:
                return []
        issues: list[JsonObject] = []
        for handler in handlers:
            issues.extend(self.except_clause_issues(handler, node))
        return issues

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _exception rule timing access_."""
        return dict(self._timings.items())
