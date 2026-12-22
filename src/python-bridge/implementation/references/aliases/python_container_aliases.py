from __future__ import annotations

import ast

from implementation.references.alias_types import (
    ContainerItemMap,
)
from implementation.references.protocols import (
    PythonContainerAliasStateContract,
    PythonContainerItemsContract,
    PythonContainerKeysContract,
    PythonContainerValuesContract,
)


class PythonContainerAliases:
    """Responsibilities: _import aliases_, _scope aliases_."""

    def _container_alias_items(self, container_value: ast.AST) -> ContainerItemMap:
        """Responsibilities: _container alias item selection_."""
        match container_value:
            case ast.Dict() | ast.List() | ast.Tuple():
                return self._items(container_value)
            case ast.Name():
                return self._state.values(container_value.id)
            case _:
                return {}

    def _record_target(self, target: ast.AST, target_value: ast.AST) -> None:
        """Responsibilities: _container alias target tracking_."""
        match target:
            case ast.Name():
                name = target.id
                static_value = self.container_keys().static_key(target_value)
                values = self._container_alias_items(target_value)
                self._state.scope().select_scope_node(target)
                self._state.record_alias(name, static_value, values)
            case _:
                return

    def _dictionary_items(self, value: ast.Dict) -> ContainerItemMap:
        """Responsibilities: _dictionary item resolution_."""
        items: ContainerItemMap = {}
        for key_node, item in zip(value.keys, value.values, strict=False):
            if key_node is None:
                continue
            key = self.container_keys().static_key(key_node)
            if key:
                items[key] = item
        return items

    def _call_items(self, value: ast.Call) -> ContainerItemMap:
        """Responsibilities: _container constructor item mapping_."""
        match value.func:
            case ast.Name():
                if value.func.id not in {"list", "set", "tuple"}:
                    return {}
            case _:
                return {}
        if len(value.args) != 1:
            return {}
        return self._items(value.args[0])

    def _resolved_items(self, nested_value: ast.AST) -> ContainerItemMap:
        """Responsibilities: _nested container item mapping_."""
        match nested_value:
            case ast.Subscript():
                resolved = self.container_values().container_value(nested_value)
            case ast.Attribute():
                resolved = self.container_values().attribute_value(nested_value)
            case _:
                return {}
        if not resolved.found():
            return {}
        return self._items(resolved.expression_node())

    def _literal_items(self, expression: ast.AST) -> ContainerItemMap:
        """Responsibilities: _literal container item mapping_."""
        match expression:
            case ast.Dict():
                return self._dictionary_items(expression)
            case ast.List(elts=items) | ast.Tuple(elts=items) | ast.Set(elts=items):
                return {str(index): item for index, item in enumerate(items)}
            case _:
                return {}

    def _items(self, container_expression: ast.AST) -> ContainerItemMap:
        """Responsibilities: _static container item collection_."""
        self._state.scope().select_scope_node(container_expression)
        match container_expression:
            case ast.Name():
                return self._state.values(container_expression.id)
            case ast.Dict() | ast.List() | ast.Tuple() | ast.Set():
                return self._literal_items(container_expression)
            case ast.Call():
                return self._call_items(container_expression)
            case ast.Subscript() | ast.Attribute():
                return self._resolved_items(container_expression)
            case _:
                return {}

    def _observe_assignment(self, node: ast.AST) -> None:
        """Responsibilities: _assignment alias observation_."""
        match node:
            case ast.Assign() as assignment:
                self._container_items.observe_builtin_aliases(assignment)
                for target in assignment.targets:
                    self._record_target(target, assignment.value)
            case ast.AnnAssign() as annotated if annotated.value is not None:
                self._container_items.observe_builtin_aliases(annotated)
                self._record_target(annotated.target, annotated.value)
            case _:
                return

    def __init__(
        self,
        state: PythonContainerAliasStateContract,
        keys: PythonContainerKeysContract,
        values: PythonContainerValuesContract,
        items: PythonContainerItemsContract,
    ) -> None:
        """Responsibilities: _container alias state binding_."""
        self._state: PythonContainerAliasStateContract = state
        self._values: PythonContainerValuesContract = values
        self._keys: PythonContainerKeysContract = keys
        self._container_items: PythonContainerItemsContract = items

    def state(self) -> PythonContainerAliasStateContract:
        """Responsibilities: _container alias state access_."""
        return self._state

    def container_values(self) -> PythonContainerValuesContract:
        """Responsibilities: _container value access_."""
        return self._values

    def container_keys(self) -> PythonContainerKeysContract:
        """Responsibilities: _container key access_."""
        return self._keys

    def clear(self) -> None:
        """Responsibilities: _container alias state reset_."""
        self._state.clear()
        self._container_items.reset()

    def observe(self, node: ast.AST) -> None:
        """Responsibilities: _container assignment observation_."""
        self._state.scope().select_scope_node(node)
        match node:
            case ast.Import() as import_node:
                self._container_items.observe_builtin_aliases(import_node)
            case ast.Assign() | ast.AnnAssign():
                self._observe_assignment(node)

    def observe_all(self, nodes: list[ast.AST], tree: ast.AST) -> None:
        """Responsibilities: _container assignment batch observation_."""
        self.clear()
        self._state.scope().configure_scope_tree(tree)
        alias_nodes = self._state.scope().node_index().alias_event_nodes(tree, nodes)
        for node in alias_nodes:
            self.observe(node)
        if nodes:
            self._state.scope().select_scope_node(nodes[-1])
