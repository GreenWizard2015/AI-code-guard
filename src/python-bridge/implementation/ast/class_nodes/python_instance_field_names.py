from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract


class PythonInstanceFieldNames:
    """Responsibilities: _annotated instance fields_, _instance target matching_."""

    def _annotated_instance_names(self, function_node: ast.AST) -> set[str]:
        """Responsibilities: _function annotated instance fields_."""
        names: set[str] = set()
        for nested in self._node_index.nodes(function_node):
            match nested:
                case ast.AnnAssign(
                    target=ast.Attribute(
                        value=ast.Name(id=("self" | "cls")),
                        attr=name,
                    ),
                ):
                    names.add(name)
                case _:
                    continue
        return names

    def __init__(
        self,
        node: ast.ClassDef,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _instance field name state_."""
        self._node: ast.ClassDef = node
        self._node_index: PythonAstNodeIndexContract = node_index

    def instance_target(self, target: ast.AST) -> bool:
        """Responsibilities: _instance field target classification_."""
        match target:
            case ast.Attribute(value=ast.Name(id=("self" | "cls"))):
                return True
            case _:
                return False

    def names(self) -> set[str]:
        """Responsibilities: _annotated instance field collection_."""
        names: set[str] = set()
        for item in self._node.body:
            match item:
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    names.update(self._annotated_instance_names(item))
        return names
