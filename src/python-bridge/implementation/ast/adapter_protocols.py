from __future__ import annotations

import ast
from collections.abc import Iterator, Sequence
from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    from implementation.ast.protocols import (
        PythonAstCoreDependenciesContract,
        PythonAstNodeFactoryAdapterProtocol,
        PythonAstSourceAdapterProtocol,
        PythonAstTraversalAdapterProtocol,
        PythonCallableStatementsContract,
    )
    from implementation.references.protocols import PythonScopedTypeAliasesContract


class PythonAstFieldNodesContract(Protocol):
    """Responsibilities: _AST field grouping_."""

    @property
    def field_name(self) -> str: ...

    @property
    def nodes(self) -> Sequence[ast.AST]: ...


class PythonAstTextResultContract(Protocol):
    """Responsibilities: _Python AST text availability_."""

    @property
    def available(self) -> bool: ...

    @property
    def text(self) -> str: ...


class PythonTimeAdapterProtocol(Protocol):
    """Responsibilities: _time measurement_."""

    def perf_counter(self) -> float: ...

    def elapsed_seconds(self, started_at: float) -> float: ...

    def milliseconds(self, seconds: float) -> float: ...

    def elapsed_milliseconds(self, started_at: float) -> float: ...


class PythonAstAdapterSetContract(Protocol):
    """Responsibilities: _Python AST adapter dependencies_."""

    @property
    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...

    @property
    def source(self) -> PythonAstSourceAdapterProtocol: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...

    @property
    def time(self) -> PythonTimeAdapterProtocol: ...



class PythonAstTraversalAdapterProtocol(Protocol):
    """Responsibilities: _Python AST traversal_, _AST child fields_."""

    def walk(self, root: ast.AST) -> Iterator[ast.AST]: ...

    def children(self, node: ast.AST) -> Iterator[ast.AST]: ...

    def child_fields(self, node: ast.AST) -> Iterator[PythonAstFieldNodesContract]: ...

    def dump(self, node: ast.AST, include_attributes: bool) -> str: ...

    def syntax_tree(self, source: str, mode: str) -> ast.AST: ...

    def increment_lineno(self, node: ast.AST, amount: int) -> ast.AST: ...

    def source_segment(self, source: str, node: ast.AST) -> PythonAstTextResultContract: ...


class PythonAstSourceAdapterProtocol(Protocol):
    """Responsibilities: _Python AST parsing_, _AST source representation_."""

    def module(self, source: str, type_comments: bool) -> ast.Module: ...

    def expression(self, source: str) -> ast.Expression: ...

    def unparse(self, node: ast.AST) -> str: ...

    def dump(self, node: ast.AST, include_attributes: bool) -> str: ...

    def source_segment(self, source: str, node: ast.AST) -> PythonAstTextResultContract: ...

    def docstring(
        self,
        node: ast.AST,
        clean: bool,
    ) -> PythonAstTextResultContract: ...


class PythonAstNodeFactoryAdapterProtocol(Protocol):
    """Responsibilities: _Python AST node construction_."""

    def empty_node(self) -> ast.AST: ...

    def none_constant(self) -> ast.Constant: ...

    def context(self) -> ast.Load: ...

    def name_expression(self, identifier: str) -> ast.Name: ...

    def attribute_expression(self, value: ast.expr, name: str) -> ast.Attribute: ...


class PythonAstTreeAssemblerOptionsAdapterProtocol(Protocol):
    """Responsibilities: _AST assembly dependencies_."""

    def core_dependencies(self) -> PythonAstCoreDependenciesContract: ...

    def type_aliases(self) -> PythonScopedTypeAliasesContract: ...

    def callable_statements(self) -> PythonCallableStatementsContract: ...

    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...

    def source_adapter(self) -> PythonAstSourceAdapterProtocol: ...

    def performance_counter(self) -> PythonTimeAdapterProtocol: ...

    def traversal(self) -> PythonAstTraversalAdapterProtocol: ...
