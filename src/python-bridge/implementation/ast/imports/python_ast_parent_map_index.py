from __future__ import annotations

import ast

from implementation.ast.imports.python_ast_parent_map_types import (
    PythonAstParentGraph,
    PythonAstParentGraphCache,
)
from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.types import PythonAstParentIndex


class PythonAstParentMapIndex:
    """Responsibilities: _parent map caching_, _shared parent graph access_."""

    _node_index: PythonAstNodeIndexContract
    _parent_maps: dict[ast.AST, PythonAstParentIndex]
    _all_parent_maps: PythonAstParentGraphCache

    def _root_parent_map(self, indexed_subtree: ast.AST) -> PythonAstParentGraph:
        """Responsibilities: _root-relative parent relationships_."""
        root_nodes = self._node_index.nodes(indexed_subtree)
        root_node_set = set(root_nodes)
        filter_external_parents = any(
            parent not in root_node_set for parent in self._node_index.parents(indexed_subtree)
        )
        parent_map: PythonAstParentGraph = {}
        for node in root_nodes:
            parents = list(self._node_index.parents(node))
            if filter_external_parents:
                parents = [parent for parent in parents if parent in root_node_set]
            if parents:
                parent_map[node] = parents
        return parent_map

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _node index binding_."""
        self._node_index = node_index
        self._parent_maps = {}
        self._all_parent_maps = {}

    def parent_map(self, scope_root: ast.AST) -> PythonAstParentIndex:
        """Responsibilities: _root-relative parent map selection_."""
        cached = self._parent_maps.get(scope_root)
        if cached is not None:
            return cached
        parent_map: PythonAstParentIndex = {}
        for node, parents in self.all_parent_map(scope_root).items():
            parent_map[node] = parents[-1]
        self._parent_maps[scope_root] = parent_map
        return parent_map

    def all_parent_map(self, scope_root: ast.AST) -> PythonAstParentGraph:
        """Responsibilities: _shared parent graph lookup_."""
        cached = self._all_parent_maps.get(scope_root)
        if cached is not None:
            return cached
        parent_map = self._root_parent_map(scope_root)
        self._all_parent_maps[scope_root] = parent_map
        return parent_map
