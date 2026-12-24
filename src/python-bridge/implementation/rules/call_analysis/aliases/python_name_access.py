from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol


class PythonNameAccess:
    """Responsibilities: _name access modes_, _expression context matching_."""

    _traversal: PythonAstTraversalAdapterProtocol

    def _matches(self, expression: ast.AST, context: type[ast.expr_context]) -> bool:
        """Responsibilities: _expression context matching_."""
        match expression:
            case ast.Name():
                if expression.id != self._name:
                    return False
                match expression.ctx:
                    case ast.Load():
                        return context is ast.Load
                    case ast.Store():
                        return context is ast.Store
                    case ast.Del():
                        return context is ast.Del
                    case _:
                        return False
            case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                return False
            case _:
                return any(self._matches(child, context) for child in self._traversal.children(expression))

    def __init__(
        self,
        expression: ast.AST,
        name: str,
        traversal: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _expression access state_."""
        self._expression: ast.AST = expression
        self._name: str = name
        self._traversal = traversal

    def reads(self) -> bool:
        """Responsibilities: _name access state_."""
        return self._matches(self._expression, ast.Load)

    def writes(self) -> bool:
        """Responsibilities: _name access state_."""
        return self._matches(self._expression, ast.Store)
