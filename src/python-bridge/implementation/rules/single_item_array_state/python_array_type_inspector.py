from __future__ import annotations

import ast


class PythonArrayTypeInspector:
    """Responsibilities: _resolution Python array type_, _array nodes identification_."""

    def _value_name(self, value: ast.AST) -> str:
        """Responsibilities: _resolution annotation value name_."""
        match value:
            case ast.Name():
                return value.id
            case ast.Attribute():
                return value.attr
            case _:
                return ""

    def __init__(self, array_type_names: frozenset[str]) -> None:
        """Responsibilities: _initialization known array type_."""
        self._array_type_names: frozenset[str] = array_type_names

    def type_name(self, node: ast.AST) -> str:
        """Responsibilities: _resolution annotation type name_."""
        match node:
            case ast.Subscript():
                return self._value_name(node.value)
            case _:
                return ""

    def array_type(self, node: ast.AST) -> bool:
        """Responsibilities: _reporting annotation array type_."""
        return self.type_name(node) in self._array_type_names
