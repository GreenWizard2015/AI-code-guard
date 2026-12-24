from __future__ import annotations

import ast
from contextlib import AbstractContextManager
from typing import TYPE_CHECKING, Protocol, TypeAlias

if TYPE_CHECKING:
    from implementation.ast.adapter_protocols import PythonAstSourceAdapterProtocol, PythonAstTraversalAdapterProtocol
    from implementation.ast.protocols import PythonSourceSegmentsContract
    from implementation.types import JsonObject, PythonCallableAstNode

PythonFunctionNode: TypeAlias = ast.FunctionDef | ast.AsyncFunctionDef
PythonFunctionOwnerNode: TypeAlias = PythonFunctionNode | ast.ClassDef | ast.Module


class PythonFunctionSelectorContract(Protocol):
    """Responsibilities: _Python function selection contract_."""

    def nodes(self) -> list[PythonFunctionNode]: ...
    def source_nodes(self) -> list[PythonFunctionNode]: ...
    def owner(self) -> PythonFunctionOwnerContract: ...
    def owner_name(self, node: ast.AST) -> str: ...


class PythonFunctionOwnerContract(Protocol):
    """Responsibilities: _enclosing function ownership_, _nested function lookup_."""

    def resolve(self, node: ast.AST) -> PythonFunctionOwnerNode: ...
    def nested(self, node: ast.AST) -> bool: ...


class PythonCallableStatementsContract(Protocol):
    """Responsibilities: _callable statement operations contract_."""

    def statement_node(self, node: ast.stmt) -> JsonObject: ...


class PythonCallableSourceSpanAnalysisContract(Protocol):
    """Responsibilities: _callable source span analysis_."""

    def body_without_docstring(self, body: list[ast.stmt]) -> list[ast.stmt]: ...
    def string_statement(self, statement: ast.stmt) -> bool: ...
    def count_code_lines(self, root: ast.AST, first_line: int, last_line: int) -> int: ...


class PythonTestAssertionDataContract(Protocol):
    """Responsibilities: _test assertion metadata contract_."""

    def collect(
        self,
        node: PythonCallableAstNode,
        source_span_analysis: PythonCallableSourceSpanAnalysisContract,
    ) -> JsonObject: ...


class PythonTestAssertionAliasesContract(Protocol):
    """Responsibilities: _test assertion alias contract_."""

    def assertion_alias_present(self) -> bool: ...
    def assertion_call(self, node: ast.Call) -> bool: ...
    def exception_assertion(self, node: ast.Call) -> bool: ...


class PythonCallableArgumentsContract(Protocol):
    """Responsibilities: _callable argument operations contract_."""

    def for_callable(self, node: ast.AST) -> PythonCallableArgumentContextContract: ...
    def structural_type(self, node: ast.AST) -> bool: ...


class PythonCallableArgumentContextContract(Protocol):
    """Responsibilities: _owned callable signature_, _callable metadata_."""

    def visibility(self) -> str: ...
    def metadata(self, characters: int) -> JsonObject: ...


class PythonCallableMetricsContract(Protocol):
    """Responsibilities: _callable metric operations contract_."""

    def statements_sloc(self, items: list[ast.stmt]) -> int: ...
    def control_flow_depth(self, items: list[ast.stmt]) -> int: ...


class PythonCodingIssueTimingContract(Protocol):
    """Responsibilities: _coding issue timing operations_."""

    def collect(self, nodes: list[ast.AST], proxy_issues: list[JsonObject], issues: list[JsonObject]) -> None: ...
    def add_duration(self, name: str, elapsed_ms: float) -> None: ...
    def measure(self, name: str) -> AbstractContextManager[None]: ...
    def durations(self) -> dict[str, float]: ...
    def finish_collection(self) -> None: ...


class PythonTestOrderDependencyContract(Protocol):
    """Responsibilities: _shared mutable test-state contract_."""

    def issues(self) -> list[JsonObject]: ...


class PythonCallableConditionContextContract(Protocol):
    """Responsibilities: _callable condition scope_, _test function context_."""

    def test_function(self, node: ast.AST) -> bool: ...
    def contains_callable_condition(self, node: ast.Call) -> bool: ...


class PythonSubtestAliasesContract(Protocol):
    """Responsibilities: _subtest alias matching contract_."""

    def aliases_for(self, node: ast.AST) -> set[str]: ...
    def matches(self, node: ast.AST, aliases: set[str]) -> bool: ...


class PythonFunctionNodeContextContract(Protocol):
    """Responsibilities: _function node analysis context_."""

    @property
    def source_segments(self) -> PythonSourceSegmentsContract: ...
    @property
    def source_adapter(self) -> PythonAstSourceAdapterProtocol: ...
    @property
    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...
    @property
    def function_selector(self) -> PythonFunctionSelectorContract: ...
    @property
    def test_assertion_data(self) -> PythonTestAssertionDataContract: ...
    @property
    def callable_arguments(self) -> PythonCallableArgumentsContract: ...
    @property
    def callable_metrics(self) -> PythonCallableMetricsContract: ...
    @property
    def callable_statements(self) -> PythonCallableStatementsContract: ...
    @property
    def source_spans(self) -> PythonCallableSourceSpanAnalysisContract: ...
