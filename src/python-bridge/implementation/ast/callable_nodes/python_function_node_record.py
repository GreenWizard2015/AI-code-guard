from __future__ import annotations

import ast

from implementation.ast.callables.callable_analysis.callable_exception_bindings import CallableExceptionBindings
from implementation.ast.protocols import PythonFunctionNodeContextContract
from implementation.rules.constants import (
    PYTHON_EXCEPTION_BINDINGS_KEY,
    PYTHON_LOCAL_BINDINGS_KEY,
    PYTHON_RETURN_TYPE_KEY,
    PYTHON_STATEMENTS_KEY,
)
from implementation.types import JsonObject, JsonValueList

PythonCallableNode = ast.FunctionDef | ast.AsyncFunctionDef


class PythonFunctionNodeRecord:
    """Responsibilities: _function AST ownership_, _callable metadata normalization_."""

    def _body_lines(self) -> int:
        """Responsibilities: _calculation callable body line_."""
        body = self._context.source_spans.body_without_docstring(self._node.body)
        if not body:
            return 0
        first = body[0]
        last = body[-1]
        last_line = last.end_lineno
        if last_line is None:
            last_line = last.lineno
        return (last_line - first.lineno) + 1

    def _characters(self) -> int:
        """Responsibilities: _calculation significant callable characters_."""
        body = self._context.source_spans.body_without_docstring(self._node.body)
        source = ""
        if body:
            source = self._context.source_segments.segment(body[0])
        return max(1, self._context.source_segments.significant_characters(source))

    def _identity_metadata(self) -> JsonObject:
        """Responsibilities: _callable source identity_."""
        node = self._node
        return {
            "name": node.name,
            "owner": self._context.function_selector.owner_name(node),
            "start": node.lineno - 1,
            "end": (node.end_lineno or node.lineno) - 1,
        }

    def _body_metadata(self) -> JsonObject:
        """Responsibilities: _callable body metrics_, _exception behavior_."""
        body = self._context.source_spans.body_without_docstring(self._node.body)
        exception_only = False
        if len(body) == 1:
            match body[0]:
                case ast.Raise():
                    exception_only = True
        return {
            "lines": self._body_lines(),
            "sloc": 1 + self._context.callable_metrics.statements_sloc(body),
            "control_flow_depth": self._context.callable_metrics.control_flow_depth(
                body,
            ),
            PYTHON_RETURN_TYPE_KEY: "",
            "exception_only": exception_only,
        }

    def _callable_metadata(self) -> JsonObject:
        """Responsibilities: _callable AST metadata assembly_."""
        node = self._node
        data = self._identity_metadata()
        data.update(self._body_metadata())
        argument_context = self._context.callable_arguments.for_callable(node)
        data.update(argument_context.metadata(self._characters()))
        data["nested"] = self._context.function_selector.owner().nested(node)
        return data

    def _exception_binding_data(self) -> JsonObject:
        """Responsibilities: _callable binding data_."""
        exception_bindings = CallableExceptionBindings(self._node.body, self._context.traversal)
        exception_names: JsonValueList = []
        exception_names.extend(exception_bindings.names())
        local_names: JsonValueList = []
        local_names.extend(exception_bindings.local_names())
        return {
            PYTHON_EXCEPTION_BINDINGS_KEY: exception_names,
            PYTHON_LOCAL_BINDINGS_KEY: local_names,
        }

    def __init__(
        self,
        node: PythonCallableNode,
        context: PythonFunctionNodeContextContract,
    ) -> None:
        """Responsibilities: _function AST dependency ownership_."""
        self._node: PythonCallableNode = node
        self._context: PythonFunctionNodeContextContract = context

    def callable_metadata(self) -> JsonObject:
        """Responsibilities: _callable signature metadata_."""
        node = self._node
        data = self._callable_metadata()
        if node.returns is not None:
            data[PYTHON_RETURN_TYPE_KEY] = self._context.source_adapter.unparse(node.returns)
        return data

    def body_data(self) -> JsonObject:
        """Responsibilities: _callable body data_."""
        node = self._node
        callable_statements = self._context.callable_statements
        source_spans = self._context.source_spans
        statements: JsonValueList = [
            callable_statements.statement_node(item) for item in source_spans.body_without_docstring(node.body)
        ]
        body_data: JsonObject = {
            PYTHON_STATEMENTS_KEY: statements,
        }
        body_data.update(self._exception_binding_data())
        body_data.update(self._context.test_assertion_data.collect(node, source_spans))
        return body_data
