from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract


class PythonContainerAliasScope:
    """Responsibilities: _lexical scope index configuration_, _current scope tracking_."""

    _node_index: PythonAstNodeIndexContract
    _node_scopes: dict[ast.AST, str]
    _current_scope: str

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _scope dependency setup_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._node_scopes: dict[ast.AST, str] = {}
        self._current_scope: str = "module"

    def node_index(self) -> PythonAstNodeIndexContract:
        """Responsibilities: _AST index access_."""
        return self._node_index

    def select_scope_node(self, node: ast.AST) -> None:
        """Responsibilities: _lexical alias scope selection_."""
        self._current_scope = self._node_scopes.get(node, "module")

    def configure_scope_tree(self, tree: ast.AST) -> None:
        """Responsibilities: _lexical scope index configuration_."""
        scopes = self._node_index.scopes(tree)
        if not scopes:
            raise ValueError("Python AST scope index cannot be empty.")
        self._node_scopes = scopes
        self._current_scope = "module"

    def reset_scope(self) -> None:
        """Responsibilities: _current scope reset_."""
        self._current_scope = "module"

    def current_scope(self) -> str:
        """Responsibilities: _current scope lookup_."""
        return self._current_scope
