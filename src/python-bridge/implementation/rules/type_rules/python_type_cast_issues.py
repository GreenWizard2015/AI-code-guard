from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.rules.constants import (
    PYTHON_TYPE_CAST_KIND,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)
from implementation.types import JsonObject


class PythonTypeCastIssues:
    """Responsibilities: _typing cast import tracking_, _cast reference resolution_, _Python type cast reporting_."""

    _typing_modules: set[str]
    _cast_names: set[str]
    _traversal: PythonAstTraversalAdapterProtocol

    def _configure_modules(self, node: ast.Import) -> None:
        """Responsibilities: _typing module aliases_."""
        for imported in node.names:
            if imported.name not in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE):
                continue
            self._typing_modules.add(imported.asname or imported.name)

    def _configure_casts(self, node: ast.ImportFrom) -> None:
        """Responsibilities: _typing cast aliases_."""
        if node.module not in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE):
            return
        for imported in node.names:
            if imported.name == "*":
                self._cast_names.add("cast")
            else:
                if imported.name == "cast":
                    self._cast_names.add(imported.asname or imported.name)

    def _cast_reference(self, expression: ast.AST) -> bool:
        """Responsibilities: _cast function identity_."""
        match expression:
            case ast.Name():
                return expression.id in self._cast_names
            case ast.Attribute():
                if expression.attr != "cast":
                    return False
                match expression.value:
                    case ast.Name():
                        return expression.value.id in self._typing_modules
                    case _:
                        return False
            case _:
                return False

    def __init__(self, traversal: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _type cast alias state_."""
        self._typing_modules = set()
        self._cast_names = set()
        self._traversal = traversal

    def configure(self, tree: ast.AST) -> None:
        """Responsibilities: _type cast import aliases_."""
        self._typing_modules.clear()
        self._cast_names.clear()
        match tree:
            case ast.Module():
                pass
            case _:
                return
        for node in self._traversal.walk(tree):
            match node:
                case ast.Import():
                    self._configure_modules(node)
                case ast.ImportFrom():
                    self._configure_casts(node)

    def issues(self, syntax_node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _type cast issue classification_."""
        match syntax_node:
            case ast.Call():
                pass
            case _:
                return []
        if not self._cast_reference(syntax_node.func):
            return []
        return [{"line": syntax_node.lineno - 1, "kind": PYTHON_TYPE_CAST_KIND}]
