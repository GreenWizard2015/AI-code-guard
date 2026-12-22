import ast
from collections.abc import Sequence
from dataclasses import dataclass

from implementation.ast.adapter_protocols import (
    PythonAstNodeFactoryAdapterProtocol,
    PythonAstSourceAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
    PythonTimeAdapterProtocol,
)


@dataclass(frozen=True)
class PythonAstAdapterSet:
    """Responsibilities: _Python AST adapter dependencies_."""

    traversal: PythonAstTraversalAdapterProtocol
    source: PythonAstSourceAdapterProtocol
    node_factory: PythonAstNodeFactoryAdapterProtocol
    time: PythonTimeAdapterProtocol


@dataclass(frozen=True)
class PythonAstFieldNodes:
    """Responsibilities: _AST field node grouping_."""

    field_name: str
    nodes: Sequence[ast.AST]


@dataclass(frozen=True)
class PythonAstTextResult:
    """Responsibilities: _Python AST text availability_."""

    available: bool
    text: str
