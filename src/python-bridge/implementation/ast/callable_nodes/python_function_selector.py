from __future__ import annotations

import ast
from collections.abc import Iterator

from implementation.ast.callable_nodes.python_function_owner import PythonFunctionOwner
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonFunctionNode,
    PythonFunctionOwnerContract,
)


class PythonFunctionSelector:
    """Responsibilities: _function declaration selection_, _nested function detection_."""

    def _function_nodes(self) -> Iterator[PythonFunctionNode]:
        """Responsibilities: _Python function AST iteration_."""
        for node in self._node_index.nodes(self._tree):
            match node:
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    yield node

    def _source_function(self, owner: ast.AST) -> bool:
        """Responsibilities: _module-level callable recognition_."""
        match owner:
            case ast.ClassDef():
                return False
            case _:
                return True

    def __init__(
        self,
        tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _initialization Python function selection_."""
        self._tree: ast.Module = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._owner: PythonFunctionOwnerContract = PythonFunctionOwner(tree, node_index)

    def nodes(self) -> list[PythonFunctionNode]:
        """Responsibilities: _collection Python function declarations_."""
        return list(self._function_nodes())

    def source_nodes(self) -> list[PythonFunctionNode]:
        """Responsibilities: _source function selection_."""
        return [node for node in self._function_nodes() if self._source_function(self._owner.resolve(node))]

    def owner(self) -> PythonFunctionOwnerContract:
        """Responsibilities: _function ownership access_."""
        return self._owner

    def owner_name(self, node: ast.AST) -> str:
        """Responsibilities: _callable enclosing owner name_."""
        owner = self._owner.resolve(node)
        match owner:
            case ast.Module():
                return ""
            case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.ClassDef():
                return owner.name
