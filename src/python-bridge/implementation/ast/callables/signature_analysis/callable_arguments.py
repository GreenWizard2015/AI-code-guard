from __future__ import annotations

import ast

from implementation.ast.callables.signature_analysis.callable_argument_context import (
    CallableArgumentContext,
)
from implementation.ast.constants import STRUCTURAL_TYPE_NAMES
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSourceAdapterProtocol,
    PythonCallableArgumentContextContract,
)
from implementation.references.protocols import PythonScopedTypeAliasesContract


class CallableArguments:
    """Responsibilities: _callable argument context creation_, _structural type classification_."""

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        type_aliases: PythonScopedTypeAliasesContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _callable argument analysis dependencies_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._type_aliases: PythonScopedTypeAliasesContract = type_aliases
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter

    def for_callable(self, callable_node: ast.AST) -> PythonCallableArgumentContextContract:
        """Responsibilities: _callable signature ownership_."""
        context = CallableArgumentContext(
            callable_node,
            self._node_index,
            self._type_aliases,
            self._source_adapter,
        )
        context.initialize_parameters()
        return context

    def structural_type(self, expression: ast.AST) -> bool:
        """Responsibilities: _classification AST expression structural_."""
        match expression:
            case ast.BinOp(op=ast.BitOr()):
                return True
            case ast.Name(id=name):
                return name[:1].isupper()
            case ast.Subscript(value=ast.Name(id=name)):
                return name in STRUCTURAL_TYPE_NAMES
            case _:
                return False
