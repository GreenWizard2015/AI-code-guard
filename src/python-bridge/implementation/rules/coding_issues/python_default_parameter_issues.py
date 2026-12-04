from __future__ import annotations

import ast
import builtins

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.types import JsonObject


class PythonDefaultParameterIssues:
    """Responsibilities: _default value classification_, _parameter issue reporting_."""

    def _signed_numeric_default(self, value: ast.UnaryOp) -> bool:
        """Responsibilities: _signed numeric default classification_."""
        match value.op:
            case ast.UAdd() | ast.USub():
                pass
            case _:
                return False
        match value.operand:
            case ast.Constant():
                match value.operand.value:
                    case builtins.int() | builtins.float() | builtins.complex():
                        return True
                    case _:
                        return False
            case _:
                return False

    def _constant_default(self, value: ast.Constant) -> bool:
        """Responsibilities: _constant default classification_."""
        if value.value is None:
            return True
        match value.value:
            case (
                builtins.bool()
                | builtins.int()
                | builtins.float()
                | builtins.complex()
                | builtins.str()
                | builtins.bytes()
            ):
                return True
            case _:
                return False

    def _is_primitive_default(self, value: ast.AST) -> bool:
        """Responsibilities: _primitive default values classification_."""
        match value:
            case ast.List():
                return not value.elts
            case ast.Dict():
                return not value.keys and not value.values
            case ast.UnaryOp():
                return self._signed_numeric_default(value)
            case ast.Constant():
                return self._constant_default(value)
            case _:
                return False

    def __init__(self, tree: ast.AST, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _default-parameter analysis state initialization_."""
        self._tree: ast.AST = tree
        self._node_index: PythonAstNodeIndexContract = node_index

    def complex_default_issues(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _complex default violations collection_."""
        match node:
            case ast.FunctionDef(args=arguments):
                pass
            case ast.AsyncFunctionDef(args=arguments):
                pass
            case ast.Lambda(args=arguments):
                pass
            case _:
                return []
        defaults = list(arguments.defaults) + [value for value in arguments.kw_defaults if value]
        return [
            {"line": value.lineno - 1, "kind": "complex-default-parameter"}
            for value in defaults
            if not self._is_primitive_default(value)
        ]

    def issues(self) -> list[JsonObject]:
        """Responsibilities: _collection default-parameter violations AST_."""
        issues: list[JsonObject] = []
        for node in self._node_index.nodes(self._tree):
            issues.extend(self.complex_default_issues(node))
        return issues
