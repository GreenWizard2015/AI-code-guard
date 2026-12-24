from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.protocols import PythonExceptionHandlerAssignmentsContract
from implementation.rules.python_syntax.exceptions.protocols import PythonExceptionContextAnalysisContract
from implementation.rules.python_syntax.exceptions.python_exception_handler_assignments import (
    PythonExceptionHandlerAssignments,
)
from implementation.types import JsonObject


class PythonExceptionContextAnalysis(PythonExceptionContextAnalysisContract):
    """Responsibilities: _exception context-loss diagnostics_, _handler binding analysis_."""

    _handler: ast.ExceptHandler
    _node_index: PythonAstNodeIndexContract

    def _prior_assignments(self, raise_node: ast.Raise) -> PythonExceptionHandlerAssignmentsContract:
        """Responsibilities: _preceding handler-local assignments_."""
        assignments = PythonExceptionHandlerAssignments()
        for statement in self._handler.body:
            if (statement.lineno, statement.col_offset) >= (raise_node.lineno, raise_node.col_offset):
                break
            assignments.record_statement(statement)
        return assignments

    def _bound_error_load(self, node: ast.AST, exception_name: str) -> bool:
        """Responsibilities: _exception binding lookup_."""
        match node:
            case ast.Name() if node.id == exception_name:
                pass
            case _:
                return False
        match node.ctx:
            case ast.Load():
                return True
            case _:
                return False

    def bound_error_used(self) -> bool:
        """Responsibilities: _bound exception usage_."""
        exception_name = self._handler.name
        if exception_name is None:
            return False
        for statement in self._handler.body:
            for node in self._node_index.nodes(statement):
                if self._bound_error_load(node, exception_name):
                    return True
        return False

    def __init__(self, handler: ast.ExceptHandler, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _exception context analysis inputs_."""
        self._handler = handler
        self._node_index = node_index

    def context_issues(self) -> list[JsonObject]:
        """Responsibilities: _Python explicit exception-context suppression_."""
        for node in self._node_index.nodes(self._handler):
            match node:
                case ast.Raise(cause=cause) if cause is not None:
                    assignments = self._prior_assignments(node)
                    if assignments.explicit_none_cause(cause):
                        return [{"line": node.lineno - 1, "kind": "error-context-loss"}]
        return []
