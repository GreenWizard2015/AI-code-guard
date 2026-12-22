from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstSourceAdapterProtocol

from implementation.references.aliases.python_annotated_type_alias_collector import (
    PythonAnnotatedTypeAliasCollector,
)
from implementation.references.protocols import (
    PythonReferenceAliasStateContract,
)
from implementation.types import JsonObject


class PythonReferenceAliases(ast.NodeVisitor):
    """Responsibilities: _source alias collection_, _reference target resolution_."""

    def generic_visit(self, node: ast.AST) -> None:
        """Responsibilities: _non-alias AST dispatch_."""
        _ = node

    def visit_Import(self, node: ast.Import) -> None:
        """Responsibilities: _plain import alias dispatch_."""
        for item in node.names:
            if item.asname:
                self._state.aliases.append({"name": item.asname, "target": item.name})

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        """Responsibilities: _from import alias dispatch_."""
        for item in node.names:
            if item.name == "*":
                continue
            alias_name = item.asname or item.name
            self._state.aliases.append({"name": alias_name, "target": item.name})

    def visit_Assign(self, node: ast.Assign) -> None:
        """Responsibilities: _assignment alias dispatch_."""
        if self._assignment_alias_enabled and len(node.targets) == 1:
            self._append_assignment_aliases(self.target_values(node.targets[0], node.value))

    def visit_AnnAssign(self, node: ast.AnnAssign) -> None:
        """Responsibilities: _annotated alias dispatch_."""
        if self._assignment_alias_enabled and node.value is not None:
            self._append_assignment_aliases(self.target_values(node.target, node.value))

    def visit_Name(self, node: ast.Name) -> str:
        """Responsibilities: _name reference dispatch_."""
        return node.id

    def visit_Attribute(self, node: ast.Attribute) -> str:
        """Responsibilities: _attribute reference dispatch_."""
        _ = node
        return "reference"

    def visit_Starred(self, node: ast.Starred) -> str:
        """Responsibilities: _starred target dispatch_."""
        _ = node
        return "starred"

    def _rebuild_alias_index(self) -> None:
        """Responsibilities: _ordered alias index construction_."""
        self._state.alias_index.clear()
        self._state.resolved_aliases.clear()
        for alias in self._state.aliases:
            name = str(alias["name"])
            if name not in self._state.alias_index:
                self._state.alias_index.update({name: str(alias["target"])})

    def _append_assignment_aliases(self, target_values: dict[str, ast.AST]) -> None:
        """Responsibilities: _assigned reference alias publication_."""
        for target, value in target_values.items():
            self._state.aliases.append({"name": target, "target": self._source_adapter.unparse(value)})

    def _starred_values(
        self,
        starred_target: list[ast.expr],
        unpacked_value: list[ast.expr],
        star_index: int,
    ) -> dict[str, ast.AST]:
        """Responsibilities: _starred assignment alias expansion_."""
        remaining_targets = len(starred_target) - star_index - 1
        if len(unpacked_value) - star_index < remaining_targets:
            return {}
        value_index = len(unpacked_value) - remaining_targets
        target_items = starred_target[:star_index] + starred_target[star_index + 1 :]
        value_items = unpacked_value[:star_index] + unpacked_value[value_index:]
        target_values: dict[str, ast.AST] = {}
        for target_item, value_item in zip(target_items, value_items, strict=False):
            target_values.update(self._assignment_values(target_item, value_item))
        return target_values

    def _regular_values(
        self,
        unpack_target: list[ast.expr],
        unpack_value: list[ast.expr],
    ) -> dict[str, ast.AST]:
        """Responsibilities: _regular assignment alias expansion_."""
        if len(unpack_target) != len(unpack_value):
            return {}
        target_values: dict[str, ast.AST] = {}
        for target_item, value_item in zip(unpack_target, unpack_value, strict=False):
            target_values.update(self._assignment_values(target_item, value_item))
        return target_values

    def _unpack_elements(self, expression: ast.AST) -> list[ast.expr]:
        """Responsibilities: _unpacked assignment element extraction_."""
        match expression:
            case ast.Tuple(elts=elements) | ast.List(elts=elements):
                return elements
            case _:
                return []

    def _uncached_assignment_values(
        self,
        assignment_target: ast.AST,
        assigned_value: ast.AST,
    ) -> dict[str, ast.AST]:
        """Responsibilities: _uncached assignment alias extraction_."""
        match assignment_target:
            case ast.Name(id=name):
                return {name: assigned_value}
            case _:
                target_items = self._unpack_elements(assignment_target)
        value_items = self._unpack_elements(assigned_value)
        starred = [index for index, item in enumerate(target_items) if self.visit(item) == "starred"]
        if len(starred) > 1:
            return {}
        if starred:
            return self._starred_values(target_items, value_items, starred[0])
        return self._regular_values(target_items, value_items)

    def _assignment_values(
        self,
        cached_target: ast.AST,
        cached_value: ast.AST,
    ) -> dict[str, ast.AST]:
        """Responsibilities: _cached assignment alias resolution_."""
        cache_key = (id(cached_target), id(cached_value))
        cached = self._state.assignment_cache.get(cache_key)
        if cached is None:
            cached = self._uncached_assignment_values(cached_target, cached_value)
            self._state.assignment_cache.update({cache_key: cached})
        return dict(cached)

    def _unresolved_alias_successor(
        self,
        alias: str,
        visited_aliases: set[str],
    ) -> bool:
        """Responsibilities: _alias chain continuation predicate_."""
        if alias not in self._state.alias_index:
            return False
        if alias in self._state.resolved_aliases:
            return False
        return alias not in visited_aliases

    def __init__(
        self,
        state: PythonReferenceAliasStateContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _alias state ownership_."""
        self._state: PythonReferenceAliasStateContract = state
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter
        self._assignment_alias_enabled: bool = False

    def target_values(
        self,
        target_expression: ast.AST,
        value_expression: ast.AST,
        references_only: bool = True,
    ) -> dict[str, ast.AST]:
        """Responsibilities: _resolution reference assignment aliases_."""
        values = self._assignment_values(target_expression, value_expression)
        if not references_only:
            return values
        return {name: target_value for name, target_value in values.items() if self.visit(target_value)}

    def collect(self, tree: ast.Module, nodes: list[ast.AST]) -> list[JsonObject]:
        """Responsibilities: _collection source reference aliases_."""
        self._state.aliases.clear()
        if tree in self._state.tree_cache:
            self._state.aliases.extend(self._state.tree_cache[tree])
            self._rebuild_alias_index()
            return self._state.aliases
        type_alias_collector = PythonAnnotatedTypeAliasCollector(self._state.aliases, self._source_adapter)
        for node in nodes:
            self._assignment_alias_enabled = not type_alias_collector.append_type_alias(node)
            self.visit(node)
        self._assignment_alias_enabled = False
        self._state.tree_cache.update({tree: tuple(self._state.aliases)})
        self._rebuild_alias_index()
        return self._state.aliases

    def target_name(self, name: str) -> str:
        """Responsibilities: _reference target resolution_."""
        path: list[str] = []
        visited: set[str] = set()
        terminal = name
        while self._unresolved_alias_successor(terminal, visited):
            visited.add(terminal)
            path.append(terminal)
            terminal = self._state.alias_index[terminal]
        resolved = self._state.resolved_aliases.get(terminal, terminal)
        cache_length = len(path)
        if terminal in visited:
            cache_length = path.index(terminal)
        self._state.resolved_aliases.update(
            dict.fromkeys(path[:cache_length], resolved),
        )
        return resolved

    def resolved_name(self, name: str, names: frozenset[str]) -> str:
        """Responsibilities: _known alias target_."""
        resolved = self.target_name(name)
        if not names:
            return resolved
        if resolved in names:
            return resolved
        return ""
