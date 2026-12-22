from __future__ import annotations

import ast
import builtins

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.references.aliases.python_container_lookup import (
    PythonContainerLookup,
)
from implementation.references.protocols import PythonContainerLookupContract
from implementation.rules.constants import PYTHON_BUILTINS_MODULE, PYTHON_DICT_ATTRIBUTE
from implementation.types import PythonCallAliasEntries


class PythonCallAliasState:
    """Responsibilities: _invocation aliases_, _container values_."""

    _aliases: dict[str, PythonCallAliasEntries]
    _names: dict[str, ast.AST]
    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def _key(self, value: ast.AST) -> str:
        """Responsibilities: _static key resolution_."""
        match value:
            case ast.Constant():
                match value.value:
                    case builtins.str() | builtins.int():
                        return str(value.value)
                    case _:
                        return ""
            case _:
                return ""

    def _literal_items(self, value: ast.Dict) -> dict[str, ast.AST]:
        """Responsibilities: _literal dictionary entry resolution_."""
        items: dict[str, ast.AST] = {}
        for key, item in zip(value.keys, value.values, strict=False):
            if key is None:
                continue
            name = self._key(key)
            if name:
                items[name] = item
        return items

    def _items(self, value: ast.AST) -> dict[str, ast.AST]:
        """Responsibilities: _container items resolution_."""
        match value:
            case ast.Name():
                return dict(self._aliases.get(value.id, {}))
            case ast.Subscript():
                resolved = self.container_value(value)
                if not resolved.found():
                    return {}
                return self._items(resolved.expression_node())
            case ast.Dict():
                return self._literal_items(value)
            case _:
                return {}

    def _observe_assignment(self, node: ast.Assign) -> None:
        """Responsibilities: _assignment observation_."""
        if len(node.targets) != 1:
            return
        target = node.targets[0]
        match target:
            case ast.Name():
                pass
            case _:
                return
        if self._observe_builtin_subscript(node, target):
            return
        self._aliases.update({target.id: self._items(node.value)})

    def _builtin_dictionary_key(self, lookup: ast.Subscript) -> str:
        """Responsibilities: _builtin dictionary key resolution_."""
        owner = lookup.value
        match owner:
            case ast.Attribute() if owner.attr == PYTHON_DICT_ATTRIBUTE:
                pass
            case _:
                return ""
        match owner.value:
            case ast.Name() if owner.value.id == PYTHON_BUILTINS_MODULE:
                pass
            case _:
                return ""
        return self._key(lookup.slice)

    def _observe_builtin_subscript(self, node: ast.Assign, target: ast.Name) -> bool:
        """Responsibilities: _builtin alias observation_."""
        match node.value:
            case ast.Subscript():
                pass
            case _:
                return False
        key = self._builtin_dictionary_key(node.value)
        if not key:
            return False
        self._names.update({target.id: self._node_factory.name_expression(key)})
        return True

    def __init__(self, node_factory: PythonAstNodeFactoryAdapterProtocol) -> None:
        """Responsibilities: _call alias state initialization_."""
        self._aliases = {}
        self._names = {}
        self._node_factory = node_factory

    def observe(self, node: ast.AST) -> None:
        """Responsibilities: _node observation_."""
        match node:
            case ast.Assign():
                self._observe_assignment(node)

    def observe_all(self, nodes: list[ast.AST]) -> None:
        """Responsibilities: _node batch observation_."""
        self._aliases.clear()
        self._names.clear()
        for node in nodes:
            self.observe(node)

    def container_value(self, value: ast.Subscript) -> PythonContainerLookupContract:
        """Responsibilities: _container value resolution_."""
        key = self._key(value.slice)
        if not key:
            return PythonContainerLookup(found_value=False, expression=value.slice)
        item = self._items(value.value).get(key)
        if item is None:
            return PythonContainerLookup(found_value=False, expression=value.slice)
        return PythonContainerLookup(found_value=True, expression=item)

    def named_value(self, name: str) -> PythonContainerLookupContract:
        """Responsibilities: _named alias resolution_."""
        value = self._names.get(name)
        if value is None:
            return PythonContainerLookup(found_value=False, expression=self._node_factory.name_expression(name))
        return PythonContainerLookup(found_value=True, expression=value)
