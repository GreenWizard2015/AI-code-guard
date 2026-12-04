from __future__ import annotations

import ast

from implementation.references.protocols import (
    PythonContainerAliasStateContract,
)


class PythonContainerKeys:
    """Responsibilities: _static key evaluation_, _string expression resolution_."""

    def _constant_key(self, value: ast.Constant) -> str:
        """Responsibilities: _constant container key resolution_."""
        match value.value:
            case bool():
                return ""
            case str() | int():
                return str(value.value)
            case _:
                return ""

    def _binary_key(self, value: ast.BinOp) -> str:
        """Responsibilities: _binary container key resolution_."""
        match value:
            case ast.BinOp(op=ast.Add(), left=left_expression, right=right_expression):
                pass
            case _:
                return ""
        left = self.static_key(left_expression)
        right = self.static_key(right_expression)
        if not left:
            return ""
        if not right:
            return ""
        return left + right

    def _joined_string_value(self, node: ast.JoinedStr) -> str:
        """Responsibilities: _joined string key resolution_."""
        for value in node.values:
            match value:
                case ast.FormattedValue():
                    return ""
        return "".join(self.string_value(value) for value in node.values)

    def _binary_string_value(self, node: ast.BinOp) -> str:
        """Responsibilities: _concatenated string key resolution_."""
        match node:
            case ast.BinOp(op=ast.Add(), left=left_expression, right=right_expression):
                pass
            case _:
                return ""
        left = self.string_value(left_expression)
        right = self.string_value(right_expression)
        if not left:
            return ""
        if not right:
            return ""
        return left + right

    def __init__(self, state: PythonContainerAliasStateContract) -> None:
        """Responsibilities: _container key state binding_."""
        self._state: PythonContainerAliasStateContract = state

    def static_key(self, value: ast.AST) -> str:
        """Responsibilities: _static container key resolution_."""
        self._state.scope().select_scope_node(value)
        match value:
            case ast.Constant():
                return self._constant_key(value)
            case ast.BinOp():
                return self._binary_key(value)
            case ast.Name(id=name):
                return self._state.static_value(name)
            case _:
                return ""

    def string_value(self, node: ast.AST) -> str:
        """Responsibilities: _static string key resolution_."""
        static_key = self.static_key(node)
        if static_key:
            return static_key
        match node:
            case ast.Constant(value=str() as value):
                return value
            case ast.JoinedStr():
                return self._joined_string_value(node)
            case ast.BinOp():
                return self._binary_string_value(node)
            case _:
                return ""
