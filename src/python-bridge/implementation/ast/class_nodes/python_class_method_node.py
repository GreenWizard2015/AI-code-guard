from __future__ import annotations

import ast

from implementation.ast.callables.callable_analysis.callable_exception_bindings import CallableExceptionBindings
from implementation.ast.callables.callable_analysis.callable_metrics import CallableMetrics
from implementation.ast.callables.callable_statements import CallableStatements
from implementation.ast.callables.signature_analysis.callable_arguments import CallableArguments
from implementation.ast.class_nodes.protocols import PythonClassNodeOptionsContract
from implementation.ast.protocols import (
    PythonCallableArgumentsContract,
    PythonCallableMetricsContract,
    PythonCallableSourceSpanAnalysisContract,
    PythonCallableStatementsContract,
    PythonTestAssertionAliasesContract,
)
from implementation.references.aliases.python_reference_aliases import (
    PythonReferenceAliases,
)
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.test_assertions.data_models import PythonTestAssertionAliasOptions
from implementation.references.test_assertions.python_callable_test_assertions import (
    PythonCallableTestAssertions,
)
from implementation.references.test_assertions.python_test_assertion_aliases import PythonTestAssertionAliases
from implementation.rules.constants import (
    PYTHON_EXCEPTION_BINDINGS_KEY,
    PYTHON_LOCAL_BINDINGS_KEY,
    PYTHON_RETURN_TYPE_KEY,
    PYTHON_STATEMENTS_KEY,
)
from implementation.types import JsonObject, JsonValueList

PythonMethodNode = ast.FunctionDef | ast.AsyncFunctionDef


class PythonClassMethodNode:
    """Responsibilities: _class method AST ownership_, _method metadata normalization_."""

    _source_span_analysis: PythonCallableSourceSpanAnalysisContract

    def _assertion_aliases(self) -> PythonTestAssertionAliasesContract:
        """Responsibilities: _method assertion alias setup_."""
        node_index = self._options.node_index
        container_aliases = self._options.container_aliases
        container_values = container_aliases.container_values()
        return PythonTestAssertionAliases(
            PythonTestAssertionAliasOptions(
                self._node,
                node_index,
                container_aliases,
                container_aliases.container_keys(),
                container_values,
                PythonReferenceAliases(PythonReferenceAliasState(), self._options.source_adapter),
            ),
        )

    def _metadata_metrics(self, body: list[ast.stmt]) -> JsonObject:
        """Responsibilities: _method metric metadata_."""
        exception_only = False
        if len(body) == 1:
            match body[0]:
                case ast.Raise():
                    exception_only = True
        return {
            "lines": self.body_lines(),
            "sloc": 1 + self._callable_metrics.statements_sloc(body),
            "control_flow_depth": self._callable_metrics.control_flow_depth(body),
            "exception_only": exception_only,
        }

    def __init__(
        self,
        node: PythonMethodNode,
        options: PythonClassNodeOptionsContract,
        source_span_analysis: PythonCallableSourceSpanAnalysisContract,
    ) -> None:
        """Responsibilities: _method metadata state_."""
        self._node: PythonMethodNode = node
        self._options: PythonClassNodeOptionsContract = options
        self._source_span_analysis = source_span_analysis
        self._callable_arguments: PythonCallableArgumentsContract = CallableArguments(
            options.node_index,
            options.type_aliases,
            options.source_adapter,
        )
        self._callable_metrics: PythonCallableMetricsContract = CallableMetrics(options.node_index)
        self._callable_statements: PythonCallableStatementsContract = CallableStatements(
            options.node_index,
        )

    def body_lines(self) -> int:
        """Responsibilities: _method body line count_."""
        body = self._source_span_analysis.body_without_docstring(self._node.body)
        if not body:
            return 0
        first = body[0]
        last = body[-1]
        last_line = last.end_lineno
        if last_line is None:
            last_line = last.lineno
        return (last_line - first.lineno) + 1

    def characters(self) -> int:
        """Responsibilities: _method significant character count_."""
        body = self._source_span_analysis.body_without_docstring(self._node.body)
        source = ""
        if body:
            source = self._options.source_segments.segment(body[0])
        return max(1, self._options.source_segments.significant_characters(source))

    def metadata(self) -> JsonObject:
        """Responsibilities: _method identity and metrics_."""
        node = self._node
        argument_context = self._callable_arguments.for_callable(node)
        body = self._source_span_analysis.body_without_docstring(node.body)
        data: JsonObject = {
            "name": node.name,
            "start": node.lineno - 1,
            "end": (node.end_lineno or node.lineno) - 1,
            PYTHON_RETURN_TYPE_KEY: "",
            "owner": self._options.node.name,
            "nested": False,
        }
        data.update(self._metadata_metrics(body))
        data.update(argument_context.metadata(self.characters()))
        return data

    def statements(self) -> JsonValueList:
        """Responsibilities: _method statement normalization_."""
        statements: JsonValueList = []
        for item in self._source_span_analysis.body_without_docstring(self._node.body):
            statements.append(self._callable_statements.statement_node(item))
        return statements

    def assertions(self) -> JsonObject:
        """Responsibilities: _method assertion metadata_."""
        node_index = self._options.node_index
        assertion_aliases = self._assertion_aliases()
        assertions = PythonCallableTestAssertions(
            self._node,
            node_index,
            assertion_aliases,
        )
        return {
            "has_unittest_assertion": assertions.unittest_assertion_present(),
            "unittest_assertion_alias": assertions.assertion_aliases().assertion_alias_present(),
            "unittest_exception_only": assertions.exception_only_assertion(),
            "test_exception_bypass": assertions.exception_bypass(),
            "unittest_ending_valid": assertions.valid_assertion_ending(
                self._source_span_analysis,
            ),
            "unittest_assertion_count": assertions.assertion_count(
                self._source_span_analysis,
            ),
        }

    def result(self) -> JsonObject:
        """Responsibilities: _method node normalization_."""
        data = self.metadata()
        if self._node.returns is not None:
            data[PYTHON_RETURN_TYPE_KEY] = self._options.source_adapter.unparse(self._node.returns)
        data[PYTHON_STATEMENTS_KEY] = self.statements()
        exception_bindings = CallableExceptionBindings(self._node.body, self._options.traversal)
        exception_names: JsonValueList = []
        exception_names.extend(exception_bindings.names())
        local_names: JsonValueList = []
        local_names.extend(exception_bindings.local_names())
        data[PYTHON_EXCEPTION_BINDINGS_KEY] = exception_names
        data[PYTHON_LOCAL_BINDINGS_KEY] = local_names
        data.update(self.assertions())
        return data
