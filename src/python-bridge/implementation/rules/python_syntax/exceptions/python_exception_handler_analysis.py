from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.python_syntax.exceptions.python_exception_context_analysis import (
    PythonExceptionContextAnalysis,
)
from implementation.rules.python_syntax.exceptions.python_exception_handler_behavior import (
    PythonExceptionHandlerBehavior,
)
from implementation.rules.python_syntax.exceptions.protocols import (
    PythonExceptionContextAnalysisContract,
    PythonExceptionHandlerBehaviorContract,
)
from implementation.rules.python_syntax.protocols import PythonExceptionHandlerAnalysisOptionsContract
from implementation.rules.constants import PYTHON_BROAD_EXCEPT_RULE, PYTHON_MULTI_EXCEPT_KIND
from implementation.references.protocols import PythonContainerValuesContract
from implementation.protocols import PythonExceptionBroadnessContract, PythonExceptionMultiplicityContract
from implementation.types import JsonObject


class PythonExceptionHandlerAnalysis:
    """Responsibilities: _handler validation_, _exception context reporting_."""

    _handler: ast.ExceptHandler
    _context_analysis: PythonExceptionContextAnalysisContract
    _handler_behavior: PythonExceptionHandlerBehaviorContract
    _broadness: PythonExceptionBroadnessContract
    _multiplicity: PythonExceptionMultiplicityContract
    _container_values: PythonContainerValuesContract

    def _append_empty_issue(self, issues: list[JsonObject]) -> None:
        """Responsibilities: _empty handler issue recording_."""
        if not self._handler_behavior.empty_handler():
            return
        if self._handler_behavior.idempotent_empty_handler():
            return
        issues.append({"line": self._handler.lineno - 1, "kind": "empty-error-handler"})

    def __init__(
        self,
        options: PythonExceptionHandlerAnalysisOptionsContract,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _exception handler analysis state_."""
        self._handler = options.handler
        self._context_analysis = PythonExceptionContextAnalysis(options.handler, node_index)
        self._handler_behavior = PythonExceptionHandlerBehavior(options.handler, options.enclosing_statement)
        self._broadness = options.broadness
        self._multiplicity = options.multiplicity
        self._container_values = options.container_values

    def matches_multiple(self) -> bool:
        """Responsibilities: _multiple exception type detection_."""
        exception_type = self._handler.type
        if exception_type is None:
            return False
        match exception_type:
            case ast.Subscript():
                resolved = self._container_values.container_value(exception_type)
                if resolved.found():
                    resolved_type = resolved.expression_node()
                    match resolved_type:
                        case ast.expr():
                            exception_type = resolved_type
            case _:
                pass
        return self._multiplicity.matches(exception_type)

    def broad(self) -> bool:
        """Responsibilities: _broad exception classification_."""
        if self._context_analysis.bound_error_used():
            return False
        exception_type = self._handler.type
        if exception_type is None:
            return True
        return self._broadness.broad(exception_type)

    def issues(self) -> list[JsonObject]:
        """Responsibilities: _handler classification diagnostics_."""
        issues: list[JsonObject] = []
        line = self._handler.lineno - 1
        if self.matches_multiple():
            issues.append({"line": line, "kind": PYTHON_MULTI_EXCEPT_KIND})
        if self.broad():
            issues.append({"line": line, "kind": PYTHON_BROAD_EXCEPT_RULE})
        match self._handler.type:
            case ast.Tuple(elts=[_, _, *_]):
                issues.append({"line": line, "kind": PYTHON_MULTI_EXCEPT_KIND})
        self._append_empty_issue(issues)
        issues.extend(self._context_analysis.context_issues())
        return issues
