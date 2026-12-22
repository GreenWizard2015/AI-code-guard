from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.ast.class_nodes.python_slot_expression import PythonSlotExpression
from implementation.ast.class_nodes.python_slot_statement import PythonSlotStatement
from implementation.rules.constants import (
    PYTHON_DICT_ATTRIBUTE,
    PYTHON_WEAKREF_ATTRIBUTE,
)
from implementation.types import JsonObject


class PythonSlotFields:
    """Responsibilities: _slot declaration resolution_, _alias collection_, _field normalization_."""

    _node: ast.ClassDef
    _module_body: list[ast.stmt]
    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def _is_unset(self, value: ast.expr) -> bool:
        """Responsibilities: _slot unset classification_."""
        match value:
            case ast.Constant(value=None):
                return True
            case _:
                return False

    def _module_bindings(self) -> dict[str, ast.expr]:
        """Responsibilities: _module slot alias collection_."""
        bindings: dict[str, ast.expr] = {}
        for item in self._module_body:
            if item.lineno >= self._node.lineno:
                break
            statement = PythonSlotStatement(item, self._node_factory)
            name = statement.binding_name()
            value = statement.binding_value()
            if not name:
                continue
            if self._is_unset(value):
                continue
            bindings[name] = value
        return bindings

    def _bindings_before(
        self,
        target: ast.stmt,
        module_bindings: dict[str, ast.expr],
    ) -> dict[str, ast.expr]:
        """Responsibilities: _class slot alias collection_."""
        bindings = module_bindings.copy()
        for item in self._node.body:
            if item is target:
                break
            statement = PythonSlotStatement(item, self._node_factory)
            name = statement.binding_name()
            value = statement.binding_value()
            if not name:
                continue
            if self._is_unset(value):
                continue
            bindings[name] = value
        return bindings

    def __init__(
        self,
        node: ast.ClassDef,
        module_body: list[ast.stmt],
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _slot declaration initialization_."""
        self._node_factory = node_factory
        self._node = node
        self._module_body = module_body

    def fields(self) -> dict[str, int]:
        """Responsibilities: _slot instance field collection_."""
        fields: dict[str, int] = {}
        module_bindings = self._module_bindings()
        for item in self._node.body:
            statement = PythonSlotStatement(item, self._node_factory)
            value = statement.slot_value()
            if self._is_unset(value):
                continue
            bindings = self._bindings_before(item, module_bindings)
            expression = PythonSlotExpression(value, bindings, set())
            names = expression.names()
            for name in names:
                if name not in (PYTHON_DICT_ATTRIBUTE, PYTHON_WEAKREF_ATTRIBUTE):
                    fields.setdefault(name, item.lineno - 1)
        return fields

    def untyped_fields(self, typed_names: set[str]) -> list[JsonObject]:
        """Responsibilities: _untyped slot field collection_."""
        fields: list[JsonObject] = []
        for name, line in self.fields().items():
            if name not in typed_names:
                fields.append({"line": line, "name": name})
        return fields
